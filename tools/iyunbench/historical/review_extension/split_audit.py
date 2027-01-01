"""Development-vs-visible-authoring overlap diagnostic. Never define a holdout."""
import json,re,unicodedata,html,hashlib,sys,collections
from pathlib import Path
ROOT=Path(__file__).resolve().parent.parent
sys.path.insert(0,str(ROOT/'iyunbench-gold-review'))
from draft_gold import pin,require,sha,load
from pilot_gold import P

def tokens(t):
 # strip tags including embedded images before text matching
 t=re.sub(r'<(?:script|style)\b[^>]*>.*?</(?:script|style)>',' ',t,flags=re.I|re.S)
 t=re.sub(r'<[^>]+>',' ',t)
 t=html.unescape(t)
 t=''.join(c for c in unicodedata.normalize('NFKD',t) if not unicodedata.combining(c))
 return re.findall(r'[א-ת]+|[A-Za-z]+',t.lower())
def shingles(t,n):
 return {tuple(t[i:i+n]) for i in range(len(t)-n+1)}
def main():
 b=(ROOT/'iyunbench-v9/reports/private-review-packets.json').read_bytes();require(sha(b)==P,'packet pin changed')
 questions={}
 for q in json.loads(b)['items']:
  questions[q['id']]={'family':q['sourceFamily'],'segments':[(s['title'],e['sha256'],e['text']) for s in q['sources'] for e in s['segments']]}
 for q in load()['items']:
  questions[q['id']]={'family':q['sourceFamily'],'segments':[(s['title'],s['segmentSHA256'],s['text']) for s in q['sourceSegments']]}
 require(len(questions)==139,'authoring inventory mismatch')
 d=(ROOT/'iyun-real-pilot/private-real-development-bank.json').read_bytes();require(sha(d)=='ab52c640f18813941c9d5438134c346e68875485e5ff33802ebaa5f8a2cc3f0f','development changed')
 dev=json.loads(d)['items'];require(len(dev)==33,'development count')
 n=8;inv=collections.defaultdict(set);fullhash=collections.defaultdict(set);title=collections.defaultdict(set)
 for id,q in questions.items():
  for t,h,raw in q['segments']:
   require(sha(raw.encode())==h,'raw segment changed')
   title[t].add(id);fullhash[h].add(id)
   for s in shingles(tokens(raw),n):inv[s].add(id)
 rows=[]
 for q in dev:
  require(not q['trainingAllowed'] and not q['modelFacing'],'development activated')
  exact=set();titles=set();overlap=collections.Counter();short=0;anchors=0
  for a in q['anchors']:
   anchors+=1;require(sha(a['quote'].encode())==a['quoteSHA256'],'dev anchor changed')
   exact.update(fullhash[a['segmentSHA256']]);titles.update(title[a['title']])
   tok=tokens(a['quote'])
   if len(tok)<n:short+=1
   for s in shingles(tok,n):
    for match in inv.get(s,[]):overlap[match]+=1
  rows.append({'id':q['id'],'family':q['provisionalFamily'],'anchors':anchors,'exactSegmentOverlap':sorted(exact),'exactTitleOverlap':sorted(titles),'quote8WordOverlap':sorted(overlap.items(),key=lambda x:(-x[1],x[0])),'anchorsTooShortFor8WordCheck':short,'usableAsBlindHoldout':False})
 r={'scope':'contamination diagnostic for visible authoring vs separate development, not proof of independence; full passages still require cross-citation and conceptual review','questionCount':len(questions),'developmentCount':len(dev),'distinctDevelopmentFamilies':len({q['provisionalFamily'] for q in dev}),'developmentAnchors':sum(q['anchors'] for q in rows),'exactSegmentOverlapItems':sum(bool(q['exactSegmentOverlap']) for q in rows),'exactTitleOverlapItems':sum(bool(q['exactTitleOverlap']) for q in rows),'quote8WordOverlapItems':sum(bool(q['quote8WordOverlap']) for q in rows),'shortAnchorCount':sum(q['anchorsTooShortFor8WordCheck'] for q in rows),'blindGoldCount':0,'modelFacing':False,'rows':rows}
 Path('development-authoring-overlap.json').write_text(json.dumps(r,ensure_ascii=False,indent=2)+'\n');print({k:v for k,v in r.items() if k!='rows'})
if __name__=='__main__':main()
