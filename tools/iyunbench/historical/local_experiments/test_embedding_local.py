import copy,json,threading,unittest
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from embedding_local import *
M='fiction-e5'
class Embeddings(unittest.TestCase):
 def run_tape(self,responses=None):
  p=copy.deepcopy(responses if responses is not None else fixture_responses());requests=[]
  def t(b):
   requests.append(copy.deepcopy(b));require(bool(p),'script exhausted');return p.pop(0)
  return evaluate(t,M,3),requests
 def test_good(self):
  r,req=self.run_tape();self.assertEqual(r['status'],'synthetic-retrieval-protocol-complete');self.assertEqual(r['attemptedRequests'],2);self.assertEqual(r['reportedTokens'],200);self.assertFalse(r['rankable'])
  self.assertTrue(all(s.startswith('passage: ') for s in req[0]['input']))
  self.assertTrue(all(s.startswith('query: ') for s in req[1]['input']))
  self.assertEqual(len(req[0]['input']),5);self.assertFalse(any('hidden fixture' in s for s in req[0]['input']))
  self.assertTrue(all('fiction:outside' not in q['hybrid'] for q in r['results']))
 def test_negative_not_calibrated(self):
  r,_=self.run_tape();last=r['results'][-1];self.assertTrue(last['negativeQuery']);self.assertFalse(last['abstentionCalibrated']);self.assertFalse(last['expectedFictionalIDs'])
 def reject(self,p):
  r,_=self.run_tape(p);self.assertEqual(r['status'],'embedding-quarantined-no-retry');self.assertEqual(r['attemptedRequests'],1);self.assertFalse(r['rankable'])
 def test_duplicate_ordinal(self):
  p=fixture_responses();p[0]['data'][0]['index']=1;self.reject(p)
 def test_wrong_dimension(self):
  p=fixture_responses();p[0]['data'][0]['embedding']=[1,2];self.reject(p)
 def test_nonfinite(self):
  p=fixture_responses();p[0]['data'][0]['embedding']=[1,float('nan'),0];self.reject(p)
 def test_zero_vector(self):
  p=fixture_responses();p[0]['data'][0]['embedding']=[0,0,0];self.reject(p)
 def test_boolean_vector(self):
  p=fixture_responses();p[0]['data'][0]['embedding']=[True,0,1];self.reject(p)
 def test_model_mismatch(self):
  p=fixture_responses();p[0]['model']='other';self.reject(p)
 def test_no_usage(self):
  p=fixture_responses();del p[0]['usage'];self.reject(p)
 def test_bad_usage(self):
  p=fixture_responses();p[0]['usage']['total_tokens']=101;self.reject(p)
 def test_out_of_order_response_preserved(self):
  p=fixture_responses();p[0]['data'].reverse();r,_=self.run_tape(p);baseline,_=self.run_tape();self.assertEqual(r,baseline)
 def test_operator_dimension_gate(self):
  with self.assertRaises(ValueError):evaluate(lambda b:None,M,3,'operator-local-synthetic')
 def test_real_loopback_fake_embedding_transport(self):
  class H(BaseHTTPRequestHandler):
   req=[];responses=fixture_responses()
   def do_POST(self):
    if self.path!='/v1/embeddings' or self.headers.get('Authorization'):raise RuntimeError('unexpected transport')
    H.req.append(json.loads(self.rfile.read(int(self.headers['Content-Length']))));d=canon(H.responses[len(H.req)-1]).encode();self.send_response(200);self.send_header('Content-Type','application/json');self.send_header('Content-Length',str(len(d)));self.end_headers();self.wfile.write(d)
   def log_message(self,*a):pass
  server=ThreadingHTTPServer(('127.0.0.1',0),H);t=threading.Thread(target=server.serve_forever,daemon=True);t.start()
  try:
   transport=EmbeddingTransport(server.server_port);r=evaluate(transport,M,3);self.assertEqual(r['status'],'synthetic-retrieval-protocol-complete');self.assertEqual(transport.calls,2);self.assertEqual(r['paidUsd'],0)
  finally:server.shutdown();server.server_close();t.join(2)
if __name__=='__main__':unittest.main()
