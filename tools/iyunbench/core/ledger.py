"""Authenticated local-operator receipt journal. Does not attest model execution or approve gold."""
import argparse, fcntl, hashlib, hmac, json, math, os, secrets, stat, tempfile
from pathlib import Path
from evidence import ROOT, Invalid, require, sha, file_sha, digest, integer, canonical, dump, load_json

ZERO='0'*64
POLICY={'local_only':True,'remote_transfer':False,'training':False,'publication':False,'paid_usd':0,'rankable':False,'gold_approved':False,'runtime_parity_verified':False}
OUTCOMES=('stop','length','timeout','error','rejected_before_inference')

def signature(key,doc): return hmac.new(key,canonical(doc),hashlib.sha256).hexdigest()
def sign(key,payload): return {'body':payload,'hmac':signature(key,payload)}
def unwrap(key,signed):
    require(type(signed) is dict and set(signed)=={'body','hmac'} and digest(signed['hmac']),"invalid signed envelope")
    require(hmac.compare_digest(signature(key,signed['body']),signed['hmac']),"bad operator signature")
    return signed['body']

def private_key(path):
    p=Path(path); require(p.is_file() and not p.is_symlink(),"operator key file required")
    mode=stat.S_IMODE(p.stat().st_mode)
    require(mode & 0o077==0,"operator key must not be group/world readable")
    key=p.read_bytes()
    require(len(key)==32,"expected exactly 32 generated key bytes")
    return key
def init_key(path):
    # No key is distributed with the package or written to dashboard.
    p=Path(path)
    fd=os.open(p,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
    with os.fdopen(fd,'wb') as f: f.write(secrets.token_bytes(32));f.flush();os.fsync(f.fileno())

def load_baseline():
    data=(ROOT/'historical-evidence.json').read_bytes()
    require(sha(data)==(ROOT/'baseline.sha256').read_text().strip(),"historical baseline differs from pinned generated snapshot; rebuild and inspect from archives")
    doc=load_json(data)
    require(doc['rankable'] is False and doc['review']['approved_gold']==0 and doc['semantic_scores'] is None,"unexpected baseline escalation")
    return doc,sha(data)

def build_plan(baseline,baseline_hash,run_id,repeats=1):
    require(type(repeats) is int and 1<=repeats<=3,"repeats must be 1..3")
    require(isinstance(run_id,str) and len(run_id)==32 and all(c in '0123456789abcdef' for c in run_id),"invalid run ID")
    g=baseline['generation']
    slots=[]
    for s in g['local_unreviewed_generation_plan']:
        for repeat in range(1,repeats+1):
            slots.append({**s,'repeat':repeat,'slot':f"{s['case']}:{s['condition']}:{repeat}"})
    return {'schema':'iyunbench-local-replay-plan-v1','run_id':run_id,'baseline_sha256':baseline_hash,
       'model_label':g['model_label'],'model_revision':g['model_revision'],'model_sha256':g['model_sha256'],'model_files':g['model_files'],
       'repeats':repeats,'slots':slots,'policy':POLICY.copy(),
       'purpose':'Exact existing Qwen prompt replay; visible development only. Not cross-model comparison, not inference authorization beyond the existing approved scope.'}

def verify_plan(key,signed,baseline,baseline_hash):
    doc=unwrap(key,signed)
    require(type(doc) is dict and canonical(doc)==canonical(build_plan(baseline,baseline_hash,doc.get('run_id'),doc.get('repeats'))),"plan differs from pinned replay template")
    return doc
def expected_slot(plan,slot):
    matched=[s for s in plan['slots'] if s['slot']==slot]
    require(len(matched)==1,"slot not planned")
    return matched[0]

def finite_seconds(v): return type(v) in (int,float) and math.isfinite(v) and 0<=v<=86400
def validate_receipt(plan,r):
    require(type(r) is dict and set(r)=={'slot','model_sha256','model_files','model_revision','source_sha256','prompt_sha256','output_sha256','output_bytes','runtime_sha256','outcome','executed_claimed','input_tokens_reported','output_tokens_reported','elapsed_seconds_reported','policy','provenance'},'unknown/missing receipt fields; scoring/approval fields not accepted')
    s=expected_slot(plan,r['slot'])
    require(r['model_sha256']==plan['model_sha256'] and canonical(r['model_files'])==canonical(plan['model_files']) and r['model_revision']==plan['model_revision'] and r['source_sha256']==s['source_sha256'] and r['prompt_sha256']==s['prompt_sha256'],"receipt model, source or prompt does not match plan")
    require(canonical(r['policy'])==canonical(POLICY),"receipt scope or budget escalated")
    require(digest(r['runtime_sha256']) and r['outcome'] in OUTCOMES and type(r['executed_claimed']) is bool and finite_seconds(r['elapsed_seconds_reported']),"invalid operator receipt metadata")
    require(r['provenance']=='operator-attested-local-files; execution and semantic correctness not independently verified',"receipt provenance escalation")
    for k in ('input_tokens_reported','output_tokens_reported'):
        require(r[k] is None or (integer(r[k]) and r[k]<=32768),"invalid token count")
    if r['output_sha256'] is None:
        require(r['output_bytes'] is None and r['output_tokens_reported'] in (None,0),"absent output with reported bytes/tokens")
    else:
        require(digest(r['output_sha256']) and integer(r['output_bytes']) and r['output_bytes']<=1048576 and r['output_tokens_reported'] is not None and r['executed_claimed'],"invalid output metadata")
    if r['outcome'] in ('stop','length'):
        require(r['executed_claimed'] and digest(r['output_sha256']) and r['input_tokens_reported'] is not None and r['input_tokens_reported']>0 and r['output_tokens_reported'] is not None,"successful outcome missing telemetry")
    if r['outcome']=='rejected_before_inference':
        require(not r['executed_claimed'] and r['output_sha256'] is None,"preflight rejection cannot be counted as execution")
    if not r['executed_claimed']:
        require(r['output_sha256'] is None and r['output_tokens_reported'] in (None,0),"unexecuted attempt cannot have output")
    return r

def make_receipt(plan,slot,model_path,runtime_path,prompt_path,output_path,outcome,executed,input_tokens,output_tokens,seconds):
    # No model or runtime executable is launched. Operator must independently validate runtime identity/rights.
    s=expected_slot(plan,slot)
    model_root=Path(model_path)
    require(model_root.is_dir() and Path(runtime_path).is_file() and Path(prompt_path).is_file(),"model directory, runtime and prompt files required")
    require(set(plan['model_files'])=={'model.safetensors','config.json','tokenizer.json','tokenizer_config.json','LICENSE'},'unexpected model artifact names')
    observed={}
    for name,expected in plan['model_files'].items():
        path=model_root/name
        require(path.is_file() and not path.is_symlink() and path.stat().st_size==expected['bytes'],f'model artifact absent or size mismatch: {name}')
        observed[name]={'bytes':path.stat().st_size,'sha256':file_sha(path)}
        require(observed[name]==expected,f'model artifact hash mismatch: {name}')
    require(Path(prompt_path).stat().st_size<=1048576,'prompt too large')
    model_hash=observed['model.safetensors']['sha256']; prompt=Path(prompt_path).read_bytes()
    require(len(prompt)<=1048576 and model_hash==plan['model_sha256'] and sha(prompt)==s['prompt_sha256'],"exact model weight or prompt bytes differ from the plan")
    output=None
    if output_path is not None:
        f=Path(output_path)
        require(f.is_file() and f.stat().st_size<=1048576,"output absent/too large")
        output=f.read_bytes()
        output.decode('utf-8','strict')
    r={'slot':slot,'model_sha256':model_hash,'model_files':observed,'model_revision':plan['model_revision'],'source_sha256':s['source_sha256'],
       'prompt_sha256':sha(prompt),'output_sha256':sha(output) if output is not None else None,
       'output_bytes':len(output) if output is not None else None,'runtime_sha256':file_sha(Path(runtime_path)),
       'outcome':outcome,'executed_claimed':executed,'input_tokens_reported':input_tokens,
       'output_tokens_reported':output_tokens,'elapsed_seconds_reported':seconds,
       'policy':POLICY.copy(),'provenance':'operator-attested-local-files; execution and semantic correctness not independently verified'}
    return validate_receipt(plan,r)

def event(key,planhash,index,previous,receipt):
    return sign(key,{'plan_sha256':planhash,'index':index,'previous':previous,'receipt':receipt})

def verify_events(key,plan,records):
    require(type(records) is list,"ledger must be lines of signed events")
    used=set(); prev=ZERO; attempts=[]
    planhash=sha(canonical(plan))
    for i,e in enumerate(records,1):
        body=unwrap(key,e)
        require(type(body) is dict and set(body)=={'plan_sha256','index','previous','receipt'} and body['plan_sha256']==planhash and type(body['index']) is int and body['index']==i and body['previous']==prev,"ledger hash chain/sequence invalid")
        r=validate_receipt(plan,body['receipt'])
        require(r['slot'] not in used,"duplicate attempt; retry requires a new explicit plan")
        used.add(r['slot']);prev=sha(canonical(e));attempts.append(r)
    counts={o:sum(r['outcome']==o for r in attempts) for o in OUTCOMES}
    expected=len(plan['slots'])
    return {'run_id':plan['run_id'],'plan_sha256':planhash,'recorded':len(attempts),'planned':expected,
      'missing':expected-len(attempts),'operator_claimed_executions':sum(r['executed_claimed'] for r in attempts),
      'outcomes':counts,'all_successful_outputs_quarantined':True,'rankable':False,'scores':None,'gold_verified':0,
      'tip':prev,'records':attempts,'provenance':'Local operator-signed records; bytes checked at intake; not trusted execution or expert-review attestation.'}

def read_events(f):
    f.seek(0);raw=f.read()
    require(len(raw)<=1048576,"ledger too large")
    require(not raw or raw.endswith(b'\n'),"partial journal write: preserve evidence and inspect")
    return [load_json(x) for x in raw.splitlines()]
def open_journal(path):
    fd=os.open(path,os.O_RDWR|os.O_CREAT,0o600)
    f=os.fdopen(fd,'r+b')
    if stat.S_IMODE(os.fstat(f.fileno()).st_mode)&0o077:
        f.close(); raise Invalid("ledger permissions must be 0600")
    fcntl.flock(f,fcntl.LOCK_EX)
    return f

def append_event(path,key,plan,receipt):
    validate_receipt(plan,receipt)
    with open_journal(path) as f:
        entries=read_events(f); before=verify_events(key,plan,entries)
        e=event(key,before['plan_sha256'],len(entries)+1,before['tip'],receipt)
        after=verify_events(key,plan,entries+[e])
        f.seek(0,os.SEEK_END);f.write(canonical(e)+b'\n');f.flush();os.fsync(f.fileno())
    return after

def seal(key,summary):
    return sign(key,{k:summary[k] for k in ('run_id','plan_sha256','recorded','tip')})
def check_seal(key,plan,records,signed):
    anchor=unwrap(key,signed)
    require(type(anchor) is dict and set(anchor)=={'run_id','plan_sha256','recorded','tip'} and integer(anchor['recorded']) and anchor['recorded']<=len(records),"ledger truncated or invalid seal")
    observed=verify_events(key,plan,records[:anchor['recorded']])
    require(all(anchor[k]==observed[k] for k in anchor),"ledger diverges from stored seal")
def read_summary(path,key,plan,anchor=None):
    with open_journal(path) as f:
        records=read_events(f)
        if anchor is not None:check_seal(key,plan,records,anchor)
        return verify_events(key,plan,records)

def write_new(path,doc):
    fd=os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
    with os.fdopen(fd,'wb') as f:
        f.write(canonical(doc)+b'\n');f.flush();os.fsync(f.fileno())

def main():
    p=argparse.ArgumentParser(description=__doc__)
    sub=p.add_subparsers(dest='command',required=True)
    s=sub.add_parser('init-key');s.add_argument('key',type=Path)
    s=sub.add_parser('new-plan');s.add_argument('--key',required=True,type=Path);s.add_argument('--plan',required=True,type=Path);s.add_argument('--repeats',type=int,default=1)
    for command in ('record','verify','seal'):
        t=sub.add_parser(command);t.add_argument('--key',required=True,type=Path);t.add_argument('--plan',required=True,type=Path);t.add_argument('--ledger',required=True,type=Path)
        t.add_argument('--anchor',type=Path)
        if command=='record':
            for k in ('slot','model','runtime','prompt','outcome'):t.add_argument('--'+k,required=True)
            t.add_argument('--output',type=Path);t.add_argument('--executed',action='store_true');t.add_argument('--input-tokens',type=int);t.add_argument('--output-tokens',type=int);t.add_argument('--seconds',type=float,required=True)
        if command=='seal':t.add_argument('--seal-output',required=True,type=Path)
    args=p.parse_args()
    try:
        if args.command=='init-key': init_key(args.key);return
        key=private_key(args.key); baseline,baseline_sha=load_baseline()
        if args.command=='new-plan':
            write_new(args.plan,sign(key,build_plan(baseline,baseline_sha,secrets.token_hex(16),args.repeats)));return
        plan=verify_plan(key,load_json(args.plan.read_bytes()),baseline,baseline_sha)
        anchor=load_json(args.anchor.read_bytes()) if args.anchor else None
        if args.command=='record':
            # Anchor is checked under the same journal lock used for writing.
            receipt=make_receipt(plan,args.slot,args.model,args.runtime,args.prompt,args.output,args.outcome,args.executed,args.input_tokens,args.output_tokens,args.seconds)
            if anchor is not None:
                with open_journal(args.ledger) as f:
                    entries=read_events(f);check_seal(key,plan,entries,anchor)
                    before=verify_events(key,plan,entries)
                    e=event(key,before['plan_sha256'],len(entries)+1,before['tip'],receipt)
                    summary=verify_events(key,plan,entries+[e])
                    f.seek(0,os.SEEK_END);f.write(canonical(e)+b'\n');f.flush();os.fsync(f.fileno())
            else:summary=append_event(args.ledger,key,plan,receipt)
        else:summary=read_summary(args.ledger,key,plan,anchor)
        if args.command=='seal':write_new(args.seal_output,seal(key,summary))
        print(json.dumps(summary,indent=2))
    except (Invalid,OSError,ValueError,KeyError) as ex:
        p.exit(2,f"Rejected: {ex}\n")
if __name__=='__main__':main()
