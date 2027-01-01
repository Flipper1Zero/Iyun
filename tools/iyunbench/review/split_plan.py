"""Conservative metadata family grouping for private proposed splits.
This is a design diagnostic, not frozen/approved holdout selection."""
import json,pathlib,hashlib,collections,re,unicodedata
ROOT=pathlib.Path(__file__).resolve().parent.parent
def main():
    rows=json.load(open(ROOT/'reports/private-review-packets.json'))['items']
    ids=[r['id'] for r in rows]
    parent={i:i for i in ids}
    def find(i):
        while i!=parent[i]:parent[i]=parent[parent[i]];i=parent[i]
        return i
    def union(a,b):
        a=find(a);b=find(b)
        if a!=b:parent[max(a,b)]=min(a,b)
    keys={}
    def base_title(t):
        t=unicodedata.normalize('NFKC',t).casefold().strip()
        # Known parallel traditions and commentary prefixes share conservative family.
        if ' on ' in t:t=t.split(' on ',1)[-1]
        for prefix in ('jerusalem talmud ','talmud yerushalmi ','yerushalmi ','rif ','mishnah ','tosefta '):
            if t.startswith(prefix):t=t[len(prefix):]
        aliases={'berachos':'berakhot','shabbos':'shabbat','sotah':'sotah','bava kama':'bava kamma','bava metzia':'bava metzia','rosh hashana':'rosh hashanah','taan is':'taanit'}
        return aliases.get(t,t)
    orig={q['id']:q for q in json.load(open(ROOT.parent/'iyunbench-v8/reports/authoring-candidates.json'))['items']}
    held={r['id'] for r in rows if r.get('missingSourceRefs')}
    for r in rows:
        assert not r['eligibleForRun'] and not r['modelFacing']
        group=[('family',r['sourceFamily'])]
        for s in r['sources']:
            title=s['title']
            # Exact title and explicitly linked commentary base grouped conservatively.
            base=base_title(title)
            group.extend([('title',title),('base',base)])
            for seg in s['segments']:group.append(('exact-segment',seg['sha256']))
        if r['id'] in orig:
            for h in orig[r['id']]['sourceHints']:group.extend([('title',h['title']),('base',base_title(h['title']))])
        for k in group:
            if k in keys:union(r['id'],keys[k])
            else:keys[k]=r['id']
    clusters=collections.defaultdict(list)
    for i in ids:clusters[find(i)].append(i)
    proposed={k:[] for k in ('author_dev','review_validation','candidate_holdout')}
    available=len(ids)-len(held)
    target={'author_dev':.4*available,'review_validation':.3*available,'candidate_holdout':.3*available}
    for c in sorted(clusters.values(),key=lambda v:(-len(v),hashlib.sha256('|'.join(v).encode()).hexdigest())):
        k=max(target,key=lambda k:target[k]-len(proposed[k]))
        proposed[k].extend(i for i in c if i not in held)
    summary={'kind':'UNAPPROVED proposed conservative family split; not hidden or independently preregistered','questions':len(ids),'connectedFamilies':len(clusters),'largestFamily':max(map(len,clusters.values())),'proposedCounts':{k:len(v) for k,v in proposed.items()},'components':list(clusters.values()),'proposedGroups':proposed,'heldMissingSources':sorted(held),'missingExcluded':len(held),'realHoldoutActivated':False,'caveat':'Collapses same book, commentary base, Rif, Bavli/Yerushalmi/Mishnah/Tosefta families and known aliases, explicit family and exact shared segment; incomplete items excluded; cross-book tasks link clusters. Textually paraphrased/related citation overlap needs expert check; do not use this as a held-out scored set.'}
    (ROOT/'reports/proposed-split.json').write_text(json.dumps(summary,indent=2)+'\n');print({k:v for k,v in summary.items() if k not in ('components','proposedGroups')})
if __name__=='__main__':main()
