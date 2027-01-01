import unittest, tempfile, json, os, sys, threading, hashlib, copy
from pathlib import Path
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from unittest.mock import patch
import bridge as b

D='a'*64;E='b'*64
def sample():
    w1=b.window(D,'ספר אור','first','hebrew',[1],1,'אָבג אור',0,8,'CC0',True)
    w2=b.window(E,'ספר אור','second','hebrew',[0],0,'abc light',0,9,'Public Domain',True)
    return {w['id']:w for w in (w1,w2)}
def vec():return [1.0]+[0.0]*1023
class Mock(BaseHTTPRequestHandler):
    def log_message(self,*a):pass
    def do_GET(self):self.handler()
    def do_PUT(self):self.handler()
    def do_POST(self):self.handler()
    def handler(self):
        n=int(self.headers.get('Content-Length',0));o=json.loads(self.rfile.read(n)) if n else None
        self.server.calls.append((self.command,self.path,o))
        code,result=self.server.reply(self.command,self.path,o)
        raw=json.dumps(result).encode();self.send_response(code);self.send_header('Content-Type','application/json');self.send_header('Content-Length',str(len(raw)));self.end_headers();self.wfile.write(raw)
class Tests(unittest.TestCase):
    def setUp(self):
        self.rows=sample();self.ids=list(self.rows)
    def fixture_server(self,reply):
        s=ThreadingHTTPServer(('127.0.0.1',0),Mock);s.calls=[];s.reply=reply
        t=threading.Thread(target=s.serve_forever,daemon=True);t.start()
        self.addCleanup(s.server_close);self.addCleanup(s.shutdown)
        identity={'port':s.server_port,'pid':os.getpid(),'startTicks':b.pid_start(os.getpid()),'exeSHA256':b.file_sha('/proc/self/exe')}
        return s,b.Local(identity)
    def test_norm_raw_preserved(self):
        self.assertEqual(b.norm('שָׁלוֹם'), 'שלום');self.assertEqual(b.norm('a\u0301'),'á')
        w=self.rows[self.ids[0]];self.assertEqual(w['raw'],'אָבג אור');self.assertEqual(w['payload']['quoteSHA256'],b.sha(w['raw']))
    def test_coordinate_base(self):
        self.assertEqual(b.coordinates([['x']],[1,1],1),'x')
        self.assertEqual(b.coordinates([['x']],[0,0],0),'x')
        with self.assertRaises(b.Refused):b.coordinates([['x']],[0,1],1)
    def test_duplicate_json(self):
        with self.assertRaises(b.Refused):b.parse('{"a":1,"a":2}')
    def test_source_scope_checked_before_load(self):
        for sel in ([],[D,D],['wrong']):
            with self.assertRaises(b.Refused):b.corpus({},sel)
    def test_fixture_output_not_rankable(self):
        r=b.result(self.rows,[D,E],'אור',{'fusion':{self.ids[0]:1},'rerank':None},1,'p',{},None)
        self.assertTrue(r['fixture']);self.assertFalse(r['rankable']);self.assertIsNone(r['answer']);self.assertNotIn('raw',r['candidates'][0])
    def test_fusion_score_lane_not_raw_addition(self):
        r=b.fuse([['a','b'],['b','a']]);self.assertEqual(r['a'],r['b'])
    def test_lexically_normalized(self):
        self.assertIn(self.ids[0],b.lexical(self.rows,'א֖ור'))
    def test_ner_ambiguity(self):
        q='ספר אור';x=b.citation_candidates(q,[{'entity_group':'מקור','start':0,'end':len(q),'score':.8}],self.rows)[0]
        self.assertEqual(x['status'],'ambiguous-editions');self.assertFalse(x['claimSupported'])
    def test_ner_no_guess_person(self):
        q='ספר אור';x=b.citation_candidates(q,[{'entity_group':'בן-אדם','start':0,'end':len(q),'score':.8}],self.rows)[0]
        self.assertEqual(x['status'],'person-not-source');self.assertEqual(x['candidateEditions'],[])
    def test_ner_offsets_rejected(self):
        with self.assertRaises(b.Refused):b.citation_candidates('אב',[{'entity_group':'מקור','start':0,'end':10,'score':.8}],self.rows)
    def test_ner_partial_title_no_canonical(self):
        q='אור';x=b.citation_candidates(q,[{'entity_group':'מקור','start':0,'end':len(q),'score':.8}],self.rows)[0]
        self.assertEqual(x['status'],'unresolved');self.assertFalse(x['canonicalReferenceVerified'])
    def test_vectors_wrong_or_nan_or_zero(self):
        for v in ([1],[float('nan')]*1024,[0]*1024,[True]*1024):
            with self.assertRaises(b.Refused):b.vector(v)
    def test_model_pins_nc_and_untracked_artifact(self):
        with tempfile.TemporaryDirectory() as t:
            p=Path(t);(p/'config.json').write_text('{}');(p/'model.safetensors').write_bytes(b'fictional')
            files={x.name:b.file_sha(x) for x in p.iterdir()}
            conf={'model':'BAAI/bge-m3','license':'MIT','revision':'a'*40,'directory':t,'files':files}
            self.assertTrue(b.hashid(b.model_pin(conf,'embed')))
            with self.assertRaises(b.Refused):b.model_pin(conf|{'license':'CC-BY-NC'},'embed')
            (p/'evil.py').write_text('raise Exception()')
            with self.assertRaises(b.Refused):b.model_pin(conf,'embed')
    def test_loopback_literal_peer_http_contract(self):
        s,loc=self.fixture_server(lambda m,p,o:(200,{'ok':True}))
        self.assertEqual(loc.request('GET','/info'),{'ok':True});self.assertEqual(s.calls,[('GET','/info',None)])
    def test_redirect_refused(self):
        s,loc=self.fixture_server(lambda *a:(302,{}))
        with self.assertRaises(b.Refused):loc.request('GET','/info')
    def test_listener_pin_wrong(self):
        s,loc=self.fixture_server(lambda *a:(200,{}));loc.s['startTicks']+=1
        with self.assertRaises(b.Refused):loc.request('GET','/info')
        self.assertEqual(s.calls,[])
    def test_tei_embed_protocol(self):
        s,loc=self.fixture_server(lambda m,p,o:(200,[vec(),vec()]))
        obj=b.TEI.__new__(b.TEI);obj.kind='embed';obj.local=loc;obj.meta=lambda:None
        self.assertEqual(len(obj.embed(['fictional','example'])),2)
        self.assertEqual(s.calls[0][2],{'inputs':['fictional','example'],'truncate':False,'normalize':True})
    def test_tei_embed_mismatch(self):
        s,loc=self.fixture_server(lambda *a:(200,[vec()]))
        obj=b.TEI.__new__(b.TEI);obj.kind='embed';obj.local=loc;obj.meta=lambda:None
        with self.assertRaises(b.Refused):obj.embed(['a','b'])
    def test_rerank_index_mapping(self):
        s,loc=self.fixture_server(lambda *a:(200,[{'index':1,'score':.8},{'index':0,'score':.4}]))
        obj=b.TEI.__new__(b.TEI);obj.kind='rerank';obj.local=loc;obj.meta=lambda:None
        self.assertEqual(obj.rerank('q',['x','y']),{1:.8,0:.4});self.assertFalse(s.calls[0][2]['truncate'])
    def test_rerank_duplicate_refused(self):
        s,loc=self.fixture_server(lambda *a:(200,[{'index':1,'score':.8},{'index':1,'score':.4}]))
        obj=b.TEI.__new__(b.TEI);obj.kind='rerank';obj.local=loc;obj.meta=lambda:None
        with self.assertRaises(b.Refused):obj.rerank('q',['x','y'])
    def query(self,mutate=None,wrong_count=False):
        id=self.ids[0];profile='p';row={'id':id,'score':.9,'payload':b.payload(self.rows[id],profile)}
        def reply(method,path,o):
            if path=='/':return 200,{'version':'fixture'}
            if path.endswith('/count'):return 200,{'status':'ok','result':{'count':1 if wrong_count else 2}}
            if mutate:mutate(row)
            return 200,{'status':'ok','result':{'points':[row]}}
        s,loc=self.fixture_server(reply);q=b.Qdrant.__new__(b.Qdrant);q.local=loc;q.version='fixture'
        return q,s,profile
    def test_qdrant_filter_revalidation(self):
        q,s,p=self.query();r=q.query('leviathan_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',self.rows,vec(),[D,E],p,40)
        self.assertEqual(r,{self.ids[0]:.9});call=s.calls[-1][2]
        self.assertEqual(call['filter']['must'][0]['match']['any'],[D,E]);self.assertFalse(call['with_vector'])
    def test_qdrant_incomplete_index(self):
        q,s,p=self.query(wrong_count=True)
        with self.assertRaises(b.Refused):q.query('leviathan_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',self.rows,vec(),[D,E],p,40)
        self.assertFalse(any(x[1].endswith('/query') for x in s.calls))
    def test_qdrant_foreign_source_rejected(self):
        q,s,p=self.query(lambda row:row['payload'].update(sourceSHA256='f'*64))
        with self.assertRaises(b.Refused):q.query('leviathan_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',self.rows,vec(),[D,E],p,40)
    def test_qdrant_forged_quote_rejected(self):
        q,s,p=self.query(lambda row:row['payload'].update(quoteSHA256='f'*64))
        with self.assertRaises(b.Refused):q.query('leviathan_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',self.rows,vec(),[D,E],p,40)
    def test_qdrant_forged_id_rejected(self):
        q,s,p=self.query(lambda row:row.update(id='bad'))
        with self.assertRaises(b.Refused):q.query('leviathan_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',self.rows,vec(),[D,E],p,40)
    def test_qdrant_write_payload_no_raw(self):
        def reply(m,p,o):
            if p=='/':return 200,{'version':'fixture'}
            if p.endswith('/count'):return 200,{'status':'ok','result':{'count':2}}
            if m=='GET':return 404,{}
            if p.endswith('wait=true'):return 200,{'status':'ok','result':{'status':'completed'}}
            return 200,{'result':True}
        s,loc=self.fixture_server(reply);q=b.Qdrant.__new__(b.Qdrant);q.local=loc;q.version='fixture'
        class Emb:
            def embed(self,t):return [vec() for _ in t]
        self.assertEqual(q.index('leviathan_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',self.rows,Emb(),'p'),2)
        pts=next(o['points'] for _,p,o in s.calls if p.endswith('wait=true'))
        self.assertTrue(all(set(x)=={'id','payload','vector'} and 'raw' not in x['payload'] for x in pts))
    def test_exact_manifest_profile_separates_runtime(self):
        a=b.manifest_profile(self.rows,[D,E],'a','one','exe')
        self.assertNotEqual(a,b.manifest_profile(self.rows,[D,E],'a','two','exe'))
        self.assertNotEqual(a,b.manifest_profile(self.rows,[D,E],'a','one','exe2'))
    def test_local_route_rejected_before_request(self):
        s,loc=self.fixture_server(lambda *a:(200,{}))
        with self.assertRaises(b.Refused):loc.request('GET','/unexpected')
        self.assertEqual(s.calls,[])
    def test_prior_pinned_dependencies_are_exact(self):
        root=Path(__file__).resolve().parents[2]
        for name,digest in [('core/source_intake.py',b.PIN_INTAKE),('leviathan/server.py',b.PIN_WORKBENCH)]:
            p=root/name
            self.assertTrue(p.is_file())
            self.assertEqual(b.sha(b.read(p)),digest)
            self.assertIsNotNone(b.pin_module(p,digest))
    def test_existing_collection_never_overwrite(self):
        s,loc=self.fixture_server(lambda m,p,o:(200,{'version':'fixture'}))
        q=b.Qdrant.__new__(b.Qdrant);q.local=loc;q.version='fixture'
        with self.assertRaises(b.Refused):q.index('leviathan_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',self.rows,None,'p')
        self.assertFalse(any(m=='PUT' for m,_,_ in s.calls))
if __name__=='__main__':unittest.main()
