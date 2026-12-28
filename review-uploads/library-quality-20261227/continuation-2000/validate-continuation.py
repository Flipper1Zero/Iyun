"""Verify exact checkpoint bytes and unique queue identities. Not a scholarly review."""
import pathlib,json,hashlib,gzip
P=pathlib.Path(__file__).resolve().parent
H=lambda b:hashlib.sha256(b).hexdigest()
def load(f):
 b=f.read_bytes();return json.loads(gzip.decompress(b)if f.suffix=='.gz'else b)
l=load(P/'batch-ledger.json')
for f,m in l['files'].items():
 b=(P/f).read_bytes();assert H(b)==m['sha256'],f
 if f.endswith('.gz'):assert H(gzip.decompress(b))==m['canonicalSha256'],f
s=[r.get('queueIndex',r.get('queueOrdinal'))for f in l['staleFiles']for r in load(P/f)['records']]
assert len(s)==len(set(s))==l['stale']['reviewed']
y=[r['ref']for f in l['yerushalmiFiles']for r in load(P/f)['records']]
assert len(y)==len(set(y))==l['yerushalmi']['records']
e=[r['ref']for f in l['englishFiles']for r in load(P/f)['records']]
assert len(e)==len(set(e))==l['english']['records'] and not set(e)&set(y)
refs=[a['ref']for f in l['tanachFiles']for x in load(P/f)['spans']for a in x['verse_anchors']]
assert len(refs)==len(set(refs))==l['tanach']['sourceVerses']
m=[r['reference']for f in l['mishnahFiles']for r in load(P/f)['records']]
assert len(m)==len(set(m))==l['mishnah']['units']
print('PASS:',len(s),'stale proposal dispositions;',len(y),'changed Hebrew anchors;',len(e),'fresh English witnesses;',len(refs),'Torah verses;',len(m),'Mishnah units')
