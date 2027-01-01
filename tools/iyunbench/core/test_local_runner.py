"""Fictional data and mock HTTP only. No model runtime or actual Torah inputs."""
import copy, hashlib, hmac, http.server, json, os, socket, subprocess, tempfile, threading, time, unittest
from pathlib import Path
import local_runner as R
from evidence import Invalid, canonical, sha, load_json
from ledger import sign, read_events, open_journal, write_new

class Mock(http.server.BaseHTTPRequestHandler):
    protocol_version='HTTP/1.1'
    def log_message(self,*args):pass
    def send_json(self,content,status=200,ctype='application/json'):
        b=canonical(content)
        self.send_response(status);self.send_header('Content-Type',ctype);self.send_header('Content-Length',str(len(b)));self.end_headers()
        try:self.wfile.write(b)
        except OSError:pass
    def do_GET(self):
        self.server.gets+=1
        if self.path!='/v1/models':self.send_json({},404);return
        self.send_json({'object':'list','data':self.server.models})
    def do_POST(self):
        if self.path!='/v1/chat/completions':self.send_json({},404);return
        body=load_json(self.rfile.read(int(self.headers['Content-Length'])))
        self.server.posts.append(body)
        mode=self.server.modes.pop(0) if self.server.modes else 'ok'
        if mode=='http500':self.send_json({'error':'mock error'},500);return
        if mode=='redirect':
            self.send_response(302);self.send_header('Location','http://example.invalid/never-follow');self.send_header('Content-Length','0');self.end_headers();return
        if mode=='timeout':time.sleep(.15)
        if mode=='oversize':
            self.send_response(200);self.send_header('Content-Type','application/json');self.send_header('Content-Length',str(R.MAX_JSON+1));self.end_headers();return
        r={'model':body['model'],'choices':[{'index':0,'message':{'role':'assistant','content':'Fictional answer: dawn [E1].'},'finish_reason':'stop'}],
           'usage':{'prompt_tokens':40,'completion_tokens':8,'total_tokens':48}}
        if mode=='wrong_model':r['model']='different'
        if mode=='length':r['choices'][0]['finish_reason']='length'
        if mode=='missing_usage':del r['usage']
        if mode=='bad_usage':r['usage']['total_tokens']=99
        if mode=='tool':r['choices'][0]['message']['tool_calls']=[{}]
        if mode=='too_many':r['usage']['completion_tokens']=999
        self.send_json(r,ctype='text/html' if mode=='bad_type' else 'application/json')

class LocalTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory(prefix='iyun-runner-fictional-')
        self.root=Path(self.tmp.name);self.out=self.root/'quarantine';self.out.mkdir(mode=0o700)
        self.key=b'l'*32;self.scope_key=b's'*32
        self.server=http.server.ThreadingHTTPServer(('127.0.0.1',0),Mock);self.server.daemon_threads=True
        self.server.gets=0;self.server.posts=[];self.server.modes=[];self.server.models=[{'id':'fixture-A','object':'model','owned_by':'fictional-mock'},{'id':'fixture-B','object':'model','owned_by':'fictional-mock'}]
        self.thread=threading.Thread(target=self.server.serve_forever,kwargs={'poll_interval':.01},daemon=True);self.thread.start()
        (self.root/'question.txt').write_bytes(R.FIXTURE_QUESTION);(self.root/'evidence.txt').write_bytes(R.FIXTURE_TEXT)
        self.model_files=[]
        for role in ('weights','config','tokenizer','license','template'):
            p=self.root/(role+'.fixture');p.write_text('fictional '+role)
            self.model_files.append({'role':role,**R.filepin(self.root,p.name)})
        self.cfg={'schema':R.SCHEMA,'purpose':R.SYNTHETIC,
                  'settings':{'repeats':1,'max_tokens':32,'temperature':0,'timeout_seconds':1,'retries':0},
                  'cases':[{'id':'fictional-1','question':R.filepin(self.root,'question.txt'),'sources':[{'fixture':R.filepin(self.root,'evidence.txt')}],'review':{'status':'not_reviewed','receipt':None}}],
                  'models':[self.model('fixture-A')]}
    def tearDown(self):
        self.server.shutdown();self.server.server_close();self.thread.join(1);self.tmp.cleanup()
    def model(self,name):
        m=next(m for m in self.server.models if m['id']==name)
        return {'id':name,'port':self.server.server_port,'listener_pid':os.getpid(),'listener_start_ticks':R.process_start(os.getpid()),'runtime_sha256':R.file_sha(Path(f'/proc/{os.getpid()}/exe')),'metadata_sha256':sha(canonical(m)),'files':copy.deepcopy(self.model_files)}
    def plan(self):return R.make_plan(self.cfg,self.root,None,None)
    def run_plan(self,plan=None):
        return R.run(self.key,plan or self.plan(),self.root/'journal.jsonl',self.root,None,None,self.out)
    def test_equal_prompt_two_models_two_reps(self):
        self.cfg['models'].append(self.model('fixture-B'));self.cfg['settings']['repeats']=2
        p=self.plan();s=self.run_plan(p)
        self.assertEqual(s['outcomes']['stop'],4);self.assertEqual(len(self.server.posts),4)
        self.assertEqual(len({sha(canonical(x['messages'])) for x in self.server.posts}),1)
        self.assertEqual({x['model'] for x in self.server.posts},{'fixture-A','fixture-B'})
        self.assertTrue(all(x['stream'] is False and x['max_tokens']==32 and x['temperature']==0 for x in self.server.posts))
        self.assertFalse(s['rankable']);self.assertIsNone(s['scores']);R.verify_outputs(s,self.out)
        self.assertEqual([x['primary_planned'] for x in s['models']],[2,2]);self.assertEqual([x['reported_usage_observations'] for x in s['models']],[2,2])
    def test_response_usage_and_quarantine(self):
        p=self.plan();s=self.run_plan(p);r=next(iter(s['state'].values()))
        self.assertEqual((r['input_tokens_reported'],r['output_tokens_reported'],r['total_tokens_reported']),(40,8,48))
        file=self.out/(p['slots'][0]['slot']+'.txt')
        self.assertEqual(file.read_text(),'Fictional answer: dawn [E1].');self.assertEqual(file.stat().st_mode & 0o777,0o600)
    def test_exact_model_metadata(self):
        p=self.plan();self.server.models[0]['owned_by']='changed'
        s=self.run_plan(p);self.assertEqual(s['outcomes']['preflight_rejected'],1);self.assertEqual(self.server.posts,[])
    def test_model_id_missing(self):
        p=self.plan();self.server.models.pop(0);s=self.run_plan(p);self.assertEqual(s['outcomes']['preflight_rejected'],1)
    def test_model_id_duplicate(self):
        p=self.plan();self.server.models.append(self.server.models[0]);s=self.run_plan(p);self.assertEqual(s['outcomes']['preflight_rejected'],1)
    def test_runtime_digest_rejected(self):
        self.cfg['models'][0]['runtime_sha256']='0'*64
        s=self.run_plan();self.assertEqual(s['outcomes']['preflight_rejected'],1);self.assertEqual(self.server.gets,0)
    def test_listener_pid_start_rejected(self):
        self.cfg['models'][0]['listener_start_ticks']+=1
        s=self.run_plan();self.assertEqual(s['outcomes']['preflight_rejected'],1)
    def test_listener_socket_owner_rejected(self):
        other=os.getppid();m=self.cfg['models'][0];m.update(listener_pid=other,listener_start_ticks=R.process_start(other),runtime_sha256=R.file_sha(Path(f'/proc/{other}/exe')))
        s=self.run_plan();self.assertEqual(s['outcomes']['preflight_rejected'],1)
    def test_model_file_tamper(self):
        p=self.plan();(self.root/'weights.fixture').write_text('tampered')
        s=self.run_plan(p);self.assertEqual(s['outcomes']['preflight_rejected'],1);self.assertEqual(len(self.server.posts),0)
    def test_question_file_tamper(self):
        p=self.plan();(self.root/'question.txt').write_text('changed')
        s=self.run_plan(p);self.assertEqual(s['outcomes']['preflight_rejected'],1)
    def test_unknown_source_fixture_rejected(self):
        (self.root/'evidence.txt').write_text('IYUN-FICTIONAL-FIXTURE\nnot the fixed fixture')
        self.cfg['cases'][0]['sources'][0]['fixture']=R.filepin(self.root,'evidence.txt')
        with self.assertRaises(Invalid):self.plan()
    def test_review_promotion_rejected(self):
        self.cfg['cases'][0]['review']['status']='approved_gold'
        with self.assertRaises(Invalid):self.plan()
    def test_no_real_scope(self):
        self.cfg['purpose']=R.REAL
        with self.assertRaises(Invalid):self.plan()
    def test_invalid_endpoint(self):
        with self.assertRaises(Invalid):R.loopback_http(80,'GET','/v1/models',None,1)
        with self.assertRaises(Invalid):R.loopback_http(self.server.server_port,'GET','http://example.invalid/',None,1)
    def test_redirect_never_followed(self):
        self.server.modes=['redirect'];s=self.run_plan();self.assertEqual(s['outcomes']['http_error'],1);self.assertEqual(len(self.server.posts),1)
    def check_protocol(self,mode):
        self.server.modes=[mode];s=self.run_plan();self.assertEqual(s['outcomes']['protocol_error'],1);self.assertEqual(list(self.out.iterdir()),[])
    def test_wrong_response_model(self):self.check_protocol('wrong_model')
    def test_missing_telemetry(self):self.check_protocol('missing_usage')
    def test_bad_token_arithmetic(self):self.check_protocol('bad_usage')
    def test_unexpected_tool(self):self.check_protocol('tool')
    def test_output_cap(self):self.check_protocol('too_many')
    def test_content_type(self):self.check_protocol('bad_type')
    def test_oversize_response(self):self.check_protocol('oversize')
    def test_timeout(self):
        self.cfg['settings']['timeout_seconds']=.05;self.server.modes=['timeout']
        s=self.run_plan();self.assertEqual(s['outcomes']['timeout'],1);self.assertEqual(s['request_dispatch_attempts'],1)
    def test_explicit_retry(self):
        self.cfg['settings']['retries']=1;self.server.modes=['http500','ok']
        s=self.run_plan();self.assertEqual(s['retry_capacity'],1);self.assertEqual(s['retry_started'],1);self.assertEqual(s['outcomes']['stop'],1);self.assertEqual(s['outcomes']['http_error'],1)
    def test_success_does_not_retry(self):
        self.cfg['settings']['retries']=1;s=self.run_plan()
        self.assertEqual(s['retry_started'],0);self.assertEqual(len(self.server.posts),1)
    def test_truncation_no_retry(self):
        self.cfg['settings']['retries']=1;self.server.modes=['length'];s=self.run_plan()
        self.assertEqual(s['retry_started'],0);self.assertEqual(s['outcomes']['length'],1)
    def test_repeat_run_cannot_dispatch_again(self):
        p=self.plan();self.run_plan(p);self.run_plan(p);self.assertEqual(len(self.server.posts),1)
    def test_unresolved_intent_not_reissued(self):
        self.cfg['settings']['retries']=1;p=self.plan()
        with open_journal(self.root/'journal.jsonl') as f:R.append_locked(f,self.key,p,[],'intent',p['slots'][0]['slot'],None)
        s=self.run_plan(p);self.assertEqual(s['indeterminate'],1);self.assertEqual(len(self.server.posts),0);self.assertEqual(s['retry_started'],0)
    def test_signature_and_slot_fairness(self):
        self.cfg['models'].append(self.model('fixture-B'));p=self.plan()
        self.assertEqual(R.verify_plan(self.key,sign(self.key,p)),p)
        changed=copy.deepcopy(p);changed['slots'][1]['prompt_sha256']='d'*64
        with self.assertRaises(Invalid):R.verify_plan(self.key,sign(self.key,changed))
        with self.assertRaises(Invalid):R.verify_plan(self.key,sign(b'x'*32,p))
    def test_external_scope_key_forgery(self):
        ref={'source_sha256':'1'*64,'source_id':'2'*64,'record_sha256':'3'*64,'coordinate':[1],'segment_sha256':'4'*64}
        with self.assertRaises(Invalid):R.source_leaf(self.root,self.scope_key,ref)
    def test_rollback_anchor(self):
        p=self.plan();s=self.run_plan(p);anchor=R.seal_summary(self.key,s)
        with self.assertRaises(Invalid):R.check_anchor(self.key,p,[],anchor)
        with open_journal(self.root/'journal.jsonl') as f:events=read_events(f)
        R.check_anchor(self.key,p,events,anchor)
    def test_tampered_output(self):
        p=self.plan();s=self.run_plan(p);(self.out/(p['slots'][0]['slot']+'.txt')).write_text('modified')
        with self.assertRaises(Invalid):R.verify_outputs(s,self.out)
    def test_missing_role_and_port(self):
        m=self.cfg['models'][0];m['files'].pop()
        with self.assertRaises(Invalid):self.plan()
        m['files']=self.model_files;m['port']='http://example.com'
        with self.assertRaises(Invalid):self.plan()
    def test_pinned_file_symlink(self):
        (self.root/'sym').symlink_to(self.root/'question.txt')
        with self.assertRaises(Invalid):R.filepin(self.root,'sym')
    def test_inspect_is_read_only(self):
        x=R.inspect_local(self.server.server_port,os.getpid(),'fixture-A')
        self.assertEqual(x['metadata_sha256'],self.cfg['models'][0]['metadata_sha256']);self.assertEqual(self.server.posts,[])
    def test_individual_intake_dependency_pins(self):
        here=Path(R.__file__).parent
        self.assertEqual(R.file_sha(here/'source_intake.py'),R.SOURCE_VERIFIER_SHA)
        self.assertEqual(R.file_sha(here/'rights_queue.json'),R.SOURCE_QUEUE_SHA)
    def test_fabricated_digest_cannot_activate_source(self):
        with self.assertRaises(Invalid):R.verify_source_intake(self.root,self.scope_key,'3'*64)
    def test_metadata_candidate_is_not_activated(self):
        q=load_json((Path(R.__file__).parent/'rights_queue.json').read_bytes())
        c=q['candidates'][0]
        with self.assertRaises(Invalid):R.verify_source_intake(self.root,self.scope_key,c['sha256'])
    def test_request_time_excludes_preflight(self):
        s=self.run_plan();r=next(iter(s['state'].values()))
        self.assertGreaterEqual(r['elapsed_seconds'],r['request_elapsed_seconds'])
        self.assertGreaterEqual(r['request_elapsed_seconds'],0)
    def test_actual_cli_plan_run_verify_seal(self):
        root=str(self.root);base=['python3','-B',str(Path(R.__file__).resolve())]
        key=self.root/'operator.key';config=self.root/'config.json';config.write_bytes(canonical(self.cfg));plan=self.root/'plan.json';journal=self.root/'journal.jsonl';anchor=self.root/'seal.json'
        def cmd(*xs):
            r=subprocess.run(base+list(map(str,xs)),capture_output=True,text=True,timeout=20)
            self.assertEqual(r.returncode,0,r.stderr);return json.loads(r.stdout) if r.stdout else None
        cmd('init-key','--key',key)
        cmd('plan','--key',key,'--plan',plan,'--data-root',root,'--config',config)
        common=['--key',key,'--plan',plan,'--journal',journal,'--quarantine',self.out]
        self.assertEqual(cmd('run',*common,'--data-root',root)['outcomes']['stop'],1)
        self.assertEqual(cmd('verify',*common)['outcomes']['stop'],1)
        cmd('seal',*common,'--seal-output',anchor)
        self.assertEqual(cmd('verify',*common,'--anchor',anchor)['outcomes']['stop'],1)
        self.assertEqual(len(self.server.posts),1)

if __name__=='__main__':unittest.main()
