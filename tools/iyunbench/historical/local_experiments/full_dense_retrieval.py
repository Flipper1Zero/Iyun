"""Complete privately approved two-edition dense index, no gold or ranking.
4-6 CPU workers each independently validate pinned weight bytes and exact source windows.
No source or vectors sent to an inference provider; outputs remain private.
"""
from full_scope_retrieval import make_full,Index
from local_torah_pilot import *
from concurrent.futures import ProcessPoolExecutor,as_completed
import os,resource
_WORK=None

def init_worker():
 global _WORK
 art=ROOT/'e5-weights';e5.verify_files(art);tok=ConservativeHebrewTokenizer(art);weights=e5.Weights(art/'model.safetensors');_WORK=(tok,weights,e5.Encoder(weights))
def encode_batch(batch):
 tok,w,enc=_WORK;rows=[]
 for ordinal,id,text,viewhash in batch:
  require(sha(text)==viewhash,'search input digest mismatch')
  try:
   ids=tok.encode('passage: '+text);a=enc.run(ids);rows.append((ordinal,id,len(ids),a,None))
  except ValueError as e:rows.append((ordinal,id,None,None,str(e)))
 return rows

def main():
 start=time.monotonic();scopes,docs=make_full();_,_,qs,_=prepare();idx=Index(docs);proof=e5.verify_files(ROOT/'e5-weights');n=len(docs)
 inputs=[(i,d['id'],d['view'],sha(d['view'])) for i,d in enumerate(docs)]
 array=np.zeros((n,384),dtype=np.float32);done=np.zeros(n,dtype=bool);token_counts=np.zeros(n,dtype=np.int32);failed={}
 jobs=[inputs[i:i+40] for i in range(0,n,40)];seen=set();progress=0;workers=6
 with ProcessPoolExecutor(max_workers=workers,initializer=init_worker) as pool:
  futures=[pool.submit(encode_batch,j) for j in jobs]
  for f in as_completed(futures):
   for ordinal,id,count,vec,error in f.result():
    require(0<=ordinal<n and ordinal not in seen and docs[ordinal]['id']==id,'worker record mismatch');seen.add(ordinal)
    if error:failed[id]=error
    else:
     require(vec.shape==(384,) and np.isfinite(vec).all() and abs(float(np.linalg.norm(vec))-1)<1e-5,'invalid embedding');array[ordinal]=vec;done[ordinal]=True;token_counts[ordinal]=count
   if len(seen)-progress>=400 or len(seen)==n:
    progress=len(seen);print(f'Encoded attempts {progress}/{n}, passed {int(done.sum())}, rejected {len(failed)}, seconds {time.monotonic()-start:.0f}',flush=True)
 require(len(seen)==n and int(done.sum())+len(failed)==n,'not all windows accounted for')
 # Save dense index with source-immutable row metadata and no raw source text.
 manifest=[{'ordinal':i,'id':d['id'],'case':d['case'],'sourceSHA256':d['sourceSHA256'],'segmentSHA256':d['segmentSHA256'],'quoteSHA256':d['quoteSHA256'],'coords':d['coords'],'span':d['span'],'searchViewSHA256':sha(d['view']),'encoded':bool(done[i]),'tokenCount':int(token_counts[i]),'vectorSHA256':sha(array[i].tobytes()) if done[i] else None} for i,d in enumerate(docs)]
 (ROOT/'pilot/full-dense-window-manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,separators=(',',':'))+'\n');np.save(ROOT/'pilot/full-dense-vectors.npy',array,allow_pickle=False)
 tok=ConservativeHebrewTokenizer(ROOT/'e5-weights');w=e5.Weights(ROOT/'e5-weights/model.safetensors');enc=e5.Encoder(w);results=[]
 try:
  for q in qs:
   v=enc.run(tok.encode('query: '+q['view']));scores=array@v;dense=sorted(((float(scores[i]),d['id']) for i,d in enumerate(docs) if done[i]),key=lambda r:(-r[0],r[1]));lex=idx.search(q['view']);dr={k:i for i,(s,k) in enumerate(dense,1)};lr={k:i for i,(s,k) in enumerate(lex,1)};rrf=sorted(((1/(60+dr[k])+(1/(60+lr[k]) if k in lr else 0),k) for k in dr),key=lambda x:(-x[0],x[1]));hint=title_hint(q['view'],scopes);title=sorted(rrf,key=lambda r:(not(hint is not None and idx.by[r[1]]['case']==hint),-r[0],r[1])); results.append({'case':q['case'],'language':q['lane'],'querySHA256':sha(q['raw']),'titleHint':hint,'fullLexical':idx.metric(q['case'],lex),'fullDense':idx.metric(q['case'],dense),'fullHybrid':idx.metric(q['case'],rrf),'titleHintHybrid':idx.metric(q['case'],title)})
 finally:w.close()
 report={'scope':'actual complete two-owner-approved publisher-PD-edition dense index; visible development candidate anchors only; no gold, rank or production','scopes':scopes,'proof':proof,'officialRuntimeParityVerified':False,'totalWindows':n,'encodedWindows':int(done.sum()),'failedWindows':failed,'vectorFileSHA256':sha((ROOT/'pilot/full-dense-vectors.npy').read_bytes()),'manifestFileSHA256':sha((ROOT/'pilot/full-dense-window-manifest.json').read_bytes()),'results':results,'elapsedSeconds':round(time.monotonic()-start,2),'workers':workers,'goldApproved':0,'paidUsd':0,'rankable':False}
 (ROOT/'pilot/full-dense-report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n');print('DONE',report['encodedWindows'],report['elapsedSeconds'],flush=True)
if __name__=='__main__':main()
