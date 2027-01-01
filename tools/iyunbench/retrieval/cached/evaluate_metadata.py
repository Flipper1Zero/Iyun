"""Fixed, deterministic passage-probe and visible-cache redundancy audit."""
import json, hashlib, statistics, sys
from pathlib import Path
from collections import defaultdict
from metadata_retrieval import Cache, leaf, overlap

def main():
    cache=Cache(sys.argv[1])
    eligible=defaultdict(list)
    for bucket in cache.by_leaf.values():
        valid=sorted((i for i in bucket if i in cache.valid_set),key=lambda i:cache.rows[i]['span'])
        for a,b in zip(valid,valid[1:]):
            if overlap(cache.rows[a],cache.rows[b]):
                eligible[cache.rows[a]['sourceSHA256']].append(a)
                eligible[cache.rows[a]['sourceSHA256']].append(b)
    # one fixed probe per edition with a different overlapping cached window
    # hash selection, no actual query evaluation labels used for tuning
    samples=[]
    for digest in sorted(eligible):
        i=min(set(eligible[digest]),key=lambda i:hashlib.sha256(('leviathan-probe-v1:'+cache.rows[i]['id']).encode()).hexdigest())
        q=cache.rows[i]
        trials={}
        for mode,dedup in [('cosine',False),('distinct_leaf',True)]:
            ranked=cache.rank(cache.matrix[i],exclude=q['id'],k=5,unique_leaf=dedup)
            ids=[cache.rows[j]['id'] for j,_ in ranked]
            first=next((r+1 for r,(j,_) in enumerate(ranked) if overlap(q,cache.rows[j])),None)
            trials[mode]={'overlapFirstRank':first,'distinctLeaves':len({leaf(cache.rows[j]) for j,_ in ranked}),'distinctEditions':len({cache.rows[j]['sourceSHA256'] for j,_ in ranked}),'top5Ids':ids}
        ranked=cache.rank(cache.matrix[i],exclude=q['id'],k=5,unique_leaf=True)
        extras=[cache.adjacent_context(j,exclude=q['id']) for j,_ in ranked]
        extra_ids=[cache.rows[j]['id'] for j in extras if j is not None]
        include_first=next((r+1 for r,((j,_),n) in enumerate(zip(ranked,extras)) if overlap(q,cache.rows[j]) or (n is not None and overlap(q,cache.rows[n]))),None)
        trials['distinct_leaf_plus_context']=dict(trials['distinct_leaf'],overlapFirstRank=include_first,extraWindowCount=len(extra_ids),extraWindowIds=extra_ids)
        samples.append({'sourceSHA256':digest,'queryWindow':q['id'],'conditions':trials})
    summaries={}
    for mode in ('cosine','distinct_leaf','distinct_leaf_plus_context'):
        cases=[x['conditions'][mode] for x in samples]
        summaries[mode]={'overlapHitAt1':sum(c['overlapFirstRank']==1 for c in cases),'overlapHitAt5':sum(c['overlapFirstRank'] is not None for c in cases),'meanDistinctLeaves':statistics.mean(c['distinctLeaves'] for c in cases),'meanDistinctEditions':statistics.mean(c['distinctEditions'] for c in cases),'duplicateLeafSlots':sum(5-c['distinctLeaves'] for c in cases),'extraContextWindows':sum(c.get('extraWindowCount',0) for c in cases)}
    # audit what was actually cached for existing draft natural language queries
    # No additional scoring or filling out beyond top 5.
    stored={}
    for method,report,key in [('dense',cache.report,'fullDense'),('literal',cache.morph_report,'literal'),('charTrigram',cache.morph_report,'charTrigram'),('equalRRF',cache.fusion_report,'equalRRF')]:
        lane=[r for r in report['results'] if r['language'] in ('en','he')]
        counts=[]
        for r in lane:
            entries=r[key]['top5']
            idx=[cache.by_id[x['id']] for x in entries]
            counts.append({'case':r['case'],'language':r['language'],'slots':len(idx),'distinctLeaves':len({leaf(cache.rows[i]) for i in idx}),'priorCandidateHit':r[key]['rankFirstCandidateAnchor'] is not None and r[key]['rankFirstCandidateAnchor']<=5})
        stored[method]={'lanes':len(counts),'slots':sum(x['slots'] for x in counts),'duplicateLeafSlots':sum(x['slots']-x['distinctLeaves'] for x in counts),'previousCandidateHitsTop5':sum(x['priorCandidateHit'] for x in counts),'details':counts}
    report={'scope':'private cached-vector passage-overlap probe only, no raw source or natural-language query encoding in this run',
            'editionCount':len(cache.scopes),'windows':len(cache.rows),'vectorRows':len(cache.valid),'rejectedRows':len(cache.rows)-len(cache.valid),'probeCount':len(samples),'editionsWithoutEligibleOverlap':len(cache.scopes)-len(samples),'selection':'one deterministic hash-selected overlap probe per eligible source digest, query self excluded',
            'metrics':summaries,'storedNaturalLanguageTop5RedundancyAudit':stored,'probeDetails':samples,
            'independentGold':0,'rawTextReverifiedThisRun':False,'modelCalls':0,'rankable':False,'paidUsd':0}
    Path(sys.argv[2]).write_text(json.dumps(report,indent=2)+'\n')
    print(json.dumps({k:v for k,v in report.items() if k not in ('probeDetails','storedNaturalLanguageTop5RedundancyAudit')},indent=2))
    print({k:{x:y for x,y in v.items() if x!='details'} for k,v in stored.items()})
if __name__=='__main__':main()
