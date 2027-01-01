"""Experimental Hebrew Unicode E5 tokenizer + synthetic fixture, with fail-closed parity checks.
No real Torah source or arbitrary model-facing text. Actual weights are pinned data only.
Official fast/slow tokenizer parity remains a separate gate.
"""
from __future__ import annotations
import hashlib,json,math,re,unicodedata,collections,time
from pathlib import Path
import numpy as np
import native_e5 as base
from native_local import require
HERE=Path(__file__).resolve().parent
# Only explicit Hebrew/ASCII ranges, not presentation forms or bidi control characters.
HEBREW_MARKS=set(chr(i) for i in range(0x591,0x5be))|set('\u05bf\u05c1\u05c2\u05c4\u05c5\u05c7')
HEBREW_PUNCT=set('־׀׃׆׳״')
HEBREW_LETTERS=set(chr(i) for i in range(0x5d0,0x5eb))
ALLOWED_ASCII=set(chr(i) for i in range(32,127))
SPECIAL=('<s>','</s>','<unk>','<mask>','<pad>','▁')
def strip_hebrew_marks(s):return ''.join(c for c in s if c not in HEBREW_MARKS)
def clusters(s):
 out=[]
 for c in s:
  if c in HEBREW_MARKS:
   require(out and out[-1][0] in HEBREW_LETTERS,'floating Hebrew mark')
   require(len(out[-1])<=5,'too many combining marks')
   out[-1]+=c
  else:out.append(c)
 return out
class ConservativeHebrewTokenizer(base.RestrictedTokenizer):
 def prefix_matches(self,raw):
  node=self.offset(self.unit(0));out=[]
  for index,b in enumerate(raw,1):
   i=node^b
   if not 0<=i<len(self.units):break
   u=self.unit(i)
   if (u & 0x800000ff)!=b:break
   node=i^self.offset(u)
   if u&0x100:
    off=self.unit(node)&0x7fffffff
    require(off<len(self.replacements),'charsmap replacement outside table')
    end=self.replacements.find(b'\0',off);require(end>=off,'malformed replacement')
    out.append((index,self.replacements[off:end].decode('utf-8')))
  return out
 def longest(self,text):
  items=[];pos=0
  while pos<len(text):
   rest=text[pos:];raw=rest.encode();m=self.prefix_matches(raw)
   if m:
    n,repl=m[-1];consumed=raw[:n].decode('utf-8');require(rest.startswith(consumed),'normalization boundary mismatch');items.append(repl);pos+=len(consumed)
   else:items.append(rest[0]);pos+=1
  return ''.join(items)
 def grapheme_candidate(self,groups):
  # Conservative comparison with fast precompiled normalizer behavior: no lost suffix.
  pieces=[]
  for chunk in groups:
   raw=chunk.encode();m=self.prefix_matches(raw) if len(raw)<6 else []
   if m:
    n,repl=m[0];require(n==len(raw),'ambiguous prefix may discard Hebrew marks');pieces.append(repl)
   else:pieces.append(''.join(self.normalize_char(c) for c in chunk))
  return ''.join(pieces)
 def normalize(self,text):
  require(type(text)is str and 1<=len(text)<=2000,'input length')
  require(all(c in ALLOWED_ASCII or c in HEBREW_LETTERS or c in HEBREW_MARKS or c in HEBREW_PUNCT for c in text),'unsupported character or control code')
  require(not any(t in text for t in SPECIAL),'reserved token literal')
  require(text.strip()==text and '  ' not in text,'ambiguous whitespace')
  gr=clusters(text);a=self.longest(text);b=self.grapheme_candidate(gr);c=''.join(self.normalize_char(ch) for ch in text)
  require(a==b==c,'fast/slow candidate normalization disagrees')
  require(a.strip()==a and '  ' not in a and a,'normalization changes whitespace')
  # No silently deleted letter, symbol, mark, punctuation, or reordered text; use separate explicit search view.
  require(a==text,'nonidentity normalization requires independent parity review')
  return a
 def _word(self,word):
  # Count optimal paths to final token, rejecting true optimal ambiguities rather than transient ties.
  n=len(word);best=[-math.inf]*(n+1);counts=[0]*(n+1);back=[None]*(n+1);best[0]=0.;counts[0]=1
  for i in range(n):
   if not counts[i]:continue
   for j in range(i+1,min(n,i+self.maxlen)+1):
    p=self.v.get(word[i:j])
    if p is None:continue
    tid,score=p;total=best[i]+score
    if total>best[j]+1e-12:best[j]=total;counts[j]=counts[i];back[j]=(i,tid)
    elif abs(total-best[j])<=1e-12:counts[j]=min(2,counts[j]+counts[i])
  require(counts[n]==1,'unknown or ambiguous optimal unigram path')
  out=[];i=n
  while i:
   previous,tid=back[i];require(previous<i,'bad path');out.append(tid);i=previous
  return out[::-1]
# Original fictional matched data. No source, quotations or actual Torah rules.
DOCS=[('a','The blue lamp hangs next to the wooden door.','המנורה הכחולה תלויה ליד דלת העץ.'),('b','The baker keeps the notebook in the upper drawer.','האופה שומר את המחברת במגירה העליונה.'),('c','The silver key opens the small green box.','המפתח הכסוף פותח את הקופסה הירוקה הקטנה.'),('d','The train leaves the station before sunrise.','הרכבת יוצאת מהתחנה לפני הזריחה.'),('e','The quiet dog sleeps under the kitchen table.','הכלב השקט ישן מתחת לשולחן המטבח.'),('f','The clerk does not allow glass cups into the studio.','הפקיד לא מרשה להכניס כוסות זכוכית לאולפן.')]
QUERIES=[('a','Where is the blue lamp?','איפה המנורה הכחולה?','אֵיפֹה הַמְּנוֹרָה הַכְּחֻלָּה?'),('b','Where does the baker put the notebook?','איפה האופה שם את המחברת?','אֵיפֹה הָאוֹפֶה שָׂם אֶת הַמַּחְבֶּרֶת?'),('c','What opens the green box?','מה פותח את הקופסה הירוקה?','מָה פּוֹתֵחַ אֶת הַקֻּפְסָה הַיְּרֻקָּה?'),('d','When does the train depart?','מתי הרכבת יוצאת?','מָתַי הָרַכֶּבֶת יוֹצֵאת?'),('e','Where does the dog sleep?','איפה הכלב ישן?','אֵיפֹה הַכֶּלֶב יָשֵׁן?'),('f','Does the clerk allow glass cups?','האם הפקיד מרשה כוסות זכוכית?','הַאִם הַפָּקִיד מַרְשֶׁה כּוֹסוֹת זְכוּכִית?'),(None,'What color is the boat?','מה צבע הסירה?','מָה צֶבַע הַסִּירָה?'),(None,'Who won the tennis match?','מי ניצח במשחק הטניס?','מִי נִצֵּחַ בְּמִשְׂחַק הַטֶּנִיס?')]
EXTRA=['query: שלום־עולם','query: ג׳ ג״ג','query: אֱמוּנָה','query: אַבְגָד','query: לא מותר','query: שָׁלוֹם','query: אֶבֶן']
ALLOWED={('passage: '+t) for row in DOCS for t in row[1:]}|{('query: '+t) for row in QUERIES for t in row[1:]}|set(EXTRA)
ALLOWED|={strip_hebrew_marks(t) for t in ALLOWED}
def evaluate(root=base.ART):
 proof=base.verify_files(root);prior=base.RestrictedTokenizer(root);tok=ConservativeHebrewTokenizer(root);weights=base.Weights(Path(root)/'model.safetensors');encoder=base.Encoder(weights);records={};start=time.monotonic()
 def encode(text):
  require(text in ALLOWED,'only pinned fictional prompts')
  if text in records:return records[text]
  try:
   ids=tok.encode(text);v=encoder.run(ids);r={'status':'encoded','ids':ids,'sha256':hashlib.sha256(text.encode()).hexdigest(),'vector':v};
   try: r['previousTokenParity']=prior.encode(text)==ids
   except ValueError:r['previousTokenParity']=None
  except ValueError as e:r={'status':'rejected','reason':str(e),'sha256':hashlib.sha256(text.encode()).hexdigest()}
  records[text]=r;return r
 try:
  docs={lang:{row[0]:encode('passage: '+row[1 if lang=='en' else 2]) for row in DOCS} for lang in ('en','he')}
  obs=[]
  for expected,en,he,pointed in QUERIES:
   for lane,text in [('en',en),('he',he),('pointed',pointed),('pointed-stripped',strip_hebrew_marks(pointed))]:
    q=encode('query: '+text);row={'expected':expected,'lane':lane,'status':q['status']}
    if q['status']=='encoded':
     for lang,values in docs.items():
      scores=sorted(((float(q['vector']@r['vector']),k) for k,r in values.items() if r['status']=='encoded'),reverse=True);row[lang]={'rank':next((i for i,(_,k) in enumerate(scores,1) if k==expected),None),'top':scores[0][0] if scores else None,'topID':scores[0][1] if scores else None}
    else:row['reason']=q['reason']
    obs.append(row)
  for text in EXTRA:encode(text)
  metrics={}
  for lane in ('en','he','pointed','pointed-stripped'):
   rec=[o for o in obs if o['lane']==lane];pos=[o for o in rec if o['expected']];neg=[o for o in rec if not o['expected']];metrics[lane]={'positiveN':len(pos),'encodedPositive':sum(o['status']=='encoded' for o in pos),'crossEnglishHit1':sum(o.get('en',{}).get('rank')==1 for o in pos),'crossHebrewHit1':sum(o.get('he',{}).get('rank')==1 for o in pos),'absentEncoded':sum(o['status']=='encoded' for o in neg),'absentTopScores':[{k:o.get(k,{}).get('top') for k in ('en','he')} for o in neg]}
  serial=[{'inputSHA256':r['sha256'],**{k:v for k,v in r.items() if k not in ('sha256','vector')}} for r in records.values()]
  report={'scope':'original fictional data only, no Torah corpus or actual benchmark; no official tokenizer/runtime parity','weights':proof,'inputs':len(records),'encoded':sum(r['status']=='encoded' for r in records.values()),'rejected':sum(r['status']=='rejected' for r in records.values()),'oldTokenizerParityMatches':sum(r.get('previousTokenParity') is True for r in records.values()),'oldTokenizerParityMismatches':sum(r.get('previousTokenParity') is False for r in records.values()),'metrics':metrics,'queryResults':obs,'observations':serial,'seconds':round(time.monotonic()-start,3),'sourceApproved':0,'goldApproved':0,'modelFacingTorah':False,'remoteCalls':0,'paidUsd':0,'rankable':False}
  print(json.dumps({k:v for k,v in report.items() if k not in ('observations','queryResults','weights')},ensure_ascii=False,indent=2));return report
 finally:weights.close()
if __name__=='__main__':
 out=evaluate();(HERE/'hebrew-e5-preflight-report.json').write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
