"""Local embedding response/lexical+dense plumbing on original fictional data only."""
from __future__ import annotations
import argparse,copy,http.client,json,re,sys
from pathlib import Path
import numpy as np
from native_local import ROOT,model_ok,require,strict_json,canon,size,pin,MAX_RESPONSE
sys.path.insert(0,str(ROOT/'iyunbench-gold-review'))
from vector_search import VectorIndex,hybrid,sha
DOCUMENTS=(
 ('fiction:mug','At Blue Workshop, bring a handled ceramic cup, not broken glass.','en'),
 ('fiction:toolbox','A locked steel toolbox stores the repair tools.','en'),
 ('fiction:rain','When it rains, visitors can borrow a blue umbrella.','en'),
 ('fiction:shat','בסדנה הכחולה מותר להביא ספל עם ידית; אסור להביא זכוכית שבורה.','he'),
 ('fiction:store','כלי התיקון מאוחסנים בארגז נעול.','he'),
 ('fiction:outside','A hidden fixture outside the approved experiment.','en'),
)
QUERIES=(
 ('Which handled cup can visitors bring?','en',('fiction:mug','fiction:shat')),
 ('מה מותר להביא לשתייה בסדנה?','he',('fiction:mug','fiction:shat')),
 ('Where are the repair tools kept?','en',('fiction:toolbox','fiction:store')),
 ('מה אפשר לשאול כשיורד גשם?','he',('fiction:rain',)),
 ('Where are the fictional racing trophies?','en',()),
)
ALLOWED=[r[0] for r in DOCUMENTS if r[0]!='fiction:outside']
def parse(raw,model,count,dim):
 require(type(raw)is dict and raw.get('model')==model and type(raw.get('data'))is list and len(raw['data'])==count,'embedding identity/count invalid')
 ordered={}
 for row in raw['data']:
  require(type(row)is dict and type(row.get('index'))is int and 0<=row['index']<count and row['index'] not in ordered,'bad or duplicate vector ordinal')
  v=row.get('embedding')
  require(type(v)is list and len(v)==dim and all(type(x) in (int,float) for x in v),'wrong vector shape')
  a=np.array(v,dtype=np.float64);n=np.linalg.norm(a)
  require(np.isfinite(a).all() and np.isfinite(n) and n>0,'nonfinite or zero vector')
  ordered[row['index']]=(a/n).astype(np.float32)
 u=raw.get('usage');require(type(u)is dict and type(u.get('prompt_tokens'))is int and 0<u['prompt_tokens']<=4096 and type(u.get('total_tokens'))is int and u['prompt_tokens']==u['total_tokens'],'invalid embedding token usage')
 return np.stack([ordered[i] for i in range(count)]),u['prompt_tokens']
def lexical(q):
 toks=lambda v:set(re.findall(r'[\w]+',v.lower(),flags=re.UNICODE))
 t=toks(q);r=[(len(t & toks(text)),id) for id,text,_ in DOCUMENTS if id in ALLOWED]
 return [id for count,id in sorted(r,key=lambda x:(-x[0],x[1])) if count>0][:5]
def evaluate(transport,model,dimension,mode='fixture'):
 require(model_ok(model) and type(dimension)is int and 2<=dimension<=4096 and mode in ('fixture','operator-local-synthetic'),'invalid settings')
 if mode=='operator-local-synthetic':require(dimension==384,'e5-small expected 384 dimensions; another model requires separate verified profile')
 p=[f'passage: {text}' for id,text,lang in DOCUMENTS if id in ALLOWED]
 q=[f'query: {text}' for text,lang,expected in QUERIES]
 requests=[{'model':model,'input':p,'encoding_format':'float'},{'model':model,'input':q,'encoding_format':'float'}]
 n=0
 try:
  vectors=[]
  for b in requests:
   require(size(b)<=20_000,'request too large');n+=1;raw=transport(copy.deepcopy(b));require(size(raw)<=MAX_RESPONSE,'response too large')
   v,t=parse(raw,model,len(b['input']),dimension);vectors.append((v,t))
 except (ValueError,OSError,TypeError,OverflowError,KeyError,RecursionError,http.client.HTTPException) as e:
  return {'status':'embedding-quarantined-no-retry','errorType':type(e).__name__,'attemptedRequests':n,'rankable':False,'syntheticOnly':True,'realTorahDataSent':False,'actualRemoteProviderCalls':0,'paidUsd':0}
 v,vt=vectors[0];qv,qt=vectors[1]
 rows=[r for r in DOCUMENTS if r[0] in ALLOWED]
 manifest={'scope':'fictional-fixture-only','modelRevision':'fixture:'+mode+':'+model,'dimensions':dimension,
           'items':[{'id':id,'sourceDigest':sha(text.encode()),'rights':'original-fictional','modelFacing':False} for id,text,lang in rows],
           'vectorSHA256':sha(v.tobytes())}
 ix=VectorIndex(manifest,pin(manifest),v);results=[]
 for i,(text,lang,expected) in enumerate(QUERIES):
  dense=ix.query(qv[i],ALLOWED,k=5)['hits'];lex=lexical(text)
  fusion=hybrid(lex,[x['id'] for x in dense],ALLOWED,5)
  # Always report negative-query uncertainty; a cosine threshold has not been
  # calibrated for this runtime. Do not treat nearest neighbor as an answer.
  results.append({'queryIndex':i,'language':lang,'expectedFictionalIDs':list(expected),'lexical':lex,'dense':dense,'hybrid':fusion,'abstentionCalibrated':False,'negativeQuery':not expected})
 return {'status':'synthetic-retrieval-protocol-complete','mode':mode,'modelLabel':model,'manifest':manifest,'manifestPin':pin(manifest),'attemptedRequests':n,'reportedTokens':vt+qt,'exactModelWeightsVerified':False,'tokenMeterIndependent':False,'notSemanticBenchmark':True,'results':results,'rankable':False,'syntheticOnly':True,'realTorahDataSent':False,'actualRemoteProviderCalls':0,'paidUsd':0}
class EmbeddingTransport:
 def __init__(self,port):
  require(type(port)is int and 1024<=port<=65535,'explicit local port required');self.port=port;self.calls=0
 def __call__(self,b):
  require(size(b)<=20_000,'request too large');self.calls+=1;c=http.client.HTTPConnection('127.0.0.1',self.port,timeout=30)
  try:
   c.request('POST','/v1/embeddings',canon(b).encode(),{'Content-Type':'application/json','Accept':'application/json','Connection':'close'})
   r=c.getresponse();require(r.status==200 and (r.getheader('Content-Type') or '').lower().split(';')[0].strip()=='application/json' and r.getheader('Content-Encoding') in (None,'identity'),'invalid HTTP response')
   data=r.read(MAX_RESPONSE+1);require(len(data)<=MAX_RESPONSE,'response too large')
   return strict_json(data.decode())
  finally:c.close()
def fixture_response(model,vectors):
 return {'model':model,'data':[{'index':i,'embedding':v} for i,v in enumerate(vectors)],'usage':{'prompt_tokens':100,'total_tokens':100}}
def fixture_responses(model='fiction-e5'):
 # Hand-authored vectors exercise multilingual rank/fusion, not model inference.
 return [fixture_response(model,[[1,0,0],[0,1,0],[0,0,1],[1,.1,0],[.1,1,0]]),
         fixture_response(model,[[1,0,0],[1,.2,0],[0,1,0],[0,0,1],[1,1,1]])]
def main():
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('--mode',choices=('fixture','operator-local-synthetic'),default='fixture');p.add_argument('--model',default='fiction-e5');p.add_argument('--port',type=int);p.add_argument('--confirm-synthetic-only',action='store_true');a=p.parse_args()
 if a.mode=='fixture':
  require(a.port is None and not a.confirm_synthetic_only,'fixture must remain offline');r=iter(fixture_responses(a.model));t=lambda b:next(r);d=3
 else:
  require(a.confirm_synthetic_only and a.port is not None and a.model!='fiction-e5','explicit operator synthetic confirmation required');t=EmbeddingTransport(a.port);d=384
 report=evaluate(t,a.model,d,a.mode);print(json.dumps(report,ensure_ascii=False,indent=2));return 0 if report['status']=='synthetic-retrieval-protocol-complete' else 1
if __name__=='__main__':raise SystemExit(main())
