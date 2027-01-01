"""Full two-edition lexical scan, plus real E5 reranking fixed lexical/title shortlist.
Development only, no reviewed relevance, source eligibility not expanded.
"""
import collections,json,math,time
from local_torah_pilot import *
CAP=40

def make_full():
 m=json.loads((REST/'iyunbench-v9/reports/full-library-private-manifest.json').read_text());scopes=[];docs=[]
 for case in SCOPES:
  j,scope=permitted(case,m);scopes.append(scope);anchor=SCOPES[case][-1]
  for i,section in enumerate(j['text']):
   require(type(section)is list,'invalid section shape')
   for k,text in enumerate(section):
    require(type(text)is str,'invalid leaf shape')
    segsha=sha(text)
    for a,b,t in windows(text):
     docs.append({'id':f'{case}:{i}:{k}:{a}:{b}','case':case,'coords':[i,k],'span':[a,b],'sourceSHA256':scope['sourceSHA256'],'segmentSHA256':segsha,'quoteSHA256':sha(t),'view':search_view(t),'raw':t,'expectedAnchorIndexes':[n for n,(ii,kk,l,r) in enumerate(anchor) if (i,k)==(ii,kk) and a<=l and r<=b]})
 return scopes,docs
class Index:
 def __init__(self,docs):
  self.docs=docs; self.by={d['id']:d for d in docs};self.post=collections.defaultdict(list);self.len={};n=len(docs)
  require(n==len(self.by),'duplicate IDs')
  for d in docs:
   counter=collections.Counter(terms(d['view']));self.len[d['id']]=sum(counter.values())
   for term,count in counter.items():self.post[term].append((d['id'],count))
  self.avg=sum(self.len.values())/n;self.n=n
 def search(self,query):
  scores=collections.Counter()
  for term in sorted(set(terms(query))):
   posting=self.post[term];df=len(posting);idf=math.log(1+(self.n-df+.5)/(df+.5))
   for id,tf in posting:scores[id]+=idf*2.2*tf/(tf+1.2*(.25+.75*self.len[id]/self.avg))
  return sorted(((s,k) for k,s in scores.items() if s>0),key=lambda p:(-p[0],p[1]))
 def shortlist(self, query, scopes):
  ranked=self.search(query);hint=title_hint(query,scopes)
  # Literal title signal is a separate candidate condition; keep 10 global lexical slots.
  ordered=[]
  if hint:
   ordered.extend(k for _,k in ranked if self.by[k]['case']==hint)
   ordered=ordered[:CAP-10]
   if len(ordered)<CAP-10:
    ordered.extend(d['id'] for d in self.docs if d['case']==hint and d['id'] not in ordered and len(ordered)<CAP-10)
  ordered.extend(k for _,k in ranked if k not in ordered and len(ordered)<CAP)
  return ranked,ordered,hint
 def metric(self,case,ranking):
  ids=[k for _,k in ranking];first=next((i for i,k in enumerate(ids,1) if self.by[k]['case']==case and self.by[k]['expectedAnchorIndexes']),None)
  def covered(ks):return len({n for k in ks if self.by[k]['case']==case for n in self.by[k]['expectedAnchorIndexes']})
  return {'rankFirstCandidateAnchor':first,'anchorsTop5':covered(ids[:5]),'anchorsTop10':covered(ids[:10]),'anchorsAll':covered(ids),'totalDraftAnchors':3,'rankedCount':len(ids),'top5':[{'id':k,'score':float(s)} for s,k in ranking[:5]]}
def main():
 start=time.monotonic();scopes,docs=make_full();_,_,queries,_=prepare();idx=Index(docs);proof=e5.verify_files(ROOT/'e5-weights');tok=ConservativeHebrewTokenizer(ROOT/'e5-weights');weights=e5.Weights(ROOT/'e5-weights/model.safetensors');enc=e5.Encoder(weights);vectors={};failed={};rows=[]
 try:
  for q in queries:
   lex,short,hint=idx.shortlist(q['view'],scopes)
   rec={'case':q['case'],'language':q['lane'],'literalTitleHint':hint,'querySHA256':sha(q['raw']),'lexical':idx.metric(q['case'],lex),'shortlist':idx.metric(q['case'],[(1/(i+1),k) for i,k in enumerate(short)])}
   for k in short:
    if k in vectors or k in failed:continue
    try:vectors[k]=enc.run(tok.encode('passage: '+idx.by[k]['view']))
    except ValueError as e:failed[k]=str(e)
   if short:
    try:
     v=enc.run(tok.encode('query: '+q['view']));rank=sorted(((float(v@vectors[k]),k) for k in short if k in vectors),key=lambda r:(-r[0],r[1]));rec['E5-rerank']=idx.metric(q['case'],rank)
    except ValueError as e:rec['rerankError']=str(e)
   else:rec['rerankSkipped']='no positive lexical/title candidates, no arbitrary tied ranking'
   rows.append(rec);print(q['case'],q['lane'],rec['lexical']['rankFirstCandidateAnchor'],rec['shortlist']['rankFirstCandidateAnchor'],rec.get('E5-rerank',{}).get('rankFirstCandidateAnchor'),flush=True)
  report={'scope':'two verified publisher-PD editions, full private lexical index and restricted fixed shortlist E5 rerank; candidate anchors not expert gold','scopes':scopes,'windowCount':len(docs),'leafCount':len({(d['sourceSHA256'],tuple(d['coords'])) for d in docs}),'shortlistCap':CAP,'indexTerms':len(idx.post),'actualEncodedWindows':len(vectors),'rejectedWindows':failed,'resultRows':rows,'goldApproved':0,'rankable':False,'actualSourceWindowsSHA256':sha(json.dumps([{k:v for k,v in d.items() if k not in ('raw','view')} for d in docs],ensure_ascii=False,sort_keys=True)),'proof':proof,'officialRuntimeParityVerified':False,'durationSeconds':round(time.monotonic()-start,2),'paidUSD':0}
  (ROOT/'pilot/full-scope-retrieval-report.json').write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n')
 finally:weights.close()
if __name__=='__main__':main()
