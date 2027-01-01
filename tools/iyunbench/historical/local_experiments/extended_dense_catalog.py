"""Incrementally extend the actual private E5 index to exact catalog-cleared PD editions.
Original two-edition vectors reused after independent verification. No expert score.
"""
from full_dense_retrieval import init_worker,encode_batch
from full_scope_retrieval import make_full,Index
from catalog_pd_scope import prepare_catalog,ANCHORS
from verify_full_dense import validate_vectors
from local_torah_pilot import *
from concurrent.futures import ProcessPoolExecutor,as_completed
from provisional_relevance import eligible_targets,target_metric

COUNTS={'TOR-007':3,'TOR-014':2,'TOR-018':3,'TOR-019':3}

def metric(case,ranking,idx):
 ids=[k for _,k in ranking];first=next((i for i,k in enumerate(ids,1) if idx.by[k]['case']==case and idx.by[k]['expectedAnchorIndexes']),None)
 def covered(ks):return len({n for k in ks if idx.by[k]['case']==case for n in idx.by[k]['expectedAnchorIndexes']})
 return {'rankFirstCandidateAnchor':first,'anchorsTop5':covered(ids[:5]),'anchorsTop10':covered(ids[:10]),'anchorsAll':covered(ids),'totalDraftAnchors':COUNTS[case],'rankedCount':len(ids),'top5':[{'id':k,'score':float(s)} for s,k in ranking[:5]]}

def hint(query,base_scopes,catalog_scopes):
 existing=title_hint(query,base_scopes);s=' '.join(terms(query));matches=[]
 for scope in catalog_scopes:
  name=scope['title'];nameq=' '.join(terms(name))
  if ' '+nameq+' ' in ' '+s+' ':
   matches.append(ANCHORS[name][0] if name in ANCHORS else 'SOURCE:'+scope['sourceSHA256'][:16])
 if ' כתר שם טוב ' in ' '+s+' ' and 'TOR-014' not in matches:matches.append('TOR-014')
 if existing:matches.append(existing)
 return matches[0] if len(set(matches))==1 else None

def main():
 start=time.monotonic();scopes1,docs1=make_full();scopes2,held,docs2=prepare_catalog();n=len(docs2);root=ROOT/'pilot';art=ROOT/'e5-weights';proof=e5.verify_files(art)
 prev=json.loads((root/'full-dense-report.json').read_text());manifest1=json.loads((root/'full-dense-window-manifest.json').read_text());array1=np.load(root/'full-dense-vectors.npy',allow_pickle=False);require(sha((root/'full-dense-vectors.npy').read_bytes())==prev['vectorFileSHA256'] and sha((root/'full-dense-window-manifest.json').read_bytes())==prev['manifestFileSHA256'],'prior vector hashes changed');valid1=validate_vectors(manifest1,array1,docs1,prev)
 # Freeze source rows before model calls; no draft answers in embedding inputs.
 inputs=[(i,d['id'],d['view'],sha(d['view'])) for i,d in enumerate(docs2)];array2=np.zeros((n,384),dtype=np.float32);done=np.zeros(n,dtype=bool);tc=np.zeros(n,dtype=np.int32);failed={};seen=set();progress=0;workers=6
 with ProcessPoolExecutor(max_workers=workers,initializer=init_worker) as pool:
  futures=[pool.submit(encode_batch,inputs[i:i+40]) for i in range(0,n,40)]
  for f in as_completed(futures):
   for ordinal,id,count,vec,error in f.result():
    require(0<=ordinal<n and ordinal not in seen and docs2[ordinal]['id']==id,'worker record mismatch');seen.add(ordinal)
    if error:failed[id]=error
    else:require(vec.shape==(384,) and np.isfinite(vec).all() and abs(float(np.linalg.norm(vec))-1)<1e-5,'invalid embedding');array2[ordinal]=vec;done[ordinal]=True;tc[ordinal]=count
   if len(seen)-progress>=400 or len(seen)==n:
    progress=len(seen);print(f'Additional scope {progress}/{n}, passed {int(done.sum())}, rejected {len(failed)}, seconds {time.monotonic()-start:.0f}',flush=True)
 require(len(seen)==n and int(done.sum())+len(failed)==n,'not all additional windows accounted for')
 manifest2=[{'ordinal':i,'id':d['id'],'case':d['case'],'sourceSHA256':d['sourceSHA256'],'segmentSHA256':d['segmentSHA256'],'quoteSHA256':d['quoteSHA256'],'coords':d['coords'],'span':d['span'],'searchViewSHA256':sha(d['view']),'encoded':bool(done[i]),'tokenCount':int(tc[i]),'vectorSHA256':sha(array2[i].tobytes()) if done[i] else None} for i,d in enumerate(docs2)]
 validate_vectors(manifest2,array2,docs2,{'totalWindows':n,'encodedWindows':int(done.sum()),'failedWindows':failed})
 (root/'catalog-dense-window-manifest.json').write_text(json.dumps(manifest2,ensure_ascii=False,separators=(',',':'))+'\n');np.save(root/'catalog-dense-vectors.npy',array2,allow_pickle=False)
 docs=docs1+docs2;arr=np.vstack([array1,array2]);valid=valid1+[len(docs1)+i for i,v in enumerate(done) if v];idx=Index(docs);tok=ConservativeHebrewTokenizer(art);w=e5.Weights(art/'model.safetensors');enc=e5.Encoder(w);results=[]
 targets,anchorHolds=eligible_targets(docs);qraw=json.loads((REST/'iyunbench-review-extension/all-paired-hebrew-drafts.json').read_text())['items'];qs=[{'case':q['id'],'lane':lane,'raw':q[key],'view':search_view(q[key])} for q in qraw if q['id'] in targets for lane,key in [('en','questionEnglish'),('he','questionHebrewDraft')]]
 require(len(qs)==len(targets)*2,'missing query pair')
 try:
  for q in qs:
   v=enc.run(tok.encode('query: '+q['view']));scores=arr@v;dense=sorted(((float(scores[i]),docs[i]['id']) for i in valid),key=lambda r:(-r[0],r[1]));lex=idx.search(q['view']);dr={k:i for i,(s,k) in enumerate(dense,1)};lr={k:i for i,(s,k) in enumerate(lex,1)};rrf=sorted(((1/(60+dr[k])+(1/(60+lr[k]) if k in lr else 0),k) for k in dr),key=lambda x:(-x[0],x[1]));h=hint(q['view'],scopes1,scopes2);title=sorted(rrf,key=lambda r:(not(h is not None and idx.by[r[1]]['case']==h),-r[0],r[1]));r={'case':q['case'],'language':q['lane'],'querySHA256':sha(q['raw']),'titleHint':h,**{k:target_metric(q['case'],rank,targets) for k,rank in [('fullLexical',lex),('fullDense',dense),('fullHybrid',rrf),('titleHintHybrid',title)]}};results.append(r);print(q['case'],q['lane'],[(k,r[k]['rankFirstCandidateAnchor']) for k in ('fullLexical','fullDense','fullHybrid','titleHintHybrid')],flush=True)
 finally:w.close()
 report={'scope':'88 owner-scoped exact publisher-PD historical Hebrew editions; actual broad local retrieval diagnostic, visible paired cases only, no gold or ranking','ownerScopeApproval':'2027-01-01 07:25:16 ET','scopeCount':len(scopes1)+len(scopes2),'newScopeCount':len(scopes2),'baseScopeCount':len(scopes1),'newScopes':scopes2,'baseScopeSourceReportSHA256':sha((root/'full-dense-report.json').read_bytes()),'totalWindows':len(docs),'totalEncodedWindows':len(valid),'totalRejectedWindows':len(docs)-len(valid),'newWindows':len(docs2),'newEncodedWindows':int(done.sum()),'newFailedWindows':failed,'newVectorFileSHA256':sha((root/'catalog-dense-vectors.npy').read_bytes()),'newManifestFileSHA256':sha((root/'catalog-dense-window-manifest.json').read_bytes()),'baseVectorFileSHA256':prev['vectorFileSHA256'],'baseManifestFileSHA256':prev['manifestFileSHA256'],'modelProof':proof,'officialRuntimeParityVerified':False,'results':results,'draftCandidateCases':len(targets),'draftCandidateClaims':sum(len(x) for x in targets.values()),'anchorHolds':anchorHolds,'elapsedSeconds':round(time.monotonic()-start,2),'goldApproved':0,'rankable':False,'paidUsd':0,'held':held}
 (root/'extended-dense-catalog-report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n');print('DONE',report['totalWindows'],report['totalEncodedWindows'],report['elapsedSeconds'],flush=True)
if __name__=='__main__':main()
