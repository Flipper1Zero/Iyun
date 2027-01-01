import unittest
from morphology_full_ablation import stem_terms,grams,Sparse,fuse
class TestMorph(unittest.TestCase):
 def test_exact_negation_preserved(self):
  self.assertIn('word:לא',stem_terms('לא מותר'));self.assertIn('exact:לא',grams('לא מותר'));self.assertNotIn('stem:א',stem_terms('לא מותר'))
 def test_prefix_alternate_keeps_original(self):
  self.assertIn('word:והמלך',stem_terms('והמלך'));self.assertIn('stem:המלך',stem_terms('והמלך'))
 def test_hebrew_only_grams(self):self.assertEqual(grams('English words'),[])
 def test_sparse_no_zero_rank(self):
  d=[{'id':'a','view':'שלום עולם'},{'id':'b','view':'ספר תורה'}];s=Sparse(d,grams);self.assertEqual(s.search('English'),[])
 def test_fuse_empty(self):self.assertEqual(fuse([],[]),[])
 def test_fuse_prefers_two_rankings(self):self.assertEqual(fuse([(1,'a'),(.9,'b')],[(1,'b')])[0][1],'b')
if __name__=='__main__':unittest.main()
