import contextlib, hashlib, http.client, json, os, socket, subprocess, sys, tempfile, threading, time, unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from unittest.mock import patch
from server import Application, LocalModel, Server, Sources, demo_checkpoint, ROOT, H
CHECKPOINTS=Path(os.environ.get('CHECKPOINTS',ROOT.parent/'private-data/checkpoints'))
class Stub(BaseHTTPRequestHandler):
    reply={'selected':['E1']}; mode='valid'; requests=[]
    def log_message(self,*a):pass
    def get_json(self,obj,status=200):
        raw=json.dumps(obj).encode();self.send_response(status);self.send_header('Content-Type','application/json');self.send_header('Content-Length',str(len(raw)));self.end_headers();self.wfile.write(raw)
    def do_GET(self):
        self.__class__.requests.append(self.path)
        if self.mode=='redirect':self.send_response(302);self.send_header('Location','http://192.0.2.1/');self.end_headers();return
        self.get_json({'data':[{'id':'fixture-model'}]})
    def do_POST(self):
        self.__class__.requests.append(self.path);self.__class__.body=json.loads(self.rfile.read(int(self.headers['Content-Length'])));self.get_json({'model':'fixture-model' if self.mode!='wrong_model' else 'other','choices':[{'finish_reason':'stop' if self.mode!='truncate' else 'length','message':{'content':json.dumps(self.reply)}}]})
@contextlib.contextmanager
def running(server):
    t=threading.Thread(target=server.serve_forever,daemon=True);t.start()
    try:yield server.server_address[1]
    finally:server.shutdown();server.server_close();t.join(timeout=3)
def request(port,path='/',obj=None,token=None,headers=None):
    conn=http.client.HTTPConnection('127.0.0.1',port,timeout=3);h=dict(headers or {});body=None
    if obj is not None:body=json.dumps(obj);h.update({'Content-Type':'application/json'});h['X-Leviathan-Session']=token or ''
    try:
        conn.request('POST' if obj is not None else 'GET',path,body,h);r=conn.getresponse();raw=r.read();return r.status,dict(r.getheaders()),raw
    finally:conn.close()
class DemoTests(unittest.TestCase):
    def setUp(self):self.src=Sources(demo=True);self.app=Application(self.src);self.d=next(iter(self.src.scopes));self.i=next(iter(self.src.rows))
    def test_fixture_label(self):self.assertTrue(self.src.info(self.d)['fixture'])
    def test_title_search(self):self.assertEqual(len(self.src.title_search('notebook')),1)
    def test_unknown_title(self):self.assertEqual(self.src.title_search('absent'),[])
    def test_bad_digest(self):
        with self.assertRaises(ValueError):self.src.windows('0'*64,0)
    def test_raw_coordinates(self):self.assertEqual(self.src.coordinates(self.d,[0,0])['total'],1)
    def test_bad_coordinates(self):
        with self.assertRaises(ValueError):self.src.coordinates(self.d,[True])
    def test_paging(self):self.assertEqual(self.src.windows(self.d,30)['cards'],[])
    def test_quote_exact(self):
        w=self.src.open(self.i);self.assertEqual(H(w['quote']),w['quoteSHA256']);self.assertFalse(w['canonicalReferenceVerified'])
    def test_bad_quote_hash(self):
        self.src.rows[self.i]['quoteSHA256']='0'*64
        with self.assertRaises(ValueError):self.src.open(self.i)
    def test_mutated_source_digest(self):
        self.src.synthetic[self.d]=b'{}'
        with self.assertRaises(ValueError):self.src.open(self.i)
    def test_bad_embedded_identity(self):
        self.src.scopes[self.d]['edition']='wrong'
        with self.assertRaises(ValueError):self.src.open(self.i)
    def test_literal(self):self.assertEqual(self.src.literal(self.d,'blue notebook')['status'],'matched_cached_windows')
    def test_literal_absent(self):self.assertEqual(self.src.literal(self.d,'missing item')['status'],'not_found_in_pinned_windows')
    def test_abstain_without_selection(self):self.assertEqual(self.app.ask('what?',[])['status'],'abstain_no_selected_source')
    def test_no_model_excerpts(self):
        a=self.app.ask('what?',[self.i]);self.assertEqual(a['status'],'verified_excerpts_only');self.assertIsNone(a['answer'])
    def test_bad_id(self):
        with self.assertRaises(ValueError):self.app.ask('what?',['fake'])
    def test_duplicate_id(self):
        with self.assertRaises(ValueError):self.app.ask('what?',[self.i,self.i])
    def test_model_scope_restriction(self):
        self.src.scopes[self.d]['privateLocalInferenceOnly']=False;self.app.model=object();self.assertEqual(self.app.ask('what?',[self.i])['status'],'abstain_model_scope')
    def test_command_schema(self):
        with self.assertRaises(ValueError):self.app.protocol({'action':'open','id':self.i,'path':'/etc/passwd'})
    def test_invalid_endpoint(self):
        with self.assertRaises(ValueError):LocalModel(80,'model')
class ModelTests(unittest.TestCase):
    def setUp(self):self.src=Sources(demo=True);self.i=next(iter(self.src.rows));Stub.mode='valid';Stub.reply={'selected':['E1']};Stub.requests=[]
    def exercise(self):
        srv=ThreadingHTTPServer(('127.0.0.1',0),Stub)
        with running(srv) as p:return Application(self.src,LocalModel(p,'fixture-model')).ask('question',[self.i])
    def test_local_selection(self):
        out=self.exercise();self.assertEqual(out['status'],'model_candidates_only');self.assertIsNone(out['answer']);self.assertEqual(out['cards'][0]['id'],self.i);self.assertEqual(Stub.requests,['/v1/models','/v1/chat/completions']);self.assertFalse(Stub.body['stream']);self.assertEqual(Stub.body['temperature'],0)
    def test_unknown_citation(self):
        Stub.reply={'selected':['E99']};self.assertEqual(self.exercise()['status'],'abstain_model_invalid')
    def test_prose_rejected(self):
        Stub.reply={'selected':['E1'],'answer':'unverified'};self.assertEqual(self.exercise()['status'],'abstain_model_invalid')
    def test_duplicate_citation(self):
        Stub.reply={'selected':['E1','E1']};self.assertEqual(self.exercise()['status'],'abstain_model_invalid')
    def test_empty_selection(self):
        Stub.reply={'selected':[]};self.assertEqual(self.exercise()['status'],'abstain_model_empty')
    def test_model_wrong_identity(self):
        Stub.mode='wrong_model';self.assertEqual(self.exercise()['status'],'abstain_model_invalid')
    def test_truncated_output(self):
        Stub.mode='truncate';self.assertEqual(self.exercise()['status'],'abstain_model_invalid')
    def test_redirect_not_followed(self):
        Stub.mode='redirect';self.assertEqual(self.exercise()['status'],'abstain_model_invalid');self.assertEqual(Stub.requests,['/v1/models'])
class HTTPTests(unittest.TestCase):
    def test_real_server_protocol(self):
        app=Application(Sources(demo=True));srv=Server(0,app)
        with running(srv) as p:
            code,h,body=request(p);self.assertEqual(code,200);self.assertIn(b'Leviathan',body);self.assertIn('frame-ancestors',h['Content-Security-Policy'])
            self.assertEqual(request(p,'/style.css')[0],200);self.assertEqual(request(p,'/app.js')[0],200)
            code,_,s=request(p,'/api/status');self.assertEqual(code,200);meta=json.loads(s);self.assertTrue(meta['fixture']);self.assertFalse(meta['semanticAnswers']);tok=meta['token']
            code,_,b=request(p,'/api/action',{'action':'titles','q':''},tok);self.assertEqual(code,200);d=json.loads(b)['sources'][0]['digest']
            code,_,b=request(p,'/api/action',{'action':'windows','digest':d,'offset':0},tok);self.assertEqual(code,200);i=json.loads(b)['cards'][0]['id']
            code,_,b=request(p,'/api/action',{'action':'open','id':i},tok);self.assertEqual(code,200);self.assertTrue(json.loads(b)['textAvailable'])
            code,_,b=request(p,'/api/action',{'action':'ask','question':'what?','selected':[i]},tok);self.assertEqual(code,200);self.assertIsNone(json.loads(b)['answer'])
            self.assertEqual(request(p,'/api/action',{'action':'titles','q':''},'wrong')[0],403)
            self.assertEqual(request(p,'/api/status',headers={'Host':'evil.test'})[0],403)
            self.assertEqual(request(p,'/api/status',headers={'Origin':'https://evil.test'})[0],403)
            self.assertEqual(request(p,'/api/status',headers={'Sec-Fetch-Site':'cross-site'})[0],403)
            self.assertEqual(request(p,'/../server.py')[0],404)
            self.assertEqual(request(p,'/api/action',{'action':'open','id':'fake'},tok)[0],400)
    def test_cli_entrypoint(self):
        with socket.socket() as s:s.bind(('127.0.0.1',0));p=s.getsockname()[1]
        proc=subprocess.Popen([sys.executable,str(ROOT/'server.py'),'--demo','--port',str(p)],stdout=subprocess.PIPE,stderr=subprocess.PIPE)
        try:
            for _ in range(60):
                try:r=request(p,'/api/status');break
                except OSError:time.sleep(.05)
            else:self.fail('CLI not started')
            self.assertEqual(r[0],200);self.assertTrue(json.loads(r[2])['fixture'])
        finally:proc.terminate();proc.communicate(timeout=5)
@unittest.skipUnless(CHECKPOINTS.is_dir(),'approved prior checkpoint directory unavailable')
class ActualMetadataTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):cls.src=Sources(CHECKPOINTS);cls.d=next(iter(cls.src.scopes));cls.i=next(iter(cls.src.rows))
    def test_scope_totals(self):self.assertEqual((len(self.src.scopes),len(self.src.rows)),(88,14658))
    def test_known_title(self):self.assertEqual(len(self.src.title_search('Havot Yair')),1)
    def test_actual_no_raw(self):self.assertIsNone(self.src.open(self.i)['quote']);self.assertFalse(self.src.open(self.i)['textAvailable'])
    def test_actual_literal_fails_closed(self):self.assertEqual(self.src.literal(self.d,'missing literal')['status'],'blocked_raw_source_unavailable')
    def test_actual_ask_abstains(self):self.assertEqual(Application(self.src).ask('question',[self.i])['status'],'abstain_raw_unavailable')
    def test_checkpoint_tampering(self):
        with tempfile.TemporaryDirectory() as p:
            f=Path(p)/'IyunBench-Leviathan-88-Edition-Local-Semantic-Index.zip';f.write_bytes(b'bad')
            with self.assertRaises(ValueError):Sources(Path(p))
    def test_symlink_raw_rejected(self):
        with tempfile.TemporaryDirectory() as p:
            f=Path(p)/self.d;f.write_bytes(b'{}');(Path(p)/(self.d+'.json')).symlink_to(f);self.src.directory=Path(p)
            try:
                with self.assertRaises(ValueError):self.src.open(self.i)
            finally:self.src.directory=None
    def test_wrong_raw_bytes_rejected(self):
        with tempfile.TemporaryDirectory() as p:
            (Path(p)/(self.d+'.json')).write_bytes(b'{}');self.src.directory=Path(p)
            try:
                with self.assertRaises(ValueError):self.src.open(self.i)
            finally:self.src.directory=None
if __name__=='__main__':unittest.main()
