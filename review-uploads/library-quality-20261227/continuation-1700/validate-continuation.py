from pathlib import Path
import json,re,hashlib
P=Path(__file__).resolve().parent
H=lambda v:isinstance(v,str) and bool(re.fullmatch(r'[a-f0-9]{64}',v))
bad=re.compile(r'(/workspace/|/home/agent|/tmp/|\bBearer\s+[A-Za-z0-9_-]{16,}|[a-z0-9_.+-]+@[a-z0-9-]+\.[a-z]{2,})',re.I)
def walk(x):
 if isinstance(x,dict):
  for k,v in x.items():
   assert k not in {'anchor','proposed_en','source_text','raw_source','recording','en_heading'},k
   if k in ('he','en'):assert not isinstance(v,(str,list)),k
   if k.lower().endswith('sha256') and v is not None: assert H(v),(k,v)
   walk(v)
 elif isinstance(x,list):
  for v in x:walk(v)
 elif isinstance(x,str):assert not bad.search(x),x
def read(p):return json.loads((P/p).read_text())
def uniq(refs):assert len(refs)==len(set(refs))
def contiguous(spans,start,end,length):
 assert spans and spans[0][start]==0 and spans[-1][end]==length
 assert all(s[start]<s[end] for s in spans)
 assert all(a[end]==b[start] for a,b in zip(spans,spans[1:]))
for f in P.rglob('*.json'):walk(json.loads(f.read_text()))
t=[s for name in ('vayetzei-learning-draft.json','vayishlach-learning-draft.json') for s in read('tanach/'+name)['spans']]
refs=[a['ref']for s in t for a in s['verse_anchors']];uniq(refs)
expected=[f'Genesis {c}:{v}'for c,n in [(28,22),(29,35),(30,43),(31,54),(32,33),(33,20),(34,31),(35,29),(36,43)]for v in range(10 if c==28 else 1,n+1)]
assert refs==expected and len(t)==57 and len(refs)==301
assert sum('publicCheckpointHold'in s for s in t)==14
assert all('original_study_explanation'not in s and 'review_question'not in s for s in t if 'publicCheckpointHold'in s)
m=read('mishnah/mishnah-demai-learning-draft.json')['records'];uniq([r['reference']for r in m]);assert len(m)==53
for r in m:
 assert H(r['sourceEnSHA256']) and H(r['sourceHeSHA256'])
 contiguous(r['structures'],'startChar','endCharExclusive',r['sourceHeLengthChars'])
assert sum(len(r['structures'])for r in m)==75
assert sum('contentHeld'in sp for r in m for sp in r['structures'])==23
flags=read('mishnah/demai-translation-quality-flags.json')['records'];assert len(flags)==6
byref={r['reference']:r for r in m}
for r in flags:assert r['sourceEnSHA256']==byref[r['reference']]['sourceEnSHA256'] and r['sourceHeSHA256']==byref[r['reference']]['sourceHeSHA256']
c=read('commentary/rashi-genesis24-review.json');uniq([r['ref']for r in c['comments']]);assert len(c['comments'])==72 and len(c['base_verse_map'])==67
assert sum(bool(r.get('original_study_explanation'))for r in c['comments'])==59
o=read('commentary/onkelos-genesis23-review.json');assert len(o['spans'])==7
assert [r['base_ref']for s in o['spans']for r in s['verse_anchors']]==[f'Genesis 23:{v}'for v in range(1,21)]
assert len(o['translation_quality_flags'])==3
y=read('yerushalmi/shekalim-drift-recheck.json')['records'];assert len(y)==11;uniq([r['ref']for r in y]);assert sum(len(r.get('spans',[]))for r in y)==27
for r in y:
 assert r['old_span_end_utf16']>r['current_length_utf16']
 if 'spans'in r:contiguous(r['spans'],'start','end',r['current_length_utf16'])
b=read('bavli/shevuot-042a-043b-semantic-review.json');pages=b['reviewedPages'];assert [p['daf']for p in pages]==['42a','42b','43a','43b']
assert sum(len(p['pairedSegmentsRead'])for p in pages)==68
assert sum(len(p['notes'])for p in pages)==47 and sum(len(p['proposedRoleBoundaryChanges'])for p in pages)==15
for p in pages:
 assert not p['humanSignoff']
 assert [r['index']for r in p['pairedSegmentsRead']]==list(range(len(p['pairedSegmentsRead'])))
print('PASS: 301 Tanakh verse pairs/57 spans, 53 Mishnah units/75 spans/6 flags, 72 Rashi comments, 20 Onkelos verse pairs, 11 Yerushalmi units/27 spans, 4 Bavli sides/68 pairs. Metadata validation; source checks performed separately; no human approval or deployment.')
