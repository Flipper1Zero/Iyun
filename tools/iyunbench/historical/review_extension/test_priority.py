import copy, unittest, json
from pathlib import Path
from pilot_priority import sequence
class Priority(unittest.TestCase):
    def setUp(self):
        self.q=json.loads(Path('question-coverage-ledger.json').read_text())['questions']
        self.s=json.loads(Path('source-rights-triage.json').read_text())['sources']
    def test_partition(self):
        r=sequence(self.q,self.s)
        self.assertEqual((r['questions'],r['orderedReviewCandidates'],r['scopeHeld']),(139,90,49))
        self.assertEqual(r['declaredPublicDomainOnlyUnheld'],20)
        self.assertEqual(len({x['id'] for x in r['items']+r['deferred']}),139)
    def test_never_grants(self):
        r=sequence(self.q,self.s)
        for x in r['items']:
            self.assertFalse(any(x[k] for k in ['rightsApproved','expertGoldApproved','modelFacing','eligibleForRun']))
        self.assertEqual(r['actualModelCalls'],0)
    def test_held_never_prioritized(self):
        r=sequence(self.q,self.s)
        self.assertFalse(set(x['id'] for x in r['items']) & {q['id'] for q in self.q if q['scopeHold']})
    def test_order_deterministic(self):
        a=sequence(self.q,self.s);b=sequence(self.q[::-1],self.s[::-1])
        self.assertEqual(a,b)
    def test_unverified_scope_rejected(self):
        s=copy.deepcopy(self.s);s[0]['metadataExactDigestVerified']=False
        with self.assertRaises(ValueError):sequence(self.q,s)
    def test_activated_scope_rejected(self):
        s=copy.deepcopy(self.s);s[0]['trainingAllowed']=True
        with self.assertRaises(ValueError):sequence(self.q,s)
    def test_missing_scope_rejected(self):
        with self.assertRaises(ValueError):sequence(self.q,[])
    def test_activated_gold_rejected(self):
        q=copy.deepcopy(self.q);q[0]['goldApproved']=True
        with self.assertRaises(ValueError):sequence(q,self.s)
if __name__=='__main__':unittest.main()
