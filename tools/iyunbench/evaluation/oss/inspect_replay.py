"""Optional Inspect driver for METADATA ONLY; no solver invokes a model or scorer."""
import re
from inspect_ai import Task, task
from inspect_ai.dataset import Sample, json_dataset
from inspect_ai.solver import solver

def record_to_sample(r):
    expected={'id','input','target','metadata'}
    if set(r)!=expected or not re.fullmatch('[0-9a-f]{64}',r['id']) or r['target']!='' or r['input']!='Private diagnostic receipt '+r['id'] or r['metadata']['rankable'] is not False or r['metadata']['gold_approved'] is not False:
        raise ValueError('not a metadata-only, unrankable IyunBench receipt')
    if set(r['metadata'])!={'outcome','attempt','repeat','purpose','has_output','rankable','gold_approved'}:
        raise ValueError('unexpected metadata')
    m=r['metadata']
    if m['outcome'] not in ('stop','length','preflight_rejected','timeout','transport_error','http_error','protocol_error','indeterminate','unstarted','retry_not_started') or m['purpose'] not in ('fictional_fixture_only','authorized_local_diagnostic') or type(m['has_output']) is not bool or type(m['attempt']) is not int or type(m['repeat']) is not int or not 1<=m['attempt']<=2 or not 1<=m['repeat']<=3:
        raise ValueError('invalid receipt metadata')
    return Sample(id=r['id'],input=r['input'],target='',metadata=r['metadata'])

@solver
def receipt_no_generate():
    async def solve(state,generate):
        # No generate(), tool calls, source content or scoring. Replaying receipt status only.
        return state
    return solve

@task
def iyunbench_receipt_replay(dataset: str):
    return Task(dataset=json_dataset(dataset,record_to_sample=record_to_sample),solver=receipt_no_generate(),scorer=None)
