import copy, sys, unittest
from pathlib import Path
from build_draft_bank import make,verify,canon,GENRES
import os
INPUTS=Path(os.environ.get('CHECKPOINTS',Path(__file__).resolve().parent.parent/'private-data/checkpoints'))
class TestDraftBank(unittest.TestCase):
 @classmethod
 def setUpClass(cls):cls.bank,*cls.inputs=make(INPUTS)
 def mutated(self,change):
  b=copy.deepcopy(self.bank);change(b)
  with self.assertRaises(ValueError):verify(b,*self.inputs)
 def test_exact_counts_and_clean_verify(self):
  b=self.bank
  self.assertEqual(len(b['contentCandidates']),40)
  self.assertEqual(len(b['operationalControls']),102)
  self.assertEqual(len(set(x['genre'] for x in b['contentCandidates'])),7)
  self.assertEqual(verify(b,*self.inputs)['status'],'passed_metadata_only')
 def test_deterministic(self):
  b,*_=make(INPUTS)
  self.assertEqual(canon(b),canon(self.bank))
 def test_reject_fake_source(self):
  self.mutated(lambda b:b['contentCandidates'][0]['sourcePin'].__setitem__('sourceSHA256','0'*64))
 def test_reject_wrong_edition(self):
  self.mutated(lambda b:b['contentCandidates'][0]['sourcePin'].__setitem__('edition','A different edition'))
 def test_reject_wrong_quote_hash(self):
  self.mutated(lambda b:b['contentCandidates'][0]['sourcePin'].__setitem__('quoteSHA256','0'*64))
 def test_reject_canonical_ref_claim(self):
  self.mutated(lambda b:b['contentCandidates'][0]['sourcePin'].__setitem__('canonicalReferenceVerified',True))
 def test_reject_false_approval(self):
  self.mutated(lambda b:b['contentCandidates'][0].__setitem__('goldApproved',True))
 def test_reject_duplicate_question(self):
  self.mutated(lambda b:b['contentCandidates'][1].__setitem__('question',b['contentCandidates'][0]['question']))
 def test_reject_duplicate_anchor(self):
  self.mutated(lambda b:b['contentCandidates'][1].__setitem__('sourcePin',b['contentCandidates'][0]['sourcePin']))
 def test_reject_unbound_key(self):
  self.mutated(lambda b:b['operationalKeys'][0].__setitem__('expectedPin',b['operationalKeys'][1]['expectedPin']))
 def test_reject_wrong_negative_status(self):
  self.mutated(lambda b:b['operationalKeys'][-1].__setitem__('expectedStatus','manifest_match'))
if __name__=='__main__':unittest.main(verbosity=2)
