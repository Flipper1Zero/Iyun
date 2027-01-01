import unittest,copy
from score import *
def fixture():
    f={'syntheticOnly':True,'source':'Tom may bring mugs. Not glass.','answer':'Tom may bring mugs; glass is not allowed.','units':[{'id':'actor-permission','sourceSpan':[0,18],'weight':2,'critical':True},{'id':'glass-negation','sourceSpan':[20,30],'weight':2,'critical':True}]}
    r={'syntheticOnly':True,'sourceHash':digest(f['source']),'answerHash':digest(f['answer']),'unitInventoryHash':unit_digest(f['units']),'mappings':[{'unitId':'actor-permission','status':'accurate','answerSpan':[0,18]},{'unitId':'glass-negation','status':'accurate','answerSpan':[20,39]}],'errors':[],'reviewedBy':'fixture:r1'}
    return f,r
class Test(unittest.TestCase):
 def test_correct(self):
    f,r=fixture();o=score(f,r);self.assertEqual(o['fidelity'],1);self.assertTrue(o['fixturePassGate']);self.assertFalse(o['rankable'])
 def test_polarity(self):
    f,r=fixture();r['mappings'][1]['status']='incorrect';r['errors']=[{'category':'negation','severity':'critical','targetSpan':[20,39],'sourceSpan':[20,30],'unitId':'glass-negation'}];o=score(f,r);self.assertEqual(o['fidelity'],.5);self.assertFalse(o['fixturePassGate'])
 def test_omitted(self):
    f,r=fixture();r['mappings'][0].update(status='omitted',answerSpan=None);o=score(f,r);self.assertEqual(o['coverage'],.5);self.assertFalse(o['fixturePassGate'])
 def test_hash(self):
    f,r=fixture();f['answer']='changed'
    with self.assertRaises(ValueError):score(f,r)
 def test_blank_high_score_impossible(self):
    f,r=fixture();f['answer']='';r['answerHash']=digest('');r['mappings']=[{'unitId':x['id'],'status':'omitted','answerSpan':None} for x in f['units']];o=score(f,r);self.assertEqual(o['fidelity'],0);self.assertFalse(o['fixturePassGate'])
 def test_missing_mapping(self):
    f,r=fixture();r['mappings'].pop()
    with self.assertRaises(ValueError):score(f,r)
 def test_real_blocked(self):
    f,r=fixture();f['syntheticOnly']=False
    with self.assertRaises(ValueError):score(f,r)
 def test_duplicate_error(self):
    f,r=fixture();e={'category':'lexical','severity':'minor','targetSpan':[0,2],'sourceSpan':[0,2],'unitId':'actor-permission'};r['errors']=[e,e]
    with self.assertRaises(ValueError):score(f,r)
 def test_critical_floor(self):
    f,r=fixture();r['errors']=[{'category':'negation','severity':'minor','targetSpan':[20,39],'sourceSpan':[20,30],'unitId':'glass-negation'}];o=score(f,r);self.assertEqual(o['criticalErrors'],1);self.assertFalse(o['fixturePassGate'])
 def test_inventory_tamper(self):
    f,r=fixture();f['units'][0]['critical']=False
    with self.assertRaises(ValueError):score(f,r)
 def test_whitespace_accurate_rejected(self):
    f,r=fixture();f['answer']=' ';r['answerHash']=digest(' ');r['mappings']=[{'unitId':x['id'],'status':'accurate','answerSpan':[0,1]} for x in f['units']]
    with self.assertRaises(ValueError):score(f,r)
 def test_contradictory_omission(self):
    f,r=fixture();r['errors']=[{'category':'omission','severity':'minor','targetSpan':None,'sourceSpan':[20,30],'unitId':'glass-negation'}]
    with self.assertRaises(ValueError):score(f,r)
if __name__=='__main__':unittest.main(verbosity=2)
