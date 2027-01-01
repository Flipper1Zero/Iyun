"""Private retrieval coverage and normalization ablation. No provider, source activation, or ranking claim."""
import argparse,collections,hashlib,json,pathlib,re,sqlite3,sys,time,unicodedata

def sha(b): return hashlib.sha256(b).hexdigest()
def read(p): return json.loads(p.read_text())
def require(v,m):
    if not v: raise ValueError(m)
def quote(s): return '"'+s.replace('"','""')+'"'
def strip_marks(text):
    # Strip only Hebrew vowel/cantillation/related combining marks; preserve maqaf, geresh/gershayim and all other code points.
    return ''.join(c for c in text if not (('\u0591'<=c<='\u05bd') or c in '\u05bf\u05c1\u05c2\u05c4\u05c5\u05c7'))
def view(text,normalized=False):
    s=re.sub(r'<[^<>]{1,500}>',' ',text).casefold()
    return strip_marks(s) if normalized else s
def words(text,normalized=False):
    s=view(text,normalized); result=[]; cur=''
    for c in s:
        cat=unicodedata.category(c)
        if cat.startswith(('L','N')) or (cat.startswith('M') and cur): cur+=c
        elif cur: result.append(cur); cur=''
    if cur: result.append(cur)
    return list(dict.fromkeys(w for w in result if len(w)>1 and len(w)<=60))[:30]
def init_fts(db):
    for name in ('raw_view','normalized_view'):
        db.execute(f'''create virtual table {name} using fts5(body, tokenize="unicode61 remove_diacritics 0 categories 'L* N* Co Mn'")''')
def flatten(v,coord=()):
    if isinstance(v,str):
        if v.strip(): yield (coord,v)
    elif isinstance(v,list):
        for i,x in enumerate(v): yield from flatten(x,coord+(i,))
    else: raise ValueError('unsupported text tree')
def target_records(q):
    if 'sources' in q:
        return [(p['sha256'],s['sha256'],tuple(s['rawCoordinates'])) for p in q['sources'] for s in p['segments']]
    return [(s['fileSHA256'],s['segmentSHA256'],tuple(s['rawCoordinates'])) for s in q['sourceSegments']]
def hit(ranked,target):
    hits=[i for i,id in enumerate(ranked,1) if id in target]
    return {'rank':min(hits,default=None),'hit5':any(i<=5 for i in hits),'hit10':bool(hits),'matched':len(hits),'coverage10':len(hits)/len(target) if target else None}
def diagnose(root,output):
    root=pathlib.Path(root).resolve(); output=pathlib.Path(output).resolve(); output.mkdir(parents=True,exist_ok=True)
    v9=root/'iyunbench-v9';v8=root/'iyunbench-v8';manifest=read(v9/'reports/full-library-private-manifest.json');require(manifest['approvedSources']==manifest['approvedGold']==0,'unexpected approval state')
    idx=sqlite3.connect((v9/'reports/private-review-index.sqlite3').as_uri()+'?mode=ro&immutable=1',uri=True)
    require(idx.execute('select count(*) from source_files where activated!=0').fetchone()[0]==0,'activated source')
    m={r.get('sha256'):r for r in manifest['entries'] if r.get('sha256') and r.get('status')=='staged_unapproved'};excluded={r.get('sha256') for r in m.values() if r.get('originDiscrepancy')}
    alt={r['sha256']:r for r in read(v8/'reports/private-bavli-ledger.json')['rows'] if r['status']=='staged_unapproved'}
    work_db=output/'diagnostic-index.sqlite3';require(not work_db.exists(),'use a fresh diagnostic directory')
    db=sqlite3.connect(work_db);init_fts(db)
    files={};alltargets={};idmeta={};eligiblefiles=set();rows_verified=0
    for digest,title,edition,lang,count in idx.execute('select hash,title,edition,language,segments from source_files order by hash'):
        files[digest]=(title,edition,lang);source_dir=v9/'private-full-corpus' if digest in m else v8/'reports/private-bavli-packets'; require(digest in m or digest in alt,'source not in private ledger')
        raw=(source_dir/(digest+'.json')).read_bytes();require(sha(raw)==digest,'source digest mismatch');data=json.loads(raw);require((data['title'],data['versionTitle'],data['language'])==(title,edition,lang),'edition identity mismatch')
        exact={tuple(json.loads(c)):(rowid,h,ref) for rowid,c,h,ref in idx.execute('select id,coord,seg_hash,candidate_ref from segments where file_hash=?',(digest,))}
        segments=list(flatten(data['text']));require(len(segments)==count==len(exact),'segment count mismatch')
        raw_view=[];norm_view=[]
        for c,t in segments:
            rowid,h,ref=exact[c];require(sha(t.encode())==h,'segment content hash mismatch');key=(digest,h,c);alltargets[key]=(rowid,ref);rows_verified+=1
            if digest in excluded:continue
            idmeta[rowid]=key;raw_view.append((rowid,view(t)));norm_view.append((rowid,view(t,True)))
        if digest not in excluded:
            eligiblefiles.add(digest)
            with db:
                db.executemany('insert into raw_view(rowid,body) values (?,?)',raw_view);db.executemany('insert into normalized_view(rowid,body) values (?,?)',norm_view)
    for table in ('raw_view','normalized_view'):require(db.execute(f'select count(*) from {table}').fetchone()[0]==len(idmeta),'index entry mismatch')
    # Input packets and previous reports are development-visible; no independent performance claims.
    pp=v9/'reports/private-review-packets.json';dp=root/'iyunbench-capability-upgrade/private-domain-bank.json';pairfile=root/'iyunbench-review-extension/all-paired-hebrew-drafts.json';prevfile=root/'iyunbench-review-extension/paired-retrieval-diagnostic.json';basefile=root/'iyunbench-integrated/integration-report.json'
    items=read(pp)['items']+read(dp)['items'];pairs={p['id']:p for p in read(pairfile)['items']};prior={r['id']:r for r in read(prevfile)['records']};baseline={r['id']:r for r in read(basefile)['rows']}
    require(len(items)==len(pairs)==139 and len({x['id'] for x in items})==139,'question scope changed')
    def rank(question,normalized):
        toks=words(question,normalized)
        if not toks:return []
        table='normalized_view' if normalized else 'raw_view';sql=f'select rowid from {table} where {table} match ? order by bm25({table}),rowid limit 10'
        return [row[0] for row in db.execute(sql,(' OR '.join(quote(t) for t in toks),))]
    results=[]
    for item in items:
        i=item['id']; pair=pairs[i]; targets=set(target_records(item));present={key for key in targets if key in alltargets and key[0] in eligiblefiles};excluded_n=sum(k[0] in excluded for k in targets);missing_file=sum(k[0] not in files for k in targets);wrong_coords=len(targets)-len(present)-excluded_n-missing_file
        # exact coordinate lookup routes directly by immutable file+segment digest+raw coordinate, not by fuzzy reference.
        exact_rows={alltargets[k][0] for k in present};routable=0;canon_refs=0
        for k in present:
            rowid,ref=alltargets[k]; result=idx.execute('select id,candidate_ref from segments where file_hash=? and coord=? and seg_hash=?',(k[0],json.dumps(k[2]),k[1])).fetchall();routable+=len(result)==1 and result[0][0]==rowid;canon_refs+=bool(ref)
        r={'id':i,'targetCount':len(targets),'eligibleCandidateTargets':len(present),'excludedOriginTargets':excluded_n,'absentFileTargets':missing_file,'missingExactCoordinateOrHash':wrong_coords,'exactCoordinateRouted':routable,'canonicalCandidateRefs':canon_refs,'matchesPreviousEligibleCount':len(present)==baseline[i]['indexedUniqueCandidateTargets']}
        if present:
            for lang,field in [('english','questionEnglish'),('hebrew','questionHebrewDraft')]:
                r[lang]={k:hit(rank(pair[field],n),exact_rows) for k,n in [('raw',False),('normalized',True)]}
            if i in prior and prior[i]['targets']==len(present):r['previousTopicRank']={l:prior[i][l]['hitRank'] for l in ('english','hebrew')}
        results.append(r)
    eligible=[r for r in results if r['eligibleCandidateTargets']]
    def measures(lang,mode):
        group=[r[lang][mode] for r in eligible];n=len(group)
        return {'n':n,'hit5':sum(x['hit5'] for x in group),'hit10':sum(x['hit10'] for x in group),'meanCoverage10':round(sum(x['coverage10'] for x in group)/n,6)}
    prevrows=[r for r in eligible if 'previousTopicRank' in r];groups=collections.Counter(('both-hit' if r['previousTopicRank']['english'] and r['previousTopicRank']['hebrew'] else 'english-only' if r['previousTopicRank']['english'] else 'hebrew-only' if r['previousTopicRank']['hebrew'] else 'both-miss') for r in prevrows)
    report={'scope':'private candidate-location diagnostic across development-visible paired prompts; no model or gold; no permission implied','questionCount':len(results),'eligibleQuestions':len(eligible),'ineligibleQuestions':len(results)-len(eligible),'completeTargetCoverageQuestions':sum(r['targetCount']>0 and r['targetCount']==r['eligibleCandidateTargets'] for r in results),'partialTargetCoverageQuestions':sum(0<r['eligibleCandidateTargets']<r['targetCount'] for r in results),'rowsVerified':rows_verified,'eligibleSourceFiles':len(eligiblefiles),'excludedOriginFiles':len(excluded),'indexedRows':len(idmeta),'allCountsMatchPrior':all(r['matchesPreviousEligibleCount'] for r in results),'exactCoordinateRouted':sum(r['exactCoordinateRouted'] for r in results),'eligibleTargets':sum(r['eligibleCandidateTargets'] for r in results),'canonicalCandidateRefs':sum(r['canonicalCandidateRefs'] for r in results),'priorMatchedTopicGroups':dict(groups),'ablation':{l:{m:measures(l,m) for m in ('raw','normalized')} for l in ('english','hebrew')},'pins':{p.name:sha(p.read_bytes()) for p in [pp,dp,pairfile,prevfile,basefile,v9/'reports/full-library-private-manifest.json']},'records':results,'modelFacing':False,'rankable':False,'approvedSources':0,'approvedGold':0}
    (output/'paired-diagnosis.json').write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n');db.close();idx.close();print(json.dumps({k:v for k,v in report.items() if k not in ['records','pins']},indent=2))
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('root');p.add_argument('output');a=p.parse_args();diagnose(a.root,a.output)
