"""Executable scripted protocol smoke test. No live model transport.
B3 semantic hybrid, B7 tuned models, R0 replay and P0 product are explicitly
not implemented here. Tests tool boundaries and repair mechanics, not accuracy.
"""
import copy,hashlib,importlib.util,json,sys
from pathlib import Path
from integrated import ROOT,load,pin,require
FROZEN_PIN='6fa31695af0157f16813ea613c7a22d3147a56322b16b73335a2bd3b20c8dc0e'
def load_frozen():
    f=ROOT/'iyunbench-v8/corpus/frozen.py'
    require(hashlib.sha256(f.read_bytes()).hexdigest()==FROZEN_PIN,'broker code mismatch')
    spec=importlib.util.spec_from_file_location('integrated_frozen',f);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m
SUPPORTED={'B0','B1','B2','B4','B5','B6'}
def snapshot(m):
    a=[
      ('fiction:base','Fictional Workshop','Rule 1','Bring mugs. Do not bring glass.'),
      ('fiction:other','Fictional Workshop Commentary','Note 1','A second opinion permits sealed glass. The workshop records both opinions without a final decision.'),
      ('fiction:lex','Fictional Dictionary','Entry 1','Mug means a handled cup.'),
      ('fiction:outside','Fictional excluded source','Hidden','Wrong: all glass is required.')]
    records=[{'id':i,'work':w,'ref':ref,'edition':'Fixture 1','lang':'en','license':'SYNTHETIC','text':t,'sha256':m.text_hash(t)} for i,w,ref,t in a]
    return dict(syntheticOnly=True,records=records,links=[{'from':'fiction:base','to':'fiction:other','kind':'competing-opinion'},{'from':'fiction:base','to':'fiction:outside','kind':'excluded'}],dictionary={'mug':{'sourceId':'fiction:lex','start':0,'end':len(a[2][-1])}})
def run_cell(cell,scenario='normal'):
    require(cell in SUPPORTED,'condition unimplemented for this fixture; never substitute another')
    require(scenario in ('normal','invalid-tool','unavailable','exhausted'),'invalid scenario')
    m=load_frozen();snap=snapshot(m);lib=m.FrozenLibrary(snap,m.digest(snap))
    design=load('conditions')['design']['cells'][cell];cap=design['limits']['totalToolCalls']
    allowed=[] if cell in ('B0','B1') else ['search','lookup'] if cell=='B2' else sorted(m.TOOL_NAMES)
    ids=['fiction:base','fiction:other','fiction:lex']
    tool=lib.attempt(ids,allowed,min(cap,1) if scenario=='exhausted' and cap else cap,9000,'fixture:'+cell+':'+scenario)
    records={r['id']:r for r in snap['records']};events=[];previous='0'*64
    exposed=[];observations=[]
    def event(kind,content):
        nonlocal previous
        row={'ordinal':len(events)+1,'kind':kind,'previous':previous,'payloadPin':pin(content)}
        previous=pin(row);events.append({**row,'hash':previous})
    def call(name,args):
        try:r=tool.call(name,args)
        except ValueError:r={'ok':False,'error':'call-budget-exhausted'}
        event('tool',dict(name=name,args=args,result=r))
        observations.append(r)
        if r.get('ok'):
            v=r['value'];vs=v if isinstance(v,list) else [v]
            for x in vs:
                if isinstance(x,dict) and 'quote' in x and 'id' in x:exposed.append(x)
        return r
    skill_ids=['S03','S04','S07','G02','G03','G04','G06','C03'] if design['skills'] else []
    recipes=load('playbooks')['procedures']
    skill_pack={k:recipes[k] for k in skill_ids}
    event('question',{'question':'Fictional exercise: explain the workshop rule and any competing opinion.','skills':skill_pack,'condition':cell})
    if cell=='B1':
        for i in ('fiction:base','fiction:other'):
            r=records[i];exposed.append({**{k:v for k,v in r.items() if k!='text'},'quote':r['text'],'start':0,'end':len(r['text'])})
        event('oracle-evidence',exposed)
    if allowed:
        if scenario=='invalid-tool':call('lookup',{'id':'fiction:outside','start':0,'end':5})
        elif scenario=='unavailable':call('search',{'query':'nullzyx','limit':3})
        else:
            call('search',{'query':'mugs glass','limit':3})
            if cell in ('B4','B5','B6'):
                call('links',{'id':'fiction:base'});call('dictionary',{'term':'mug'})
                call('editions',{'work':'Fictional Workshop Commentary'});call('catalog',{})
            r=records['fiction:base'];call('lookup',{'id':r['id'],'start':0,'end':len(r['text'])})
    # Predetermined test operator answers, not an LLM. Only exposed exact quotes can be cited.
    def citation(i):
        return next((x for x in exposed if x['id']==i and x['start']==0 and x['end']==len(records[i]['text'])),None)
    def draft(repair=False):
        selected=['fiction:base']
        if (cell in ('B1','B4','B5') or repair):selected.append('fiction:other')
        if scenario!='normal':selected=[]
        claims=[]
        for i in selected:
            e=citation(i)
            if e:claims.append({'source':i,'edition':e['edition'],'quote':e['quote'],'start':e['start'],'end':e['end'],'sha256':e['sha256']})
        return {'state':'answer' if claims else 'abstain','claims':claims}
    def evaluate(a):
        seen=set()
        for c in a['claims']:
            i=c['source'];e=citation(i)
            require(i in ids and i not in seen and e and c['edition']==e['edition'] and c['sha256']==e['sha256'] and c['quote']==e['quote'] and [c['start'],c['end']]==[e['start'],e['end']],'unexposed/invalid citation')
            seen.add(i)
        return {'syntheticOnly':True,'answerPin':pin(a),'missingRoles':sorted({'fiction:base','fiction:other'}-seen),'literalProvenanceChecked':True}
    result=draft();event('draft',result);judgment=evaluate(result);repair_count=0
    if design['verify']:
        event('fixture-independent-review',judgment)
        if judgment['missingRoles'] and scenario=='normal':
            result=draft(True);event('bounded-repair',result);judgment=evaluate(result);event('fixture-independent-review',judgment);repair_count=1
    require(repair_count<=design['limits']['repairAttempts'],'repair limit exceeded')
    receipt=tool.seal();event('seal',receipt)
    require(receipt['calls']<=cap and not any(x['id']=='fiction:outside' for x in exposed),'tool leakage or budget')
    return dict(condition=cell,scenario=scenario,proposedDesignPin=pin(design),skillIDs=skill_ids,skillPin=pin(skill_pack),sourcePin=m.digest(snap),exposurePin=pin(exposed),toolReceipt=receipt,eventChain=events,eventChainHead=previous,answerPin=pin(result),finalState=result['state'],fixtureMissingRoles=judgment['missingRoles'],repairAttempts=repair_count,syntheticOnly=True,actualModelCalls=0,networkCalls=0,paidBudget=0,rankable=False)
def verify_chain(r):
    prev='0'*64
    for i,e in enumerate(r['eventChain'],1):
        raw={k:v for k,v in e.items() if k!='hash'}
        if e['ordinal']!=i or e['previous']!=prev or pin(raw)!=e['hash']:return False
        prev=e['hash']
    return prev==r['eventChainHead']
def main():
    combos=[(c,'normal') for c in sorted(SUPPORTED)]+[(c,s) for c in ('B2','B6') for s in ('invalid-tool','unavailable','exhausted')]
    rows=[run_cell(*x) for x in combos];require(all(map(verify_chain,rows)),'hash chain mismatch')
    r={'scope':'synthetic procedural protocol tests only, not measured skill gain or independent expert review','implementedFixtureCells':sorted(SUPPORTED),'notImplementedRealCells':['B3','B7','R0','P0'],'attempts':len(rows),'rows':rows,'realModelCalls':0,'paidBudget':0,'rankable':False}
    (Path(__file__).parent/'fixture-protocol-report.json').write_text(json.dumps(r,indent=2)+'\n')
    print('fixture attempts',len(rows),'cells',sorted(SUPPORTED))
if __name__=='__main__':main()
