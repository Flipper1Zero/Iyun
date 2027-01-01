import copy, json, os, subprocess, sys, tempfile, unittest, xml.etree.ElementTree as ET
from pathlib import Path
import bridge as B

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
RUNNER=ROOT/'core'
PRIVATE=Path(os.environ.get('IYUN_PRIVATE_DATA',ROOT/'private-data'))
BANK=PRIVATE/'content-authoring-candidates.jsonl'
TEMPLATE=PRIVATE/'independent-review-template.jsonl'
REPORT=PRIVATE/'metadata-evaluation.json'
R=B.load_runner(RUNNER)

class Tests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory(prefix='iyun-oss-fictional-')
        self.p=Path(self.tmp.name);self.quar=self.p/'quarantine';self.quar.mkdir(mode=0o700)
        self.runkey=b'a'*32;self.reviewkey=b'b'*32
        for n,k in [('run.key',self.runkey),('review.key',self.reviewkey)]:
            (self.p/n).write_bytes(k);(self.p/n).chmod(0o600)
        (self.p/'question').write_bytes(R.FIXTURE_QUESTION);(self.p/'evidence').write_bytes(R.FIXTURE_TEXT)
        files=[]
        for role in ('weights','config','tokenizer','license','template'):
            (self.p/role).write_text('fictional data '+role)
            files.append({'role':role,**R.filepin(self.p,role)})
        model={'id':'fixture-model-A','port':8188,'listener_pid':1,'listener_start_ticks':1,
               'runtime_sha256':'1'*64,'metadata_sha256':'2'*64,'files':files}
        self.cfg={'schema':R.SCHEMA,'purpose':R.SYNTHETIC,'cases':[{'id':'fictional-new-test-case',
              'question':R.filepin(self.p,'question'),'sources':[{'fixture':R.filepin(self.p,'evidence')}],
              'review':{'status':'not_reviewed','receipt':None}}],'models':[model],
              'settings':{'repeats':1,'max_tokens':32,'temperature':0,'timeout_seconds':1,'retries':0}}
        self.held,self.inventory=B.inventory(BANK,TEMPLATE)
    def tearDown(self):self.tmp.cleanup()
    def fixture(self,outcome='stop',content='A fictional answer: dawn [E1].',cfg=None):
        plan=R.make_plan(cfg or self.cfg,self.p,None,None,'a'*32)
        slot=plan['slots'][0]
        # Hand-created fictional signed journal receipt for interchange testing only.
        # No actual HTTP, runtime execution or model output provenance is claimed.
        receipt={'outcome':outcome,'request_dispatched':True,'prompt_sha256':slot['prompt_sha256'],
                 'source_scope':[self.cfg['cases'][0]['sources'][0]['fixture']['sha256']],'purpose':R.SYNTHETIC,
                 'elapsed_seconds':1,'request_elapsed_seconds':1,'input_tokens_reported':None,'output_tokens_reported':None,
                 'total_tokens_reported':None,'output_sha256':None,'output_bytes':None}
        if outcome in ('stop','length'):
            raw=content.encode();path=self.quar/(slot['slot']+'.txt');path.write_bytes(raw);path.chmod(0o600)
            receipt.update(input_tokens_reported=4,output_tokens_reported=4,total_tokens_reported=8,
                           output_sha256=B.sha(raw),output_bytes=len(raw))
        events=[];prev=R.ZERO
        for index,kind,r in [(1,'intent',None),(2,'result',receipt)]:
            event=R.sign(self.runkey,{'plan_sha256':B.sha(B.canon(plan)),'index':index,'previous':prev,
                         'kind':kind,'slot':slot['slot'],'receipt':r})
            events.append(event);prev=B.sha(B.canon(event))
        summary=R.journal_verify(self.runkey,plan,events);anchor=R.seal_summary(self.runkey,summary)
        return plan,summary,events,anchor
    def assembly(self,outcome='stop',content='A fictional answer: dawn [E1].',trans=False,cfg=None):
        p,s,e,a=self.fixture(outcome,content,cfg)
        return B.assemble(R,p,s,self.quar,self.p,None,None,self.reviewkey,self.held,[p['slots'][0]['slot']] if trans else [])
    def annotate(self,lane,account):
        result=[{'from_name':n,'to_name':'question','type':'choices','value':{'choices':[choices[0]]}} for n,choices in B.CHOICES.items()]
        result += [{'from_name':n,'to_name':'question','type':'textarea','value':{'text':['Fictional review for testing']}} for n in B.TEXT_FIELDS]
        return [{'data':x['data'],'annotations':[{'completed_by':{'id':account,'email':'private@example.invalid'},'ground_truth':False,'was_cancelled':False,'result':result}]} for x in lane]
    def test_actual_bank_all_held(self):
        self.assertEqual(self.inventory['held_for_materialization_and_review'],40);self.assertEqual(self.inventory['approved_gold'],0)
        self.assertEqual(len(self.held['ids']),40)
    def test_bank_hash_tamper(self):
        p=self.p/'wrong';p.write_bytes(BANK.read_bytes()+b' ')
        with self.assertRaises(B.Reject):B.inventory(p,TEMPLATE)
    def test_actual_trec_1020_rows(self):
        files,report=B.trec_files(REPORT);self.assertEqual(report['rows'],1020);self.assertFalse(report['qrels_exported'])
        for f in files.values():
            self.assertEqual(len(f.splitlines()),340)
            for l in f.decode().splitlines():self.assertEqual(len(l.split()),6)
    def test_trec_tamper(self):
        p=self.p/'wrong';p.write_bytes(REPORT.read_bytes()+b' ')
        with self.assertRaises(B.Reject):B.trec_files(p)
    def test_verify_runner_and_seal(self):
        p,s,e,a=self.fixture()
        check,obs=B.verify_run(R,self.runkey,None,R.sign(self.runkey,p),e,a,self.quar,self.p,None)
        self.assertEqual(check,p);self.assertEqual(obs['tip'],s['tip'])
    def test_rollback_reject(self):
        p,s,e,a=self.fixture()
        with self.assertRaises(ValueError):B.verify_run(R,self.runkey,None,R.sign(self.runkey,p),e[:1],a,self.quar,self.p,None)
    def test_old_seal_reject(self):
        p,s,e,a=self.fixture();older=R.seal_summary(self.runkey,R.journal_verify(self.runkey,p,e[:1]))
        with self.assertRaises(ValueError):B.verify_run(R,self.runkey,None,R.sign(self.runkey,p),e,older,self.quar,self.p,None)
    def test_output_tampering_reject(self):
        p,s,e,a=self.fixture();next(self.quar.iterdir()).write_text('altered')
        with self.assertRaises(ValueError):B.verify_run(R,self.runkey,None,R.sign(self.runkey,p),e,a,self.quar,self.p,None)
    def test_question_tampering_reject(self):
        p,s,e,a=self.fixture();(self.p/'question').write_text('changed')
        with self.assertRaises(ValueError):B.verify_run(R,self.runkey,None,R.sign(self.runkey,p),e,a,self.quar,self.p,None)
    def test_unsigned_plan_rejection(self):
        p,s,e,a=self.fixture()
        with self.assertRaises(ValueError):B.verify_run(R,self.runkey,None,p,e,a,self.quar,self.p,None)
    def test_inspect_no_content_or_gold(self):
        rows,lanes,tm,m=self.assembly()
        s=B.canon(rows);self.assertNotIn(b'Meadowtown',s);self.assertNotIn(b'dawn',s);self.assertNotIn(b'fixture-model-A',s)
        self.assertEqual(rows[0]['target'],'');self.assertFalse(rows[0]['metadata']['rankable'])
    def test_distinct_blind_ids_no_model(self):
        r,l,t,m=self.assembly();a=l['review_a'][0]['data'];b=l['review_b'][0]['data']
        self.assertNotEqual(a['task_token'],b['task_token']);self.assertEqual(a['candidate_response'],b['candidate_response'])
        self.assertNotIn('fixture-model-A',B.canon(l).decode())
        self.assertTrue(m['review_map'])
    def test_identity_leak_stops(self):
        with self.assertRaises(B.Reject):self.assembly(content='Output from fixture-model-A')
    def test_held_case_cannot_export(self):
        cfg=copy.deepcopy(self.cfg);cfg['cases'][0]['id']=next(iter(self.held['ids']))
        with self.assertRaises(B.Reject):self.assembly(cfg=cfg)
    def test_held_prompt_reject_even_renamed(self):
        p,s,e,a=self.fixture();self.held['question_hashes'].add(p['config']['cases'][0]['question']['sha256'])
        with self.assertRaises(B.Reject):B.assemble(R,p,s,self.quar,self.p,None,None,self.reviewkey,self.held)
    def test_held_source_hash_reject_even_renamed(self):
        p,s,e,a=self.fixture();known=next(iter(self.held['source_hashes']));p['config']['cases'][0]['sources']=[{'source_sha256':known}]
        with self.assertRaises(B.Reject):B.assemble(R,p,s,self.quar,self.p,None,None,self.reviewkey,self.held)
    def test_truncation_never_reviewed(self):
        r,l,t,m=self.assembly(outcome='length')
        self.assertEqual(len(l['review_a']),0);self.assertEqual(r[0]['metadata']['outcome'],'length')
    def test_failure_record_kept(self):
        r,l,t,m=self.assembly(outcome='http_error')
        self.assertEqual(len(l['review_a']),0);self.assertEqual(r[0]['metadata']['outcome'],'http_error')
    def test_comet_selection_explicit(self):
        r,l,t,m=self.assembly(trans=True);self.assertEqual(len(t),1);self.assertNotIn('ref',t[0]);self.assertEqual(t[0]['status'],'reference-free-advisory-only')
    def test_comet_truncated_reject(self):
        with self.assertRaises(B.Reject):self.assembly(outcome='length',trans=True)
    def test_review_pair_quarantined_identity_removed(self):
        r,l,t,m=self.assembly();a=self.annotate(l['review_a'],10);b=self.annotate(l['review_b'],11)
        result=B.import_reviews(m,a,b,10,11);self.assertEqual(len(result['paired_unverified']),1);self.assertEqual(result['eligible_gold'],0)
        self.assertNotIn(b'private@example.invalid',B.canon(result));self.assertFalse(result['paired_unverified'][0]['independent_qualification_verified'])
    def test_same_reviewer_rejected(self):
        r,l,t,m=self.assembly()
        with self.assertRaises(B.Reject):B.import_reviews(m,self.annotate(l['review_a'],10),self.annotate(l['review_b'],10),10,10)
    def test_wrong_reviewer_rejected(self):
        r,l,t,m=self.assembly()
        with self.assertRaises(B.Reject):B.import_reviews(m,self.annotate(l['review_a'],11),[],10,11)
    def test_swapped_lane_rejected(self):
        r,l,t,m=self.assembly()
        with self.assertRaises(B.Reject):B.import_reviews(m,self.annotate(l['review_b'],10),[],10,11)
    def test_tampered_task_rejected(self):
        r,l,t,m=self.assembly();a=self.annotate(l['review_a'],10);a[0]['data']['question']='changed'
        with self.assertRaises(B.Reject):B.import_reviews(m,a,[],10,11)
    def test_ground_truth_flag_rejected(self):
        r,l,t,m=self.assembly();a=self.annotate(l['review_a'],10);a[0]['annotations'][0]['ground_truth']=True
        with self.assertRaises(B.Reject):B.import_reviews(m,a,[],10,11)
    def test_missing_pair_counted_not_approved(self):
        r,l,t,m=self.assembly();result=B.import_reviews(m,self.annotate(l['review_a'],10),[],10,11)
        self.assertEqual(result['missing_or_cancelled_pairs'],1);self.assertEqual(result['eligible_gold'],0)
    def test_duplicate_annotation_rejected(self):
        r,l,t,m=self.assembly();a=self.annotate(l['review_a'],10);a[0]['annotations'].append(a[0]['annotations'][0])
        with self.assertRaises(B.Reject):B.import_reviews(m,a,[],10,11)
    def test_unsigned_manifest_reject(self):
        with self.assertRaises(B.Reject):B.unwrap(self.reviewkey,{'policy':B.POLICY})
    def test_review_form_field_contract(self):
        root=ET.parse(HERE/'label_config.xml').getroot()
        self.assertEqual({x.attrib['name'] for x in root.iter() if x.tag in ('Choices','TextArea')},set(B.CHOICES)|set(B.TEXT_FIELDS))
    def comet_fixture(self):
        r,l,t,m=self.assembly(trans=True);b=B.jsonl(t);p=self.p/'comet.jsonl';p.write_bytes(b)
        m['files']={'comet_advisory.jsonl':{'sha256':B.sha(b),'bytes':len(b)}}
        results=[{'id':t[0]['id'],'input_sha256':B.sha(B.canon(t[0])),
                  'error_spans':[{'start':0,'end':1,'text':t[0]['mt'][0],'severity':'minor','confidence':0.3}]}]
        receipt={'model_id':'fictional-metric','model_artifact_sha256':'1'*64,'license_receipt_sha256':'2'*64,'private_offline_confirmed':True}
        return m,p,results,receipt
    def test_comet_span_intake_unverified(self):
        m,p,r,receipt=self.comet_fixture();o=B.import_comet(m,p,r,receipt)
        self.assertFalse(o['model_execution_verified']);self.assertIsNone(o['scores']);self.assertFalse(o['gold_approved'])
    def test_comet_false_span_reject(self):
        m,p,r,receipt=self.comet_fixture();r[0]['error_spans'][0]['text']='wrong'
        with self.assertRaises(B.Reject):B.import_comet(m,p,r,receipt)
    def test_comet_score_reject(self):
        m,p,r,receipt=self.comet_fixture();r[0]['score']=0.99
        with self.assertRaises(B.Reject):B.import_comet(m,p,r,receipt)
    def test_comet_wrong_digest_reject(self):
        m,p,r,receipt=self.comet_fixture();r[0]['input_sha256']='0'*64
        with self.assertRaises(B.Reject):B.import_comet(m,p,r,receipt)
    def test_authoring_has_no_candidate_or_model(self):
        p,s,e,a=self.fixture()
        l,m=B.assemble_authoring(R,p,self.p,None,None,self.reviewkey,self.held)
        self.assertEqual(len(l['authoring_a']),1)
        self.assertNotEqual(l['authoring_a'][0]['data']['task_token'],l['authoring_b'][0]['data']['task_token'])
        self.assertNotIn(b'candidate_response',B.canon(l));self.assertNotIn(b'fixture-model-A',B.canon(l))
        self.assertNotIn(b'A fictional answer:',B.canon(l));self.assertNotIn(b'model',B.canon(m))
    def test_authoring_form_only_suitability_no_response_assessment(self):
        root=ET.parse(HERE/'authoring_config.xml').getroot()
        names={x.attrib['name'] for x in root.iter() if x.tag in ('Choices','TextArea')}
        self.assertEqual(names,{'suitability'}|set(B.TEXT_FIELDS))
    def test_authoring_intake_remains_unreviewed_gold(self):
        p,s,e,a=self.fixture()
        l,m=B.assemble_authoring(R,p,self.p,None,None,self.reviewkey,self.held)
        manifest={'schema':'iyun-oss-review-export-v1','policy':B.POLICY,'run_id':p['run_id'],'journal_tip':s['tip'],'authoring_map':m}
        x=self.annotate(l['authoring_a'],12);y=self.annotate(l['authoring_b'],13)
        for z in x+y:
            ann=z['annotations'][0];ann['result']=[v for v in ann['result'] if v['from_name'] not in ('assessment','confidence')]
        result=B.import_reviews(manifest,x,y,12,13,True)
        self.assertEqual(result['review_type'],'independent_authoring');self.assertEqual(len(result['paired_unverified']),1)
        self.assertEqual(result['eligible_gold'],0)
    def test_authoring_rejects_candidate_assessment_fields(self):
        p,s,e,a=self.fixture();l,m=B.assemble_authoring(R,p,self.p,None,None,self.reviewkey,self.held)
        manifest={'schema':'iyun-oss-review-export-v1','policy':B.POLICY,'run_id':p['run_id'],'journal_tip':s['tip'],'authoring_map':m}
        with self.assertRaises(B.Reject):B.import_reviews(manifest,self.annotate(l['authoring_a'],1),[],1,2,True)
    def test_candidate_lane_cannot_be_authoring(self):
        p,s,e,a=self.fixture();l,m=B.assemble_authoring(R,p,self.p,None,None,self.reviewkey,self.held)
        _,cand,_,body=B.assemble(R,p,s,self.quar,self.p,None,None,self.reviewkey,self.held)
        body['authoring_map']=m
        with self.assertRaises(B.Reject):B.import_reviews(body,self.annotate(cand['review_a'],1),[],1,2,True)
    def test_cli_export_run_fictional(self):
        plan,s,e,a=self.fixture()
        for n,v in [('plan.json',R.sign(self.runkey,plan)),('anchor.json',a)]:(self.p/n).write_bytes(B.canon(v))
        (self.p/'journal.jsonl').write_bytes(B.jsonl(e))
        cmd=[sys.executable,'-B',str(HERE/'bridge.py'),'export-run','--runner',str(RUNNER),'--run-key',str(self.p/'run.key'),'--review-key',str(self.p/'review.key'),
             '--plan',str(self.p/'plan.json'),'--journal',str(self.p/'journal.jsonl'),'--anchor',str(self.p/'anchor.json'),'--quarantine',str(self.quar),'--data-root',str(self.p),
             '--bank',str(BANK),'--templates',str(TEMPLATE),'--out',str(self.p/'export'),'--confirm-private-local-review']
        got=subprocess.run(cmd,capture_output=True,text=True);self.assertEqual(got.returncode,0,got.stderr)
        result=B.parse(got.stdout);self.assertEqual(result['review_tasks_each'],1)
        root=self.p/'export';m=B.unwrap(self.reviewkey,B.parse((root/'PRIVATE_OWNER_MANIFEST.json').read_bytes()))
        self.assertEqual(m['policy'],B.POLICY)
        for n,ref in m['files'].items():self.assertEqual(B.sha((root/n).read_bytes()),ref['sha256'])
if __name__=='__main__':unittest.main(verbosity=2)
