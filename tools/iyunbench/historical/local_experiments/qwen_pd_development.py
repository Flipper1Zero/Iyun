"""Restricted private local generative dev trial. No rank, expert gold, network/spend or production.
Only exact source text linked to the owner-scoped publisher-PD set.
"""
import re,unicodedata,functools,math,json,time,pathlib,hashlib,resource
from native_qwen15 import ASCIIBPE,verify_artifacts,Weights,Decoder,EOS,MAX_CONTEXT,require,MODEL
from local_torah_pilot import prepare,sha,ROOT
from collections import defaultdict

class RestrictedUnicodeBPE(ASCIIBPE):
 # Pinned pattern from tokenizer.json, confined to explicitly permitted range, NFC identity.
 LETTER='A-Za-z\u05d0-\u05ea'; NUMBER='0-9'; ALLOWED=set(chr(i) for i in range(32,127))|set('\n\r\t')|set(chr(i) for i in range(0x591,0x5eb))|set('’‘“”–—…\u00a0׳״')
 PATTERN=re.compile(r"(?i:'s|'t|'re|'ve|'m|'ll|'d)|[^\r\n"+LETTER+NUMBER+r"]?["+LETTER+r"]+|["+NUMBER+r"]| ?[^\s"+LETTER+NUMBER+r"]+[\r\n]*|\s*[\r\n]+|\s+(?!\S)|\s+")
 def __init__(self,root):
  super().__init__(root)
  t=json.loads((pathlib.Path(root)/'tokenizer.json').read_text());p=t['pre_tokenizer']['pretokenizers'][0]
  require(p=={'type':'Split','pattern':{'Regex':r"(?i:'s|'t|'re|'ve|'m|'ll|'d)|[^\r\n\p{L}\p{N}]?\p{L}+|\p{N}| ?[^\s\p{L}\p{N}]+[\r\n]*|\s*[\r\n]+|\s+(?!\S)|\s+"},'behavior':'Isolated','invert':False},'pinned split mismatch')
  for c in self.ALLOWED:
   require((unicodedata.category(c).startswith('L'))==bool(re.fullmatch('['+self.LETTER+']',c)),'restricted letter classification mismatch')
   require((unicodedata.category(c).startswith('N'))==bool(re.fullmatch('['+self.NUMBER+']',c)),'restricted number classification mismatch')
 @functools.lru_cache(maxsize=4096)
 def bpe(self,segment):
  pieces=list(''.join(self.enc[x] for x in segment.encode('utf-8')))
  while len(pieces)>1:
   pairs={(pieces[i],pieces[i+1]) for i in range(len(pieces)-1)};pair=min(pairs,key=lambda p:self.ranks.get(p,math.inf))
   if pair not in self.ranks:break
   nxt=[];i=0
   while i<len(pieces):
    if i+1<len(pieces) and (pieces[i],pieces[i+1])==pair:nxt.append(''.join(pair));i+=2
    else:nxt.append(pieces[i]);i+=1
   pieces=nxt
  require(all(x in self.v for x in pieces),'unmapped BPE piece');return tuple(self.v[x] for x in pieces)
 def encode(self,text):
  require(type(text)is str and 0<len(text)<=50000 and all(c in self.ALLOWED for c in text),'unsupported Unicode input')
  require(unicodedata.normalize('NFC',text)==text,'nonidentity NFC; no silent source modification')
  ids=[]
  for chunk in self.special_re.split(text):
   if not chunk:continue
   if chunk in self.special:ids.append(self.special[chunk]);continue
   segments=self.PATTERN.findall(chunk);require(''.join(segments)==chunk,'tokenizer lost bytes')
   for seg in segments:ids.extend(self.bpe(seg))
  require(self.decode(ids)==text,'tokenizer roundtrip failed');return ids
 def prompt(self,question,snippets):
  parts=[]
  for alias,s in snippets:
   require(all(t not in s for t in self.special),'reserved token in source');parts.append(alias+': '+s)
  require(all(t not in question for t in self.special),'reserved token in question')
  return '<|im_start|>system\nYou are studying historical Torah texts. Answer the question in English, using only the exact excerpts supplied. Cite the passage labels A, B, C. If evidence is insufficient, say so. Do not issue a practical ruling. Keep the answer under 70 words.<|im_end|>\n<|im_start|>user\nQuestion: '+question+'\n\nExcerpts:\n'+'\n\n'.join(parts)+'<|im_end|>\n<|im_start|>assistant\n'

def make_trials():
 scopes,docs,queries,_=prepare();q={r['case']:r['raw'] for r in queries if r['lane']=='en'};trials=[]
 for scope in scopes:
  case=scope['case'];windows=[]
  for idx in range(3):
   same=[d for d in docs if d['case']==case and idx in d['expectedAnchorIndexes']];require(same,'missing anchor candidate');item=same[0];windows.append(item)
  trials.append((case,q[case],windows))
 return trials

def main():
 art=ROOT/'qwen15-weights';proof=verify_artifacts(art);tok=RestrictedUnicodeBPE(art);old=ASCIIBPE(art)
 ascii_cases=['A mug is blue.','<|im_start|>user\nWhat? 123\n<|im_end|>','I\'m asking, don\'t guess.','A  B\n\n   C!'];require(all(tok.encode(s)==old.encode(s) for s in ascii_cases),'ASCII parity mismatch')
 for s in ['שלום עולם','מכתב ר\' מאיר 1.','רבי אמר: לא.','<|im_start|>user\nשלום<|im_end|>']:
  require(tok.decode(tok.encode(s))==s,'Unicode roundtrip failed')
 trials=make_trials();prepared=[];results=[];start=time.monotonic()
 for case,question,docs in trials:
  snippets=[(label,d['raw']) for label,d in zip('ABC',docs)];prompt=tok.prompt(question,snippets)
  try:
   ids=tok.encode(prompt);require(len(ids)+112<=MAX_CONTEXT,'context exceeded');prepared.append((case,docs,prompt,ids))
  except ValueError as e:results.append({'case':case,'status':'rejected_before_inference','reason':str(e)})
 if prepared:
  w=Weights(art/'model.safetensors');d=Decoder(w)
  for case,docs,prompt,ids in prepared:
   tick=time.monotonic();out,finish=d.generate(ids,112);record={'case':case,'status':'executed_unreviewed','promptSHA256':sha(prompt),'promptTokens':len(ids),'generatedIDs':out,'generatedTokens':len(out),'finish':finish,'evidence':[{'label':label,**{k:v for k,v in row.items() if k not in ('raw','view','tokenCount')}} for label,row in zip('ABC',docs)],'seconds':round(time.monotonic()-tick,2)}
   try:
    raw=tok.decode(out[:-1] if out and out[-1] in EOS else out);record['rawAnswer']=raw;record['possibleCitationLabels']=re.findall(r'\b([ABC])\b',raw);record['semanticReview']='required; unscored'
   except Exception as err:record['decodeError']=str(err);record['status']='quarantined_decode_failure'
   results.append(record);print(json.dumps(record,ensure_ascii=False),flush=True)
 report={'scope':'owner-approved two exact publisher-PD editions, local oracle-style development test, not independent benchmark, no external transfer/training','artifactProof':proof,'officialRuntimeParityVerified':False,'restrictedASCIIPreviousParity':len(ascii_cases),'unicodeRoundtripCases':4,'attempts':len(trials),'actualLocalCalls':len(prepared),'goldApproved':0,'semanticScores':None,'results':results,'peakRssKiB':resource.getrusage(resource.RUSAGE_SELF).ru_maxrss,'seconds':round(time.monotonic()-start,2),'paidUsd':0,'rankable':False}
 (ROOT/'pilot/actual-pd-qwen-report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
if __name__=='__main__':main()
