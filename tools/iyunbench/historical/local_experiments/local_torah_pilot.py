"""Owner-approved private local PD development diagnostic, no gold/no train/no transfer.
Two publisher-confirmed exact editions only. Historical original manifests remain immutable.
"""
import hashlib,json,re,unicodedata,math,collections,sys,time,pathlib
import numpy as np
import native_e5 as e5
from hebrew_e5_preflight import ConservativeHebrewTokenizer,strip_hebrew_marks
ROOT=pathlib.Path(__file__).resolve().parents[1]; REST=ROOT/'restored'; OUT=ROOT/'pilot'
def _private_file(name, digest, default):
    import hashlib, json, os
    from pathlib import Path
    base=os.environ.get("IYUN_PRIVATE_DATA")
    if not base:return default
    p=Path(base)/name
    if not p.is_file() or p.is_symlink():return default
    raw=p.read_bytes()
    if hashlib.sha256(raw).hexdigest()!=digest:raise ValueError("private experiment manifest changed")
    return json.loads(raw)
SCOPES=_private_file("private-case-scopes.json", "72cecfda350be7c50d2d096a49ed35a53a3accaae1a1d52fcd1f606331e0c670", {})
HOLD={'TOR-014':'publisher digitization-list evidence but exact web version unavailable','TOR-007':'publisher digitization-list evidence but exact web version unavailable','AUTH-025':'exact Rashi and Tosafot edition evidence incomplete'}
def sha(x):return hashlib.sha256(x if isinstance(x,bytes) else x.encode()).hexdigest()
def require(x,msg):
 if not x:raise ValueError(msg)
def permitted(case,manifest):
 h,title,edition,origin,url,anchors=SCOPES[case]
 rows=[r for r in manifest['entries'] if r.get('sha256')==h];require(len(rows)==1,'nonunique source pin');r=rows[0]
 require(r['title']==title and r['edition']==edition and r['sourceOrigin']==origin and r['license']=='Public Domain' and r['status']=='staged_unapproved' and r['side']=='hebrew' and not r['originDiscrepancy'] and not r['authorizedForBenchmark'],'original scope mismatch')
 p=REST/'iyunbench-v9/private-full-corpus'/r['packet'];raw=p.read_bytes();require(len(raw)==r['bytes'] and sha(raw)==h,'source digest mismatch');j=json.loads(raw)
 require(j['title']==title and j['versionTitle']==edition and j['versionSource']==origin and j['language']=='he' and j['license']=='Public Domain','embedded edition metadata mismatch')
 return j,{'case':case,'sourceSHA256':h,'title':title,'edition':edition,'sourceOrigin':origin,'publisherVersionEvidence':url,'exportLicense':'https://github.com/Sefaria/Sefaria-Export/blob/master/LICENSE.md','declaredLicense':'Public Domain','privateLocalInferenceOnly':True,'training':False,'remoteTransfer':False,'publication':False,'goldApproved':False,'rankable':False}
def search_view(s):
 # Record this as a separate derived search copy; never modify original citation text.
 s=strip_hebrew_marks(s);s=s.translate(str.maketrans({'’':"'",'‘':"'",'“':'"','”':'"','–':'-','—':'-','…':'...','\u00a0':' '}))
 return ' '.join(s.split())
def windows(s):
 # exact contiguous character slices, capped for local tokenizer; overlapping by 80 chars.
 if not s.strip():return
 start=0
 while start<len(s):
  end=min(start+420,len(s))
  if end<len(s):
   e=s.rfind(' ',start+320,end)
   if e>start:end=e
  yield start,end,s[start:end]
  if end==len(s):break
  a=s.find(' ',max(start+1,end-80),end)
  start=a+1 if a>=0 else end-80

def prepare():
 require(bool(SCOPES),"private exact case scopes missing; this checkpoint is not a public evaluation")
 m=json.loads((REST/'iyunbench-v9/reports/full-library-private-manifest.json').read_text());q=json.loads((REST/'iyunbench-review-extension/all-paired-hebrew-drafts.json').read_text())['items'];q={x['id']:x for x in q}
 scopes=[]; docs=[];queries=[];oracle={}
 for case in SCOPES:
  j,scope=permitted(case,m);scopes.append(scope);anchors=SCOPES[case][-1];rows=j['text'];
  # Predeclared deterministic sample: first 3 paragraphs of first four sections, plus first paragraph at 1/3 and 2/3 of section list.
  coords=set((i,k) for i in range(min(4,len(rows))) for k in range(min(3,len(rows[i]))))|{(i,0) for i in [len(rows)//3,(2*len(rows))//3] if rows[i]}
  for i,k in sorted(coords):
   s=rows[i][k];require(type(s)is str,'unexpected leaf type')
   for a,b,t in windows(s):
    key=f'{case}:{i}:{k}:{a}:{b}'
    docs.append({'id':key,'case':case,'coords':[i,k],'span':[a,b],'sourceSHA256':scope['sourceSHA256'],'segmentSHA256':sha(s),'quoteSHA256':sha(t),'raw':t,'view':search_view(t),'expectedAnchorIndexes':[n for n,(ii,kk,l,r) in enumerate(anchors) if (i,k)==(ii,kk) and a<=l and r<=b]})
  for n,(i,k,a,b) in enumerate(anchors):require(any(d['case']==case and n in d['expectedAnchorIndexes'] for d in docs),'anchor not covered')
  for lane,key in [('en','questionEnglish'),('he','questionHebrewDraft')]:queries.append({'case':case,'lane':lane,'raw':q[case][key],'view':search_view(q[case][key])})
  # Oracle is original full first three paragraphs, not draft answers, same pinned source.
  oracle[case]=[{'coords':[i,k],'text':rows[i][k],'sha':sha(rows[i][k])} for i,k in [(0,0),(0,1),(0,2)]]
 return scopes,docs,queries,oracle

def terms(s):return re.findall(r'[A-Za-z0-9\u05d0-\u05ea]+',s.lower())
def title_hint(query, scopes):
 # Unique literal work/author alias signal only; re-rank without changing source ownership or citations.
 aliases={'Epistle of Rav Sherira Gaon':('Epistle of Rav Sherira Gaon','Rav Sherira Gaon','Rav Sherira','אגרת רב שרירא גאון','רב שרירא גאון','רב שרירא'),'Havot Yair':('Havot Yair','חוות יאיר')}
 q=' '.join(terms(query));hits=[]
 for scope in scopes:
  for alias in aliases.get(scope['title'],()):
   a=' '.join(terms(alias));
   if ' '+a+' ' in ' '+q+' ':hits.append(scope['case']);break
 return hits[0] if len(hits)==1 else None

def bm25(query,docs):
 t=[collections.Counter(terms(x['view'])) for x in docs];termsq=set(terms(query));avg=sum(map(lambda c:sum(c.values()),t))/len(t);n=len(t)
 scores=[]
 for i,c in enumerate(t):
  score=sum(math.log(1+(n-sum(w in x for x in t)+.5)/(sum(w in x for x in t)+.5))*c[w]*2.2/(c[w]+1.2*(.25+.75*sum(c.values())/avg)) for w in termsq if c[w]);scores.append((score,docs[i]['id']))
 return sorted((x for x in scores if x[0]>0),key=lambda x:(-x[0],x[1]))
def main():
 scopes,docs,queries,_=prepare();start=time.monotonic(); art=ROOT/'e5-weights'; proof=e5.verify_files(art);tok=ConservativeHebrewTokenizer(art);weights=e5.Weights(art/'model.safetensors');enc=e5.Encoder(weights)
 rows=[];vecs={};fails=[]
 try:
  for d in docs:
   inp='passage: '+d['view']
   try:ids=tok.encode(inp);vecs[d['id']]=enc.run(ids);d['tokenCount']=len(ids)
   except ValueError as err:fails.append({'id':d['id'],'reason':str(err)});d['tokenCount']=None
  for q in queries:
   rec={'case':q['case'],'language':q['lane'],'querySHA256':sha(q['raw']),'searchViewSHA256':sha(q['view'])}
   def result(ranking):
    wanted={d['id'] for d in docs if d['case']==q['case'] and d['expectedAnchorIndexes']};ranks=[i for i,(_,k) in enumerate(ranking,1) if k in wanted];anchors=set(n for _,k in ranking[:5] for d in docs if d['id']==k and d['case']==q['case'] for n in d['expectedAnchorIndexes']);return {'rankFirstCandidateAnchor':min(ranks,default=None),'candidateAnchorsInTop5':len(anchors),'totalCandidateAnchors':3,'top5':[{'id':k,'score':float(s)} for s,k in ranking[:5]]}
   lex=bm25(q['view'],docs);rec['bm25']=result(lex)
   try:
    ids=tok.encode('query: '+q['view']);v=enc.run(ids);dense=sorted(((float(v@x),k) for k,x in vecs.items()),key=lambda r:(-r[0],r[1]));rec['dense']=result(dense);l={k:i for i,(s,k) in enumerate(lex,1) if s>0 and k in vecs};dr={k:i for i,(s,k) in enumerate(dense,1)};rrf=sorted(((1/(60+dr[k])+(1/(60+l[k]) if k in l else 0),k) for k in dr),key=lambda x:(-x[0],x[1]));rec['hybrid']=result(rrf);hint=title_hint(q['view'],scopes);rec['literalTitleHint']=hint;doccase={d['id']:d['case'] for d in docs};routed=sorted(rrf,key=lambda r:(not(hint is not None and doccase[r[1]]==hint),-r[0],r[1]));rec['titleHintHybrid']=result(routed)
   except ValueError as err:rec['denseError']=str(err)
   rows.append(rec)
  report={'scope':'owner-authorized actual local development diagnostic; two exact historical publisher PD editions only; no approved gold, no rank, no training or external transfer','ownerScopeApproval':'2027-01-01 07:25:16 ET; yes to verified public-domain and appropriately licensed editions only for local model testing','scopes':scopes,'held':HOLD,'modelArtifactProof':proof,'officialRuntimeParityVerified':False,'candidateWindows':len(docs),'encodedWindows':len(vecs),'rejectedWindows':fails,'queryCount':len(queries),'sourceApprovedForLocalDevelopment':len(scopes),'goldApproved':0,'results':rows,'windowManifest':[{k:v for k,v in d.items() if k not in ('raw','view')}|{'searchViewSHA256':sha(d['view'])} for d in docs],'seconds':round(time.monotonic()-start,2),'paidUsd':0,'externalCalls':0,'rankable':False}
  (OUT/'actual-pd-retrieval-report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n');print(json.dumps({k:v for k,v in report.items() if k not in ('windowManifest','modelArtifactProof','scopes','rejectedWindows')},ensure_ascii=False,indent=2),flush=True)
 finally:weights.close()
if __name__=='__main__':main()
