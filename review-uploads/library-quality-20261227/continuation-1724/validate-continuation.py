from pathlib import Path
import json,gzip,re,hashlib
P=Path(__file__).resolve().parent
H=lambda v:isinstance(v,str) and bool(re.fullmatch(r'[a-f0-9]{64}',v))
bad=re.compile(r'(/workspace/|/home/agent|/tmp/|\bBearer\s+[A-Za-z0-9_-]{16,}|[a-z0-9_.+-]+@[a-z0-9-]+\.[a-z]{2,})',re.I)
def read(p):
 f=P/p if isinstance(p,str) else p
 return json.loads(gzip.decompress(f.read_bytes()) if f.suffix=='.gz' else f.read_bytes())
def walk(x):
 if isinstance(x,dict):
  for k,v in x.items():
   assert k not in {'anchor','proposed_en','source_text','raw_source','recording','en_heading'},k
   if k in ('he','en'):assert not isinstance(v,(str,list)),k
   if k.lower().endswith('sha256') and v is not None:assert H(v),(k,v)
   walk(v)
 elif isinstance(x,list):
  for v in x:walk(v)
 elif isinstance(x,str):assert not bad.search(x),x
def uniq(refs):assert len(refs)==len(set(refs))
def contiguous(spans,start,end,length):
 assert spans and spans[0][start]==0 and spans[-1][end]==length
 assert all(s[start]<s[end]for s in spans)
 assert all(a[end]==b[start]for a,b in zip(spans,spans[1:]))
for f in P.rglob('*.json*'):walk(read(f))
t=[s for n in ('vayeshev','miketz','vayigash','vayechi','shemot','vaera')for s in read('tanach/'+n+'-learning-draft.json')['spans']]
refs=[a['ref']for s in t for a in s['verse_anchors']];uniq(refs)
assert len(t)==151 and len(refs)==694
assert sum('publicCheckpointHold'in s for s in t)==50
assert all('original_study_explanation'not in s for s in t if 'publicCheckpointHold'in s)
for ref in refs:assert re.fullmatch(r'(Genesis|Exodus) \d+:\d+',ref),ref
m=[r for f in (P/'mishnah').glob('*learning-draft.json')for r in read(f)['records']];uniq([r['reference']for r in m]);assert len(m)==77
for r in m:
 assert H(r['sourceHeSHA256'])and H(r['sourceEnSHA256'])
 contiguous(r['structures'],'startChar','endCharExclusive',r['sourceHeLengthChars'])
assert sum(len(r['structures'])for r in m)==100
assert sum('contentHeld'in sp for r in m for sp in r['structures'])==26
flags=[r for f in (P/'mishnah').glob('*flags.json')for r in read(f)['records']];assert len(flags)==13
byref={r['reference']:r for r in m}
for r in flags:
 assert r['sourceEnSHA256']==byref[r['reference']]['sourceEnSHA256'] and r['sourceHeSHA256']==byref[r['reference']]['sourceHeSHA256']
c=read('commentary/rashi-genesis25-review.json')
assert len(c['comments'])==56 and len(c['base_verse_map'])==34 and sum(bool(r.get('original_study_explanation'))for r in c['comments'])==43
y=[r for f in (P/'yerushalmi').glob('*.json')for r in read(f)['records']]
assert len(y)==25;uniq([r['ref']for r in y]);assert sum(len(r.get('spans',[]))for r in y)==70
for r in y:
 assert r['old_span_end_utf16']>r['current_length_utf16']
 if 'spans'in r:contiguous(r['spans'],'start','end',r['current_length_utf16'])
b=[p for f in (P/'bavli').glob('*semantic-review.json*')for p in read(f)['reviewedPages']]
assert len(b)==77;uniq([(p['tractate'],p['daf'])for p in b])
assert sum(len(p['pairedSegmentsRead'])for p in b)==1234
assert sum(len(p['proposedRoleBoundaryChanges'])for p in b)==100
for p in b:
 assert not p['humanSignoff']
 assert [r['index']for r in p['pairedSegmentsRead']]==list(range(len(p['pairedSegmentsRead'])))
q=read('bavli/remaining-primary-queue.json');assert len(q['newly_reviewed'])==77 and sum(q['remaining_counts'].values())==511
assert set((p['tractate'],p['daf'])for p in b)==set((p['tractate'],p['daf'])for p in q['newly_reviewed'])
assert not set((p['tractate'],p['daf'])for p in b)&set((tr,daf)for tr,sides in q['remaining'].items()for daf in sides)
print('PASS: 77 Bavli sides/1,234 source pairs/100 correction windows; 511 missing primary sides; 694 Tanakh verses/151 spans; 77 Mishnah units/100 spans/13 flags; 56 Rashi comments; 25 Yerushalmi units/70 spans. Public metadata validation; source checks separate; no human approval or deployment.')
