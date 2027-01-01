"""IyunBench integrated zero-cost review and retrieval preflight.

All existing question and source data remain reviewer-only. There is no API client,
training, model-facing export or payment path. Source-coordinate checks are not
semantic, editorial, reference-number, or license approval.
"""
import argparse, collections, csv, hashlib, importlib.util, json, math, re, sys, time
from query_bridge import hints,rrf,GLOSSARY
from pathlib import Path
ROOT=Path(__file__).resolve().parent.parent
INPUTS={
 'packets':('iyunbench-v9/reports/private-review-packets.json','786346562e69be42596b81060b6da6e643fc792f595eea01d381cb75cdefc4f3'),
 'domain':('iyunbench-capability-upgrade/private-domain-bank.json','2b94f2bcb8e09eaa575f43c2b5549504316fe6261f859d656ca916206ffbfebc'),
 'development':('iyun-real-pilot/private-real-development-bank.json','ab52c640f18813941c9d5438134c346e68875485e5ff33802ebaa5f8a2cc3f0f'),
 'windows':('iyun-zero-cost-preflight/private-evidence-window-map.json','b271b70597134910b00c053b9edff7d572eec9022833798dc9423832a53c525e'),
 'readiness':('iyun-zero-cost-preflight/readiness-ledger.json','dba03a157e73b02d8ba3aefdc08513f7ab11e4ab21828af6e06f968fdcd01830'),
 'conditions':('iyun-zero-cost-preflight/fair-condition-design.json','78aef531081d6fa5a1b81dff169c545f051391359db87942567b78c9c3ba17ed'),
 'tags':('iyun-academy/benchmark-skill-coverage.json','5e402985078039dccb2d912b0721a19877c8918564452336bf27b19a7d87c66e'),
 'playbooks':('iyun-academy/skill-playbooks.json','7ffca6ad81cf897617fde1bfc42fe19d9dce04053d0af006edb617caf04e4349'),
 'search_code':('leviathan-research-tools/research_search.py','363ddeb1fa7ed29f7711444581118bf3f4d728e245c9f34d5d7451612ed639fa'),
 'hebrew_pairs':('iyunbench-v9-audit/hebrew-paired-drafts.json','f186161546275bba1f8c04557f9ce1c43b9c77100f3dda375ba3aa1ae6720070'),
 'targeted_ledger':('iyunbench-v8/reports/private-source-packet-ledger.json','4e2b6ba3424b76c1c7419679af1538b35b60d23f219216c71b80f8a45fd42d7c'),
 'targeted_catalog':('iyunbench-v8/reports/source-catalog.json','54091e3c0f87e5658af783140ba8d1fa0763e8fdc816eb6548c4191448877897'),
 'research_manifest':('leviathan-research-tools/artifact-manifest.json','fc127b704a1d8b29b8197078c2ee8069345c95765701d26f8960bdc1753ce4e3')}
def require(v,msg):
    if not v:raise ValueError(msg)
def sha(x):return hashlib.sha256(x).hexdigest()
def pin(x):return sha(json.dumps(x,ensure_ascii=False,sort_keys=True,separators=(',',':'),allow_nan=False).encode())
def checked(name):
    p,h=INPUTS[name];data=(ROOT/p).read_bytes();require(sha(data)==h,'pinned input changed: '+name);return data
def load(name):return json.loads(checked(name))
def module(name):
    checked(name);p=ROOT/INPUTS[name][0];spec=importlib.util.spec_from_file_location(name,p);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m
def unique(rows):
    ids=[x['id'] for x in rows];require(len(ids)==len(set(ids)),'duplicate question IDs');return {r['id']:r for r in rows}
def identity(file,segment,coord):return (file,segment,tuple(coord))
def segments(q):
    if 'sources' in q:
        return [dict(file=p['sha256'],seg=s['sha256'],coord=s['rawCoordinates'],title=p['title'],raw=s['text'],approved=p['rightsApproved'],edition=p['edition'],license=p['license'],origin=p['origin'],section=s.get('candidateSectionRef')) for p in q['sources'] for s in p['segments']]
    return [dict(file=s['fileSHA256'],seg=s['segmentSHA256'],coord=s['rawCoordinates'],title=s['title'],raw=s['text'],approved=s['sourceRightsApproved'],edition=s['edition'],license=s['licenseHint'],origin=s['sourceOrigin'],section=None) for s in q['sourceSegments']]
def units(t):return len(t.encode('utf-16-le'))//2
class PriorTargetedReview:
    """Verify already-staged V8 review packets only, separate from full-edition retrieval.
    Never fetch, index, activate or substitute them for a blocked full-library source.
    The hash of a targeted text array is not a full-edition file hash.
    """
    def __init__(self):
        self.holds={r['title'] for r in load('targeted_catalog')['rows'] if r['status']=='held'}
        ledger=load('targeted_ledger');require(ledger['authorizedForBenchmark']==0,'targeted ledger unexpectedly authorized')
        self.byhash=collections.defaultdict(list)
        for r in ledger['rows']:
            if r['status']=='exact_edition_candidate':self.byhash[r['textSha256']].append(r)
        self.cache={}
    def verify(self,s):
        if s['title'] in self.holds or not s['section']:return False
        for r in self.byhash.get(s['file'],[]):
            if r['ref']!=s['section']:continue
            name=r['packet'];require(re.fullmatch(r'[a-f0-9]{16}\.json',name),'bad targeted path')
            if name not in self.cache:
                x=json.loads((ROOT/'iyunbench-v8/reports/private-source-packets'/name).read_text())
                require(x['textSha256']==r['textSha256']==pin(x['text']) and x['responseSha256']==r['responseSha256'],'targeted packet digest mismatch')
                require(x['sourceAuthorized'] is False and x['reviewerApproved'] is False and x['eligibleForRun'] is False,'targeted packet approved unexpectedly')
                self.cache[name]=x
            x=self.cache[name]
            if (x['title'],x['versionTitle'],x['license'],x['source'],x['ref'])!=(s['title'],s['edition'],s['license'],s['origin'],s['section']):continue
            t=x['text']
            for c in s['coord']:
                require(type(c)is int and isinstance(t,list) and 0<=c<len(t),'bad targeted coordinate');t=t[c]
            require(type(t)is str and t==s['raw'] and sha(t.encode())==s['seg'],'targeted coordinate digest mismatch')
            return True
        return False
def windows_audit(segs,record):
    require(record['modelFacing'] is False and len(segs)==record['candidateSegmentCount'],'window scope mismatch')
    windows=record['windows'];require(len(windows)==record['windowCount'],'wrong window count')
    by=collections.defaultdict(list)
    for window in windows:
        require(0<len(window)<=6 and sum(c['charUnits'] for c in window)<=9000,'window limit exceeded')
        for c in window:
            i=c['segment'];require(type(i)is int and 0<=i<len(segs),'segment index')
            t=segs[i]['raw'];a,b=c['start'],c['end'];require(type(a)is int and type(b)is int and 0<=a<b<=len(t),'bad offsets')
            require(c['sourceSHA256']==segs[i]['seg'] and sha(t[a:b].encode())==c['chunkSHA256'] and units(t[a:b])==c['charUnits']<=1500,'chunk mismatch')
            by[i].append((a,b,c['sequence']))
    require(sum(map(len,by.values()))==record['chunks'],'chunk count mismatch')
    missing=[]
    for i,s in enumerate(segs):
        cursor=0
        for j,(a,b,seq) in enumerate(by[i]):
            require(a==cursor and j==seq,'gap, overlap or reordering');cursor=b
        if cursor!=len(s['raw']):missing.append(i)
    require(record['completeCandidateCoverage']==(not missing),'coverage mismatch')
    return missing
def allocate(record,missing,*,max_windows=12,max_units=54000):
    """All-or-block a candidate review plan; never silently truncate."""
    require(type(max_windows)is int and max_windows>0 and type(max_units)is int and max_units>0,'invalid budget')
    total=sum(c['charUnits'] for w in record['windows'] for c in w)
    blocked=bool(missing) or len(record['windows'])>max_windows or total>max_units
    return dict(status='blocked' if blocked else 'candidate-plan-complete',windowCount=len(record['windows']),charUnits=total,missingSegments=missing,scheduledWindows=[] if blocked else list(range(len(record['windows']))),modelFacing=False)
def hits(rows,expected):
    keys=[identity(r['fileSHA256'],r['segmentSHA256'],r['rawCoords']) for r in rows];require(len(keys)==len(set(keys)),'duplicate ranked location')
    found=set(keys)&expected
    pos=next((i+1 for i,k in enumerate(keys) if k in expected),None)
    return {'hitRank':pos,'recovered':len(found),'targetCount':len(expected),'coverage':len(found)/len(expected) if expected else None,'allTargets':bool(expected) and expected<=set(keys)}
STOP=set('a an the of in on to for is are was were be it its what which why how does do did can could this that these those here there with from and or but as by then not than into any each your you his her their explain distinguish identify compare map trace describe give keep state show according selected paragraph passage text source question answer first opening'.split())
HE_STOP=set('את של על אל עם מן כי מה איך מדוע כיצד למה הוא היא הם הן זה זו אלו אלה אשר גם כל לא רק יש אין האם בין לפי לגבי כאן שם אני לנו לנו לכך בכך וכן לאחר לפני מתוך אותו אותה אותם'.split())
def query_for(question,mod):
    # Fixed question-only query construction: no answers, criteria, or source passages.
    words=mod.tokens(question)
    terms=list(dict.fromkeys(w for w in words if w not in STOP and w not in HE_STOP and len(w)>1))[:18]
    while terms and len(' '.join(terms))>300:terms.pop()
    return ' '.join(terms)
def review_all(search,mod,do_retrieval=True):
    require(load('readiness')['verdict']=='NO-GO: do not spend','unexpected prior release gate')
    checked('research_manifest');checked('search_code')
    a,b,d,w,t,p,cond=[load(k) for k in ('packets','domain','development','windows','tags','playbooks','conditions')]
    variants=load('hebrew_pairs')['items'];hebrew={x['baseId']:x['he'] for x in variants if x['modelFacing'] is False and x['eligibleForRun'] is False}
    require(len(hebrew)==37,'Hebrew pair mismatch')
    for x in b['items']:hebrew[x['id']]=x['questionHebrewDraft']
    require(len(hebrew)==61,'Hebrew pair duplicate')
    require(not a['sourceRightsApproved'] and a['approvedGold']==0 and b['approvedSources']==0 and b['modelFacing'] is False and d['sourceRightsApproved']==0 and d['approvedGold']==0,'unexpected approval state')
    rows=unique(a['items']+b['items']);win=unique(w['rows']);tags=unique(t['itemTags']);require(set(rows)==set(win)==set(tags),'input alignment mismatch')
    development=unique(d['items']);require(not (set(development)&set(rows)),'development leak')
    require(all(x['developmentOnly'] and x['trainingAllowed'] is False and x['modelFacing'] is False for x in development.values()),'unsafe development state')
    require(set(x['skill'] for x in development.values())==set(p['procedures']),'skill development coverage mismatch')
    results=[];all_targets=set();source_families=collections.defaultdict(set);prior=PriorTargetedReview()
    for qid,q in rows.items():
        require(q['modelFacing'] is False and q['eligibleForRun'] is False,'real question enabled')
        ss=segments(q);targets=set();missing=[];excluded=[];prior_verified=[];unresolved=[];langs=set()
        for i,s in enumerate(ss):
            require(s['approved'] is False and sha(s['raw'].encode())==s['seg'],'source hash or approval mismatch')
            key=identity(s['file'],s['seg'],s['coord'])
            source_families[key].add(qid)
            source_families[('segment-content',s['seg'])].add(qid)
            if s['file'] in search.excluded:
                excluded.append(i);continue
            matches=search.db.execute('select s.coord,f.language from segments s join source_files f on f.hash=s.file_hash where s.file_hash=? and s.seg_hash=? and f.activated=0',(s['file'],s['seg'])).fetchall()
            exact=[lang for coord,lang in matches if tuple(json.loads(coord))==key[2]]
            if not exact:
                missing.append(i)
                if prior.verify(s):prior_verified.append(i)
                else:unresolved.append(i)
                continue
            require(len(exact)==1,'duplicate indexed coordinate')
            langs.update(exact);targets.add(key)
        all_targets.update(targets)
        gaps=windows_audit(ss,win[qid]);plan=allocate(win[qid],gaps,max_windows=12,max_units=54000)
        if unresolved or excluded or q.get('missingSourceRefs'):
            plan.update(status='blocked',scheduledWindows=[])
        skills=tags[qid]['provisionalSkillTags'];require(set(skills)<=set(p['procedures']),'unknown skill tags')
        # Question-only task hints are review obligations, not a generated answer.
        question=q.get('question',q.get('questionEnglish'))
        deictic=bool(re.search(r'\b(selected|this|here|the cited|the opening|the paragraph|the passage|the text|the source)\b',question,re.I))
        out={'id':qid,'domain':q.get('genre',q.get('domain')),'questionSHA256':sha(question.encode()),'packetPin':q['packetPin'],'sourceFamily':q['sourceFamily'],'candidateOccurrences':len(ss),'indexedUniqueCandidateTargets':len(targets),'absentIndexSegments':missing,'originExcludedSegments':excluded,'priorTargetedPacketVerifiedSegments':prior_verified,'unresolvedSourceSegments':unresolved,'missingRequestedSourceCount':len(q.get('missingSourceRefs',[])),'candidateLanguages':sorted(langs),'windowPlan':plan,'needsPromptSelfContainmentReview':deictic,'provisionalSkillTags':skills,'skillRecipePin':pin({k:p['procedures'][k] for k in skills}),'linkedDevelopmentIDs':[x['id'] for x in development.values() if x['skill'] in skills], 'sourceRightsApproved':False,'expertGoldApproved':False,'blindHoldoutApproved':False,'modelFacing':False}
        if do_retrieval:
            terms=query_for(question,mod)
            if terms and targets:
                # Same query and same corpus; neither sees target title or reference.
                base=search.search(terms,mode='any',k=10)['candidateResults']
                research=search.research(terms,k=10)['candidateResults']
                hehint=hints(question)
                bilingual=rrf([base,search.search(hehint,mode='any',language='he',k=10)['candidateResults']]) if hehint else base
                out['retrieval']={'queryHash':sha(terms.encode()),'lexicalOR':hits(base,targets),'stagedResearch':hits(research,targets),'bilingualLexicalHints':hits(bilingual,targets),'hasHebrewHints':bool(hehint)}
            else:out['retrieval']={'notMeasured':'no bounded query or eligible candidate target'}
            if qid in hebrew and targets:
                heterms=query_for(hebrew[qid],mod)
                if heterms:
                    out['pairedHebrewRetrieval']={'queryHash':sha(heterms.encode()),'lexicalOR':hits(search.search(heterms,mode='any',k=10)['candidateResults'],targets),'stagedResearch':hits(search.research(heterms,k=10)['candidateResults'],targets)}
        results.append(out)
    # Overlapping exact underlying source locations must never become independent tasks.
    parent={k:k for k in rows}
    def find(x):
        while parent[x]!=x:parent[x]=parent[parent[x]];x=parent[x]
        return x
    def merge(x,y):
        x,y=find(x),find(y)
        if x!=y:parent[max(x,y)]=min(x,y)
    for group in source_families.values():
        z=sorted(group)
        for x in z[1:]:merge(z[0],x)
    families=collections.defaultdict(list)
    for q in results:families[q['sourceFamily']].append(q['id'])
    for group in families.values():
        for x in group[1:]:merge(group[0],x)
    clusters=collections.defaultdict(list)
    for q in results:clusters[find(q['id'])].append(q['id'])
    measured=[r for r in results if 'lexicalOR' in r.get('retrieval',{})]
    summary={}
    for cell in ('lexicalOR','stagedResearch','bilingualLexicalHints'):
        vals=[x['retrieval'][cell] for x in measured]
        summary[cell]={'n':len(vals),'hitAt10':sum(v['hitRank'] is not None for v in vals),'hitAt1':sum(v['hitRank']==1 for v in vals),'meanCandidateCoverageAt10':round(sum(v['coverage'] for v in vals)/len(vals),5) if vals else None,'allCandidateTargetsAt10':sum(v['allTargets'] for v in vals)}
    paired=[r for r in measured if 'pairedHebrewRetrieval' in r]
    paired_summary={'eligiblePairs':len(paired),'totalDependentVariants':len(hebrew)}
    for lang,key in (('english','retrieval'),('hebrew','pairedHebrewRetrieval')):
        paired_summary[lang]={c:{'hitAt10':sum(r[key][c]['hitRank'] is not None for r in paired),'hitAt1':sum(r[key][c]['hitRank']==1 for r in paired)} for c in ('lexicalOR','stagedResearch')}
    return {'scope':'private unreviewed candidate retrieval/readiness diagnostics; no model scores, training, rights or editorial approval','pins':{k:v[1] for k,v in INPUTS.items()},'questionCount':len(results),'uniqueIndexedLocations':len(all_targets),'allCoordinatesIndexed':sum(not(x['absentIndexSegments'] or x['originExcludedSegments']) for x in results),'allExistingCandidateCoordinatesVerifiedEitherScope':sum(not(x['unresolvedSourceSegments'] or x['originExcludedSegments']) for x in results),'fullRequestedCandidateScopeVerified':sum(not(x['unresolvedSourceSegments'] or x['originExcludedSegments'] or x['missingRequestedSourceCount']) for x in results),'completeWindowPlans':sum(x['windowPlan']['status']=='candidate-plan-complete' for x in results),'questionsNeedingPromptReview':sum(x['needsPromptSelfContainmentReview'] for x in results),'provisionalExactOverlapClusters':list(clusters.values()),'developmentDraftSkillCoverage':len(p['procedures']),'plannedCells':list(cond['design']['cells']),'retrievalSummary':summary,'bilingualGlossaryTerms':len(GLOSSARY),'questionsWithHebrewQueryHints':sum(x['retrieval'].get('hasHebrewHints',False) for x in measured),'pairedLanguageDiagnostic':paired_summary,'rows':results,'actualModelCalls':0,'paidBudget':0,'rankable':False}
def export_review_queue(report,path):
    fields=['id','domain','sourceFamily','packetPin','candidateOccurrences','indexedUniqueCandidateTargets','windowCount','windowStatus','needsPromptSelfContainmentReview','skillTags','rightsReviewer','editionReviewer','languageReviewer','secondReviewer','adjudicator','approved','blindHoldout']
    with open(path,'w',newline='',encoding='utf-8') as f:
        writer=csv.DictWriter(f,fieldnames=fields);writer.writeheader()
        for r in report['rows']:
            row={k:r[k] for k in fields if k in r}
            row.update(windowCount=r['windowPlan']['windowCount'],windowStatus=r['windowPlan']['status'],skillTags=';'.join(r['provisionalSkillTags']),approved='NO',blindHoldout='NO')
            # Spreadsheet cells are escaped to prevent formula execution.
            writer.writerow({k:("'"+v if isinstance(v,str) and v[:1] in ('=','+','-','@','\t','\r') else v) for k,v in row.items()})
def main():
    ap=argparse.ArgumentParser();ap.add_argument('--mode',choices=['review','structure-only'],default='review');a=ap.parse_args()
    m=module('search_code');s=m.ReviewSearch()
    start=time.monotonic()
    try:report=review_all(s,m,a.mode=='review')
    finally:s.close()
    report['elapsedSeconds']=round(time.monotonic()-start,2)
    path=Path(__file__).resolve().parent
    (path/'integration-report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
    export_review_queue(report,path/'review-queue.csv')
    print(json.dumps({k:v for k,v in report.items() if k not in ('rows','pins','provisionalExactOverlapClusters')},indent=2))
if __name__=='__main__':main()
