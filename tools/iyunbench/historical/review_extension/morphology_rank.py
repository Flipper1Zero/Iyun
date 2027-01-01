"""Review-only, shallow Hebrew query expansion: no training, no source export.

This treats affix variants as weak search hypotheses, not morphological analysis.
It never sees question IDs, expected answers, or target references at ranking time.
"""
import collections,json,re,sys,time
from pathlib import Path
ROOT=Path(__file__).resolve().parent.parent
sys.path.insert(0,str(ROOT/'leviathan-context-retrieval'))
from context_retrieval import ContextSearch,old,ident,normalize,TRIGGERS,require
from language_coverage import build_pairs
# Generic instruction words; not based on benchmark source titles/answers.
META=set('אני אתה את איך כיצד למה מדוע מה איזה אילו האם זה זאת אלה אלו כל כאשר אם כן לאחר מכן לפני אחרי יותר פחות בלבד בקטע הקטע הקטעים המקור המקורות מהלך הדיון הדיון הדיון הפותח הסבר בנה מפה השווה הבחן זהה עקוב הבא הראה סמן ציין תרגם צייר בדוק טענה טענות שאלת שאלה תשובה שאלות דוגמה דוגמאות נימוק נימוקים המקרה המקרים מקרה מסוים הבחנה הבחנות חילוק חלוקה דעות דעה מסקנה מסקנות מקור בפועל מתוך בלי לבין בין שלא אשר של על עם בו בה לכך בכל לא'.split())
def variants(w):
 if len(w)<4 or not re.fullmatch(r'[א-ת]+',w):return []
 out=[]
 # High precision only: at most two conventional attached function letters.
 if w[0] in 'ובכלמשה' and len(w)>=5:
  x=w[1:];out.append(x)
  if x[0] in 'ובכלמשה' and len(x)>=5:out.append(x[1:])
 return [v for v in out if len(v)>=4 and v not in META]
def expand(q):
 ts=re.findall(r'[א-ת]+',normalize(q));content=[w for w in ts if len(w)>=3 and w not in META]
 # Preserve original lexemes, add particle-stripped forms. No claim of grammatical roots.
 orig=list(dict.fromkeys(content))[:10]
 extra=list(dict.fromkeys(v for w in content for v in variants(w) if v not in orig))[:8]
 return ' '.join(orig+extra),orig,extra
def rank(search,q,k=10):
 baseline=search.rank(q,k)
 x,tokens,extras=expand(q)
 if not x or not extras:return baseline['results']
 lane=search.lane(x,'he',30)
 opening=search.opening.search(x,'he',40) if TRIGGERS.search(q) else []
 # Identical retrieval budget for the returned locations. Fixed candidate lane weights.
 weights=[(1.0,baseline['results']),(0.45,lane),(0.6,opening)]
 scores={};md={}
 for w,rows in weights:
  seen=set()
  for r,row in enumerate(rows,1):
   key=ident(row)
   if key in seen:continue
   seen.add(key);md[key]=row;scores[key]=scores.get(key,0)+w/(20+r)
 out=[];caps=collections.Counter();overflow=[]
 for key in sorted(scores,key=lambda z:(-scores[z],z)):
  a=md[key]
  if caps[a['title']]>=max(2,k//3) and len(baseline['namedTitleHypotheses'])!=1:overflow.append(a);continue
  out.append(a);caps[a['title']]+=1
  if len(out)>=k:break
 return (out+overflow)[:k]
def evaluate():
 original,pairs=build_pairs()
 prev=json.loads(Path('paired-retrieval-diagnostic.json').read_text());by={x['id']:x for x in prev['records']}
 search=ContextSearch();rows=[];start=time.monotonic()
 try:
  for p in pairs:
   id=p['id']
   if id not in by:continue
   expected=set()
   for seg in old.segments(original[id]):
    if seg['file'] in search.search.excluded:continue
    if search.search.db.execute('select 1 from segments where file_hash=? and seg_hash=? and coord=?',(seg['file'],seg['seg'],json.dumps(seg['coord']))).fetchone():
     expected.add(old.identity(seg['file'],seg['seg'],seg['coord']))
   require(by[id]['targets']==len(expected),'target set changed')
   result=rank(search,p['questionHebrewDraft'])
   new=old.hits(result,expected)
   rows.append({'id':id,'baseline':by[id]['hebrew'],'expanded':new,'newVariant':p['newVariant']})
 finally:search.close()
 def metrics(k):
  x=[r[k] for r in rows]
  return {'n':len(x),'hitAt10':sum(a['hitRank'] is not None for a in x),'hitAt1':sum(a['hitRank']==1 for a in x),'meanCoverageAt10':round(sum(a['coverage'] for a in x)/len(x),6)}
 base=metrics('baseline');new=metrics('expanded')
 # Retain default baseline unless every predeclared criterion is at least as good
 # and at least one is strictly better on visible diagnostic; independent review remains mandatory.
 fields=['hitAt10','hitAt1','meanCoverageAt10']
 accept=all(new[x]>=base[x] for x in fields) and any(new[x]>base[x] for x in fields)
 report={'scope':'visible question diagnostic only; not semantic grading or morphological validation','baseline':base,'expanded':new,'adoptForFurtherDev':accept,'productionActivated':False,'modelCalls':0,'elapsedSeconds':round(time.monotonic()-start,2),'rows':rows}
 Path('query-affix-diagnostic.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n');print({k:v for k,v in report.items() if k!='rows'})
if __name__=='__main__':evaluate()
