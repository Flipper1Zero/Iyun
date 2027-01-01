#!/usr/bin/env python3
"""Run isolated public engineering checks without installing packages or using real Torah data."""
import argparse,json,os,re,subprocess,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parent
# Content-bound private tests are preserved in their source files, not counted as public checks.
SUITES=[
 ('core','test_source_intake',['test_pinned_production_queue_identity']),
 ('core','test_local_runner',['test_individual_intake_dependency_pins','test_metadata_candidate_is_not_activated']),
 ('core','test_public_evidence',[]),
 ('leviathan','test_server',[]),
 ('runtime','test_oss_runtime',[]),
 ('retrieval/oss','test_bridge',[]),
 ('evaluation/oss','test_public_interchange',[]),
 ('review','test_review',[]),
 ('translation','test_score',[]),
 ('corpus','test_index',[]),
 ('corpus','test_stage',['test_meta']),
 ('retrieval/portable','test_paired_diagnosis',[]),
 ('retrieval/portable','test_portable_context_search',[]),
 ('historical/local_experiments','test_readiness_gate',[]),
]
CHILD="""import sys,unittest
def flat(s):
 for t in s:
  if isinstance(t,unittest.TestSuite):yield from flat(t)
  else:yield t
name=sys.argv[1];excluded=set(sys.argv[2:]);s=unittest.defaultTestLoader.loadTestsFromName(name)
s=unittest.TestSuite(t for t in flat(s) if t.id().split('.')[-1] not in excluded)
r=unittest.TextTestRunner(verbosity=1).run(s)
raise SystemExit(0 if r.wasSuccessful() else 1)
"""
def main():
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('--json',action='store_true');a=p.parse_args()
 rows=[]
 # enforce no owner checkpoint/environment injection in the public run.
 env={k:v for k,v in os.environ.items() if k not in ('IYUN_PRIVATE_DATA','CHECKPOINTS','PYTHONPATH')}
 env['PYTHONDONTWRITEBYTECODE']='1'
 for directory,module,exclusions in SUITES:
  env['CHECKPOINTS']=str(ROOT/'private-data'/'public-test-no-checkpoints')
  r=subprocess.run([sys.executable,'-B','-c',CHILD,module,*exclusions],cwd=ROOT/directory,env=env,capture_output=True,text=True)
  m=re.search(r'Ran (\d+) tests? in',r.stderr)
  sk=re.search(r'skipped=(\d+)',r.stderr)
  total=int(m[1]) if m else 0; skipped=int(sk[1]) if sk else 0
  print(f'{directory}/{module}: {total-skipped} passed; {skipped} skipped; {len(exclusions)} private-input tests separate' if r.returncode==0 else f'{directory}/{module}: FAILED',file=sys.stderr)
  if r.returncode!=0:print(r.stdout+r.stderr,file=sys.stderr)
  rows.append({'suite':f'{directory}/{module}','observed_passed':total-skipped if not r.returncode else 0,'skipped':skipped,'private_input_tests':len(exclusions),'exit_code':r.returncode})
 report={'scope':'public fictional software checks only, no inference or expert review','passed':sum(x['observed_passed'] for x in rows),'failed_suites':sum(x['exit_code']!=0 for x in rows),'skipped':sum(x['skipped'] for x in rows),'rankable':False,'suites':rows}
 print(json.dumps(report,indent=2))
 return int(report['failed_suites']!=0)
if __name__=='__main__':raise SystemExit(main())
