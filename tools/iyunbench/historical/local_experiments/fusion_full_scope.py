"""Equal-weight predeclared RRF over actual dense and three lexical views; no fit to visible drafts."""
from full_scope_retrieval import make_full,Index
from catalog_pd_scope import prepare_catalog
from provisional_relevance import eligible_targets,target_metric
from morphology_full_ablation import Sparse,stem_terms,grams,fuse
from extended_dense_catalog import hint
from verify_full_dense import validate_vectors
from local_torah_pilot import *

def main():
 start=time.monotonic();root=ROOT/'pilot';rp=json.loads((root/'extended-dense-catalog-report.json').read_text());base=json.loads((root/'full-dense-report.json').read_text());sc1,d1=make_full();sc2,held,d2=prepare_catalog();docs=d1+d2;idx=Index(docs);stem=Sparse(docs,stem_terms);gram=Sparse(docs,grams);targets,ah=eligible_targets(docs);a1=np.load(root/'full-dense-vectors.npy',allow_pickle=False);a2=np.load(root/'catalog-dense-vectors.npy',allow_pickle=False);m1=json.loads((root/'full-dense-window-manifest.json').read_text());m2=json.loads((root/'catalog-dense-window-manifest.json').read_text());v1=validate_vectors(m1,a1,d1,base);v2=validate_vectors(m2,a2,d2,{'totalWindows':rp['newWindows'],'encodedWindows':rp['newEncodedWindows'],'failedWindows':rp['newFailedWindows']});arr=np.vstack([a1,a2]);valid=v1+[len(a1)+i for i in v2];require(len(valid)==rp['totalEncodedWindows'],'dense cache count mismatch')
 art=ROOT/'e5-weights';e5.verify_files(art);tok=ConservativeHebrewTokenizer(art);w=e5.Weights(art/'model.safetensors');enc=e5.Encoder(w);qraw=json.loads((REST/'iyunbench-review-extension/all-paired-hebrew-drafts.json').read_text())['items'];results=[]
 try:
  for q in qraw:
   case=q['id'];
   if case not in targets:continue
   lane_rank={}
   for lane,key in [('en','questionEnglish'),('he','questionHebrewDraft')]:
    query=search_view(q[key]);v=enc.run(tok.encode('query: '+query));scores=arr@v;dense=sorted(((float(scores[i]),docs[i]['id']) for i in valid),key=lambda r:(-r[0],r[1]));lex=idx.search(query);st=stem.search(query);ng=gram.search(query);f=fuse(dense,lex,st,ng);h=hint(query,sc1,sc2);routed=sorted(f,key=lambda x:(not(h is not None and idx.by[x[1]]['case']==h),-x[0],x[1]));lane_rank[lane]=f
    results.append({'case':case,'language':lane,'querySHA256':sha(q[key]),'literalTitleHint':h,'equalRRF':target_metric(case,f,targets),'titleEqualRRF':target_metric(case,routed,targets)})
   pair=fuse(lane_rank['en'],lane_rank['he']);results.append({'case':case,'language':'en-plus-supplied-draft-hebrew','equalRRF':target_metric(case,pair,targets),'condition':'independently supplied development query translation; not native English only'})
 finally:w.close()
 report={'scope':'equal RRF fixed before inspecting results; actual owner-approved 88-edition local E5 cache plus lexical views; candidate anchors not gold','sourceWindows':len(docs),'encodedWindows':len(valid),'cases':len(targets),'candidateClaims':sum(len(v) for v in targets.values()),'rankConstant':60,'laneWeights':{'actualDense':1,'wordBM25':1,'stemBM25':1,'charTrigramBM25':1},'results':results,'goldApproved':0,'rankable':False,'paidUsd':0,'seconds':round(time.monotonic()-start,2)};(root/'fusion-full-scope-report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n');print('results',[(r['case'],r['language'],r['equalRRF']['rankFirstCandidateAnchor']) for r in results],flush=True)
if __name__=='__main__':main()
