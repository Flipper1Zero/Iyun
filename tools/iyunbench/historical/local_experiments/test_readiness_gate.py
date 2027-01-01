import unittest
from readiness_gate import gate
class Gate(unittest.TestCase):
 def fixture(self):
  base={'goldApproved':0,'rankable':False};r={**base,'sourceApprovedForLocalDevelopment':2};p={**base,'results':[{'case':'h','finish':'stop','possibleCitationLabels':['A']}]};a={**base,'results':[{'case':'h','stop':'length','literalMarkerMentions':[]}]};f=base.copy();return r,p,a,f
 def test_no_self_promotion(self):
  g=gate(*self.fixture());self.assertFalse(g['productionGenerationAllowed']);self.assertFalse(g['benchmarkRankingAllowed']);self.assertTrue(all(x['status']=='quarantine' for x in g['decisions']))
 def test_fails_if_gold_mutated(self):
  r,p,a,f=self.fixture();p['goldApproved']=1
  with self.assertRaises(ValueError):gate(r,p,a,f)
 def test_fails_if_rank_mutated(self):
  r,p,a,f=self.fixture();f['rankable']=True
  with self.assertRaises(ValueError):gate(r,p,a,f)
 def test_incomplete_and_no_literal_rejected(self):
  g=gate(*self.fixture());self.assertIn('incomplete generation',g['decisions'][1]['reasons']);self.assertIn('required exact marker absent from response',g['decisions'][1]['reasons'])
if __name__=='__main__':unittest.main()
