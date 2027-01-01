"""Create private human authoring packets from candidate source data only.
No runnable dataset, no reference gold, no model inference. Text displayed inertly."""
import json,pathlib,hashlib,gzip,collections
ROOT=pathlib.Path(__file__).resolve().parent.parent
V8=ROOT.parent/'iyunbench-v8';R=V8/'reports'
def sha(b):return hashlib.sha256(b).hexdigest()
def canonical(v):return json.dumps(v,ensure_ascii=False,sort_keys=True,separators=(',',':')).encode()
def require(v,m):
    if not v:raise ValueError(m)
def load(p):return json.load(open(p))
def main():
    lav=load(R/'private-bavli-ledger.json');bysha={x['sha256']:x for x in lav['rows'] if x['status']=='staged_unapproved'}
    cat=load(R/'source-catalog.json');hold={x['title'] for x in cat['rows'] if x['status']=='held'}
    require(lav['sourceAuthorized']==0 and all(x['title'] not in hold and not x['authorizedForBenchmark'] for x in bysha.values()),'held or activated source')
    idx={}
    with gzip.open(R/'private-bavli-segment-index.jsonl.gz','rt') as f:
        for line in f:
            r=json.loads(line);idx[(r['title'],*r['rawArrayIndex'])]=r
            require(not r['eligibleForRun'],'unexpected activated index')
    packets=[];cache={}
    def source_bavli(s):
        source=bysha[s['sourceSHA256']];h=source['sha256']
        if h not in cache:
            b=(R/'private-bavli-packets'/source['privatePacket']).read_bytes();require(sha(b)==h,'bytes changed');d=json.loads(b)
            require(d['title']==source['title'] and d['versionTitle']=='Wikisource Talmud Bavli' and d['license']=='CC-BY-SA','source identity mismatch');cache[h]=d
        d=cache[h];a=s['coordinates'];i=a['zeroBasedDafArrayIndex'];segs=[]
        for j in range(a['zeroBasedLineStart'],a['zeroBasedLineEndExclusive']):
            r=idx[(d['title'],i,j)];t=d['text'][i][j]
            require(r['fileSha256']==h and r['segmentSha256']==sha(t.encode()) and t.strip(),'segment mismatch')
            segs.append({'ref':r['candidateRef'],'text':t,'sha256':r['segmentSha256'],'rawCoordinates':[i,j]})
        return {'title':d['title'],'edition':d['versionTitle'],'license':d['license'],'origin':d.get('versionSource'),'sha256':h,'segments':segs,'rightsApproved':False}
    def add_bavli(q):
        require(not q['eligibleForRun'] and not q['modelFacing'] and not q['source']['sourceAuthorized'],'candidate activated')
        s=source_bavli(q['source'])
        row={'id':q['id'],'genre':'Bavli','question':q['prompt'],'criteria':q['reviewerRubricPrompts'],'criticalPitfalls':q['criticalErrorExamples'],'sources':[s],'sourceFamily':s['title']+' '+q['source']['ref'].split(' ')[-1].split(':')[0],'candidateStatus':'private_unreviewed','modelFacing':False,'eligibleForRun':False}
        row['packetPin']=sha(canonical(row));packets.append(row)
    for q in load(R/'bavli-authoring-candidates.json')['items']:add_bavli(q)
    targeted=load(R/'private-source-packet-ledger.json')
    refs={}
    for e in targeted['rows']:
        if e['status']!='exact_edition_candidate':continue
        n=e['packet'];p=R/'private-source-packets'/n
        r=load(p);require(not r['eligibleForRun'] and not r['sourceAuthorized'] and not r['reviewerApproved'] and r['title'] not in hold,'source blocked')
        require(sha(canonical(r['text']))==r['textSha256']==e['textSha256'],'targeted payload mismatch');refs[(r['titleKey'],r['ref'])]=r
    # raw nested arrays retained, no invented segment references
    def flatten(x,coord=()):
        if isinstance(x,str):
            if x.strip():yield {'candidateSectionRef':None,'text':x,'sha256':sha(x.encode()),'rawCoordinates':list(coord)}
        elif isinstance(x,list):
            for i,v in enumerate(x):yield from flatten(v,coord+(i,))
        else:raise ValueError('bad nested source')
    for q in load(R/'authoring-candidates.json')['items']:
        require(not q['modelFacing'] and q['gold'] is None,'candidate activated')
        sources=[];missing=[]
        for h in q['sourceHints']:
            r=refs.get((h['titleKey'],h['ref']))
            if not r:missing.append(h['ref']);continue
            segs=[{**x,'candidateSectionRef':r['ref']} for x in flatten(r['text'])]
            sources.append({'title':r['title'],'edition':r['versionTitle'],'license':r['license'],'origin':r['source'],'sha256':r['textSha256'],'segments':segs,'rightsApproved':False,'note':'Section reference only; exact nested segment refs require review'})
        row={'id':q['id'],'genre':'mixed Torah','question':q['prompt'],'criteria':q['reviewerRubricPrompts'],'criticalPitfalls':q['criticalErrorExamples'],'sources':sources,'missingSourceRefs':missing,'sourceFamily':'|'.join(sorted(h['titleKey']+':'+h['ref'] for h in q['sourceHints'])),'candidateStatus':'private_unreviewed','modelFacing':False,'eligibleForRun':False}
        row['packetPin']=sha(canonical(row));packets.append(row)
    round2=load(ROOT/'reports'/'bavli-and-cross-source-round2.json')
    for q in round2['items']:
        require(not q['eligibleForRun'] and not q['modelFacing'] and q['gold'] is None and q['reviewerApproval'] is None,'V9 question activated')
        ss=[]
        for src in q['sources']:
            require(src['sourceAuthorized'] is False,'unexpected source activation')
            if src['kind']=='bavli_export':
                h=src['sourceSHA256'];m=bysha[h]
                if h not in cache:
                    b=(R/'private-bavli-packets'/m['privatePacket']).read_bytes();require(sha(b)==h,'bytes changed');cache[h]=json.loads(b)
                d=cache[h];segs=[]
                for z in src['verifiedIndexSegments']:
                    i,j=z['rawArrayIndex'];r=idx[(d['title'],i,j)];t=d['text'][i][j]
                    require(r['fileSha256']==h and r['candidateRef']==z['candidateRef'] and r['segmentSha256']==z['segmentSha256']==sha(t.encode()),'V9 segment mismatch')
                    segs.append({'ref':z['candidateRef'],'text':t,'sha256':z['segmentSha256'],'rawCoordinates':[i,j]})
                ss.append({'title':d['title'],'edition':d['versionTitle'],'license':d['license'],'origin':d.get('versionSource'),'sha256':h,'segments':segs,'rightsApproved':False})
            elif src['kind']=='targeted_api_packet':
                r=refs[(src['titleKey'],src['ref'])]
                require(r['textSha256']==src['textSHA256'] and r['responseSha256']==src['responseSHA256'] and r['versionTitle']==src['edition'] and r['license']==src['license'],'V9 targeted packet mismatch')
                ss.append({'title':r['title'],'edition':r['versionTitle'],'license':r['license'],'origin':r['source'],'sha256':r['textSha256'],'segments':[{**x,'candidateSectionRef':r['ref']} for x in flatten(r['text'])],'rightsApproved':False,'note':'Section reference only; exact nested segment refs require review'})
            else:raise ValueError('unsupported source kind')
        row={'id':q['id'],'genre':'V9 '+q['task'],'question':q['prompt'],'followups':q['followups'],'criteria':[x['criterion'] for x in q['draftReviewerAtoms']],'criticalPitfalls':q['criticalErrorExamples'],'sources':ss,'sourceFamily':q['connectedFamilyId'],'candidateStatus':'private_unreviewed','modelFacing':False,'eligibleForRun':False}
        row['packetPin']=sha(canonical(row));packets.append(row)
    require(len({r['id'] for r in packets})==len(packets),'duplicate candidate')
    bundled={'kind':'private human annotation packets only; source rights and expert approvals absent; no gold','sourceRightsApproved':False,'approvedGold':0,'items':packets}
    out=ROOT/'reports'/'private-review-packets.json'
    out.write_text(json.dumps(bundled,ensure_ascii=False,indent=2)+'\n')
    print('human review packets',len(packets),'bytes',out.stat().st_size,'sources present',sum(not x.get('missingSourceRefs') for x in packets))
if __name__=='__main__':main()
