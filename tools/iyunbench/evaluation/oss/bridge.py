"""Private IyunBench OSS interchange. No network, inference, semantic scores or gold promotion."""
import argparse, hashlib, hmac, importlib, json, math, os, re, secrets, stat, sys
from pathlib import Path

PINS = {
 'local_runner.py':'7322bdd9fbe8af71195dda73e2c9a0f4f6ae97eb0942371d03a3cfe5aa7884b8',
 'evidence.py':'a02f0d8efb378223365a4f90172c715efcaa8c285bb824bf247baca1ff4f813e',
 'ledger.py':'dd7f6f71550b7e1782606f828be900e6bcd84bd8f8c443681202fcc513f9b54f',
 'source_intake.py':'6fd2488a15bcaf335fbd72a59c135e74e3864bb9231541f92ac08a7aa6337f5c',
 'rights_queue.json':'68577d857f93b3141d72172f069bb4520bb113347d56cc85cd2eb3af7ba09900'
}
BANK_SHA='dfd2b08aff8129f0c2ead21405ec43b2496b919ebda8d46a6de0fd97e170c2da'
TEMPLATE_SHA='1d56f47653a2ef1229651370bffa15e169fa390d832273e4f3a57962b5286c8d'
RETRIEVAL_SHA='02541eff9aa5c00b5f89030cbfe2055a2b543d5638a1b2a7148d7b0b99de5802'
POLICY={'private_local_only':True,'remote_transfer':False,'publication':False,'training':False,
        'rankable':False,'gold_approved':False,'semantic_scores':None}
MAX=16*1024*1024
class Reject(ValueError):pass
def check(v,msg):
    if not v: raise Reject(msg)
def pairs(xs):
    d={}
    for k,v in xs:
        check(k not in d,'duplicate JSON key'); d[k]=v
    return d
def parse(b): return json.loads(b,object_pairs_hook=pairs,parse_constant=lambda _: (_ for _ in ()).throw(Reject('nonfinite JSON')))
def canon(x): return json.dumps(x,sort_keys=True,separators=(',',':'),ensure_ascii=False,allow_nan=False).encode()
def sha(b):return hashlib.sha256(b).hexdigest()
def digest(x):return type(x)is str and re.fullmatch('[0-9a-f]{64}',x) is not None
def hmac_id(key,domain,obj): return hmac.new(key,domain+b'\0'+canon(obj),hashlib.sha256).hexdigest()
def sign(key,body):return {'body':body,'mac':hmac_id(key,b'iyun-oss-bridge-v1',body)}
def unwrap(key,obj):
    check(type(obj)is dict and set(obj)=={'body','mac'} and digest(obj['mac']) and hmac.compare_digest(obj['mac'],hmac_id(key,b'iyun-oss-bridge-v1',obj['body'])),'unauthenticated bridge manifest')
    return obj['body']
def plain(path,limit=MAX):
    p=Path(path).absolute()
    check(p.is_file() and not p.is_symlink() and all(not v.is_symlink() for v in p.parents) and p.stat().st_size<=limit,'invalid local input file')
    b=p.read_bytes();check(len(b)<=limit,'input exceeded cap');return b
def pinned(path,hash_,limit=MAX):
    b=plain(path,limit);check(sha(b)==hash_,'pinned checkpoint differs');return b
def private_dir(path):
    p=Path(path).absolute()
    check(not p.exists() and not p.is_symlink() and all(not x.is_symlink() for x in p.parents),'output must be a new private directory')
    p.mkdir(mode=0o700);return p
def local_write(root,name,data):
    check(re.fullmatch(r'[A-Za-z0-9_.-]+',name) and name not in ('.','..'),'invalid local filename')
    p=Path(root)/name
    fd=os.open(p,os.O_WRONLY|os.O_EXCL|os.O_CREAT|os.O_NOFOLLOW,0o600)
    with os.fdopen(fd,'wb')as f:f.write(data);f.flush();os.fsync(f.fileno())
    return {'sha256':sha(data),'bytes':len(data)}
def jwrite(root,name,doc):return local_write(root,name,canon(doc)+b'\n')
def jsonl(items):return b''.join(canon(i)+b'\n' for i in items)
def jlines(b):
    check(not b or b.endswith(b'\n'),'partial input JSONL')
    return [parse(x) for x in b.splitlines()]
def keyfile(path):
    p=Path(path);key=plain(p,32);check(len(key)==32 and stat.S_IMODE(p.stat().st_mode)&0o077==0,'invalid private key');return key
def new_key(path):
    fd=os.open(path,os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW|os.O_WRONLY,0o600)
    with os.fdopen(fd,'wb')as f:f.write(secrets.token_bytes(32))
def load_runner(root):
    p=Path(root).absolute()
    for name,d in PINS.items():pinned(p/name,d)
    # Only import the exact prior internally authored module; never arbitrary OSS code.
    for m in ('local_runner','evidence','ledger'):
        if m in sys.modules:
            check(Path(sys.modules[m].__file__).resolve()==(p/(m+'.py')).resolve(),'wrong already loaded dependency')
    sys.path.insert(0,str(p))
    return importlib.import_module('local_runner')

def inventory(bank,templates):
    b=jlines(pinned(bank,BANK_SHA));t=jlines(pinned(templates,TEMPLATE_SHA))
    check(len(b)==len(t)==40,'wrong authoring checkpoint denominator')
    by_id={x['candidateId']:x for x in t};check(len(by_id)==40,'template duplicate')
    counts={};held=set();source_hashes=set();question_hashes=set()
    for x in b:
        i=x['id'];check(i not in held and i in by_id,'duplicate or missing template');held.add(i)
        check(x['eligibleForRun'] is False and x['goldApproved'] is False and x['heldout'] is False and
              x['visibleDuringDevelopment'] is True and x['requiresSourceMaterialization'] is True and
              x['answer'] is None and x['rubric'] is None and x['remoteTransferAllowed'] is False,'candidate promotion forbidden')
        t0=by_id[i];check(t0['reviewerSignature'] is None and t0['independentAnswer'] is None and t0['independentRubricAtoms'] is None,'unexpected authoring review')
        counts[x['genre']]=counts.get(x['genre'],0)+1
        source_hashes.add(x['sourcePin']['sourceSHA256']);question_hashes.add(sha(x['question'].encode()))
    return {'ids':held,'source_hashes':source_hashes,'question_hashes':question_hashes},{'candidate_bank_sha256':BANK_SHA,'review_template_sha256':TEMPLATE_SHA,'visible_candidates':40,
        'held_for_materialization_and_review':40,'exported_as_evaluation':0,'approved_gold':0,'sealed_holdout':0,
        'genre_counts':counts,'policy':POLICY}

def trec_files(path):
    d=parse(pinned(path,RETRIEVAL_SHA))
    check(d['independentGold']==0 and d['rankable'] is False and d['probeCount']==len(d['probeDetails'])==68,'unexpected evidence status')
    names=('cosine','distinct_leaf','distinct_leaf_plus_context')
    runs={n:[] for n in names}; seen=set()
    for row in d['probeDetails']:
        q=row['queryWindow'];check(type(q)is str and re.fullmatch(r'(?:SOURCE:[0-9a-f]{16}|TOR-[0-9]{3})(?::[0-9]+)+',q) and q not in seen,'bad probe identity');seen.add(q)
        check(set(row['conditions'])==set(names),'missing condition')
        for name in names:
            ids=row['conditions'][name]['top5Ids']
            check(len(ids)==len(set(ids))==5 and q not in ids,'duplicate or self hit')
            for rank,i in enumerate(ids,1):
                check(type(i)is str and re.fullmatch(r'(?:SOURCE:[0-9a-f]{16}|TOR-[0-9]{3})(?::[0-9]+)+',i),'bad window id')
                # This is a synthetic ordinal, NOT original cosine similarity.
                runs[name].append(f'{q} Q0 {i} {rank} {6-rank} {name}')
    files={n+'.trec':('\n'.join(rows)+'\n').encode() for n,rows in runs.items()}
    manifest={'schema':'iyun-trec-cached-probe-interchange-v1','retrieval_report_sha256':RETRIEVAL_SHA,
       'queries_per_condition':68,'hits_per_query':5,'conditions':list(names),'rows':sum(map(len,runs.values())),
       'score_semantics':'ordinal 6-rank, not true cosine score','qrels_exported':False,
       'reason':'Overlap probe labels are not independent relevance judgments. No qrels or benchmark metrics.',
       'policy':POLICY}
    return files,manifest

def verify_run(R,runkey,scopekey,signed_plan,events,anchor,quarantine,data_root,scope_root):
    check(scopekey is None or scopekey!=runkey,'independent scope key mandatory')
    plan=R.verify_plan(runkey,signed_plan)
    R.check_anchor(runkey,plan,events,anchor)
    summary=R.journal_verify(runkey,plan,events)
    check(R.unwrap(runkey,anchor)['events']==summary['events'],'anchor must seal complete current journal')
    check(plan['policy']==R.POLICY and summary['rankable'] is False and summary['scores'] is None,'score promotion forbidden')
    # Revalidate all exact input/model bytes, and independently scoped source records.
    check(canon(R.make_plan(plan['config'],data_root,scope_root,scopekey,plan['run_id']))==canon(plan),'plan prompt or source bytes changed')
    R.verify_outputs(summary,quarantine)
    return plan,summary

def task_data_key(d):return sha(canon(d))
def assemble(R,plan,summary,quarantine,data_root,scope_root,scopekey,reviewkey,bank_hold,translation_slots=()):
    check(type(translation_slots) in (list,tuple) and len(set(translation_slots))==len(translation_slots),'duplicate translation selection')
    for c in plan['config']['cases']:
        check(c['id'] not in bank_hold['ids'] and c['question']['sha256'] not in bank_hold['question_hashes'] and
              not any(x.get('source_sha256') in bank_hold['source_hashes'] for x in c['sources']),'held authoring candidate, prompt or source used as run case')
    rows=[];tasks={a:[] for a in ('review_a','review_b')}; crosswalk={}; translations=[]; picked=set()
    cfg=plan['config'];cases={c['id']:c for c in cfg['cases']}; fixture=cfg['purpose']==R.SYNTHETIC
    for s in plan['slots']:
        slot=s['slot'];r=summary['state'].get(slot);outcome=r['outcome'] if r else ('unstarted' if s['attempt']==1 else 'retry_not_started')
        # Inspect data intentionally contains no question, source text, model output or target.
        opaque=hmac_id(reviewkey,b'inspect-diagnostic-id',[plan['run_id'],slot])
        rows.append({'id':opaque,'input':'Private diagnostic receipt '+opaque,'target':'',
                     'metadata':{'outcome':outcome,'attempt':s['attempt'],'repeat':s['repeat'],'purpose':cfg['purpose'],
                       'has_output':bool(r and r.get('output_sha256')),'rankable':False,'gold_approved':False}})
        if not r or outcome!='stop':
            continue # unfinished output never a reviewer answer or translation candidate
        c=cases[s['case']]; msgs=R.case_messages(cfg,c,data_root,scope_root,scopekey)
        check(sha(canon(msgs))==s['prompt_sha256'],'prompt changed during assembly')
        p=parse(msgs[1]['content'])
        out=R.pin(quarantine,{'path':slot+'.txt','bytes':r['output_bytes'],'sha256':r['output_sha256']},R.MAX_JSON).decode('utf-8','strict')
        evidence='\n\n'.join(e['evidence_id']+': '+e['text'] for e in p['evidence'])
        # Exact bytes are retained; if explicit model ID occurs, quarantine rather than edit.
        check(all(mid['id'].casefold() not in (p['question']+'\n'+out+'\n'+evidence).casefold() for mid in cfg['models']),'explicit model identity in content; blind review unavailable')
        for lane in tasks:
            blind=hmac_id(reviewkey,b'blind-review-task',[plan['run_id'],lane,slot])
            data={'task_token':blind,'question':p['question'],'evidence':evidence,'candidate_response':out,
                  'purpose':'Fictional diagnostic only' if fixture else 'Private local diagnostic; independent review only'}
            tasks[lane].append({'data':data})
            crosswalk[blind]={'lane':lane,'slot':slot,'case':s['case'],'task_data_sha256':task_data_key(data),
                              'model':s['model'],'output_sha256':r['output_sha256']}
        if slot in translation_slots:
            check(len(p['evidence'])==1,'COMET requires exactly one explicitly selected source segment')
            # Whole-line text, no normalizing or derivation and no unreviewed reference.
            src=p['evidence'][0]['text']
            check(bool(src.strip()) and bool(out.strip()),'COMET source or hypothesis empty')
            translations.append({'id':opaque,'src':src,'mt':out,'status':'reference-free-advisory-only'})
            picked.add(slot)
    check(picked==set(translation_slots),'COMET selection missing, failed or truncated')
    # Deterministically shuffle each lane by independent opaque token, not model order.
    for v in tasks.values():v.sort(key=lambda i:i['data']['task_token'])
    body={'schema':'iyun-oss-review-export-v1','run_id':plan['run_id'],'plan_sha256':summary['plan_sha256'],
          'journal_tip':summary['tip'],'purpose':cfg['purpose'],'review_map':crosswalk,
          'translation_slots':list(translation_slots),'policy':POLICY,
          'counts':{'inspect_receipts':len(rows),'review_tasks_each':len(tasks['review_a']),
                    'comet_advisory_records':len(translations),'approved_gold':0}}
    return rows,tasks,translations,body

def assemble_authoring(R,plan,data_root,scope_root,scopekey,reviewkey,bank_hold):
    # Separate independent authoring packet: no tested response, model ID, rubric key or other reviewer.
    cfg=plan['config'];lanes={a:[] for a in ('authoring_a','authoring_b')};crosswalk={}
    for c in cfg['cases']:
        check(c['id'] not in bank_hold['ids'] and c['question']['sha256'] not in bank_hold['question_hashes'] and
              not any(x.get('source_sha256') in bank_hold['source_hashes'] for x in c['sources']),'held authoring candidate not materialized for this workflow')
        msgs=R.case_messages(cfg,c,data_root,scope_root,scopekey)
        pins={s['prompt_sha256'] for s in plan['slots'] if s['case']==c['id']}
        check(pins=={sha(canon(msgs))},'authoring context differs from signed plan')
        obj=parse(msgs[1]['content'])
        evidence='\n\n'.join(e['evidence_id']+': '+e['text'] for e in obj['evidence'])
        for lane in lanes:
            token=hmac_id(reviewkey,b'blind-authoring-task',[plan['run_id'],lane,c['id']])
            data={'task_token':token,'question':obj['question'],'evidence':evidence,
                  'purpose':'Fictional diagnostic only' if cfg['purpose']==R.SYNTHETIC else 'Private local independent authoring; no gold status'}
            lanes[lane].append({'data':data})
            crosswalk[token]={'lane':lane,'slot':c['id'],'task_data_sha256':task_data_key(data)}
    for v in lanes.values():v.sort(key=lambda i:i['data']['task_token'])
    return lanes,crosswalk

CHOICES={'suitability':('Suitable','Needs revision','Unsuitable'),
         'assessment':('Supported','Partially supported','Unsupported','Cannot determine'),
         'confidence':('High','Medium','Low')}
TEXT_FIELDS=('independent_answer','rubric_atoms','evidence_coordinates','critical_errors','uncertainties')
def parse_annotation(result,authoring=False):
    choices={'suitability':CHOICES['suitability']} if authoring else CHOICES
    check(type(result)is list and len(result)==len(choices)+len(TEXT_FIELDS),'incomplete review controls')
    output={}
    for x in result:
        check(type(x)is dict and x.get('to_name')=='question' and type(x.get('value'))is dict,'invalid review result')
        name=x.get('from_name');check(name not in output,'duplicate review control')
        if name in choices:
            vals=x['value'].get('choices')
            check(x.get('type')=='choices' and type(vals)is list and len(vals)==1 and vals[0] in choices[name],'invalid choice')
            output[name]=vals[0]
        elif name in TEXT_FIELDS:
            vals=x['value'].get('text');check(x.get('type')=='textarea' and type(vals)is list and len(vals)==1 and
              type(vals[0])is str and 0<len(vals[0].strip())<=10000,'empty or oversized review note')
            output[name]=vals[0]
        else:raise Reject('unexpected control or gold flag')
    return output

def import_reviews(body,a,b,account_a,account_b,authoring=False):
    check(body['schema']=='iyun-oss-review-export-v1' and body['policy']==POLICY,'bad export policy')
    check(type(account_a)is int and type(account_b)is int and account_a>0 and account_b>0 and account_a!=account_b,
          'distinct owner-confirmed local reviewer account IDs required')
    names=('authoring_a','authoring_b') if authoring else ('review_a','review_b')
    mapping=body['authoring_map'] if authoring else body['review_map']
    completed={};cancelled=0
    for lane,rows,account in [(names[0],a,account_a),(names[1],b,account_b)]:
        check(type(rows)is list,'expected Label Studio full JSON array')
        for obj in rows:
            check(type(obj)is dict and type(obj.get('data'))is dict and type(obj.get('annotations'))is list,'bad review export')
            data=obj['data'];token=data.get('task_token');m=mapping.get(token)
            check(m is not None and m['lane']==lane and sha(canon(data))==m['task_data_sha256'],'review lane / task data mismatch')
            check(token not in completed,'duplicate task')
            ann=obj['annotations'];check(len(ann)==1,'exactly one independent annotation per task required')
            ann=ann[0];check(type(ann)is dict,'invalid annotation')
            owner=ann.get('completed_by')
            if type(owner)is dict:owner=owner.get('id')
            check(type(owner)is int and owner==account,'unexpected reviewer account')
            check(type(ann.get('was_cancelled'))is bool,'cancellation must be explicit')
            check(ann.get('ground_truth') in (None,False),'Label Studio ground truth flags are not authorization')
            if ann['was_cancelled']:
                cancelled+=1;completed[token]=None;continue
            completed[token]=parse_annotation(ann.get('result'),authoring)
    paired=[];missing=0
    for slot in sorted({m['slot'] for m in mapping.values()}):
        la=next(k for k,m in mapping.items() if m['slot']==slot and m['lane']==names[0])
        lb=next(k for k,m in mapping.items() if m['slot']==slot and m['lane']==names[1])
        if completed.get(la) is None or completed.get(lb) is None:missing+=1;continue
        paired.append({'slot':slot,'review_a':completed[la],'review_b':completed[lb],
                       'independent_qualification_verified':False,'adjudication_pending':True,'gold_approved':False})
    return {'schema':'iyun-unverified-review-intake-v1','policy':POLICY,'run_id':body['run_id'],
            'journal_tip':body['journal_tip'],'review_type':'independent_authoring' if authoring else 'candidate_assessment','paired_unverified':paired,'missing_or_cancelled_pairs':missing,
            'cancelled_annotations':cancelled,'account_binding':'owner-confirmed local IDs; not proof of identity, qualification or independence',
            'eligible_gold':0,'scores':None}

def import_comet(body,records_path,results,model_receipt):
    check(body.get('policy')==POLICY,'bad export policy')
    ref=body.get('files',{}).get('comet_advisory.jsonl')
    check(type(ref)is dict and set(ref)=={'bytes','sha256'},'no authorized COMET input in manifest')
    raw=pinned(records_path,ref['sha256']);check(len(raw)==ref['bytes'],'COMET input size changed')
    rows=jlines(raw);by_id={i['id']:i for i in rows}
    check(len(by_id)==len(rows)==body['counts']['comet_advisory_records'],'COMET denominator mismatch')
    check(type(model_receipt)is dict and set(model_receipt)=={'model_id','model_artifact_sha256','license_receipt_sha256','private_offline_confirmed'} and
          type(model_receipt['model_id'])is str and model_receipt['model_id'].strip() and
          digest(model_receipt['model_artifact_sha256']) and digest(model_receipt['license_receipt_sha256']) and
          model_receipt['private_offline_confirmed'] is True,'operator model/license attestation required')
    check(type(results)is list and len(results)==len(rows),'COMET result denominator mismatch')
    seen=set();out=[]
    for r in results:
        check(type(r)is dict and set(r)=={'id','input_sha256','error_spans'},'unexpected COMET result fields; do not import scores or approvals')
        i=r['id'];check(i in by_id and i not in seen and r['input_sha256']==sha(canon(by_id[i])),'COMET result/input mismatch');seen.add(i)
        mt=by_id[i]['mt'];spans=r['error_spans'];check(type(spans)is list and len(spans)<=1000,'invalid spans')
        checked=[]
        for x in spans:
            check(type(x)is dict and set(x)=={'start','end','text','severity','confidence'},'invalid error span')
            a,b=x['start'],x['end'];conf=x['confidence']
            check(type(a)is int and type(b)is int and 0<=a<b<=len(mt) and x['text']==mt[a:b] and
                  x['severity'] in ('minor','major','critical') and type(conf) in (int,float) and math.isfinite(conf) and 0<=conf<=1,
                  'span mismatch or invalid severity')
            checked.append(x)
        out.append({'id':i,'advisory_error_spans':checked,'qualified_review_needed':True})
    return {'schema':'iyun-comet-advisory-unverified-v1','policy':POLICY,'operator_model_receipt':model_receipt,
            'model_execution_verified':False,'reference_verified':False,'records':out,'scores':None,'gold_approved':False}

def main():
    p=argparse.ArgumentParser(description=__doc__);s=p.add_subparsers(dest='cmd',required=True)
    q=s.add_parser('init-review-key');q.add_argument('--key',required=True)
    q=s.add_parser('inventory');q.add_argument('--bank',required=True);q.add_argument('--templates',required=True);q.add_argument('--out',required=True)
    q=s.add_parser('trec');q.add_argument('--report',required=True);q.add_argument('--out',required=True)
    q=s.add_parser('export-run')
    for name in ('runner','run-key','review-key','plan','journal','anchor','quarantine','data-root','bank','templates','out'):
        q.add_argument('--'+name,required=True)
    q.add_argument('--scope-root');q.add_argument('--scope-key');q.add_argument('--translation-slot',action='append',default=[])
    q.add_argument('--confirm-private-local-review',action='store_true');q.add_argument('--confirm-translation-only',action='store_true')
    q=s.add_parser('import-reviews')
    for n in ('review-key','manifest','review-a','review-b','out'):q.add_argument('--'+n,required=True)
    q.add_argument('--account-a',type=int,required=True);q.add_argument('--account-b',type=int,required=True)
    q.add_argument('--confirm-independent-account-binding',action='store_true');q.add_argument('--authoring',action='store_true')
    q=s.add_parser('import-comet-advisories')
    for n in ('review-key','manifest','records','results','model-receipt','out'):q.add_argument('--'+n,required=True)
    q.add_argument('--confirm-local-unverified-advisory',action='store_true')
    a=p.parse_args()
    try:
        if a.cmd=='init-review-key':new_key(a.key);return
        if a.cmd=='inventory':
            _,report=inventory(a.bank,a.templates);out=private_dir(a.out);jwrite(out,'inventory.json',report);print(canon(report).decode());return
        if a.cmd=='trec':
            files,report=trec_files(a.report);out=private_dir(a.out);report['files']={n:local_write(out,n,b) for n,b in files.items()}
            jwrite(out,'manifest.json',report);print(canon(report).decode());return
        k=keyfile(a.review_key)
        if a.cmd=='import-comet-advisories':
            check(a.confirm_local_unverified_advisory,'explicit advisory-only confirmation required')
            body=unwrap(k,parse(plain(a.manifest)))
            result=import_comet(body,a.records,parse(plain(a.results)),parse(plain(a.model_receipt)))
            out=private_dir(a.out);jwrite(out,'quarantined-comet-advisories.json',sign(k,result))
            print(canon({'records':len(result['records']),'scores':None,'gold_approved':False}).decode());return
        if a.cmd=='import-reviews':
            check(a.confirm_independent_account_binding,'explicit owner account binding required')
            body=unwrap(k,parse(plain(a.manifest)));result=import_reviews(body,parse(plain(a.review_a)),parse(plain(a.review_b)),a.account_a,a.account_b,a.authoring)
            out=private_dir(a.out);jwrite(out,'quarantined-reviews.json',sign(k,result));print(canon({'pairs':len(result['paired_unverified']),'eligible_gold':0}).decode());return
        check(a.confirm_private_local_review,'explicit private local review export confirmation required')
        check(not a.translation_slot or a.confirm_translation_only,'explicit translation-slot purpose attestation required')
        runkey=keyfile(a.run_key);scopekey=keyfile(a.scope_key) if a.scope_key else None
        check(runkey!=k and (scopekey is None)==(a.scope_root is None) and scopekey!=k,'distinct keys and paired source scope needed')
        R=load_runner(a.runner)
        plan,summary=verify_run(R,runkey,scopekey,parse(plain(a.plan)),jlines(plain(a.journal)),parse(plain(a.anchor)),Path(a.quarantine),Path(a.data_root),Path(a.scope_root) if a.scope_root else None)
        held,report=inventory(a.bank,a.templates)
        rows,lanes,tm,body=assemble(R,plan,summary,Path(a.quarantine),Path(a.data_root),Path(a.scope_root) if a.scope_root else None,scopekey,k,held,a.translation_slot)
        authoring,body['authoring_map']=assemble_authoring(R,plan,Path(a.data_root),Path(a.scope_root) if a.scope_root else None,scopekey,k,held)
        body['counts']['independent_authoring_tasks_each']=len(authoring['authoring_a'])
        out=private_dir(a.out);body['authoring_inventory']=report
        files={'inspect_receipts.jsonl':local_write(out,'inspect_receipts.jsonl',jsonl(rows))}
        for lane,items in {**lanes,**authoring}.items():files[lane+'.json']=jwrite(out,lane+'.json',items)
        if tm:files['comet_advisory.jsonl']=local_write(out,'comet_advisory.jsonl',jsonl(tm))
        files['label_config.xml']=local_write(out,'label_config.xml',plain(Path(__file__).with_name('label_config.xml')))
        files['authoring_config.xml']=local_write(out,'authoring_config.xml',plain(Path(__file__).with_name('authoring_config.xml')))
        body['files']=files;jwrite(out,'PRIVATE_OWNER_MANIFEST.json',sign(k,body));print(canon(body['counts']).decode())
    except (ValueError,OSError,KeyError,TypeError,ImportError,UnicodeError) as exc:p.exit(2,'Rejected: '+type(exc).__name__+' (private details withheld)\n')

if __name__=='__main__':main()
