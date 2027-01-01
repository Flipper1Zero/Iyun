"""Portable, independent private-review adapter for the existing pinned ranking algorithms.
Rebuilt DB bytes need not equal prior SQLite file, so verify every logical row against original pinned source packets and original manifests; no weakening of the old modules or model access.
"""
import collections,hashlib,importlib,importlib.util,json,pathlib,re,sqlite3,sys,unicodedata
from paired_diagnosis import require,sha,flatten
ALT_LEDGER_PIN='f68396161b2596a1682365379068ef08a99046e49822dad04f76da5d20b5ab71'
V9_MANIFEST_PIN='92d54d2b9ad627dcb10f96adf5d4ac1f142fdfc09f32ff35d84dc2f5de7b09e6'
def read(p):return json.loads(p.read_text())
def norm(src):return ''.join(c for c in unicodedata.normalize('NFKD',src).casefold() if not unicodedata.combining(c))
def verify_index(root,dbpath,original_manifest):
    root=pathlib.Path(root);original_manifest=pathlib.Path(original_manifest);require(sha(original_manifest.read_bytes())==V9_MANIFEST_PIN,'original manifest changed');m=read(original_manifest)
    require(m['approvedGold']==m['approvedSources']==0,'source approval unexpectedly activated')
    altpath=root/'iyunbench-v8/reports/private-bavli-ledger.json';require(sha(altpath.read_bytes())==ALT_LEDGER_PIN,'alternate source ledger changed');alt=read(altpath)['rows'];stage={r['sha256']:r for r in m['entries'] if r.get('status')=='staged_unapproved'}
    alts={r['sha256']:r for r in alt if r['status']=='staged_unapproved'};expected={**alts,**stage};exclude={r['sha256'] for r in stage.values() if r.get('originDiscrepancy')}
    db=sqlite3.connect(pathlib.Path(dbpath).resolve().as_uri()+'?mode=ro&immutable=1',uri=True);db.execute('pragma query_only=on')
    try:
        actual=db.execute('select hash,title,edition,language,license,origin,segments,activated from source_files order by hash').fetchall()
        require(set(r[0] for r in actual)==set(expected) and len(actual)==len(expected),'source set mismatch')
        digest=hashlib.sha256();rowcount=0
        for h,title,edition,lang,license,origin,count,active in actual:
            require(active==0,'activated source');entry=expected[h];require(entry['title']==title and entry['edition']==edition and entry['license']==license,'manifest mismatch')
            p=(root/'iyunbench-v9/private-full-corpus' if h in stage else root/'iyunbench-v8/reports/private-bavli-packets')/(h+'.json');raw=p.read_bytes();require(sha(raw)==h,'source bytes changed');source=json.loads(raw);require((source['title'],source['versionTitle'],source['language'],source['license'],source.get('versionSource'))==(title,edition,lang,license,origin),'source identity mismatch')
            rows={tuple(json.loads(c)):(ident,seg,n,ref,search,t) for ident,c,seg,n,ref,search,t in db.execute('select s.id,s.coord,s.seg_hash,s.codepoints,s.candidate_ref,terms.normalized,terms.title from segments s join terms on s.id=terms.rowid where s.file_hash=?',(h,))}
            items=list(flatten(source['text']));require(len(rows)==len(items)==count,'segment count mismatch')
            for c,raw_text in items:
                ident,seg,n,ref,search,t=rows[c];expected_ref=None
                if edition=='Wikisource Talmud Bavli' and source.get('sectionNames')==['Daf','Line'] and len(c)==2:
                    a,b=c;expected_ref=f'{title} {a//2+1}{"b" if a%2 else "a"}:{b+1}'
                require(sha(raw_text.encode())==seg and len(raw_text)==n and search==norm(raw_text) and t==norm(title) and ref==expected_ref,'index content mismatch')
                digest.update(json.dumps([h,c,seg,n,ref,sha(search.encode()),sha(t.encode())],ensure_ascii=False,separators=(',',':')).encode()+b'\n');rowcount+=1
        require(db.execute('select count(*) from segments').fetchone()[0]==rowcount and db.execute('select count(*) from terms').fetchone()[0]==rowcount,'extra index data')
        return db,exclude,{'scope':'all private unapproved source rows and normalized search copies checked','files':len(actual),'rows':rowcount,'excludedOriginFiles':len(exclude),'logicalPin':digest.hexdigest(),'manifestPin':V9_MANIFEST_PIN,'sourceApproved':0,'goldApproved':0}
    except BaseException:db.close();raise

def open_context(root,dbpath,original_manifest):
    root=pathlib.Path(root).resolve();sys.path.insert(0,str(root/'leviathan-context-retrieval'))
    ctx=importlib.import_module('context_retrieval') # this import checks the original exact code pins
    class VerifiedReviewSearch(ctx.M.ReviewSearch):
        def __init__(self):self.db,self.excluded,self.report=verify_index(root,dbpath,original_manifest)
    class PortableContext(ctx.ContextSearch):
        def __init__(self):
            self.search=VerifiedReviewSearch();self.opening=ctx.OpeningLane(self.search)
            self.titles=sorted({r[0] for r in self.search.db.execute('select title from source_files where activated=0')})
            self.title_alias=collections.defaultdict(set)
            for t in self.titles:self.title_alias[ctx.normalize(t)].add(t)
            raw=read(root/'iyun-zero-cost-preflight/private-hebrew-title-aliases.json')
            for r in raw['entries']:
                if not r['sourceApproved'] and r['sourceFileSHA256'] not in self.search.excluded and r['title'] in self.titles:self.title_alias[ctx.normalize(r['heTitle'])].add(r['title'])
            self.authors=collections.defaultdict(set)
            for t in self.titles:
                x=re.split(r' on | to ',t,maxsplit=1,flags=re.I)
                if len(x)>1 and len(x[0])>=4:self.authors[ctx.normalize(x[0])].add(t)
    return PortableContext(),ctx
if __name__=='__main__':
 import argparse
 p=argparse.ArgumentParser();p.add_argument('root');p.add_argument('index');p.add_argument('original_manifest');p.add_argument('output');a=p.parse_args();s,ctx=open_context(a.root,a.index,a.original_manifest)
 try:
  root=pathlib.Path(a.root);items=ctx.old.unique(ctx.old.load('packets')['items']+ctx.old.load('domain')['items']);previous={r['id']:r for r in read(root/'iyunbench-review-extension/paired-retrieval-diagnostic.json')['records']};pairs=read(root/'iyunbench-review-extension/all-paired-hebrew-drafts.json')['items'];out=[]
  for pair in pairs:
   i=pair['id'];expected=set()
   for seg in ctx.old.segments(items[i]):
    if seg['file'] in s.search.excluded:continue
    if s.search.db.execute('select 1 from segments where file_hash=? and seg_hash=? and coord=?',(seg['file'],seg['seg'],json.dumps(seg['coord']))).fetchone():expected.add(ctx.old.identity(seg['file'],seg['seg'],seg['coord']))
   if not expected:continue
   require(i in previous and len(expected)==previous[i]['targets'],'eligible set mismatch');res={'id':i,'targets':len(expected)}
   for lang,key in [('english','questionEnglish'),('hebrew','questionHebrewDraft')]:
    val=ctx.old.hits(s.rank(pair[key])['results'],expected);res[lang]=val;res[lang+'PriorRank']=previous[i][lang]['hitRank']
   out.append(res)
   if len(out)%20==0:print('measured',len(out),flush=True)
  report={'verification':s.search.report,'scope':'restored original ranking on visible candidate queries; not independent benchmark','measured':len(out),'modelFacing':False,'rankable':False,'metrics':{l:{'hit10':sum(r[l]['hitRank'] is not None for r in out),'priorHit10':sum(r[l+'PriorRank'] is not None for r in out),'exactRankMatches':sum(r[l]['hitRank']==r[l+'PriorRank'] for r in out)} for l in ('english','hebrew')},'records':out};pathlib.Path(a.output).write_text(json.dumps(report,indent=2)+'\n');print({k:v for k,v in report.items() if k!='records'})
 finally:s.close()
