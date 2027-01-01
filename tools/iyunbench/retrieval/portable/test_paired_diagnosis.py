import unittest,sqlite3
from paired_diagnosis import strip_marks,words,quote,view,init_fts,hit,flatten,target_records
class Tests(unittest.TestCase):
 def test_marks(self):
  v='שָׁלוֹם־עוֹלָם ג׳ ג״ג';self.assertEqual(strip_marks(v),'שלום־עולם ג׳ ג״ג');self.assertIn('ָ',v)
 def test_preserve_other_combining(self): self.assertEqual(strip_marks('e\u0301'),'e\u0301')
 def test_markup_copy(self):
  v='<b>לֹא</b> מוּתָר'; self.assertEqual(view(v,True),' לא  מותר'); self.assertEqual(v,'<b>לֹא</b> מוּתָר')
 def test_raw_normalized_differ(self):
  self.assertEqual(words('שָׁלוֹם'),['שָׁלוֹם']); self.assertEqual(words('שָׁלוֹם',True),['שלום'])
 def test_fts_mark_behavior(self):
  db=sqlite3.connect(':memory:');init_fts(db);db.execute('insert into raw_view(body) values (?)',('שָׁלוֹם',));db.execute('insert into normalized_view(body) values (?)',('שלום',));
  self.assertEqual(db.execute('select count(*) from raw_view where raw_view match ?',(quote('שלום'),)).fetchone()[0],0);self.assertEqual(db.execute('select count(*) from normalized_view where normalized_view match ?',(quote('שלום'),)).fetchone()[0],1)
 def test_phrase_escape(self): self.assertEqual(quote('a"b'),'"a""b"')
 def test_hit(self):
  x=hit([1,2,3,4,5,6,7],{6,8});self.assertFalse(x['hit5']);self.assertTrue(x['hit10']);self.assertEqual(x['coverage10'],.5)
 def test_flatten(self): self.assertEqual(list(flatten([['x',' '],[],['y']])),[((0,0),'x'),((2,0),'y')])
 def test_unsupported_payload(self):
  with self.assertRaises(ValueError): list(flatten([1]))
 def test_target_preserve(self): self.assertEqual(target_records({'sourceSegments':[{'fileSHA256':'a','segmentSHA256':'b','rawCoordinates':[1,2]}]}),[('a','b',(1,2))])
if __name__=='__main__':unittest.main()
