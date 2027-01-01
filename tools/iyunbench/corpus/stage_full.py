"""Resumable private candidate staging from official Sefaria export.
No packages, no API keys, no real model use. Only exact non-held OPEN candidates.
Local manifest validation only. Broad network acquisition is disabled.
Copies byte-identical already-staged files from V8; every file remains ineligible.
"""
import argparse, collections, concurrent.futures, contextlib, fcntl, gzip, hashlib, json, os, pathlib, sqlite3, threading, time, urllib.parse, urllib.request, urllib.error
ROOT=pathlib.Path(__file__).resolve().parent.parent
V8=ROOT.parent/'iyunbench-v8'
REPORTS=ROOT/'reports'
PACKETS=ROOT/'private-full-corpus'
OPEN={'public domain','pd','cc0','cc-by','cc-by-sa'}
def sha(b):return hashlib.sha256(b).hexdigest()
def canonical(v):return json.dumps(v,ensure_ascii=False,sort_keys=True,separators=(',',':')).encode()
def lic(s):return {x.strip().casefold() for x in s.split(';')} if isinstance(s,str) and s.strip() else set()
def require(v,m):
    if not v:raise ValueError(m)
def origin(u):
    if not isinstance(u,str):return None
    p=urllib.parse.urlsplit(u.strip())
    return (p.netloc.lower(),urllib.parse.unquote(p.path).rstrip('/'))
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,req,fp,code,msg,headers,newurl):raise urllib.error.HTTPError(req.full_url,code,'redirect refused',headers,fp)
def validate_plan():
    plan=json.loads((V8/'reports/bulk-export-plan.json').read_text())
    cat=json.loads((V8/'reports/source-catalog.json').read_text());catmap={(c['titleKey'],c['side']):c for c in cat['rows']}
    raw=gzip.decompress((V8/'reports/sefaria-export-index.json.gz').read_bytes())
    require(sha(raw)==plan['indexHash'],'export index hash mismatch')
    index=json.loads(raw)['books'];require(len(index)==plan['indexRows'],'export index count mismatch')
    ix={(r['title'],r['language'].lower(),r['versionTitle'],r['json_url']) for r in index if all(k in r for k in ['title','language','versionTitle','json_url'])}
    require(cat['holdPairsPreserved']==11248 and cat['authorizedSourceCount']==0 and plan['sourceAuthorized']==0,'unexpected hold/approval state')
    rows={}
    for m in plan['matches']:
        k=(m['titleKey'],m['side']);c=catmap[k]
        require(k not in rows and c['status']=='open_hint_unverified' and not m['authorizedForBenchmark'] and not c['authorizedForBenchmark'],'duplicate or blocked metadata')
        require((m['title'],m['edition'],m['licenseHint'])==(c['title'],c['editionClaim'],c['licenseClaim']) and lic(m['licenseHint']) and lic(m['licenseHint'])<=OPEN,'license/edition mismatch')
        require((m['title'],m['side'],m['edition'],m['jsonCandidateUrl']) in ix,'exact object absent')
        u=urllib.parse.urlsplit(m['jsonCandidateUrl']);require(u.scheme=='https' and u.netloc=='storage.googleapis.com' and u.path.startswith('/sefaria-export/json/') and not u.path.endswith('/merged.json') and not u.query and not u.fragment,'unsupported export URL')
        rows[k]={**m,'catalogSource':c['sourceClaim'],'genre':c['genre']}
    require(len(rows)==plan['matchedCandidates']==cat['statusCounts']['open_hint_unverified'],'incomplete plan')
    return rows,plan['indexHash'],sha(canonical(cat)),sha(canonical(plan))
def verify_payload(b,m):
    d=json.loads(b)
    require(type(d) is dict,'invalid_top_level_json')
    require(d.get('title')==m['title'] and d.get('versionTitle')==m['edition'] and d.get('language')==('he' if m['side']=='hebrew' else 'en'),'identity_mismatch')
    require(lic(d.get('license'))==lic(m['licenseHint']) and lic(d.get('license'))<=OPEN,'license_mismatch')
    require(isinstance(d.get('text'),(str,list)) and bool(d.get('text')),'empty_payload')
    # source data is inert JSON; do not render markup or execute anything
    def leaves(v):
        if isinstance(v,str):return int(bool(v.strip()))
        if isinstance(v,list):return sum(leaves(x) for x in v)
        raise ValueError('invalid_text_shape')
    count=leaves(d['text']);require(count>0,'empty_text')
    return {'sha256':sha(b),'bytes':len(b),'segments':count,'sourceOrigin':d.get('versionSource'),'license':d['license'],'originDiscrepancy':origin(m['catalogSource'])!=origin(d.get('versionSource')),'authorizedForBenchmark':False}
def db_init(db,rows,pin):
    db.executescript('''CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY,value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS candidates(id TEXT PRIMARY KEY, item TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', result TEXT);
    CREATE INDEX IF NOT EXISTS candidates_status ON candidates(status);''')
    stored=db.execute("SELECT value FROM meta WHERE key='planPin'").fetchone()
    if stored: require(stored[0]==pin,'ledger plan changed; use separate new ledger')
    else: db.execute("INSERT INTO meta VALUES ('planPin',?)",(pin,))
    for k,v in rows.items():db.execute("INSERT OR IGNORE INTO candidates(id,item) VALUES(?,?)",(json.dumps(k),canonical(v).decode()))
    stored_rows={tuple(json.loads(i)):v for i,v in db.execute('SELECT id,item FROM candidates')}
    require(set(stored_rows)==set(rows) and all(stored_rows[k]==canonical(v).decode() for k,v in rows.items()),'ledger row modified or mismatch')
    db.commit()
def result_store(db,id,status,result):
    db.execute('UPDATE candidates SET status=?,result=? WHERE id=?',(status,canonical(result).decode(),id));db.commit()
def verify_storage(db,rows,cap):
    references={}
    for ident,res in db.execute("SELECT id,result FROM candidates WHERE status='staged_unapproved'"):
        r=json.loads(res);m=rows[tuple(json.loads(ident))];name=r.get('packet')
        require(name==r['sha256']+'.json' and len(r['sha256'])==64 and not '/' in name,'unsafe stored packet')
        file=PACKETS/name;require(file.is_file() and not file.is_symlink(),'missing staged packet')
        b=file.read_bytes();verified=verify_payload(b,m)
        require(all(r.get(k)==v for k,v in verified.items()) and set(r)<=set(verified)|{'packet','reusedV8'},'staged bytes or metadata mismatch')
        references[name]=len(b)
    actual={p.name:p.stat().st_size for p in PACKETS.iterdir() if p.is_file()}
    require(actual==references,'orphan/partial/missing file requires operator reconciliation, no more fetches')
    require(sum(actual.values())<=cap,'prior retained data exceed cap')
    return sum(actual.values())
def existing_seed(db,rows,cap,max_files):
    seed=json.load(open(V8/'reports/private-bulk-ledger.json'))['rows']
    count=0
    retained=verify_storage(db,rows,cap)
    for x in seed:
        if count>=max_files:break
        if x['status']!='staged_unapproved':continue
        matches=[(k,v) for k,v in rows.items() if v['title']==x['title'] and v['side']==x['side'] and v['edition']==x['edition']]
        require(len(matches)==1,'seed mismatch')
        k,m=matches[0];ident=json.dumps(k)
        if db.execute('SELECT status FROM candidates WHERE id=?',(ident,)).fetchone()[0]!='pending':continue
        b=(V8/'reports/private-bulk-packets'/x['privatePacket']).read_bytes()
        r=verify_payload(b,m);require(r['sha256']==x['sha256'],'seed digest mismatch')
        if retained+len(b)>cap:continue
        path=PACKETS/(r['sha256']+'.json');path.write_bytes(b);r['packet']=path.name;r['reusedV8']=True
        result_store(db,ident,'staged_unapproved',r);retained+=len(b);count+=1
    return count
def summary(db,rows,pin,stop=None,write=False):
    counts=dict(db.execute('SELECT status,count(*) FROM candidates GROUP BY status'))
    latched=db.execute("SELECT value FROM meta WHERE key='stopReason'").fetchone()
    if latched:stop=latched[0]
    elif counts.get('stop_permission'):stop='permission_or_rate_limit'
    completed=counts.get('staged_unapproved',0)
    data=[(json.loads(i),json.loads(r)) for i,r in db.execute("SELECT id,result FROM candidates WHERE status='staged_unapproved'")]
    genres=collections.defaultdict(collections.Counter)
    for k,v in db.execute('SELECT id,status FROM candidates'):genres[rows[tuple(json.loads(k))]['genre']][v]+=1
    s={'kind':'private candidate exact edition staging, not approved corpus','planPin':pin,'planned':len(rows),'statusCounts':counts,'staged_count':completed,'retainedBytes':sum(r['bytes'] for _,r in data),'leafSegments':sum(r['segments'] for _,r in data),'sourceOriginDiscrepancies':sum(r['originDiscrepancy'] for _,r in data),'byGenre':{k:dict(v) for k,v in genres.items()},'stopReason':stop,'approvedSources':0,'approvedGold':0}
    if write:
        tmp=REPORTS/'full-library-staging-summary.tmp';tmp.write_text(json.dumps(s,ensure_ascii=False,indent=2)+'\n');os.replace(tmp,REPORTS/'full-library-staging-summary.json')
    return s
def fetch(m,remaining):
    raise ValueError("network staging is disabled; supply an individually verified exact edition through core/source_intake.py")
def main():
    p=argparse.ArgumentParser();p.add_argument('--stage',action='store_true');p.add_argument('--status',action='store_true');p.add_argument('--max-files',type=int,default=2301);p.add_argument('--max-retained-mb',type=int,default=600);a=p.parse_args()
    if a.stage:raise SystemExit("network staging disabled; use the individual exact-edition intake")
    require(1<=a.max_files<=2301 and 1<=a.max_retained_mb<=1000,'invalid bounds')
    rows,ih,ch,ph=validate_plan();pin=sha(canonical([ih,ch,ph]))
    path=REPORTS/'full-library-staging.sqlite3'
    if not a.stage:
        if a.status and path.exists():
            db=sqlite3.connect('file:'+str(path)+'?mode=ro',uri=True)
            db.execute('BEGIN');print(json.dumps(summary(db,rows,pin),indent=2));db.rollback();db.close()
        else:print(json.dumps({'planOnly':True,'matchedOpenMetadata':len(rows),'pin':pin,'approvedSources':0}))
        return
    PACKETS.mkdir(mode=0o700,exist_ok=True);REPORTS.mkdir(exist_ok=True)
    with open(REPORTS/'stage-full.lock','a') as lock:
        try:fcntl.flock(lock.fileno(),fcntl.LOCK_EX|fcntl.LOCK_NB)
        except BlockingIOError:raise SystemExit('another stage process is active')
        db=sqlite3.connect(path);db_init(db,rows,pin)
        cap=a.max_retained_mb*1_000_000
        prior=summary(db,rows,pin);require(not prior.get('stopReason'),'previous run stopped; no automatic resume without explicit operator investigation')
        # V1 process also wrote a persistent stop receipt, even before the DB latch existed.
        sp=REPORTS/'full-library-staging-summary.json'
        if sp.exists():require(not json.loads(sp.read_text()).get('stopReason'),'prior stop receipt: no automatic resume')
        seeded=existing_seed(db,rows,cap,a.max_files)
        # Resume from pending only; previous network/permission stop not automatically retried.
        pending=list(db.execute("SELECT id,item FROM candidates WHERE status='pending' ORDER BY id"))[:max(0,a.max_files-seeded)]
        cap=a.max_retained_mb*1_000_000
        total=summary(db,rows,pin)['retainedBytes'];attempts=0;stop=None;failures=0;next_start=time.monotonic()
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            futures={};queue=iter(pending)
            while True:
                while len(futures)<2 and stop is None:
                    try:id,item=next(queue)
                    except StopIteration:break
                    if total>=cap:stop='retained_byte_cap';break
                    delta=next_start-time.monotonic()
                    if delta>0:time.sleep(delta)
                    next_start=time.monotonic()+0.5
                    f=pool.submit(fetch,rows[tuple(json.loads(id))],cap-total)
                    futures[f]=(id,item)
                if not futures:break
                done,_=concurrent.futures.wait(futures,return_when=concurrent.futures.FIRST_COMPLETED)
                for f in done:
                    id,item=futures.pop(f);status,r,b=f.result();attempts+=1
                    if status=='staged_unapproved':
                        if total+len(b)>cap:status='deferred_budget';r={'reason':'retained byte cap'};stop='retained_byte_cap'
                        else:
                            path=PACKETS/(r['sha256']+'.json')
                            if path.exists():require(sha(path.read_bytes())==r['sha256'],'existing packet corruption')
                            else:
                                temp=path.with_suffix('.tmp');temp.write_bytes(b);os.replace(temp,path)
                            r['packet']=path.name;total+=len(b)
                    result_store(db,id,status,r)
                    if status=='stop_permission':stop='permission_or_rate_limit'
                    failures=failures+1 if status=='network_unavailable' else 0
                    if failures>=3:stop='three_network_failures'
                    if stop:db.execute("INSERT OR REPLACE INTO meta VALUES('stopReason',?)",(stop,));db.commit()
                    if attempts%25==0:
                        s=summary(db,rows,pin,stop,True);print(f"processed {attempts}; staged {s['staged_count']}; retained {s['retainedBytes']}",flush=True)
        s=summary(db,rows,pin,stop,True);print(json.dumps(s,indent=2),flush=True);db.close()
if __name__=='__main__':main()
