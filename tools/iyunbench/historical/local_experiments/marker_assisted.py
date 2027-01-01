"""Second explicit development-only condition: exact literal discourse marker hints.
No answer labels derived from draft gold; markers are lexical patterns, not proven roles.
"""
import json,re,time,resource
from local_torah_pilot import ROOT,sha
from qwen_pd_development import RestrictedUnicodeBPE,make_trials
from native_qwen15 import verify_artifacts,Weights,Decoder,EOS,MAX_CONTEXT,require
# Conventional literal markers only; no case identifiers, answers or expected source label rules.
MARKERS=('וששאלתם','תשובה:','ודקא אמריתו','כתב מאחד','והשיב לי','והשביתי לו','והשבתי לו','השביתי לו','השבתי לו','לא שבקו')
def hints(docs):
 found=[]
 for label,d in zip('ABC',docs):
  for marker in MARKERS:
   for m in re.finditer(re.escape(marker),d['raw']):found.append({'label':label,'literal':marker,'localSpan':[m.start(),m.end()],'sourceSpan':[d['span'][0]+m.start(),d['span'][0]+m.end()]})
 # Remove strictly contained duplicates, never infer speaker role solely from the pattern.
 return [a for a in found if not any(a['label']==b['label'] and b['localSpan'][0]<=a['localSpan'][0] and a['localSpan'][1]<=b['localSpan'][1] and a['localSpan']!=b['localSpan'] for b in found)]
def prompt(tok,q,docs,h):
 p=tok.prompt(q,[(l,d['raw']) for l,d in zip('ABC',docs)])
 marker_line='\n\nLiteral phrase index (not a determination of speaker, meaning, or conclusion):\n'+'\n'.join(x['label']+': '+x['literal'] for x in h)
 directive='\nFor each distinct speaker, first quote the exact Hebrew words showing who is speaking; then give a short English explanation with the excerpt label. If a marker does not prove the question or answer, abstain rather than guess.'
 end='<|im_end|>\n<|im_start|>assistant\n';require(p.endswith(end),'template mismatch');return p[:-len(end)]+marker_line+directive+end

def main():
 art=ROOT/'qwen15-weights';proof=verify_artifacts(art);tok=RestrictedUnicodeBPE(art);w=Weights(art/'model.safetensors');d=Decoder(w);start=time.monotonic();results=[]
 for case,q,docs in make_trials():
  h=hints(docs);p=prompt(tok,q,docs,h);ids=tok.encode(p);require(len(ids)+140<=MAX_CONTEXT,'context cap');tick=time.monotonic();out,finish=d.generate(ids,140);rec={'case':case,'promptSHA256':sha(p),'promptTokens':len(ids),'resultTokens':len(out),'generatedIDs':out,'stop':finish,'literalHints':h,'seconds':round(time.monotonic()-tick,2),'semanticReview':'required; no independent gold'}
  try:
   answer=tok.decode(out[:-1] if out and out[-1] in EOS else out);rec['rawAnswer']=answer;rec['literalMarkerMentions']=[a for a in h if a['literal'] in answer];rec['labelsMentioned']=re.findall(r'\b([ABC])\b',answer)
  except Exception as e:rec['decodeError']=str(e)
  results.append(rec);print(json.dumps(rec,ensure_ascii=False),flush=True)
 (ROOT/'pilot/actual-pd-marker-assisted-report.json').write_text(json.dumps({'scope':'same 2 owner-approved local publisher-PD development cases, oracle excerpts plus literal marker index; not independent test or readily publishable','modelArtifactProof':proof,'localCalls':len(results),'goldApproved':0,'rankable':False,'paidUsd':0,'seconds':round(time.monotonic()-start,2),'peakRSSKiB':resource.getrusage(resource.RUSAGE_SELF).ru_maxrss,'results':results},ensure_ascii=False,indent=2)+'\n')
if __name__=='__main__':main()
