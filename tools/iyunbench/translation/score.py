"""Fixture-only contextual translation diagnostic.
This is deterministic arithmetic over trusted reviewer mappings, not a translation model/judge.
Actual reviewer qualification/signing is governed separately by review workflow."""
import hashlib,json,math
CATEGORIES={'negation','actor','speech_attribution','quantity','time','modality','condition','omission','unsupported_addition','terminology','lexical','word_order','fluency','source_invention','context','quotation_layer'}
SEVERITY={'minor':1,'major':5,'critical':25}
CRITICAL={'negation','actor','speech_attribution','quantity','time','modality','condition','source_invention','quotation_layer'}
def digest(s):return hashlib.sha256(s.encode('utf-8')).hexdigest()
def unit_digest(v):return digest(json.dumps(v,sort_keys=True,ensure_ascii=False,separators=(',',':')))
def require(x,m):
    if not x:raise ValueError(m)
def interval(v,text):
    require(type(v) is list and len(v)==2 and all(type(x) is int for x in v),'bad span')
    a,b=v;require(0<=a<b<=len(text) and bool(text[a:b].strip()),'span bounds or blank span');return (a,b)
def score(fixture,record):
    require(type(fixture) is dict and set(fixture)=={'syntheticOnly','source','answer','units'} and fixture['syntheticOnly'] is True,'real source scoring disabled')
    source,answer=fixture['source'],fixture['answer']
    require(type(source) is str and source.strip() and type(answer) is str,'bad strings')
    require(type(fixture['units']) is list and fixture['units'],'empty gold unit inventory')
    units={}
    for u in fixture['units']:
        require(type(u) is dict and set(u)=={'id','sourceSpan','weight','critical'} and isinstance(u['id'],str) and u['id'] and u['id'] not in units,'bad unit')
        require(type(u['weight']) is int and 1<=u['weight']<=10 and type(u['critical']) is bool,'bad weight')
        units[u['id']]={**u,'span':interval(u['sourceSpan'],source)}
    require(type(record) is dict and set(record)=={'syntheticOnly','sourceHash','answerHash','unitInventoryHash','mappings','errors','reviewedBy'} and record['syntheticOnly'] is True,'bad fixture record')
    require(record['sourceHash']==digest(source) and record['answerHash']==digest(answer) and record['unitInventoryHash']==unit_digest(fixture['units']),'review binding mismatch')
    require(type(record['reviewedBy']) is str and record['reviewedBy'].startswith('fixture:'),'trusted reviewer record required')
    require(type(record['mappings']) is list and type(record['errors']) is list,'bad review')
    mapping={}
    for m in record['mappings']:
        require(type(m) is dict and set(m)=={'unitId','status','answerSpan'} and m['unitId'] in units and m['unitId'] not in mapping,'unknown/duplicate unit mapping')
        status=m['status'];require(status in {'accurate','partial','incorrect','omitted'},'invalid status')
        if status=='omitted':require(m['answerSpan'] is None,'omitted unit cannot have answer span')
        else:interval(m['answerSpan'],answer)
        mapping[m['unitId']]=status
    require(set(mapping)==set(units),'review lacks required unit')
    errors=set();severity_counts={k:0 for k in SEVERITY};category_counts={};critical_errors=0
    for e in record['errors']:
        require(type(e) is dict and set(e)=={'category','severity','targetSpan','sourceSpan','unitId'} and e['category'] in CATEGORIES and e['severity'] in SEVERITY,'bad annotation')
        unit=e['unitId'];require(unit is None or unit in units,'unknown unit')
        t=None if e['targetSpan'] is None else interval(e['targetSpan'],answer)
        s=None if e['sourceSpan'] is None else interval(e['sourceSpan'],source)
        require(t is not None or s is not None,'unlocalized error')
        k=(e['category'],t,s,unit);require(k not in errors,'duplicate annotation');errors.add(k)
        severity_counts[e['severity']]+=1;category_counts[e['category']]=category_counts.get(e['category'],0)+1
        require(e['category']!='omission' or (unit is not None and mapping[unit] in {'omitted','partial'}),'omission contradicts unit mapping')
        # Conservative critical-category floor for fixture gate; severity reported as reviewer label.
        critical_errors+=int(e['severity']=='critical' or e['category'] in CRITICAL or (unit is not None and units[unit]['critical'] and e['category']=='omission'))
    # Coverage, fidelity, and severity are separate. Reviewer should not double-code same semantic defect;
    # severity normalized by independently authored semantic units rather than tokenizer-dependent word counts.
    total=sum(x['weight'] for x in units.values())
    coverage=sum(units[k]['weight'] for k,v in mapping.items() if v!='omitted')/total
    fidelity=sum(units[k]['weight']*(1 if v=='accurate' else .5 if v=='partial' else 0) for k,v in mapping.items())/total
    critical_misses=sum(units[k]['critical'] and v!='accurate' for k,v in mapping.items())
    severity_loss=sum(SEVERITY[k]*v for k,v in severity_counts.items())/len(units)
    # An empty answer, source inversion or omitted critical atom is never high-scoring.
    gate=bool(answer.strip()) and not critical_errors and not critical_misses
    return {'syntheticOnly':True,'rankable':False,'sourceHash':digest(source),'answerHash':digest(answer),'unitInventoryHash':unit_digest(fixture['units']),'coverage':coverage,'fidelity':fidelity,'criticalUnitMisses':critical_misses,'criticalErrors':critical_errors,'weightedErrorPerUnit':severity_loss,'severityCounts':severity_counts,'categoryCounts':category_counts,'fixturePassGate':gate,'disclaimer':'Arithmetic on separately supplied fictional reviewer mappings; no semantic judge, no approved gold or real scores.'}
