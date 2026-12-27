"""Validate review checkpoint metadata; actual source and annotation checks are separate."""
import pathlib,json,gzip,hashlib,re
P=pathlib.Path(__file__).resolve().parent
H=lambda b:hashlib.sha256(b).hexdigest()
def load(p):
 b=p.read_bytes()
 return json.loads(gzip.decompress(b) if p.suffix=='.gz' else b)
ledger=load(P/'batch-ledger.json')
for file, meta in ledger['files'].items():
 p=P/file;b=p.read_bytes()
 assert H(b)==meta['sha256'],file
 if p.suffix=='.gz':assert H(gzip.decompress(b))==meta['canonicalSha256']
# Ignore local uncompressed working copies of compressed artifacts.
full={}
for file in ledger['bavliFullSemanticFiles']:
 x=load(P/file)
 for page in x.get('reviewedPages',x.get('pages',[])):
  k=(page['tractate'],page['daf']);assert k not in full,k
  assert not page.get('humanSignoff',False)
  pairs=page.get('pairedSegmentsRead',page.get('translationPairs'))
  assert pairs is not None and [r.get('index',i) for i,r in enumerate(pairs)]==list(range(len(pairs)))
  full[k]=len(pairs)
q=load(P/'bavli/remaining-primary-queue.json')
assert set(full)=={(r['tractate'],r['daf'])for r in q['newly_reviewed']}
assert not set(full)&{(tr,df)for tr,sides in q['remaining'].items()for df in sides}
assert q['new_unique_primary_records']==len(full)
assert sum(q['remaining_counts'].values())==q['remaining_primary_sides']==q['total_sides']-q['cumulative_primary_records']
assert q['cumulative_primary_records']==4838+len(full)
assert sum(full.values())==ledger['bavli']['pairedSegments']
t=[s for file in ledger['tanachFiles'] for s in load(P/file)['spans']]
r=[a['ref']for s in t for a in s['verse_anchors']]
assert len(r)==len(set(r))==ledger['tanach']['sourceVerses']
assert len(t)==ledger['tanach']['spans']
m=[r for file in ledger['mishnahFiles']for r in load(P/file)['records']]
assert len(m)==len({r['reference'] for r in m})==ledger['mishnah']['units']
for r in m:
 s=r['structures'];assert s[0]['startChar']==0 and all(a['endCharExclusive']==b['startChar'] for a,b in zip(s,s[1:]))
assert sum(len(r['structures'])for r in m)==ledger['mishnah']['spans']
c=load(P/'commentary/onkelos-genesis24.json')
assert len(c['records'])==67 and c['spans'][0]['start']==1 and c['spans'][-1]['end']==67
assert all(a['end']+1==b['start'] for a,b in zip(c['spans'],c['spans'][1:]))
y=load(P/'yerushalmi/shabbat-changed-anchors.json')
assert len(y['records'])==16
for r in y['records']:
 s=r['spans']
 if s:assert s[0]['start']==0 and s[-1]['end']==r['utf16Length'] and all(a['end']==b['start']for a,b in zip(s,s[1:]))
print('PASS:',len(full),'new primary semantic sides;',q['remaining_primary_sides'],'remaining;',sum(full.values()),'paired witnesses;',len(t),'Tanach spans;',len(m),'Mishnah units; Onkelos and Yerushalmi metadata verified. Machine-assisted drafts only.')
