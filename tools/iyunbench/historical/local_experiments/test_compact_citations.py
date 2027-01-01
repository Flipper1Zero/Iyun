import unittest,copy,json
from compact_citations import *
class Alias(unittest.TestCase):
 def setUp(self):self.exposure=oracle_exposure();self.ledger=AliasLedger(self.exposure)
 def test_display(self):self.assertEqual(len(self.ledger.display()),2);self.assertEqual(set(self.ledger.display()[0]),{'alias','text'})
 def test_expansion_exact(self):
  r=self.ledger.expand('{"state":"answer","answer":"Fictional content","evidence":["E1","E2"]}');self.assertEqual(r['final']['citations'],self.exposure);self.assertFalse(r['semanticCorrectnessVerified'])
 def test_unknown_alias(self):
  with self.assertRaises(ValueError):self.ledger.expand('{"state":"answer","answer":"A","evidence":["E3"]}')
 def test_duplicate_alias(self):
  with self.assertRaises(ValueError):self.ledger.expand('{"state":"answer","answer":"A","evidence":["E1","E1"]}')
 def test_no_citations(self):
  with self.assertRaises(ValueError):self.ledger.expand('{"state":"answer","answer":"A","evidence":[]}')
 def test_abstention(self):self.assertEqual(self.ledger.expand('{"state":"abstain","answer":"not enough","evidence":[]}')['final']['citations'],[])
 def test_abstain_with_evidence_rejected(self):
  with self.assertRaises(ValueError):self.ledger.expand('{"state":"abstain","answer":"A","evidence":["E1"]}')
 def test_extra_fields_rejected(self):
  with self.assertRaises(ValueError):self.ledger.expand('{"state":"answer","answer":"A","evidence":["E1"],"invented":"source"}')
 def test_duplicate_key_rejected(self):
  with self.assertRaises(ValueError):self.ledger.expand('{"state":"answer","state":"abstain","answer":"A","evidence":[]}')
 def test_mutation_isolation(self):
  a=self.ledger.expand('{"state":"answer","answer":"A","evidence":["E1"]}');a['final']['citations'][0]['quote']='tampered';b=self.ledger.expand('{"state":"answer","answer":"A","evidence":["E1"]}');self.assertEqual(b['final']['citations'][0],self.exposure[0])
 def test_prechecked_frozen_source(self):
  r=copy.deepcopy(self.exposure);r[0]['id']='real:source';
  with self.assertRaises(ValueError):AliasLedger(r)
 def test_tampered_fictional_quote(self):
  r=copy.deepcopy(self.exposure);r[0]['quote']='x'+r[0]['quote'][1:];
  with self.assertRaises(ValueError):AliasLedger(r)
 def test_wrong_fictional_digest(self):
  r=copy.deepcopy(self.exposure);r[0]['sha256']='0'*64
  with self.assertRaises(ValueError):AliasLedger(r)
if __name__=='__main__':unittest.main()
