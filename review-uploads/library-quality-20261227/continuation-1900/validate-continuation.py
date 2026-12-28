"""Validate public checkpoint integrity and non-overlap, not scholarly accuracy."""
import pathlib,json,gzip,hashlib
P=pathlib.Path(__file__).resolve().parent
H=lambda b:hashlib.sha256(b).hexdigest()
def load(p):
 b=p.read_bytes();return json.loads(gzip.decompress(b)if p.suffix=='.gz'else b)
l=load(P/'batch-ledger.json')
for file,meta in l['files'].items():
 p=P/file;b=p.read_bytes();assert H(b)==meta['sha256'],file
 if p.suffix=='.gz':assert H(gzip.decompress(b))==meta['canonicalSha256']
full={}
for file in l['bavliFullSemanticFiles']:
 x=load(P/file)
 for p in x.get('reviewedPages',x.get('pages',[])):
  key=(p['tractate'],p['daf']);assert key not in full,key;assert not p.get('humanSignoff',False)
  pairs=p.get('pairedSegmentsRead',p.get('translationPairs'));assert pairs is not None
  assert [r.get('index',i)for i,r in enumerate(pairs)]==list(range(len(pairs)))
  full[key]=len(pairs)
q=load(P/'bavli/remaining-primary-queue.json')
assert set(full)=={(r['tractate'],r['daf'])for r in q['newly_reviewed']}
assert not set(full)&{(tr,df)for tr,sides in q['remaining'].items()for df in sides}
assert len(full)==q['new_unique_primary_records']
assert sum(q['remaining_counts'].values())==q['remaining_primary_sides']==5349-q['cumulative_primary_records']
assert q['cumulative_primary_records']==4941+len(full)
assert sum(full.values())==l['bavli']['pairedSegments']
t=[s for f in l['tanachFiles']for s in load(P/f)['spans']]
refs=[a['ref']for s in t for a in s['verse_anchors']];assert len(refs)==len(set(refs))==l['tanach']['sourceVerses']
assert len(t)==l['tanach']['spans']
m=[r for f in l['mishnahFiles']for r in load(P/f)['records']]
assert len(m)==len({r['reference']for r in m})==l['mishnah']['units']
for r in m:
 s=r['structures'];assert s[0]['startChar']==0 and all(a['endCharExclusive']==b['startChar']for a,b in zip(s,s[1:]))
assert sum(len(r['structures'])for r in m)==l['mishnah']['spans']
c=load(P/'commentary/onkelos-genesis25.json');assert len(c['records'])==34 and c['spans'][0]['start']==1 and c['spans'][-1]['end']==34
assert all(a['end']+1==b['start']for a,b in zip(c['spans'],c['spans'][1:]))
y=load(P/'yerushalmi/eruvin-changed-anchors.json');assert len(y['records'])==13
for r in y['records']:
 s=r['spans']
 if s:assert s[0]['start']==0 and s[-1]['end']==r['utf16Length'] and all(a['end']==b['start']for a,b in zip(s,s[1:]))
for f in l['genreFiles']:
 x=load(P/f);r=x['records'];assert len(r)==len({p['ref']for p in r})
print('PASS:',len(full),'full primary semantic sides;',q['remaining_primary_sides'],'remaining;',sum(full.values()),'paired witnesses;',len(refs),'Torah verses;',len(m),'Mishnah units;',len(l['genreFiles']),'additional source edition studies; metadata only, not human approval.')
