import unittest
from e5_abstention_trial import *
class Trial(unittest.TestCase):
 def test_fixture_pin(self):self.assertEqual(fixture_pin(),FIXTURE_PIN)
 def test_disjoint_families(self):self.assertFalse({r[0] for r in SETS['calibration']}&{r[0] for r in SETS['validation']})
 def test_no_shared_text(self):self.assertFalse({x for r in SETS['calibration'] for x in r[1:]}&{x for r in SETS['validation'] for x in r[1:]})
 def test_rows_counts(self):self.assertEqual(len(SETS['calibration']),6);self.assertEqual(len(SETS['validation']),6)
 def test_choose_zero_errors(self):
  records=[{'expected':'x','kind':'positive','correctTop':True,'topScore':.90,'margin':.15},{'expected':None,'kind':'hard-absent','correctTop':False,'topScore':.86,'margin':.08}];t,m=choose(records);x=stats(records,t,m);self.assertEqual(x['correctAccepted'],1);self.assertEqual(x['absentAccepted'],0)
 def test_must_abstain_when_scores_overlap(self):
  records=[{'expected':'x','kind':'positive','correctTop':True,'topScore':.9,'margin':.15},{'expected':None,'kind':'hard-absent','correctTop':False,'topScore':.9,'margin':.15}];t,m=choose(records);self.assertEqual(stats(records,t,m)['accepted'],0)
 def test_wrong_positive_count(self):
  s=stats([{'expected':'x','kind':'positive','correctTop':False,'topScore':.95,'margin':.3}],.8,.1);self.assertEqual(s['wrongPositiveAccepted'],1);self.assertEqual(s['correctAccepted'],0)
 def test_boundary(self):
  s=stats([{'expected':'x','kind':'positive','correctTop':True,'topScore':.9,'margin':.1}],.9,.1);self.assertEqual(s['correctAccepted'],1)
if __name__=='__main__':unittest.main()
