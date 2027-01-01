"""Fictional public tests: no actual Torah review records or model weights."""
import json
import tempfile
import unittest
from pathlib import Path
import evidence as e
import ledger as l

class PublicEvidenceTests(unittest.TestCase):
    def test_signed_operator_envelope(self):
        key=bytes(range(32))
        body={"fixture":True,"rankable":False}
        self.assertEqual(l.unwrap(key,l.sign(key,body)),body)
        with self.assertRaises(e.Invalid):l.unwrap(b'x'*32,l.sign(key,body))
    def test_duplicate_json_rejected(self):
        with self.assertRaises(e.Invalid):e.load_json('{"a":1,"a":2}')
    def test_nonfinite_rejected(self):
        with self.assertRaises(e.Invalid):e.load_json('{"x":NaN}')
    def test_plan_remains_unranked(self):
        h='a'*64
        baseline={'generation':{'model_label':'fictional','model_revision':'fixture','model_sha256':h,'model_files':{},'local_unreviewed_generation_plan':[{'case':'fictional','condition':'closed','source_sha256':h,'prompt_sha256':h}]}}
        plan=l.build_plan(baseline,h,'b'*32,2)
        self.assertEqual(len(plan['slots']),2)
        self.assertFalse(plan['policy']['rankable'])
        self.assertFalse(plan['policy']['gold_approved'])
        signed=l.sign(b'x'*32,plan)
        self.assertEqual(l.verify_plan(b'x'*32,signed,baseline,h),plan)
    def test_budget_and_rankability_rejected(self):
        with self.assertRaises(e.Invalid):e.readonly_report({'goldApproved':1,'rankable':False,'paidUsd':0})
        with self.assertRaises(e.Invalid):e.readonly_report({'goldApproved':0,'rankable':True,'paidUsd':0})
    def test_missing_private_inputs_fail_closed(self):
        import local_runner as r
        with tempfile.TemporaryDirectory() as d:
            with self.assertRaises(e.Invalid):r.verify_source_intake(Path(d),b'a'*32,'b'*64)

if __name__=='__main__':unittest.main()
