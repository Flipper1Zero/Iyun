"""Full 88-edition private source diagnostic: morphology-aware lexical ablations.
No expert relevance; no model, training, remote requests, or raw source export.
"""
from full_scope_retrieval import make_full,Index
from catalog_pd_scope import prepare_catalog
from provisional_relevance import eligible_targets,target_metric
from local_torah_pilot import *
from extended_dense_catalog import hint
PREFIXES=set('והמלשבכ');NEGATION={'לא','אל','אין','אינו','אינה','אינם','אינן','בל','בלי','ללא'}

def hebrew(st):return bool(st) and all('\u05d0'<=c<='\u05ea' for c in st)

def stem_terms(s):
 # Conservative alternate search tokens only: never replace the original term or strip negation.
 out=[]
 for word in terms(s):
  out.append('word:'+word)
  if not hebrew(word) or word in NEGATION:continue
  if len(word)>=5 and word[0] in PREFIXES:out.append('stem:'+word[1:]);out.append('stem:'+word)
  elif len(word)>=4:out.append('stem:'+word)
 return out

def grams(s):
 out=[]
 for w in terms(s):
  if not hebrew(w):continue
  # Letter trigrams with boundaries; exact words/negation preserved in a separate channel.
  if len(w)<3 or w in NEGATION:out.append('exact:'+w);continue
  x='^'+w+'$';out.extend('g:'+x[i:i+3] for i in range(len(x)-2))
 return out
class Sparse:
 def __init__(self,docs,parser):
  self.parser=parser;self.post=collections.defaultdict(list);self.length={};self.n=len(docs)
  for d in docs:
   c=collections.Counter(parser(d['view']));self.length[d['id']]=sum(c.values())
   for term,count in c.items():self.post[term].append((d['id'],count))
  self.avg=max(1,sum(self.length.values())/self.n)
 def search(self,q):
  scores=collections.Counter()
  for term in sorted(set(self.parser(q))):
   p=self.post.get(term,[]);df=len(p);idf=math.log(1+(self.n-df+.5)/(df+.5))
   for id,tf in p:scores[id]+=idf*2.2*tf/(tf+1.2*(.25+.75*self.length[id]/self.avg))
  return sorted(((s,k) for k,s in scores.items() if s>0),key=lambda r:(-r[0],r[1]))

def fuse(*rankings):
 s=collections.Counter()
 for rank in rankings:
  for i,(_,id) in enumerate(rank,1):s[id]+=1/(60+i)
 return sorted(((x,k) for k,x in s.items()),key=lambda r:(-r[0],r[1]))

def main():
 start=time.monotonic();sc1,d1=make_full();sc2,held,d2=prepare_catalog();d=d1+d2;idx=Index(d);st=Sparse(d,stem_terms);ng=Sparse(d,grams);targets,ah=eligible_targets(d);qraw=json.loads((REST/'iyunbench-review-extension/all-paired-hebrew-drafts.json').read_text())['items'];out=[]
 for q in qraw:
  case=q['id']
  if case not in targets:continue
  ranks={}
  for lane,key in [('en','questionEnglish'),('he','questionHebrewDraft')]:
   query=search_view(q[key]);a=idx.search(query);b=st.search(query);c=ng.search(query);r=fuse(a,b,c);h=hint(query,sc1,sc2);routed=sorted(r,key=lambda x:(not(h is not None and idx.by[x[1]]['case']==h),-x[0],x[1]));ranks[lane]=(a,b,c,r)
   rec={'case':case,'language':lane,'querySHA256':sha(q[key]),'titleHint':h,**{key:target_metric(case,rank,targets) for key,rank in [('literal',a),('stem',b),('charTrigram',c),('fused',r),('titleFused',routed)]}};out.append(rec)
  # Explicitly paired supplied draft translation, not a native English-only retrieval condition.
  pair=fuse(ranks['en'][3],ranks['he'][3]);out.append({'case':case,'language':'en-plus-supplied-draft-hebrew','fused':target_metric(case,pair,targets),'condition':'query translation supplied; not autonomous English retrieval'})
 report={'scope':'exact 88 publisher-PD local development editions; visible draft candidate anchors only','scopes':len(sc1)+len(sc2),'windows':len(d),'cases':len(targets),'candidateClaims':sum(len(v) for v in targets.values()),'anchorHolds':ah,'results':out,'goldApproved':0,'rankable':False,'paidUsd':0,'seconds':round(time.monotonic()-start,2)}
 (ROOT/'pilot/morphology-full-ablation-report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n');print('windows',len(d),'cases',len(targets),'seconds',report['seconds']);
 for r in out:print(r['case'],r['language'],[(k,r[k]['rankFirstCandidateAnchor']) for k in ('literal','stem','charTrigram','fused','titleFused') if k in r])
if __name__=='__main__':main()
