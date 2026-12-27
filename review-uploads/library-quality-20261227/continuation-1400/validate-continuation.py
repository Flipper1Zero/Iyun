from pathlib import Path
import json,re,hashlib
P=Path(__file__).resolve().parent
H=lambda v:isinstance(v,str) and bool(re.fullmatch(r'[a-f0-9]{64}',v))
bad=re.compile(r'(/workspace/|/home/agent|/tmp/|\bBearer\s+[A-Za-z0-9_-]{16,}|[a-z0-9_.+-]+@[a-z0-9-]+\.[a-z]{2,})',re.I)
def walk(x):
 if isinstance(x,dict):
  for k,v in x.items():
   assert k not in {'anchor','proposed_en','source_text','raw_source','recording','en_heading'},k
   if k in ('he','en'): assert not isinstance(v,(str,list)),k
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
t=[s for name in ['chayei-sarah.json','toldot-learning-draft.json']for s in read('tanach/'+name)['spans']]
anchors=[a for s in t for a in s['verse_anchors']];refs=[a['ref']for a in anchors];uniq(refs)
expected=[f'Genesis {c}:{v}'for c,n in [(23,20),(24,67),(25,34),(26,35),(27,46),(28,9)]for v in range(1,n+1)]
assert refs==expected and len(t)==43 and len(refs)==211
assert sum('publicCheckpointHold'in s for s in t)==9
assert all('original_study_explanation'not in s and 'review_question'not in s for s in t if 'publicCheckpointHold'in s)
m=read('mishnah/mishnah-peah-learning-draft.json')['records'];uniq([r['reference']for r in m]);assert len(m)==69
for r in m:
 assert H(r['sourceEnSHA256']) and H(r['sourceHeSHA256'])
 contiguous(r['structures'],'startChar','endCharExclusive',r['sourceHeLengthChars'])
assert sum(len(r['structures'])for r in m)==162
assert sum('contentHeld'in sp for r in m for sp in r['structures'])==4
flags=read('mishnah/peah-translation-quality-flags.json')['records'];assert len(flags)==7
byref={r['reference']:r for r in m}
for r in flags:
 assert r['sourceEnSHA256']==byref[r['reference']]['sourceEnSHA256'] and r['sourceHeSHA256']==byref[r['reference']]['sourceHeSHA256']
c=read('commentary/rashi-genesis23-review.json');uniq([r['ref']for r in c['comments']]);assert len(c['comments'])==23 and len(c['base_verse_map'])==20
assert sum(bool(r['original_study_explanation']) for r in c['comments'])==20
y=read('yerushalmi/berakhot-drift-recheck.json')['records'];assert len(y)==13;uniq([r['ref']for r in y]);assert sum(len(r.get('spans',[]))for r in y)==34
for r in y:
 assert r['old_span_end_utf16']>r['current_length_utf16']
 if 'spans'in r:contiguous(r['spans'],'start','end',r['current_length_utf16'])
b=read('bavli/shevuot-040a-041b-semantic-review.json');pages=b['reviewedPages'];assert [p['daf']for p in pages]==['40a','40b','41a','41b']
assert sum(len(p['pairedSegmentsRead'])for p in pages)==66
assert sum(len(p['notes'])for p in pages)==27 and sum(len(p['proposedRoleBoundaryChanges'])for p in pages)==14
for p in pages:
 assert not p['humanSignoff']
 assert [r['index']for r in p['pairedSegmentsRead']]==list(range(len(p['pairedSegmentsRead'])))
print('PASS: 211 Tanakh verse pairs, 69 Mishnah units/162 spans/7 flags, 23 Rashi comments, 13 Yerushalmi units/34 spans, 4 Bavli sides/66 segment pairs. Metadata and sequence checks only; local source validation performed separately. No human approval or deployment.')
