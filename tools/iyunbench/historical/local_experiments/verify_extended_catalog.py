"""Verify incremental cache independently against all exact source bytes and rerank stored vectors."""
from full_scope_retrieval import make_full,Index
from catalog_pd_scope import prepare_catalog
from verify_full_dense import validate_vectors
from provisional_relevance import eligible_targets,target_metric
from local_torah_pilot import *

def main():
 root=ROOT/'pilot';rp=json.loads((root/'extended-dense-catalog-report.json').read_text());base=json.loads((root/'full-dense-report.json').read_text());sc1,d1=make_full();sc2,held,d2=prepare_catalog();require(len(sc1)+len(sc2)==rp['scopeCount'] and len(sc2)==rp['newScopeCount'],'scope mismatch');require(not held,'unexpected held scope');a1=np.load(root/'full-dense-vectors.npy',allow_pickle=False);a2=np.load(root/'catalog-dense-vectors.npy',allow_pickle=False);m1=json.loads((root/'full-dense-window-manifest.json').read_text());m2=json.loads((root/'catalog-dense-window-manifest.json').read_text())
 for path,key in [('full-dense-vectors.npy','baseVectorFileSHA256'),('full-dense-window-manifest.json','baseManifestFileSHA256'),('catalog-dense-vectors.npy','newVectorFileSHA256'),('catalog-dense-window-manifest.json','newManifestFileSHA256')]:require(sha((root/path).read_bytes())==rp[key],'artifact file SHA mismatch')
 v1=validate_vectors(m1,a1,d1,base);v2=validate_vectors(m2,a2,d2,{'totalWindows':rp['newWindows'],'encodedWindows':rp['newEncodedWindows'],'failedWindows':rp['newFailedWindows']});docs=d1+d2;arr=np.vstack([a1,a2]);valid=v1+[len(a1)+i for i in v2];require(len(valid)==rp['totalEncodedWindows'] and len(docs)==rp['totalWindows'],'coverage mismatch');t,h=eligible_targets(docs);require(len(t)==rp['draftCandidateCases'] and not h,'candidate scope mismatch');idx=Index(docs);raw=json.loads((REST/'iyunbench-review-extension/all-paired-hebrew-drafts.json').read_text())['items'];qs=[(x['id'],l,x[k]) for x in raw if x['id'] in t for l,k in [('en','questionEnglish'),('he','questionHebrewDraft')]];require(len(qs)==len(rp['results']),'query count mismatch');art=ROOT/'e5-weights';e5.verify_files(art);tok=ConservativeHebrewTokenizer(art);w=e5.Weights(art/'model.safetensors');enc=e5.Encoder(w);checks=[]
 try:
  for case,l,q in qs:
   v=enc.run(tok.encode('query: '+search_view(q)));s=arr@v;dense=sorted(((float(s[i]),docs[i]['id']) for i in valid),key=lambda x:(-x[0],x[1]));expected=next(x['fullDense'] for x in rp['results'] if x['case']==case and x['language']==l);observed=target_metric(case,dense,t);require(all(observed[k]==expected[k] for k in observed if k!='top5'),'rank metric mismatch');require([x['id'] for x in observed['top5']]==[x['id'] for x in expected['top5']] and all(abs(a['score']-b['score'])<1e-6 for a,b in zip(observed['top5'],expected['top5'])),'top5 mismatch');checks.append({'case':case,'language':l,'top5Reproduced':True})
 finally:w.close()
 result={'scope':'independent exact source and local vector artifact verification; no gold or accuracy claim','sourceScopesVerified':len(sc1)+len(sc2),'sourceWindowsVerified':len(docs),'encodedRowsVerified':len(valid),'rejectedRowsVerified':len(docs)-len(valid),'queryLanesReproduced':checks,'sourceClaimsMapped':sum(len(v) for v in t.values()),'goldApproved':0,'rankable':False,'paidUsd':0};(root/'extended-dense-verification.json').write_text(json.dumps(result,indent=2)+'\n');print(result)
if __name__=='__main__':main()
