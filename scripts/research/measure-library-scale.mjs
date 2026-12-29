import fs from 'node:fs';
import { parseCsv } from './audit-sefaria-index.mjs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export function measure(input) {
  const [headers, ...rows] = parseCsv(input);
  const required = ['canonical_id','hebrew_status','english_status','hebrew_segments','english_segments'];
  // Inventory versions may call the stable ID work_id or id.
  const id = ['canonical_id','work_id','id'].find(k => headers.includes(k)) || headers[0];
  for (const key of required.slice(1)) if (!headers.includes(key)) throw new Error('Missing inventory column: '+key);
  const works = new Map();
  for (const row of rows) {
    if (row.every(v => !v)) continue;
    const r = Object.fromEntries(headers.map((k,i)=>[k,row[i]]));
    if (!r[id]) throw new Error('Missing stable work ID');
    const counts = ['hebrew_segments','english_segments'].map(k => {
      const n = Number(r[k]);
      if (!String(r[k] ?? '').trim() || !Number.isSafeInteger(n) || n < 0) throw new Error('Invalid segment count: '+r[id]);
      return n;
    });
    const prev = works.get(r[id]) || [0,0];
    works.set(r[id], [Math.max(prev[0],r.hebrew_status==='present'?counts[0]:0),Math.max(prev[1],r.english_status==='present'?counts[1]:0)]);
  }
  const values = [...works.values()];
  const readable = values.filter(([h,e])=>h>0||e>0).length;
  return {unique_ids:works.size, readable, hebrew:values.filter(([h])=>h>0).length, english:values.filter(([,e])=>e>0).length, bilingual:values.filter(([h,e])=>h>0&&e>0).length, tenfold_target:readable*10, note:'Inventory presence only; not proof of completeness or production rights. Use a rights-filtered inventory for production counts.'};
}
if (process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  if (!process.argv[2]) throw new Error('Usage: node scripts/research/measure-library-scale.mjs INVENTORY.csv');
  console.log(JSON.stringify(measure(fs.readFileSync(process.argv[2],'utf8')),null,2));
}
