"""Independent artifact integrity and ranking check; no gold promotion."""
import json,math,hashlib,time
from full_scope_retrieval import make_full,Index
from local_torah_pilot import *

def validate_vectors(manifest,arr,docs,report):
 require(len(manifest)==len(docs)==report['totalWindows'],'window count mismatch')
 require(arr.dtype==np.float32 and arr.shape==(len(docs),384) and np.isfinite(arr).all(),'vector shape/type/finite mismatch')
 seen=set();success=[]
 for i,(row,d) in enumerate(zip(manifest,docs)):
  require(row['ordinal']==i and row['id']==d['id'] and row['id'] not in seen,'window identity mismatch');seen.add(row['id'])
  for key in ('case','sourceSHA256','segmentSHA256','quoteSHA256','coords','span'):require(row[key]==d[key],'source identity mismatch '+key)
  require(row['searchViewSHA256']==sha(d['view']),'search view hash mismatch')
  require(type(row['encoded']) is bool,'bad encoded status')
  if row['encoded']:
   require(row['vectorSHA256']==sha(arr[i].tobytes()) and abs(float(np.linalg.norm(arr[i]))-1)<1e-5 and 1<=row['tokenCount']<=512,'vector digest/norm/token mismatch');success.append(i)
  else:
   require(np.all(arr[i]==0) and row['tokenCount']==0 and row['vectorSHA256'] is None and row['id'] in report['failedWindows'],'invalid reject')
 require(len(success)==report['encodedWindows'] and len(success)+len(report['failedWindows'])==len(docs),'coverage mismatch')
 return success

def main():
 p=ROOT/'pilot';report=json.loads((p/'full-dense-report.json').read_text());mf=p/'full-dense-window-manifest.json';vf=p/'full-dense-vectors.npy';require(sha(mf.read_bytes())==report['manifestFileSHA256'] and sha(vf.read_bytes())==report['vectorFileSHA256'],'artifact file digest mismatch');manifest=json.loads(mf.read_text());arr=np.load(vf,allow_pickle=False);scopes,docs=make_full();valid=validate_vectors(manifest,arr,docs,report);idx=Index(docs);_,_,qs,_=prepare();verify=e5.verify_files(ROOT/'e5-weights');tok=ConservativeHebrewTokenizer(ROOT/'e5-weights');w=e5.Weights(ROOT/'e5-weights/model.safetensors');enc=e5.Encoder(w);checked=[]
 try:
  for q in qs:
   v=enc.run(tok.encode('query: '+q['view']));scores=arr@v;dense=sorted(((float(scores[i]),docs[i]['id']) for i in valid),key=lambda x:(-x[0],x[1]));row=next(x for x in report['results'] if x['case']==q['case'] and x['language']==q['lane']);actual=idx.metric(q['case'],dense);expected=row['fullDense'];require(all(actual[k]==expected[k] for k in actual if k!='top5'),'rank count mismatch');require([x['id'] for x in actual['top5']]==[x['id'] for x in expected['top5']] and all(abs(a['score']-b['score'])<1e-6 for a,b in zip(actual['top5'],expected['top5'])),'score or top5 mismatch');checked.append({'case':q['case'],'language':q['lane'],'top5Reproduced':True})
 finally:w.close()
 proof={'scope':'independent source/embedding artifact and dense rank checks, no semantic correctness or gold claim','sourceWindowsVerified':len(manifest),'embeddingRowsVerified':len(valid),'rejectedRowsVerified':len(manifest)-len(valid),'reproducedQueryLanes':checked,'vectorSHA256':report['vectorFileSHA256'],'manifestSHA256':report['manifestFileSHA256'],'goldApproved':0,'rankable':False,'paidUsd':0}
 (p/'full-dense-verification.json').write_text(json.dumps(proof,indent=2)+'\n');print(proof,flush=True)
if __name__=='__main__':main()
