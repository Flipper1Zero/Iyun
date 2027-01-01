"""Fixed fictional bilingual retrieval challenge; real E5 data-only encoder.
No public or private Torah passages, no training, no official benchmark claim.
"""
import collections,hashlib,json,math,re,time
from pathlib import Path
import numpy as np
from native_e5 import verify_files,RestrictedTokenizer,Weights,Encoder
from native_local import pin,require
P=Path(__file__).resolve().parent
# Written for this test, not excerpts or translations from an external source.
DOCS=[
 ('fiction:cup-rule','en','Workshop Rule A permits ceramic cups but forbids broken glass on the table.'),
 ('fiction:cup-note','he','לפי דעה אחרת מותר להביא זכוכית סגורה. אין החלטה בין שתי הדעות בסדנה.'),
 ('fiction:cup-distractor','en','The glass display case is kept locked in the museum. Visitors may look at the cups.'),
 ('fiction:door-rule','en','During rain the north entrance remains locked. Visitors enter through the east door.'),
 ('fiction:door-note','he','ביום גשום הדלת הצפונית נעולה והכניסה היא דרך הדלת המזרחית.'),
 ('fiction:rain-distractor','en','Loan umbrellas are stored beside the west window. Return them before closing.'),
 ('fiction:clock-rule','en','The blue clock rings at noon. The green clock rings at midnight.'),
 ('fiction:clock-note','he','השעון הכחול מצלצל בצהריים והשעון הירוק מצלצל בחצות הלילה.'),
 ('fiction:locker-rule','en','Repair tools are kept in a steel locker. Keys are held by the shop manager.'),
 ('fiction:locker-note','he','כלי התיקון נמצאים בארון מתכת נעול. המנהל שומר את המפתחות.'),
 ('fiction:badge-rule','en','Five stars on a silver badge identify a guide. Three circles on a gold badge identify a visitor.'),
 ('fiction:badge-note','he','חמישה כוכבים על תג כסף מציינים מדריך. שלושה עיגולים על תג זהב מציינים מבקר.'),
]
Q=[
 ('q01','en','Where are visitors allowed to enter when it rains?',('fiction:door-rule','fiction:door-note'),'natural-cross-language'),
 ('q02','he','דרך איזו דלת נכנסים ביום גשום?',('fiction:door-rule','fiction:door-note'),'natural-cross-language'),
 ('q03','en','Which rule says broken glass is forbidden?',('fiction:cup-rule',),'negation'),
 ('q04','he','מה אומרת הדעה האחרת לגבי זכוכית סגורה?',('fiction:cup-note',),'competing-opinion'),
 ('q05','en','Is there a final decision between the workshop opinions about glass?',('fiction:cup-note',),'competing-opinion'),
 ('q06','he','מתי מצלצל השעון הירוק?',('fiction:clock-rule','fiction:clock-note'),'number-time'),
 ('q07','en','Which clock rings in the middle of the night?',('fiction:clock-rule','fiction:clock-note'),'number-time'),
 ('q08','en','Who keeps the keys to the locker?',('fiction:locker-rule','fiction:locker-note'),'natural-cross-language'),
 ('q09','he','איפה שומרים את כלי התיקון?',('fiction:locker-rule','fiction:locker-note'),'natural-cross-language'),
 ('q10','en','What indicates a guide rather than a visitor?',('fiction:badge-rule','fiction:badge-note'),'distinction'),
 ('q11','he','כמה כוכבים יש על התג של המדריך?',('fiction:badge-rule','fiction:badge-note'),'number-time'),
 ('q12','he','מאיפה שואלים מטרייה?',('fiction:rain-distractor',),'cross-language-only'),
 ('q13','en','What is the city bus fare?',(),'out-of-corpus'),
 ('q14','he','כמה עולה כרטיס לסרט?',(),'out-of-corpus'),
 ('q15','en','When is the museum closed on Tuesday?',(),'out-of-corpus'),
]
def terms(s):return re.findall(r'[A-Za-z0-9]+|[א-ת]+',s.lower())
def bm25(query):
 counts=[collections.Counter(terms(x[2])) for x in DOCS];avg=sum(sum(c.values()) for c in counts)/len(counts);df=collections.Counter(t for c in counts for t in c)
 scores=[]
 for row,c in zip(DOCS,counts):
  value=0.0;length=sum(c.values())
  for t in set(terms(query)):
   f=c[t]
   if f:value+=math.log(1+(len(counts)-df[t]+.5)/(df[t]+.5))*(f*2.2)/(f+1.2*(.25+.75*length/avg))
  if value>0:scores.append((value,row[0]))
 return [id for score,id in sorted(scores,key=lambda s:(-s[0],s[1]))]
def fuse(a,b):
 c=collections.defaultdict(float)
 for lane in (a,b):
  for i,x in enumerate(lane,1):c[x]+=1/(60+i)
 return sorted(c,key=lambda x:(-c[x],x))
def score(rows,key):
 p=[r for r in rows if r['targets']];n=len(p)
 return {'n':n,'hitAt1':sum(bool(set(r[key][:1])&set(r['targets'])) for r in p),'hitAt3':sum(bool(set(r[key][:3])&set(r['targets'])) for r in p),
  'meanRecallAt3':round(sum(len(set(r[key][:3])&set(r['targets']))/len(r['targets']) for r in p)/n,5) if n else None,
  'MRR':round(sum(next((1/(i+1) for i,x in enumerate(r[key]) if x in r['targets']),0) for r in p)/n,5) if n else None}
def main():
 t=time.monotonic();proof=verify_files();tok=RestrictedTokenizer();w=Weights();enc=Encoder(w)
 try:
  dv=np.stack([enc.run(tok.encode('passage: '+x[2])) for x in DOCS])
  qv=np.stack([enc.run(tok.encode('query: '+q[2])) for q in Q])
 finally:w.close()
 similarities=qv@dv.T;rows=[]
 for q,s in zip(Q,similarities):
  id,lang,text,expected,kind=q;dense=[DOCS[i][0] for i in sorted(range(len(s)),key=lambda i:(-float(s[i]),DOCS[i][0]))];lex=bm25(text)
  rows.append({'id':id,'query':text,'language':lang,'kind':kind,'targets':list(expected),'bm25':lex,'dense':dense,'hybrid':fuse(lex,dense),'bestDenseScore':round(float(max(s)),7),'abstentionThresholdCalibrated':False})
 summary={g:{k:score(rows if g=='all' else [r for r in rows if r['language']==g],k) for k in ['bm25','dense','hybrid']} for g in ['all','en','he']}
 negative=[{'id':r['id'],'language':r['language'],'bestDenseScore':r['bestDenseScore'],'denseReturnsCandidate':bool(r['dense']),'automaticAbstention':False} for r in rows if not r['targets']]
 report={'scope':'authored fictional bilingual diagnostics; small, not independent and not Torah capability','corpusPin':pin(DOCS),'queryPin':pin(Q),'artifactRevision':proof['revision'],'documents':len(DOCS),'queries':len(Q),'positiveQueries':sum(bool(q[3]) for q in Q),'negativeQueries':len(negative),'scores':summary,'negative':negative,'rows':rows,'actualPinnedWeightsExecuted':True,'officialRuntimeParityVerified':False,'rankable':False,'realTorahDataSent':False,'localEncodedInputs':len(DOCS)+len(Q),'actualRemoteProviderCalls':0,'paidUsd':0,'seconds':round(time.monotonic()-t,3)}
 (P/'e5-expanded-synthetic-diagnostic.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
 print(json.dumps(summary,indent=2),negative)
if __name__=='__main__':main()
