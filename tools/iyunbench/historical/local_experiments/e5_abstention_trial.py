"""Synthetic development-family split for real local E5 abstention diagnostics.
Original invented scenarios only. No gold Torah or production confidence threshold.
"""
import hashlib,json,itertools,math,time
from pathlib import Path
import numpy as np
import native_e5 as base
from hebrew_e5_preflight import ConservativeHebrewTokenizer,strip_hebrew_marks,require
HERE=Path(__file__).resolve().parent
# Fixed independent topic families by split; positives vs absent concepts explicitly labelled.
# English docs paired with Hebrew renderings; not translations of external protected text.
SETS={
 'calibration':[
 ('C1','The red lantern is stored on the second shelf.','הפנס האדום נמצא במדף השני.','Where is the red lantern kept?','איפה הפנס האדום?','Who bought the red lantern?','מי קנה את הפנס האדום?'),
 ('C2','A rabbit runs around the empty garden every morning.','ארנב רץ בגן הריק בכל בוקר.','Which animal runs around the garden?','איזו חיה רצה בגן?','What does the rabbit eat?','מה הארנב אוכל?'),
 ('C3','The museum ticket costs six silver coins.','הכרטיס למוזיאון עולה שישה מטבעות כסף.','How much does the museum ticket cost?','כמה עולה הכרטיס למוזיאון?','When does the museum close?','מתי המוזיאון נסגר?'),
 ('C4','The orange umbrella belongs to a visitor named Sam.','המטרייה הכתומה שייכת למבקר בשם סם.','Who owns the orange umbrella?','למי שייכת המטרייה הכתומה?','Where was the umbrella made?','איפה יוצרה המטרייה?'),
 ('C5','The carpenter cuts a pine board into four equal parts.','הנגר חותך לוח אורן לארבעה חלקים שווים.','How many pieces does the carpenter cut?','לכמה חלקים הנגר חותך את הלוח?','What is the length of the board?','מה אורך הלוח?'),
 ('C6','The singer practices in the basement at sunset.','הזמר מתאמן במרתף בשקיעה.','Where does the singer practice?','איפה הזמר מתאמן?','What song is the singer practicing?','איזה שיר הזמר מתרגל?'),
 ],
 'validation':[
 ('V1','The purple bicycle has a basket behind its seat.','לאופניים הסגולים יש סל מאחורי המושב.','Where is the basket on the purple bicycle?','איפה הסל באופניים הסגולים?','Who repaired the purple bicycle?','מי תיקן את האופניים הסגולים?'),
 ('V2','The gardener plants yellow flowers near the stone bench.','הגנן שותל פרחים צהובים ליד ספסל האבן.','What does the gardener plant?','מה הגנן שותל?','How many flowers does the gardener plant?','כמה פרחים הגנן שותל?'),
 ('V3','The little clock stops at seven when its battery is empty.','השעון הקטן נעצר בשבע כשהסוללה ריקה.','At what time does the little clock stop?','באיזו שעה השעון הקטן נעצר?','What brand is the little clock?','מאיזו חברה השעון הקטן?'),
 ('V4','The green notebook contains three blank pages at the end.','במחברת הירוקה יש שלושה עמודים ריקים בסוף.','How many blank pages remain in the green notebook?','כמה עמודים ריקים יש במחברת הירוקה?','What is written on the first page?','מה כתוב בעמוד הראשון?'),
 ('V5','The painter uses a long brush to color the fence white.','הצייר משתמש במברשת ארוכה לצביעת הגדר בלבן.','What color is the fence painted?','באיזה צבע צובעים את הגדר?','How much does the painter earn?','כמה הצייר מרוויח?'),
 ('V6','The ferry crosses the river only on windy afternoons.','המעבורת חוצה את הנהר רק אחר הצהריים כשיש רוח.','When does the ferry cross the river?','מתי המעבורת חוצה את הנהר?','How many people can the ferry carry?','כמה אנשים המעבורת יכולה לשאת?'),
 ]}
OPEN_NEG={'calibration':['Where is the telescope?','מי זכה בתחרות השחמט?'],'validation':['What color is the castle roof?','כמה כוכבים יש בדגל?']}
FIXTURE_PIN='dcf49b4a2ddc5fdf7509b9f1b6e5db877b3965525afdc844740206101318830f'
def fixture_pin():return hashlib.sha256(json.dumps({'sets':SETS,'open':OPEN_NEG},ensure_ascii=False,sort_keys=True,separators=(',',':')).encode()).hexdigest()
def compute_rows(split,embedded):
 rows=SETS[split]; pool={r[0]:{l:embedded('passage: '+r[j]) for l,j in [('en',1),('he',2)]} for r in rows}
 qs=[]
 for r in rows:
  for expected,q,lang,kind in ((r[0],r[3],'en','positive'),(r[0],r[4],'he','positive'),(None,r[5],'en','hard-absent'),(None,r[6],'he','hard-absent')):qs.append((expected,q,lang,kind))
 for i,q in enumerate(OPEN_NEG[split]):qs.append((None,q,'en' if i==0 else 'he','open-absent'))
 out=[]
 for expected,q,lang,kind in qs:
  emb=embedded('query: '+q);rank=[]
  # Max across each exact bilingual mate; two languages are one candidate, not duplicate hits.
  for ident,pair in pool.items():rank.append((max(float(emb@v) for v in pair.values()),ident))
  rank.sort(key=lambda x:(-x[0],x[1]));top=rank[0][0];margin=top-rank[1][0];out.append({'expected':expected,'language':lang,'kind':kind,'topId':rank[0][1],'topScore':top,'margin':margin,'correctTop':expected is not None and rank[0][1]==expected,'rank':next((i for i,(_,id) in enumerate(rank,1) if id==expected),None),'querySHA256':hashlib.sha256(q.encode()).hexdigest()})
 return out
def stats(rows,threshold,margin):
 accepted=[r for r in rows if r['topScore']>=threshold and r['margin']>=margin];positive=[r for r in rows if r['expected'] is not None];negative=[r for r in rows if r['expected'] is None]
 return {'positives':len(positive),'negatives':len(negative),'accepted':len(accepted),'correctAccepted':sum(r['correctTop'] for r in accepted),'wrongPositiveAccepted':sum(r['expected'] is not None and not r['correctTop'] for r in accepted),'absentAccepted':sum(r['expected'] is None for r in accepted),'positiveAbstained':sum(r['expected'] is not None and not (r['topScore']>=threshold and r['margin']>=margin) for r in rows),'unfilteredHit1':sum(r['correctTop'] for r in positive),'hardAbsentAccepted':sum(r['kind']=='hard-absent' for r in accepted)}
def choose(cal):
 # Only calibration scores used; fixed candidate grid and tie policy. Allow no incorrect accepted outcomes.
 opts=[]
 for t,m in itertools.product([.65,.70,.75,.80,.85,.90,.95,1.01],[0.,.02,.04,.06,.08,.10,.15,.25]):
  s=stats(cal,t,m)
  if s['wrongPositiveAccepted']==s['absentAccepted']==0:opts.append((s['correctAccepted'],t,m))
 return max(opts,key=lambda x:(x[0],x[1],x[2]))[1:]
def main():
 require(fixture_pin()==FIXTURE_PIN,'fixture changed');proof=base.verify_files();tok=ConservativeHebrewTokenizer();w=base.Weights();enc=base.Encoder(w);start=time.monotonic();cache={}
 allowed={'passage: '+r[i] for rows in SETS.values() for r in rows for i in (1,2)}|{'query: '+r[i] for rows in SETS.values() for r in rows for i in (3,4,5,6)}|{'query: '+q for neg in OPEN_NEG.values() for q in neg}
 def emb(text):
  require(text in allowed,'only pinned fictional fixture');
  if text not in cache:cache[text]=enc.run(tok.encode(text))
  return cache[text]
 try:
  cal=compute_rows('calibration',emb);threshold,margin=choose(cal);validation=compute_rows('validation',emb);a=stats(cal,threshold,margin);b=stats(validation,threshold,margin);result={'scope':'visible synthetic development family split; no gold or real Torah test','fixturePin':FIXTURE_PIN,'artifactProof':proof,'thresholdFromCalibrationOnly':threshold,'marginFromCalibrationOnly':margin,'calibration':a,'validation':b,'calibrationRows':cal,'validationRows':validation,'encodedInputs':len(cache),'elapsedSeconds':round(time.monotonic()-start,3),'officialRuntimeParityVerified':False,'candidateTorahSourceApproved':0,'goldApproved':0,'modelFacingTorah':False,'productionThresholdApproved':False,'remoteCalls':0,'paidUsd':0,'rankable':False}
  (HERE/'e5-abstention-trial-report.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n');print({k:result[k] for k in ('encodedInputs','elapsedSeconds','thresholdFromCalibrationOnly','marginFromCalibrationOnly','calibration','validation')})
 finally:w.close()
if __name__=='__main__':main()
