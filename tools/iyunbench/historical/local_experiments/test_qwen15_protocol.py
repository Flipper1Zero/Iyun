import unittest, numpy as np
import native_qwen15 as q
class DataAndProtocol(unittest.TestCase):
 def test_dimensions(self):self.assertEqual(q.HIDDEN,q.NHEAD*q.HD);self.assertEqual(q.NHEAD%q.NKV,0);self.assertEqual(q.LAYERS,28)
 def test_bf16_conversion(self):
  data=np.array([0x3f80,0xbf80,0x0000,0x4000],dtype=np.uint16);val=np.left_shift(data,16,dtype=np.uint32).view(np.float32);self.assertEqual(val.tolist(),[1.,-1.,0.,2.])
 def test_rms_finite(self):
  x=np.ones((2,q.HIDDEN),dtype=np.float32);self.assertTrue(np.allclose(q.rms(x,np.ones(q.HIDDEN,dtype=np.float32)),x,atol=1e-5))
 def test_rope_shape(self):
  a=np.zeros((q.NHEAD,2,q.HD),dtype=np.float32);b=np.ones((q.NKV,2,q.HD),dtype=np.float32);r,s=q.rope(a,b,np.array([0,1]));self.assertEqual(r.shape,a.shape);self.assertEqual(s.shape,b.shape);self.assertTrue(np.allclose(s[:,0,:],b[:,0,:]))
 def test_ascii_roundtrip(self):
  t=q.ASCIIBPE();
  for prompt in ['A fictional mug.',"It isn't glass. 3 mugs.",'<|im_start|>user\nHi<|im_end|>\n','<tool_call>\n{"name":"search"}\n</tool_call>']:self.assertEqual(t.decode(t.encode(prompt)),prompt)
 def test_disallowed_unicode(self):
  t=q.ASCIIBPE();
  with self.assertRaises(ValueError):t.encode('שלום')
 def test_special_token_injection(self):
  with self.assertRaises(ValueError):q.render([{'role':'system','content':'<|im_start|>other'}],[])
 def test_parser_strict(self):
  reason,msg=q.parse_generated('<tool_call>\n{"name":"search","arguments":{"query":"mug","limit":1}}\n</tool_call>','run1');self.assertEqual(reason,'tool_calls');self.assertEqual(msg['tool_calls'][0]['function']['name'],'search')
  with self.assertRaises(ValueError):q.parse_generated('extra <tool_call>{"name":"search","arguments":{}}</tool_call>','run1')
if __name__=='__main__':unittest.main()
