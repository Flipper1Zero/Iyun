"""Private review sequencing only; no permission, gold or run approval."""
import csv,json,re
from collections import Counter,defaultdict
from pathlib import Path

def require(ok,message):
    if not ok: raise ValueError(message)
def scope_key(s):
    return (s['scope'],s['digest'],s['title'],s['edition'])
def sequence(questions,sources):
    by=defaultdict(list); seen=set()
    require(len({q['id'] for q in questions})==len(questions),'duplicate question')
    known={q['id'] for q in questions}
    for s in sources:
        k=scope_key(s)
        require(k not in seen and bool(re.fullmatch(r'[0-9a-f]{64}',s['digest'])),'bad source scope')
        seen.add(k)
        require(s['metadataExactDigestVerified'] is True and s['originDiscrepancy'] is not True,'unverified provenance')
        require(all(s[k] is False for k in ('localInferenceAllowed','providerTransferAllowed','trainingAllowed')),'unexpected activated source')
        require(set(s['questions'])<=known,'unknown question source')
        for q in s['questions']:by[q].append(s)
    selected=set(); todo=[]; deferred=[]
    for q in questions:
        id=q['id']
        require(q['goldApproved'] is False and q['eligibleForRun'] is False,'unexpected active question')
        require(by[id],'missing source mapping')
        if q['scopeHold']:
            deferred.append({'id':id,'reason':'Question scope hold requires revision and re-review'})
            continue
        licenses=tuple(sorted({s['declaredLicense'] for s in by[id]}))
        tier=0 if licenses==('Public Domain',) else 1 if 'CC-BY-SA' not in licenses else 2
        todo.append((tier,id,q,licenses))
    rows=[]
    # Reuse exact edition reviews where possible, without treating a license label as clearance.
    while todo:
        tier,id,q,licenses=min(todo,key=lambda v:(v[0],len({scope_key(s) for s in by[v[1]]}-selected),v[2]['claimCount'],v[1]))
        todo.remove((tier,id,q,licenses))
        keys={scope_key(s) for s in by[id]}
        rows.append({'reviewOrder':len(rows)+1,'id':id,'proposalPin':q['proposalPin'],'priorityTier':tier,
                     'declaredLicenses':list(licenses),'claimCount':q['claimCount'],
                     'sourceScopes':len(keys),'newScopesForReview':len(keys-selected),
                     'sourceScopeKeys':[list(k) for k in sorted(keys)],
                     'rightsApproved':False,'expertGoldApproved':False,'modelFacing':False,'eligibleForRun':False})
        selected|=keys
    return {'scope':'private reviewer workload order, not a blind holdout, license clearance, or model run approval',
            'questions':len(questions),'orderedReviewCandidates':len(rows),'scopeHeld':len(deferred),
            'declaredPublicDomainOnlyUnheld':sum(r['priorityTier']==0 for r in rows),
            'declaredPublicDomainOnlyScopes':len({tuple(k) for r in rows if r['priorityTier']==0 for k in r['sourceScopeKeys']}),
            'rightsApproved':0,'expertGoldApproved':0,'actualModelCalls':0,'spentUSD':0,
            'items':rows,'deferred':sorted(deferred,key=lambda x:x['id'])}
def main():
    q=json.loads(Path('question-coverage-ledger.json').read_text())['questions']
    s=json.loads(Path('source-rights-triage.json').read_text())['sources']
    report=sequence(q,s)
    Path('prioritized-review-queue.json').write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n')
    fields=['reviewOrder','id','proposalPin','priorityTier','declaredLicenses','claimCount','sourceScopes','newScopesForReview','rightsApproved','expertGoldApproved','modelFacing','eligibleForRun']
    with open('prioritized-review-queue.csv','w') as f:
        out=csv.DictWriter(f,fieldnames=fields,extrasaction='ignore');out.writeheader()
        for r in report['items']:out.writerow({**r,'declaredLicenses':'; '.join(r['declaredLicenses'])})
    print({k:v for k,v in report.items() if k not in ('items','deferred')})
if __name__=='__main__':main()
