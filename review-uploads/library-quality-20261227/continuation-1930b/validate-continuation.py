"""Verify checkpoint integrity, distinct references and cumulative counts; not scholarly approval."""
import pathlib,json,hashlib,gzip
P=pathlib.Path(__file__).resolve().parent
H=lambda b:hashlib.sha256(b).hexdigest()
def load(f):
 b=f.read_bytes();return json.loads(gzip.decompress(b)if f.suffix=='.gz'else b)
l=load(P/'batch-ledger.json')
for f,m in l['files'].items():
 b=(P/f).read_bytes();assert H(b)==m['sha256'],f
 if f.endswith('.gz'):assert H(gzip.decompress(b))==m['canonicalSha256'],f
q=load(P/'bavli/comparative-display-queue.json');seen={}
for f in l['comparativeFiles']:
 d=load(P/f)
 for p in d.get('reviewedPages',d.get('pages',[])):
  key=(p['tractate'],p['daf']);assert key not in seen and not p.get('humanSignoff')
  ps=p.get('pairedSegmentsRead',p.get('translationPairs'));assert [r['index']for r in ps]==list(range(len(ps)));seen[key]=len(ps)
assert len(seen)==q['newlyReviewed']==l['comparative']['newActualDisplayReviews']
assert 28+len(seen)+len(q['remaining'])==111 and len(q['remaining'])==q['remainingCount']
assert sum(seen.values())==l['comparative']['pairs']
p=load(P/'bavli/remaining-primary-queue.json');assert p['cumulative_primary_records']==5349 and p['remaining_primary_sides']==0
r=[a['ref']for f in l['tanachFiles']for s in load(P/f)['spans']for a in s['verse_anchors']]
assert len(r)==len(set(r))==l['tanach']['sourceVerses']
m=[r for f in l['mishnahFiles']for r in load(P/f)['records']];assert len(m)==len({r['reference']for r in m})==l['mishnah']['units']
print('PASS',len(seen),'comparative records;',q['remainingCount'],'remaining;',len(r),'Torah verses;',len(m),'Mishnah units. No human signoff.')
