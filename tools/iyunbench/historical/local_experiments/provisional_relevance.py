"""Map draft evidence anchors to verified candidate windows, never treat as expert gold."""
from collections import defaultdict
from local_torah_pilot import sha,require,REST
import json

def eligible_targets(docs):
 lookup=defaultdict(list);sources=set()
 for d in docs:
  sources.add(d['sourceSHA256']);lookup[(d['sourceSHA256'],tuple(d['coords']))].append(d)
 q=json.loads((REST/'iyunbench-review-extension/private-domain-answer-proposals.json').read_text())['items'];targets={};held=[]
 for item in q:
  claims=item.get('claimDrafts',[])
  if not claims or any(not isinstance(c.get('evidenceAnchor'),dict) or c['evidenceAnchor'].get('fileSHA256') not in sources for c in claims):continue
  require(all(c['approved'] is False and c['evidenceAnchor']['sourceRightsApproved'] is False for c in claims),'unexpected preapproved draft')
  case=item['id'];want={};miss=[]
  for c in claims:
   a=c['evidenceAnchor'];key=(a['fileSHA256'],tuple(a['rawCoordinates']));l=a['start'];r=a['endExclusive'];candidates=[]
   for d in lookup[key]:
    x,y=d['span']
    if x<=l<r<=y and d['segmentSHA256']==a['segmentSHA256'] and sha(d['raw'][l-x:r-x])==a['quoteSHA256']:candidates.append(d['id'])
   if not candidates:miss.append(c['id'])
   else:want[c['id']]=set(candidates)
  if miss:held.append({'case':case,'reason':'one or more pinned candidate anchors outside verified windows','claims':miss})
  else:targets[case]=want
 return targets,held

def target_metric(case,ranking,targets):
 wants=targets[case];by=defaultdict(set)
 for claim,ids in wants.items():
  for id in ids:by[id].add(claim)
 vals=[k for _,k in ranking];first=next((i for i,k in enumerate(vals,1) if k in by),None)
 def cv(ids):return len({c for k in ids for c in by.get(k,())})
 return {'rankFirstCandidateAnchor':first,'anchorsTop5':cv(vals[:5]),'anchorsTop10':cv(vals[:10]),'anchorsAll':cv(vals),'totalDraftAnchors':len(wants),'rankedCount':len(vals),'top5':[{'id':k,'score':float(s)} for s,k in ranking[:5]]}
