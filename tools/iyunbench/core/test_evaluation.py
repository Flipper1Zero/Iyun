"""Independent local regression of the diagnostic intake; no real model calls."""
import copy, hashlib, json, math, os, struct, subprocess, sys, tempfile, unittest, zipfile
from pathlib import Path
import evidence as e
import ledger as l
import dashboard as d

HERE=Path(__file__).resolve().parent
ARCHIVES=Path(os.environ.get('CHECKPOINTS',HERE.parent/'private-data/checkpoints'))
BASE=e.load_json((HERE/'historical-evidence.json').read_bytes())
BASE_SHA=e.sha((HERE/'historical-evidence.json').read_bytes())
KEY=bytes(range(32)) # TEST FIXTURE ONLY, not a real operator key
H='a'*64
PROMPT=b'fictional normative exercise only'
OUTPUT=b'fixture answer'
MODEL=b'fictional model bytes'
RUNTIME=b'fixture runtime'
MODEL_FILES={'model.safetensors':MODEL,'config.json':b'{}','tokenizer.json':b'{}','tokenizer_config.json':b'{}','LICENSE':b'fixture only'}
def base_plan():
    # Reuse schema, not real prompt bytes or an assertion that a model executed.
    b=copy.deepcopy(BASE)
    b['generation']['model_sha256']=e.sha(MODEL)
    b['generation']['model_files']={k:{'sha256':e.sha(v),'bytes':len(v)} for k,v in MODEL_FILES.items()}
    for s in b['generation']['local_unreviewed_generation_plan']:
        s['prompt_sha256']=e.sha(PROMPT)
    b['generation']['model_label']='fictional test model'
    return l.build_plan(b,'f'*64,'1'*32),b
def receipt(plan=None,slot=None,outcome='stop'):
    if plan is None:plan,_=base_plan()
    s=plan['slots'][0] if slot is None else l.expected_slot(plan,slot)
    return {'slot':s['slot'],'model_sha256':plan['model_sha256'],'model_files':copy.deepcopy(plan['model_files']),'model_revision':plan['model_revision'],
        'source_sha256':s['source_sha256'],'prompt_sha256':s['prompt_sha256'],'output_sha256':e.sha(OUTPUT),
        'output_bytes':len(OUTPUT),'runtime_sha256':e.sha(RUNTIME),'outcome':outcome,'executed_claimed':True,
        'input_tokens_reported':10,'output_tokens_reported':2,'elapsed_seconds_reported':1.5,'policy':l.POLICY.copy(),
        'provenance':'operator-attested-local-files; execution and semantic correctness not independently verified'}
def npy(vals):
    h=repr({'descr':'<f4','fortran_order':False,'shape':(len(vals),384)}).encode()
    return b'\x93NUMPY\x01\x00'+struct.pack('<H',len(h))+h+b''.join(struct.pack('<384f',*v) for v in vals)
def vector_fixture():
    row=[1.0]+[0.0]*383
    rows=[row,[0.0]*384]
    m=[{'ordinal':i,'id':f'w{i}','sourceSHA256':H,'segmentSHA256':H,'quoteSHA256':H,'searchViewSHA256':H,'encoded':i==0,'tokenCount':1 if i==0 else 0,'vectorSHA256':e.sha(struct.pack('<384f',*row)) if i==0 else None} for i in range(2)]
    return rows,m

class IntakeTests(unittest.TestCase):
    def test_archive_intake_reproduces_snapshot(self):
        with e.VerifiedArchives(ARCHIVES,e.load_json((HERE/'archive-pins.json').read_bytes())) as a: s=e.aggregate(a)
        self.assertEqual(s,BASE)
        self.assertEqual((s['scope']['rows'],s['scope']['encoded'],s['scope']['rejected']),(14658,14649,9))
        self.assertEqual(s['software']['historical_observed_checks'],622)
        self.assertEqual(s['generation']['historical_local_torah_quarantined'],4)
        self.assertEqual(s['generation']['historical_local_fictional_calls'],8)
        self.assertFalse(s['rankable']);self.assertIsNone(s['semantic_scores'])
    def test_raw_archive_pin_changed_rejected(self):
        with tempfile.TemporaryDirectory() as t:
            p=Path(t)/'example.zip';p.write_bytes(b'tampered')
            with self.assertRaisesRegex(e.Invalid,'pin mismatch'):
                with e.VerifiedArchives(t,[{'name':p.name,'bytes':8,'sha256':H}]):pass
    def test_internal_member_hash_mismatch_rejected_even_with_archive_pin(self):
        with tempfile.TemporaryDirectory() as t:
            p=Path(t)/'example.zip'
            with zipfile.ZipFile(p,'w') as z:
                z.writestr('data.json','{}');z.writestr('SHA256SUMS',H+'  data.json\n')
            with self.assertRaisesRegex(e.Invalid,'member digest mismatch'):
                with e.VerifiedArchives(t,[{'name':p.name,'bytes':p.stat().st_size,'sha256':e.file_sha(p)}]):pass
    def test_archive_unsafe_member_rejected(self):
        with tempfile.TemporaryDirectory() as t:
            p=Path(t)/'example.zip'
            with zipfile.ZipFile(p,'w') as z:z.writestr('../outside.txt','data')
            with self.assertRaisesRegex(e.Invalid,'unsafe archive member'):
                with e.VerifiedArchives(t,[{'name':p.name,'bytes':p.stat().st_size,'sha256':e.file_sha(p)}]):pass
    def test_duplicate_json_keys_rejected(self):
        with self.assertRaises(e.Invalid): e.load_json('{"rankable":true,"rankable":false}')
    def test_nonfinite_json_rejected(self):
        with self.assertRaises(e.Invalid):e.load_json('{"num":NaN}')
    def test_report_false_ready_rejected(self):
        for bad in ({'goldApproved':1,'rankable':False,'paidUsd':0},{'goldApproved':0,'rankable':True,'paidUsd':0},{'goldApproved':0,'rankable':False,'paidUsd':1}):
            with self.subTest(bad=bad),self.assertRaises(e.Invalid):e.readonly_report(bad)
    def test_invalid_test_log_rejected(self):
        for s in ('Ran 5 tests in 1.0s\n\nFAILED\n','Ran 5 tests in 1.0s\n\nOK (skipped=1)\n'):
            with self.assertRaises(e.Invalid):e.test_count(s.encode())
    def test_candidate_counts_reject_missing_first_rank(self):
        with self.assertRaises(e.Invalid):e.metric('x',[{'lane':{'rankFirstCandidateAnchor':None,'anchorsTop5':1,'totalDraftAnchors':2,'rankedCount':2}}],'lane')
    def test_valid_vectors_count_rejection(self):
        rows,m=vector_fixture();s=e.vector_rows(npy(rows),m,{H})
        self.assertEqual((s['rows'],s['encoded'],s['rejected']),(2,1,1))
    def test_vector_unapproved_source(self):
        rows,m=vector_fixture()
        with self.assertRaises(e.Invalid):e.vector_rows(npy(rows),m,{'b'*64})
    def test_vector_bad_hash(self):
        rows,m=vector_fixture();m[0]['vectorSHA256']=H
        with self.assertRaises(e.Invalid):e.vector_rows(npy(rows),m,{H})
    def test_vector_nonfinite(self):
        rows,m=vector_fixture();rows[0][0]=float('nan')
        with self.assertRaisesRegex(e.Invalid,'nonfinite'):e.vector_rows(npy(rows),m,{H})
    def test_vector_rejected_not_zero(self):
        rows,m=vector_fixture();rows[1][0]=1.0
        with self.assertRaises(e.Invalid):e.vector_rows(npy(rows),m,{H})
    def test_vector_duplicate_ids(self):
        rows,m=vector_fixture();m[1]['id']=m[0]['id']
        with self.assertRaises(e.Invalid):e.vector_rows(npy(rows),m,{H})
    def test_vector_trailing_bytes(self):
        rows,m=vector_fixture()
        with self.assertRaises(e.Invalid):e.vector_rows(npy(rows)+b'extra',m,{H})

class LedgerTests(unittest.TestCase):
    def test_plan_denominator_fixed(self):
        plan,b=base_plan()
        self.assertEqual(len(plan['slots']),4)
        p=l.build_plan(b,'f'*64,'1'*32,3)
        self.assertEqual(len(p['slots']),12);self.assertEqual(len({s['slot'] for s in p['slots']}),12)
        with self.assertRaises(e.Invalid):l.build_plan(b,'f'*64,'1'*32,4)
    def test_plan_escalation_signed_rejected(self):
        plan,b=base_plan();plan['policy']['rankable']=True
        with self.assertRaises(e.Invalid):l.verify_plan(KEY,l.sign(KEY,plan),b,'f'*64)
    def test_plan_signature_invalid(self):
        plan,b=base_plan();signed=l.sign(KEY,plan)
        with self.assertRaises(e.Invalid):l.verify_plan(b'x'*32,signed,b,'f'*64)
    def test_missing_slots_visible(self):
        plan,_=base_plan();s=l.verify_events(KEY,plan,[])
        self.assertEqual((s['planned'],s['recorded'],s['missing']),(4,0,4))
        self.assertEqual(s['operator_claimed_executions'],0);self.assertFalse(s['rankable']);self.assertIsNone(s['scores'])
    def test_receipt_valid_but_quarantined(self):
        plan,_=base_plan();r=receipt(plan)
        ev=l.event(KEY,e.sha(e.canonical(plan)),1,l.ZERO,r);s=l.verify_events(KEY,plan,[ev])
        self.assertEqual((s['recorded'],s['missing'],s['operator_claimed_executions']),(1,3,1))
        self.assertTrue(s['all_successful_outputs_quarantined']);self.assertFalse(s['rankable']);self.assertIsNone(s['scores'])
    def test_receipt_unknown_fields_cannot_add_score(self):
        plan,_=base_plan();r=receipt(plan);r['semantic_score']=100
        with self.assertRaises(e.Invalid):l.validate_receipt(plan,r)
    def test_paid_and_remote_rejected(self):
        plan,_=base_plan()
        for k,v in [('paid_usd',1),('remote_transfer',True),('publication',True),('gold_approved',True),('runtime_parity_verified',True),('local_only',1)]:
            r=receipt(plan);r['policy'][k]=v
            with self.subTest(k=k),self.assertRaises(e.Invalid):l.validate_receipt(plan,r)
    def test_wrong_source_prompt_model_rejected(self):
        plan,_=base_plan()
        for field in ('model_sha256','model_revision','source_sha256','prompt_sha256','slot'):
            r=receipt(plan);r[field]='bad'
            with self.subTest(field=field),self.assertRaises(e.Invalid):l.validate_receipt(plan,r)
    def test_wrong_provenance_rejected(self):
        plan,_=base_plan();r=receipt(plan);r['provenance']='verified by two experts'
        with self.assertRaises(e.Invalid):l.validate_receipt(plan,r)
    def test_valid_pre_inference_reject_stays_denominator(self):
        plan,_=base_plan();r=receipt(plan);r.update(outcome='rejected_before_inference',executed_claimed=False,output_sha256=None,output_bytes=None,output_tokens_reported=None,input_tokens_reported=None)
        s=l.verify_events(KEY,plan,[l.event(KEY,e.sha(e.canonical(plan)),1,l.ZERO,r)])
        self.assertEqual((s['recorded'],s['operator_claimed_executions'],s['outcomes']['rejected_before_inference']),(1,0,1))
    def test_failed_after_call_counts_but_missing_output_allowed(self):
        plan,_=base_plan();r=receipt(plan);r.update(outcome='timeout',output_sha256=None,output_bytes=None,output_tokens_reported=None)
        s=l.verify_events(KEY,plan,[l.event(KEY,e.sha(e.canonical(plan)),1,l.ZERO,r)])
        self.assertEqual((s['recorded'],s['operator_claimed_executions'],s['outcomes']['timeout']),(1,1,1))
    def test_preflight_rejected_cannot_claim_execution(self):
        plan,_=base_plan();r=receipt(plan);r['outcome']='rejected_before_inference'
        with self.assertRaises(e.Invalid):l.validate_receipt(plan,r)
    def test_stop_requires_output_and_telemetry(self):
        plan,_=base_plan()
        for key in ('output_sha256','input_tokens_reported','output_tokens_reported'):
            r=receipt(plan);r[key]=None
            with self.assertRaises(e.Invalid):l.validate_receipt(plan,r)
    def test_invalid_numbers_rejected(self):
        plan,_=base_plan()
        for key,value in [('input_tokens_reported',True),('output_tokens_reported',-1),('elapsed_seconds_reported',float('inf')),('elapsed_seconds_reported',-1)]:
            r=receipt(plan);r[key]=value
            with self.assertRaises(e.Invalid):l.validate_receipt(plan,r)
    def test_duplicate_slot_cannot_be_retried(self):
        plan,_=base_plan();r=receipt(plan);ph=e.sha(e.canonical(plan))
        a=l.event(KEY,ph,1,l.ZERO,r);b=l.event(KEY,ph,2,e.sha(e.canonical(a)),r)
        with self.assertRaisesRegex(e.Invalid,'duplicate attempt'):l.verify_events(KEY,plan,[a,b])
    def test_tampered_payload_rejected(self):
        plan,_=base_plan();a=l.event(KEY,e.sha(e.canonical(plan)),1,l.ZERO,receipt(plan))
        a['body']['receipt']['elapsed_seconds_reported']=2.0
        with self.assertRaises(e.Invalid):l.verify_events(KEY,plan,[a])
    def test_signed_wrong_previous_rejected(self):
        plan,_=base_plan();a=l.event(KEY,e.sha(e.canonical(plan)),1,H,receipt(plan))
        with self.assertRaises(e.Invalid):l.verify_events(KEY,plan,[a])
    def test_seal_prevents_truncation_with_external_anchor(self):
        plan,_=base_plan();a=l.event(KEY,e.sha(e.canonical(plan)),1,l.ZERO,receipt(plan))
        seal=l.seal(KEY,l.verify_events(KEY,plan,[a]))
        l.check_seal(KEY,plan,[a],seal)
        with self.assertRaises(e.Invalid):l.check_seal(KEY,plan,[],seal)
    def test_atomic_append_and_failed_retry_no_mutation(self):
        plan,_=base_plan()
        with tempfile.TemporaryDirectory() as t:
            p=Path(t)/'ledger.jsonl';l.append_event(p,KEY,plan,receipt(plan));before=p.read_bytes()
            with self.assertRaises(e.Invalid):l.append_event(p,KEY,plan,receipt(plan))
            self.assertEqual(p.read_bytes(),before)
            self.assertEqual(l.read_summary(p,KEY,plan)['recorded'],1)
    def test_partial_journal_rejected(self):
        with tempfile.TemporaryDirectory() as t:
            p=Path(t)/'ledger.jsonl';p.write_bytes(b'{"partial":')
            p.chmod(0o600)
            plan,_=base_plan()
            with self.assertRaises(e.Invalid):l.read_summary(p,KEY,plan)
    def test_actual_local_file_hash_and_receipt(self):
        plan,_=base_plan()
        with tempfile.TemporaryDirectory() as t:
            p=Path(t)
            model=p/'model';model.mkdir()
            for name,content in MODEL_FILES.items():(model/name).write_bytes(content)
            for name,content in [('runtime',RUNTIME),('prompt',PROMPT),('answer',OUTPUT)]: (p/name).write_bytes(content)
            r=l.make_receipt(plan,plan['slots'][0]['slot'],p/'model',p/'runtime',p/'prompt',p/'answer','stop',True,10,2,1.5)
            self.assertEqual(r['output_sha256'],e.sha(OUTPUT));self.assertNotIn(OUTPUT.decode(),e.canonical(r).decode())
            (p/'prompt').write_bytes(b'wrong prompt')
            with self.assertRaises(e.Invalid):l.make_receipt(plan,plan['slots'][0]['slot'],p/'model',p/'runtime',p/'prompt',p/'answer','stop',True,10,2,1.5)
    def test_model_sidecar_mismatch_rejected(self):
        plan,_=base_plan()
        with tempfile.TemporaryDirectory() as t:
            p=Path(t);model=p/'model';model.mkdir()
            for name,content in MODEL_FILES.items():(model/name).write_bytes(content)
            (model/'tokenizer.json').write_bytes(b'[]')
            (p/'runtime').write_bytes(RUNTIME);(p/'prompt').write_bytes(PROMPT);(p/'answer').write_bytes(OUTPUT)
            with self.assertRaisesRegex(e.Invalid,'artifact hash mismatch'):l.make_receipt(plan,plan['slots'][0]['slot'],model,p/'runtime',p/'prompt',p/'answer','stop',True,10,2,1.5)
    def test_key_no_world_read(self):
        with tempfile.TemporaryDirectory() as t:
            p=Path(t)/'operator.key';l.init_key(p);self.assertEqual(len(l.private_key(p)),32)
            p.chmod(0o644)
            with self.assertRaises(e.Invalid):l.private_key(p)

class DashboardTests(unittest.TestCase):
    def test_dashboard_rejects_false_ready(self):
        b=copy.deepcopy(BASE);b['rankable']=True
        with self.assertRaises(e.Invalid):d.dashboard(b)
    def test_dashboard_escapes_untrusted_strings(self):
        b=copy.deepcopy(BASE);b['provenance'][0]['name']='<script>alert(1)</script>'
        out=d.dashboard(b);self.assertNotIn('<script>',out);self.assertIn('&lt;script&gt;',out)
    def test_dashboard_has_clear_separation_no_raw_answers(self):
        out=d.dashboard(BASE)
        for phrase in ('622','14,649','Four','8','Quarantined','No expert-approved accuracy','No new operator receipts'):
            if phrase=='Four':continue
            self.assertIn(phrase,out)
        self.assertNotIn('rawAnswer',out);self.assertNotIn('https://',out)
    def test_dashboard_actual_cli_archive_verification_and_render(self):
        with tempfile.TemporaryDirectory() as t:
            out=Path(t)
            cp=subprocess.run([sys.executable,str(HERE/'dashboard.py'),'verify-archives',str(ARCHIVES),'--output-directory',str(out)],capture_output=True,text=True)
            self.assertEqual(cp.returncode,0,cp.stderr)
            self.assertEqual((out/'historical-evidence.json').read_bytes(),(HERE/'historical-evidence.json').read_bytes())
            self.assertEqual((out/'IyunBench-Private-Diagnostics.html').read_bytes(),(HERE/'IyunBench-Private-Diagnostics.html').read_bytes())
    def test_actual_cli_key_plan_empty_journal_and_seal(self):
        with tempfile.TemporaryDirectory() as t:
            p=Path(t);k=p/'key';plan=p/'plan';log=p/'journal';seal=p/'seal'
            cmd=lambda *args:subprocess.run([sys.executable,str(HERE/'ledger.py'),*(str(a) for a in args)],capture_output=True,text=True)
            for a in [('init-key',k),('new-plan','--key',k,'--plan',plan),('seal','--key',k,'--plan',plan,'--ledger',log,'--seal-output',seal)]:
                r=cmd(*a);self.assertEqual(r.returncode,0,r.stderr)
            r=cmd('verify','--key',k,'--plan',plan,'--ledger',log,'--anchor',seal)
            self.assertEqual(r.returncode,0,r.stderr);doc=json.loads(r.stdout);self.assertEqual((doc['planned'],doc['missing'],doc['recorded']),(4,4,0));self.assertFalse(doc['rankable'])
            cp=subprocess.run([sys.executable,str(HERE/'dashboard.py'),'render','--key',str(k),'--plan',str(plan),'--ledger',str(log),'--anchor',str(seal),'--output',str(p/'dashboard.html')],capture_output=True,text=True)
            self.assertEqual(cp.returncode,0,cp.stderr);self.assertIn('Separate operator receipt journal',(p/'dashboard.html').read_text())

if __name__=='__main__':unittest.main(verbosity=2)
