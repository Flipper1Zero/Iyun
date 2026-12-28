"""Verify checkpoint artifact integrity and distinct coordinates; not scholarly approval."""
import pathlib,json,hashlib,gzip
P=pathlib.Path(__file__).resolve().parent
H=lambda b:hashlib.sha256(b).hexdigest()
def load(f):
 b=f.read_bytes();return json.loads(gzip.decompress(b)if f.suffix=='.gz'else b)
l=load(P/'batch-ledger.json')
for f,m in l['files'].items():
 b=(P/f).read_bytes();assert H(b)==m['sha256'],f
 if f.endswith('.gz'):assert H(gzip.decompress(b))==m['canonicalSha256'],f
q=load(P/'bavli/remaining-primary-queue.json')
seen={}
for f in l['bavliFullSemanticFiles']:
 for p in load(P/f).get('reviewedPages',[]):
  key=(p['tractate'],p['daf']);assert key not in seen and not p.get('humanSignoff')
  pp=p.get('pairedSegmentsRead',p.get('translationPairs'));assert [a['index']for a in pp]==list(range(len(pp)));seen[key]=len(pp)
assert set(seen)=={(r['tractate'],r['daf'])for r in q['newly_reviewed']}
assert sum(seen.values())==l['bavli']['pairedSegments']
assert len(seen)==q['new_unique_primary_records']
assert q['cumulative_primary_records']==5091+len(seen)
assert q['remaining_primary_sides']==5349-q['cumulative_primary_records']==sum(q['remaining_counts'].values())
assert not set(seen)&{(t,df)for t,ds in q['remaining'].items()for df in ds}
c=load(P/'bavli/comparative-display-queue.json')
cs={}
for f in l['comparativeFiles']:
 for p in load(P/f).get('reviewedPages',[]):
  k=(p['tractate'],p['daf']);assert k not in cs and not p.get('humanSignoff');cs[k]=len(p.get('pairedSegmentsRead',p.get('translationPairs')))
assert len(cs)==c['reviewed']==l['comparative']['newActualDisplayReviews']
assert c['reviewed']+len(c['remaining'])==c['total']==111
assert sum(cs.values())==l['comparative']['pairs']
refs=[a['ref']for f in l['tanachFiles']for s in load(P/f)['spans']for a in s['verse_anchors']]
assert len(refs)==len(set(refs))==l['tanach']['sourceVerses']
mr=[r for f in l['mishnahFiles']for r in load(P/f)['records']]
assert len(mr)==len({r['reference']for r in mr})==l['mishnah']['units']
for r in mr:
 s=r['structures'];assert s[0]['startChar']==0 and all(a['endCharExclusive']==b['startChar']for a,b in zip(s,s[1:]))
print('PASS',len(seen),'distinct primary sides',sum(seen.values()),'paired source hashes;',q['remaining_primary_sides'],'remaining;',len(refs),'Torah verses;',len(mr),'Mishnah units')
