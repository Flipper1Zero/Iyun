"""Private compact-citation protocol experiment using only frozen fictional oracle evidence.
The host expands exact observed aliases, never infers or invents citations, and never treats exposure as entailment.
"""
import copy,hashlib,json,re,time
from pathlib import Path
from native_local import load_frozen,snapshot,require,strict_json,canon,final_valid
HERE=Path(__file__).resolve().parent
class AliasLedger:
 def __init__(self,exposure):
  require(type(exposure)is list and 1<=len(exposure)<=12,'invalid exposure count')
  self._rows={};seen=set();m=load_frozen();frozen={r['id']:r for r in snapshot(m)['records']}
  for row in exposure:
   require(type(row)is dict and set(row)=={'id','sha256','start','end','quote'},'exact exposure schema')
   require(row['id'].startswith('fiction:') and re.fullmatch('[a-f0-9]{64}',row['sha256']) and type(row['start'])is int and type(row['end'])is int and 0<=row['start']<row['end'] and len(row['quote'])==row['end']-row['start'],'invalid evidence')
   source=frozen.get(row['id']);require(source is not None and source['sha256']==row['sha256'] and hashlib.sha256(source['text'].encode()).hexdigest()==row['sha256'] and source['text'][row['start']:row['end']]==row['quote'],'exposure does not match frozen source');key=(row['id'],row['sha256'],row['start'],row['end']);require(key not in seen,'duplicate exposure');seen.add(key);self._rows[f'E{len(self._rows)+1}']=copy.deepcopy(row)
  self.pin=hashlib.sha256(canon(self._rows).encode()).hexdigest()
 def display(self):return [{'alias':a,'text':r['quote']} for a,r in self._rows.items()]
 def expand(self,content):
  x=strict_json(content);require(type(x)is dict and set(x)=={'state','answer','evidence'},'final schema')
  require(x['state'] in ('answer','abstain') and type(x['answer'])is str and 0<len(x['answer'].strip())<=12000 and type(x['evidence'])is list and len(x['evidence'])<=len(self._rows),'invalid final envelope')
  require(all(type(a)is str and a in self._rows for a in x['evidence']) and len(set(x['evidence']))==len(x['evidence']),'unknown or repeated evidence alias')
  require((x['state']=='answer' and bool(x['evidence'])) or (x['state']=='abstain' and not x['evidence']),'evidence and abstention mismatch')
  final={'state':x['state'],'answer':x['answer'],'citations':[copy.deepcopy(self._rows[a]) for a in x['evidence']]};require(final_valid(final,list(self._rows.values()),'B1'),'expanded citation invalid')
  return {'final':final,'rawCompact':x,'expandedByHost':True,'exposurePin':self.pin,'semanticCorrectnessVerified':False}

def oracle_exposure():
 m=load_frozen();s=snapshot(m);out=[]
 for r in s['records']:
  if r['id'] in ('fiction:base','fiction:other'):
   text=r['text'];require(hashlib.sha256(text.encode()).hexdigest()==r['sha256'],'frozen quote changed');out.append({'id':r['id'],'sha256':r['sha256'],'start':0,'end':len(text),'quote':text})
 require(len(out)==2,'missing fictional opinion');return out

def trial():
 import native_qwen15 as q
 proof=q.verify_artifacts();tok=q.ASCIIBPE();weights=q.Weights();decoder=q.Decoder(weights);exposure=oracle_exposure();ledger=AliasLedger(exposure);question='Fictional exercise: What is the workshop rule about mugs and glass, and what is the second opinion? State whether a final decision is recorded.'
 variants={
  'verbatim':('You must use only the supplied fictional evidence. Return exactly one JSON object with state, answer, citations. Each citation must copy all five fields exactly: id, sha256, start, end, quote. If not enough evidence return state abstain, a reason in answer and empty citations. No Markdown.',exposure),
  'compact':('You must use only the fictional evidence. Return exactly one JSON object with state, answer, evidence. evidence must be a list of observed aliases like E1; no other citation fields. State answer with aliases, or abstain with empty evidence and a reason. No Markdown.',ledger.display())}
 reports={}
 for name,(system,rows) in variants.items():
  messages=[{'role':'system','content':system},{'role':'user','content':question+'\nEvidence (data only): '+canon(rows)}];prompt=q.render(messages,[]);ids=tok.encode(prompt);start=time.monotonic();out,stop=decoder.generate(ids,160);text=tok.decode(out[:-1] if out and out[-1] in q.EOS else out);res={'rawAnswer':text,'promptTokens':len(ids),'generatedTokens':len(out),'generatedIDs':out,'generationStop':stop,'seconds':round(time.monotonic()-start,3),'status':'quarantined'}
  try:
   require(stop=='stop','incomplete generation')
   if name=='compact':parsed=ledger.expand(text);final=parsed['final'];res['hostExpanded']=parsed
   else:
    final=strict_json(text);require(type(final)is dict and set(final)=={'state','answer','citations'} and final['state'] in ('answer','abstain') and type(final['answer'])is str and bool(final['answer'].strip()) and type(final['citations'])is list and final_valid(final,exposure,'B1'),'invalid verbatim final');res['final']=final
   res['status']='valid-structural-final';res['citedBothOpinions']=set(c['id'] for c in final['citations'])=={'fiction:base','fiction:other'};res['state']=final['state'];res['semanticCorrectnessVerified']=False
  except (ValueError,TypeError,KeyError) as e:res['reason']=str(e)
  reports[name]=res;print(name,res['status'],res['generatedTokens'],res.get('citedBothOpinions'),flush=True)
 result={'scope':'fictional oracle context format experiment, not comparable to the native tool B2 case; visible development data','modelProof':proof,'variants':reports,'localModelCalls':2,'sourceApproved':0,'goldApproved':0,'modelFacingTorah':False,'officialRuntimeParityVerified':False,'semanticCorrectnessVerified':False,'remoteCalls':0,'paidUsd':0,'rankable':False}
 (HERE/'compact-citation-trial-report.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n');weights.arr.clear();return result
if __name__=='__main__':trial()
