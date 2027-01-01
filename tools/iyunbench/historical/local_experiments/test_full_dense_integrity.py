import unittest,copy
from verify_full_dense import validate_vectors
from local_torah_pilot import sha,np
class Verify(unittest.TestCase):
 def setUp(self):
  d={'id':'case:0','case':'case','sourceSHA256':'s','segmentSHA256':'t','quoteSHA256':'q','coords':[0,0],'span':[0,1],'view':'a'};a=np.zeros((1,384),np.float32);a[0,0]=1.;m={**{k:v for k,v in d.items() if k!='view'},'ordinal':0,'encoded':True,'searchViewSHA256':sha('a'),'tokenCount':2,'vectorSHA256':sha(a[0].tobytes())};self.d=[d];self.a=a;self.m=[m];self.r={'totalWindows':1,'encodedWindows':1,'failedWindows':{}}
 def test_correct(self):self.assertEqual(validate_vectors(self.m,self.a,self.d,self.r),[0])
 def test_vector_tamper(self):
  self.a[0,0]=.9
  with self.assertRaises(ValueError):validate_vectors(self.m,self.a,self.d,self.r)
 def test_source_tamper(self):
  self.m[0]['sourceSHA256']='wrong'
  with self.assertRaises(ValueError):validate_vectors(self.m,self.a,self.d,self.r)
 def test_view_tamper(self):
  self.d[0]['view']='b'
  with self.assertRaises(ValueError):validate_vectors(self.m,self.a,self.d,self.r)
 def test_reject_without_record(self):
  self.m[0].update(encoded=False,tokenCount=0,vectorSHA256=None);self.a[0]=0;self.r['encodedWindows']=0
  with self.assertRaises(ValueError):validate_vectors(self.m,self.a,self.d,self.r)
 def test_explicit_rejected_row(self):
  self.m[0].update(encoded=False,tokenCount=0,vectorSHA256=None);self.a[0]=0;self.r['encodedWindows']=0;self.r['failedWindows']={'case:0':'reject'};self.assertEqual(validate_vectors(self.m,self.a,self.d,self.r),[])
if __name__=='__main__':unittest.main()
