from pathlib import Path
import gzip,hashlib,json,re
P=Path(__file__).resolve().parent
files=list(P.rglob('*.json'))+list(P.rglob('*.json.gz'))
hex64=lambda s:isinstance(s,str) and re.fullmatch(r'[0-9a-f]{64}',s)
def read(f):return gzip.decompress(f.read_bytes()).decode('utf-8') if f.suffix=='.gz' else f.read_text()
def load(name):
 f=P/name
 if not f.exists():f=f.with_suffix(f.suffix+'.gz')
 return json.loads(read(f))
def walk(x):
 if isinstance(x,dict):
  for k,v in x.items():
   assert k not in ('anchor','proposed_en','en_heading','source_text','raw_source','recording'), k
   if k in ('he','en'):
    assert not isinstance(v,str),k
    if isinstance(v,list):assert all(isinstance(y,dict) and set(y)<= {'language','edition','url'} for y in v),k
   yield from walk(v)
 elif isinstance(x,list):
  for a in x:yield from walk(a)
 elif isinstance(x,str):yield x
bad=re.compile(r'(/workspace/|/home/agent|/tmp/|\bBearer\s+[A-Za-z0-9_-]{16,}|[a-z0-9_.+-]+@(?:[a-z0-9-]+\.)+[a-z]{2,})',re.I)
for f in files:
 for v in walk(json.loads(read(f))):assert not bad.search(v),f.name
t=[s for f in (P/'tanach').glob('*learning-draft.json') for s in json.loads(f.read_text())['spans']]
refs=[v for s in t for v in s['verse_anchors']]
assert len(t)==111 and len(refs)==572 and len({v['ref'] for v in refs})==572
assert all(hex64(v['he_sha256']) and hex64(v['en_sha256']) for v in refs)
assert sum('publicCheckpointHold' in s for s in t)==22
assert all('original_study_explanation' not in s and 'review_question' not in s for s in t if 'publicCheckpointHold' in s)
m=[r for f in (P/'mishnah').glob('*learning-draft.json') for r in json.loads(f.read_text())['records']]
assert len(m)==90 and len({r['reference'] for r in m})==90 and sum(len(r['structures']) for r in m)==289
for r in m:
 assert r['isHalakhicRuling'] is False and hex64(r['sourceHeSHA256'])
 assert r['semanticState']=='AI draft, no human approval'
 s=r['structures']; assert s[0]['startChar']==0
 assert all(x['startChar']<x['endCharExclusive'] for x in s)
 assert all(a['endCharExclusive']==b['startChar'] for a,b in zip(s,s[1:]))
assert sum('contentHeld' in x for r in m for x in r['structures'])==61
assert len(load('library/library-inventory.json')['records'])==2018
assert len(load('library/non-talmud-review-queue.json'))==1389
assert len(load('tanach/rashi-missing-english-ledger.json'))==31
assert len(load('mishnah/translation-gap-ledger.json')['rows'])==4
print(f'PASS: {len(files)} public JSON files; 572 Tanakh hashes per language, 90 Mishnah unit hashes, 289 Mishnah contiguous ranges, 2,018 title metadata rows, 1,389 queue rows. Local metadata validation only; no source retrieval, human review, or deployment.')
