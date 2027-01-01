import unittest,math
from hebrew_e5_preflight import *
class FixtureTests(unittest.TestCase):
 def test_search_copy(self):
  source='שָׁלוֹם־עולם ג׳ ג״ג';self.assertEqual(strip_hebrew_marks(source),'שלום־עולם ג׳ ג״ג');self.assertIn('ָ',source)
 def test_floating_mark_rejected(self):
  for s in ['ָשלום','aָ',' ָ']:
   with self.assertRaises(ValueError):clusters(s)
 def test_clusters(self):self.assertEqual(clusters('שָׁלֹוֹם'),['שָׁ','לֹ','וֹ','ם'])
 def test_word_ambiguity(self):
  t=object.__new__(ConservativeHebrewTokenizer);t.maxlen=2;t.v={'a':(1,0.),'b':(2,0.),'ab':(3,0.)}
  with self.assertRaisesRegex(ValueError,'ambiguous'):t._word('ab')
  t.v['ab']=(3,1.);self.assertEqual(t._word('ab'),[3])
 def test_unknown(self):
  t=object.__new__(ConservativeHebrewTokenizer);t.maxlen=1;t.v={'a':(1,0.)};
  with self.assertRaises(ValueError):t._word('ab')
 def test_transient_tie_not_final(self):
  t=object.__new__(ConservativeHebrewTokenizer);t.maxlen=3;t.v={'a':(1,0.),'b':(2,0.),'ab':(3,0.),'c':(4,0.),'abc':(5,1.)};self.assertEqual(t._word('abc'),[5])
 def test_no_source(self):
  self.assertTrue(all(s.startswith(('query: ','passage: ')) for s in ALLOWED));self.assertFalse(any('Torah' in s for s in ALLOWED))
class ActualTokenizer(unittest.TestCase):
 @classmethod
 def setUpClass(cls):base.verify_files();cls.t=ConservativeHebrewTokenizer();cls.prior=base.RestrictedTokenizer()
 def test_old_ascii_parity(self):
  for s in ['query: blue lamp','passage: The baker has a notebook.','query: שלום עולם','query: מה חדש?']:
   self.assertEqual(self.t.encode(s),self.prior.encode(s))
 def test_unicode_control_rejected(self):
  for s in ['query: שלום\u202e','query: \x00','query: <s>','query:  שלום','query: ָא']:
   with self.assertRaises(ValueError):self.t.encode(s)
 def test_known_hebrew_punctuation(self):
  for s in ('query: שלום־עולם','query: ג׳ ג״ג'):
   ids=self.t.encode(s);self.assertEqual(''.join(self.t.vocab[i][0] for i in ids[1:-1]),'▁'+s.replace(' ','▁'))
 def test_marks_never_silently_discarded(self):
  for s in ('query: שָׁלוֹם','query: אֱמוּנָה','query: אֶבֶן'):
   try:ids=self.t.encode(s)
   except ValueError:continue
   self.assertEqual(''.join(self.t.vocab[i][0] for i in ids[1:-1]),'▁'+s.replace(' ','▁'))
 def test_unknown_high_codepoint(self):
  with self.assertRaises(ValueError):self.t.encode('query: 😀')
 def test_token_cap(self):
  with self.assertRaises(ValueError):self.t.encode('a '*1000+'a')
if __name__=='__main__':unittest.main()
