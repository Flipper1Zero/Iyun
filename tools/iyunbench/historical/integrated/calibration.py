"""Deterministic private reviewer calibration scheduling, never a blind test."""
import json,collections
from pathlib import Path
from integrated import require,pin
def choose(report,n=30):
    require(type(n)is int and 1<=n<=100 and report['rankable'] is False,'calibration only')
    cluster={q:i for i,c in enumerate(report['provisionalExactOverlapClusters']) for q in c}
    rows=[r for r in report['rows'] if r['windowPlan']['status']=='candidate-plan-complete' and r['modelFacing'] is False]
    require(len(cluster)==report['questionCount'],'bad family map')
    pool=list(rows);selected=[];seen_clusters=set();skills=set();domains=set()
    def domain(r):return 'Bavli/V9 mixed skills' if r['domain'].startswith('V9 ') else r['domain']
    while len(selected)<n:
        elig=[r for r in pool if cluster[r['id']] not in seen_clusters]
        if not elig:break
        # Prefer breadth, then skill coverage, then stable deterministic order.
        best=sorted(elig,key=lambda r:(-(domain(r) not in domains),-len(set(r['provisionalSkillTags'])-skills),r['windowPlan']['windowCount'],r['id']))[0]
        selected.append(best);pool.remove(best);seen_clusters.add(cluster[best['id']]);skills.update(best['provisionalSkillTags']);domains.add(domain(best))
    return {'scope':'reviewer calibration only; no independence or heldout claim; provisional keyword tags and exact-overlap clusters only','selectedCount':len(selected),'distinctProvisionalClusters':len(seen_clusters),'coveredDomainLabels':sorted(domains),'coveredProvisionalSkillTags':sorted(skills),'missingProvisionalSkills':sorted(set(k for r in rows for k in r['provisionalSkillTags'])-skills),'records':[{'priority':i+1,'id':r['id'],'domain':r['domain'],'family':r['sourceFamily'],'packetPin':r['packetPin'],'windowCount':r['windowPlan']['windowCount'],'skills':r['provisionalSkillTags'],'reviewStatus':'unassigned','approved':False} for i,r in enumerate(selected)],'rankable':False,'modelFacing':False}
if __name__=='__main__':
    p=Path(__file__).parent;r=choose(json.load(open(p/'integration-report.json')))
    (p/'calibration-queue.json').write_text(json.dumps(r,ensure_ascii=False,indent=2)+'\n');print({k:v for k,v in r.items() if k!='records'})
