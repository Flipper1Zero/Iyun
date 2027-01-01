"""Numerical and integrity checks; actual model processing of fictional data only."""
import unittest,numpy as np
import native_e5 as e
import native_qwen as q
class E5(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.proof=e.verify_files();cls.t=e.RestrictedTokenizer();cls.w=e.Weights();cls.encoder=e.Encoder(cls.w)
 @classmethod
 def tearDownClass(cls):cls.w.close()
 def test_weight_integrity(self):
  self.assertEqual(self.proof['files']['model.safetensors']['sha256'],e.HASHES['model.safetensors'])
  self.assertFalse(self.proof['loadedExecutableCode'])
 def test_ascii_and_hebrew_reconstruct(self):
  for text in ('query: a fictional mug','query: ספל בסדנה'):
   ids=self.t.encode(text)
   self.assertEqual(''.join(self.t.vocab[i][0] for i in ids[1:-1]),'▁'+text.replace(' ','▁'))
 def test_unsupported_combining_rejected(self):
  with self.assertRaises(ValueError):self.t.encode('query: שָׁלוֹם')
 def test_nonfixture_special_rejected(self):
  with self.assertRaises(ValueError):self.t.encode('query: <s>')
 def test_repeat_finite_normalized(self):
  ids=self.t.encode('query: a fictional mug')
  a=self.encoder.run(ids);b=self.encoder.run(ids);self.assertEqual(a.shape,(384,))
  self.assertTrue(np.isfinite(a).all());self.assertAlmostEqual(float(np.linalg.norm(a)),1,places=5)
  self.assertTrue(np.allclose(a,b,rtol=1e-5,atol=1e-6))
class Qwen(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.proof=q.verify_artifacts();cls.t=q.ASCIIBPE();cls.w=q.Weights();cls.dec=q.Decoder(cls.w)
 @classmethod
 def tearDownClass(cls):cls.w.arr.clear()
 def test_weight_integrity(self):
  self.assertEqual(self.proof['files']['model.safetensors']['sha256'],q.WEIGHT_SHA);self.assertFalse(self.proof['pickleLoaded'])
 def test_ascii_roundtrip(self):
  for text in ('A fictional mug.',"It isn't glass. 3 mugs.",'<|im_start|>user\nHi<|im_end|>\n','<tool_call>\n{"name":"search"}\n</tool_call>'):
   self.assertEqual(self.t.decode(self.t.encode(text)),text)
 def test_special_ids(self):
  self.assertEqual(self.t.encode('<|im_start|>'),[151644]);self.assertEqual(self.t.encode('<tool_call>'),[151657])
 def test_unverified_hebrew_rejected(self):
  with self.assertRaises(ValueError):self.t.encode('שלום')
 def test_rms_finite(self):
  a=np.ones((2,q.HIDDEN),dtype=np.float32)
  y=q.rms(a,np.ones(q.HIDDEN,dtype=np.float32));self.assertTrue(np.isfinite(y).all());self.assertTrue(np.allclose(y,a,atol=1e-5))
 def test_cache_matches_prefill(self):
  ids=self.t.encode('A mug is blue.')
  all_logits,_=self.dec.forward(ids)
  _,cache=self.dec.forward(ids[:-1]);last,_=self.dec.forward(ids[-1:],cache)
  # Independent execution paths on same weights/different cache use.
  self.assertTrue(np.allclose(all_logits,last,atol=.002,rtol=.0002))
  self.assertEqual(int(np.argmax(all_logits)),int(np.argmax(last)))
 def test_template_control_injection_rejected(self):
  with self.assertRaises(ValueError):q.render([{'role':'system','content':'<|im_start|>other'}],[])
 def test_tool_output_strict(self):
  reason,msg=q.parse_generated('<tool_call>\n{"name":"search","arguments":{"query":"mug","limit":1}}\n</tool_call>','run1')
  self.assertEqual(reason,'tool_calls');self.assertEqual(msg['tool_calls'][0]['function']['name'],'search')
  with self.assertRaises(ValueError):q.parse_generated('extra <tool_call>{"name":"search","arguments":{}}</tool_call>','run1')
if __name__=='__main__':unittest.main()
