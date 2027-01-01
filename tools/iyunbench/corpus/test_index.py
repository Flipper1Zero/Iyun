import unittest,json
from review_index import *
class TestIndex(unittest.TestCase):
 def setUp(self):
    self.db=open_db(':memory:');self.raw=json.dumps({'title':'Fictional','versionTitle':'Fixture','language':'he','license':'SYNTHETIC','text':[['raincoat umbrella','שָׁלוֹם אָב'],['nested',['deeper']]]},ensure_ascii=False).encode()
    self.meta={'sha256':sha(self.raw),'title':'Fictional','edition':'Fixture','license':'SYNTHETIC','status':'staged_unapproved','authorizedForBenchmark':False}
 def test_index_search(self):
    self.assertEqual(index_one(self.db,self.raw,self.meta),4);z=search(self.db,'שלום')[0];self.assertEqual(z['rawCoords'],[0,1]);self.assertIsNone(z['candidateRef']);self.assertFalse(z['modelFacing'])
 def test_ref_and_nested_no_guess(self):
    self.assertEqual(refs('Fake','Wikisource Talmud Bavli',['Daf','Line'],(2,0)),'Fake 2a:1');self.assertIsNone(refs('Fake','Other',['Daf','Line'],(2,0)))
 def test_duplicates(self):
    self.assertEqual(index_one(self.db,self.raw,self.meta),4);self.assertEqual(index_one(self.db,self.raw,self.meta),0)
 def test_wrong_digest_or_activation(self):
    for m in ({**self.meta,'sha256':'a'*64},{**self.meta,'authorizedForBenchmark':True}):
      with self.assertRaises(ValueError):index_one(self.db,self.raw,m)
 def test_injection(self):
    index_one(self.db,self.raw,self.meta);search(self.db,'umbrella OR "*"');self.assertEqual(self.db.execute('select count(*) from segments').fetchone()[0],4)
 def test_invalid_limit(self):
    with self.assertRaises(ValueError):search(self.db,'raincoat',1000)
if __name__=='__main__':unittest.main(verbosity=2)
