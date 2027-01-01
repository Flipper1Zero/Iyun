"""Create source-grounded private answer proposals; no activation or gold."""
import sys,json
from pathlib import Path
ROOT=Path(__file__).resolve().parent.parent
sys.path.insert(0,str(ROOT/'iyunbench-gold-review'))
from draft_gold import sha,pin,require,anchor
from pilot_gold import P
from review_packet import verify,inputs
from opening_specs import S,HOLDS

def build():
 raw=(ROOT/'iyunbench-v9/reports/private-review-packets.json').read_bytes()
 require(sha(raw)==P,'packet pin changed')
 allq={q['id']:q for q in json.loads(raw)['items']}
 previous=json.load(open(ROOT/'iyunbench-gold-review/private-pilot-answer-proposals.json'))['items']
 require(not set(S)&{q['id'] for q in previous},'duplicate question with prior proposals')
 out=[]
 errors=[]
 for qid,entries in S.items():
  q=allq[qid];require(q['modelFacing'] is False and q['eligibleForRun'] is False,'unexpected activation')
  claims=[]
  for i,(refs,t) in enumerate(entries):
   anchors=[]
   for src_i,seg_i,cue in refs:
    src=q['sources'][src_i];s=src['segments'][seg_i];require(src['rightsApproved'] is False,'source activated')
    scope='targeted-section' if s.get('candidateSectionRef') else 'full-edition'
    seg={'text':s['text'],'segmentSHA256':s['sha256'],'fileSHA256':src['sha256'],'title':src['title'],'edition':src['edition'],'id':pin([src['sha256'],s['rawCoordinates']]),'rawCoordinates':s['rawCoordinates']}
    try:a=anchor(seg,cue)
    except ValueError as e:errors.append((qid,i+1,src_i,seg_i,str(e)));continue
    anchors.append({**a,'sourceScope':scope,'candidateRef':s.get('ref') or s.get('candidateSectionRef'),'sourceDigestKind':'targeted-text-array-hash' if scope=='targeted-section' else 'edition-file-hash','sourceSHA256':src['sha256']})
   claims.append({'id':f'c{i+1}','draftClaim':t,'evidenceAnchors':anchors,'approved':False,'requiresIndependentSupportReview':True})
  obj={'id':qid,'question':q['question'],'sourceFamily':q['sourceFamily'],'inputPacketPin':q['packetPin'],'answerDraft':'\n'.join(x['draftClaim'] for x in claims),'claimDrafts':claims,'priorRubricObligations':q['criteria'],'criticalPitfallsDraft':q['criticalPitfalls'],'scopeReviewHold':HOLDS.get(qid),'reviewer1':None,'reviewer2':None,'adjudicator':None,'sourcePermission':None,'semanticApproved':False,'eligibleForRun':False,'modelFacing':False,'trainingAllowed':False,'gold':None}
  out.append({**obj,'proposalPin':pin(obj)})
 if errors:
  for e in errors:print(e)
  raise ValueError('cue errors')
 r=verify(out,inputs());r['scopeReviewHolds']=sum(x['scopeReviewHold'] is not None for x in out);r['modelCalls']=0
 return out,r

if __name__=='__main__':
 out,r=build()
 Path('private-opening-answer-proposals.json').write_text(json.dumps({'scope':'Private review-only answer drafts. No gold, model exposure or training.','summary':r,'items':out},ensure_ascii=False,indent=2)+'\n')
 print(r)
