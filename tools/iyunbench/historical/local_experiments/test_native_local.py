import copy,json,unittest,threading
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from native_local import *
M='fiction-model'
ABSTAIN={'state':'abstain','answer':'Insufficient fictional evidence.','citations':[]}
class Native(unittest.TestCase):
 def assert_abort(self,tape,status,cell='B6'):
  t=Tape(tape);r=run(t,M,cell)
  self.assertEqual(r['status'],status);self.assertIsNone(r['final']);self.assertFalse(r['rankable']);self.assertTrue(verify_trace(r));return r,t
 def test_roundtrip(self):
  t=Tape(good_tape());r=run(t,M)
  self.assertEqual(r['status'],'synthetic-final');self.assertEqual(r['toolReceipt']['calls'],1)
  self.assertEqual(r['reportedInputTokens'],200);self.assertEqual(r['reportedOutputTokens'],100);self.assertTrue(verify_trace(r))
  self.assertEqual(t.requests[1]['messages'][-1]['role'],'tool');self.assertEqual(t.requests[1]['messages'][-1]['tool_call_id'],'lookup-1')
  self.assertTrue(json.loads(t.requests[1]['messages'][-1]['content'])['ok'])
 def test_all_18_schema_names(self):
  t=Tape(good_tape());run(t,M,'MCP18');self.assertEqual({x['function']['name'] for x in t.requests[0]['tools']},set(SCHEMAS));self.assertEqual(len(SCHEMAS),18)
 def test_closed_book_no_tools(self):
  t=Tape([reply(M,1,final=ABSTAIN)]);r=run(t,M,'B0')
  self.assertNotIn('tools',t.requests[0]);self.assertEqual(r['status'],'synthetic-final');self.assertEqual(r['toolReceipt']['calls'],0)
 def test_oracle(self):
  q=fixture_citation();r=run(Tape([reply(M,1,final={'state':'answer','answer':'Base rule','citations':[q]})]),M,'B1')
  self.assertEqual(r['status'],'synthetic-final')
 def test_multicalls(self):
  q=fixture_citation();a={'id':q['id'],'start':q['start'],'end':q['end']}
  t=Tape([reply(M,1,calls=[('x','lookup',a),('y','links',{'id':q['id']})]),reply(M,2,final={'state':'answer','answer':'Base rule','citations':[q]})]);r=run(t,M)
  self.assertEqual(r['status'],'synthetic-final');self.assertEqual(r['toolReceipt']['calls'],2)
  self.assertEqual([x['tool_call_id'] for x in t.requests[1]['messages'][-2:]],['x','y'])
 def test_unsupported_tool(self):
  r,t=self.assert_abort([reply(M,1,calls=[('x','delete',{})])],'tool-denied-no-retry')
  self.assertEqual(r['toolReceipt']['calls'],0);self.assertEqual(len(t.requests),1)
 def test_tool_cell_scope(self):
  self.assert_abort([reply(M,1,calls=[('x','links',{'id':'fiction:base'})])],'tool-denied-no-retry','B2')
 def test_closed_book_tool_denied(self):
  self.assert_abort(good_tape(),'tool-denied-no-retry','B0')
 def test_duplicate_ids_same_turn(self):
  self.assert_abort([reply(M,1,calls=[('x','search',{'query':'mug','limit':1}),('x','search',{'query':'glass','limit':1})])],'tool-denied-no-retry')
 def test_duplicate_ids_other_turn(self):
  p=good_tape();p[1]=reply(M,2,calls=[('lookup-1','search',{'query':'mug','limit':1})]);r,_=self.assert_abort(p,'tool-denied-no-retry');self.assertEqual(r['toolReceipt']['calls'],1)
 def test_duplicate_completion(self):
  p=good_tape();p[1]['id']=p[0]['id'];self.assert_abort(p,'response-quarantined-no-retry')
 def test_wrong_model(self):
  p=good_tape();p[0]['model']='different';self.assert_abort(p,'response-quarantined-no-retry')
 def test_wrong_role(self):
  p=good_tape();p[0]['choices'][0]['message']['role']='user';self.assert_abort(p,'response-quarantined-no-retry')
 def test_missing_usage(self):
  p=good_tape();del p[0]['usage'];self.assert_abort(p,'response-quarantined-no-retry')
 def test_usage_inconsistent(self):
  p=good_tape();p[0]['usage']['total_tokens']=2;self.assert_abort(p,'response-quarantined-no-retry')
 def test_usage_over_limit(self):
  p=good_tape();p[0]['usage']={'prompt_tokens':100,'completion_tokens':9999,'total_tokens':10099};self.assert_abort(p,'response-quarantined-no-retry')
 def test_duplicate_arguments_json_key(self):
  p=good_tape();p[0]['choices'][0]['message']['tool_calls'][0]['function']['arguments']='{"id":"fiction:base","id":"fiction:outside","start":0,"end":4}';self.assert_abort(p,'response-quarantined-no-retry')
 def test_invalid_json_final(self):
  p=good_tape();p[1]['choices'][0]['message']['content']='not JSON';self.assert_abort(p,'response-quarantined-no-retry')
 def test_length_finish_rejected(self):
  p=good_tape();p[1]['choices'][0]['finish_reason']='length';self.assert_abort(p,'response-quarantined-no-retry')
 def test_unexposed_final(self):
  q=fixture_citation();self.assert_abort([reply(M,1,final={'state':'answer','answer':'fake evidence','citations':[q]})],'citation-unverified','B4')
 def test_forged_quote_one_repair(self):
  p=good_tape();bad=copy.deepcopy(fixture_citation());bad['quote']+='x'
  p[1]=reply(M,2,final={'state':'answer','answer':'fake','citations':[bad]});p.append(reply(M,3,final=ABSTAIN));r=run(Tape(p),M)
  self.assertEqual(r['repairAttempts'],1);self.assertEqual(r['final']['state'],'abstain')
 def test_repair_cap(self):
  q=fixture_citation();f={'state':'answer','answer':'fake','citations':[q]};self.assert_abort([reply(M,1,final=f),reply(M,2,final=f)],'citation-unverified')
 def test_denied_corpus_scope(self):
  t=Tape([reply(M,1,calls=[('x','lookup',{'id':'fiction:outside','start':0,'end':4})]),reply(M,2,final=ABSTAIN)])
  r=run(t,M);self.assertFalse(json.loads(t.requests[1]['messages'][-1]['content'])['ok']);self.assertEqual(r['final']['state'],'abstain')
 def test_tool_budget(self):
  p=[reply(M,1,calls=[(str(i),'catalog',{}) for i in range(6)]),reply(M,2,calls=[('extra','catalog',{})])]
  r,_=self.assert_abort(p,'tool-denied-no-retry');self.assertEqual(r['toolReceipt']['calls'],6)
 def test_request_budget_reservation(self):
  p=[]
  for i in range(1,5):
   x=reply(M,i,calls=[('x'+str(i),'catalog',{})]);x['usage']={'prompt_tokens':16384,'completion_tokens':50,'total_tokens':16434};p.append(x)
  r,_=self.assert_abort(p,'token-budget-preflight');self.assertEqual(r['requests'],2)
 def test_trace_tamper(self):
  r=run(Tape(good_tape()),M);r['trace'][0]['payloadPin']='bad';self.assertFalse(verify_trace(r))
 def test_models_invalid(self):
  for m in ['','{}','../../secret?','a b','https://site?a']:
   with self.assertRaises(ValueError):run(Tape([]),m)
 def test_port_validation(self):
  for p in [-1,0,80,65536,True,'1234']:
   with self.assertRaises(ValueError):LoopbackTransport(p)
class HTTPFixture(unittest.TestCase):
 def test_real_loopback_mock_transport(self):
  class H(BaseHTTPRequestHandler):
   responses=good_tape()
   requests=[]
   def do_POST(self):
    self.assert_request()
    raw=self.rfile.read(int(self.headers['Content-Length']))
    self.requests.append(json.loads(raw))
    q=canon(self.responses[len(self.requests)-1]).encode()
    self.send_response(200);self.send_header('Content-Type','application/json');self.send_header('Content-Length',str(len(q)));self.end_headers();self.wfile.write(q)
   def assert_request(self):
    if self.path!='/v1/chat/completions' or self.headers.get('Authorization'):raise RuntimeError('unexpected transport')
   def log_message(self,*a):pass
  server=ThreadingHTTPServer(('127.0.0.1',0),H);t=threading.Thread(target=server.serve_forever,daemon=True);t.start()
  try:
   transport=LoopbackTransport(server.server_port);r=run(transport,M,mode='fixture');self.assertEqual(r['status'],'synthetic-final');self.assertEqual(transport.calls,2);self.assertEqual(len(H.requests),2)
   self.assertFalse(r['realTorahDataSent']);self.assertEqual(r['actualRemoteProviderCalls'],0)
  finally:server.shutdown();server.server_close();t.join(2)
if __name__=='__main__':unittest.main()
