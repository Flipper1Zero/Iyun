"""Never promote automatically from model-visible development outputs."""
import json
from pathlib import Path

def gate(ret,plain,assisted,full):
 if any(x.get('goldApproved')!=0 or x.get('rankable') is not False for x in (ret,plain,assisted,full)):raise ValueError('unexpected scope escalation')
 decisions=[]
 for r in plain['results']:
  reasons=['independent semantic review absent','development-visible question; no holdout','official runtime parity absent']
  if r.get('finish')!='stop':reasons.append('incomplete generation')
  if not r.get('possibleCitationLabels'):reasons.append('missing candidate citation labels')
  decisions.append({'case':r['case'],'condition':'oracle','status':'quarantine','reasons':reasons})
 for r in assisted['results']:
  reasons=['independent semantic review absent','development-visible question; no holdout','official runtime parity absent']
  if r.get('stop')!='stop':reasons.append('incomplete generation')
  if not r.get('literalMarkerMentions'):reasons.append('required exact marker absent from response')
  decisions.append({'case':r['case'],'condition':'oracle-plus-marker','status':'quarantine','reasons':reasons})
 return {'scope':'release guard; evaluation results cannot self-promote','publishAllowed':False,'trainAllowed':False,'remoteTransferAllowed':False,'productionGenerationAllowed':False,'benchmarkRankingAllowed':False,'approvedIndependentGold':0,'privateApprovedSourceScopes':ret['sourceApprovedForLocalDevelopment'],'decisions':decisions}
if __name__=='__main__':
 d=Path(__file__).parent
 inputs=[json.loads((d/f).read_text()) for f in ('actual-pd-retrieval-report.json','actual-pd-qwen-report.json','actual-pd-marker-assisted-report.json','full-scope-retrieval-report.json')]
 (d/'release-gate-result.json').write_text(json.dumps(gate(*inputs),indent=2)+'\n')
