"""Verify checkpoint hashes and distinct source references. Not scholarly approval."""
import pathlib,json,hashlib,gzip
P=pathlib.Path(__file__).resolve().parent
H=lambda b:hashlib.sha256(b).hexdigest()
def load(f):
 b=f.read_bytes();return json.loads(gzip.decompress(b)if f.suffix=='.gz'else b)
l=load(P/'batch-ledger.json')
for f,m in l['files'].items():
 b=(P/f).read_bytes();assert H(b)==m['sha256'],f
 if f.endswith('.gz'):assert H(gzip.decompress(b))==m['canonicalSha256'],f
e=[r.get('ref',r.get('reference'))for f in l['englishFiles']for r in load(P/f)['records']]
assert len(e)==len(set(e))==l['english']['records']
q=load(P/l['englishQueue']);assert len(q['queue'])==q['remainingFresh'] and q['reviewedFresh']+q['remainingFresh']==6508
assert not set(e)&{r['ref']for r in q['queue']}
refs=[a['ref']for f in l['tanachFiles']for s in load(P/f)['spans']for a in s['verse_anchors']]
assert len(refs)==len(set(refs))==l['tanach']['sourceVerses']
m=[r['reference']for f in l['mishnahFiles']for r in load(P/f)['records']]
assert len(m)==len(set(m))==l['mishnah']['units']
print('PASS:',len(e),'fresh English witnesses;',len(refs),'Tanach source coordinate slots;',len(m),'Mishnah units')
