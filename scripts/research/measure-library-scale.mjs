import fs from 'node:fs';
import { parseCsv } from './audit-sefaria-index.mjs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createHash } from 'node:crypto';

// Inventory is generated from actual book files, not catalog/menu rows.
// In production mode it MUST have been generated from the filtered dist.
export function measure(input, manifest = null) {
  const [headers = [], ...rows] = parseCsv(input);
  const required = ['work_id','hebrew_status','english_status','hebrew_segments','english_segments'];
  if (new Set(headers).size !== headers.length) throw new Error('Duplicate inventory column');
  for (const key of required) if (!headers.includes(key)) throw new Error('Missing inventory column: '+key);
  if (manifest && (manifest.production !== true || !['open','allow-nc'].includes(manifest.policy) ||
      !manifest.books || typeof manifest.books !== 'object' || Array.isArray(manifest.books))) {
    throw new Error('Expected a production rights manifest with an explicit policy');
  }
  const works = new Map();
  for (const row of rows) {
    if (row.length === 1 && row[0] === '') continue;
    if (row.length !== headers.length) throw new Error('Malformed inventory row');
    const r = Object.fromEntries(headers.map((k,i)=>[k,row[i]]));
    if (!/^iyun:[a-z0-9-]+$/i.test(r.work_id)) throw new Error('Invalid stable work ID: '+r.work_id);
    const counts = ['hebrew','english'].map(lang => {
      const value = r[lang+'_segments'];
      const n = Number(value);
      if (!/^\d+$/.test(value) || !Number.isSafeInteger(n)) throw new Error('Invalid segment count: '+r.work_id);
      if (r[lang+'_status'] !== (n > 0 ? 'present' : 'absent')) throw new Error('Inconsistent language status: '+r.work_id);
      return n;
    });
    if (manifest) {
      const d = manifest.books[r.work_id.slice(5)];
      if (!d || !['ship','strip-en'].includes(d.action) || (counts[1] > 0 && (d.action === 'strip-en' || !d.en)) ||
          (counts[0] > 0 && !d.he)) throw new Error('Inventory is not rights-filtered: '+r.work_id);
    }
    const prev = works.get(r.work_id);
    if (prev && (prev[0] !== counts[0] || prev[1] !== counts[1])) throw new Error('Conflicting duplicate work ID: '+r.work_id);
    works.set(r.work_id, counts);
  }
  const values = [...works.values()];
  const readable = values.filter(([h,e])=>h>0||e>0).length;
  const sum = i => values.reduce((n,c)=>n+c[i],0);
  return {scope:manifest?'production-dist':'generated-build',rights_policy:manifest?.policy??null,
    inventory_sha256:createHash('sha256').update(input).digest('hex'),
    unique_ids:works.size, readable, hebrew:values.filter(([h])=>h>0).length,
    english:values.filter(([,e])=>e>0).length, bilingual:values.filter(([h,e])=>h>0&&e>0).length,
    hebrew_segments:sum(0),english_segments:sum(1),tenfold_target:readable*10,
    note:'Work IDs count once; nonempty language coverage does not establish completeness. Tenfold target applies to this baseline only.'};
}
if (process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const [, , inventory, manifestFlag, manifestPath] = process.argv;
  if (!inventory || (manifestFlag && (manifestFlag !== '--production-manifest' || !manifestPath)) || process.argv.length>5)
    throw new Error('Usage: node scripts/research/measure-library-scale.mjs INVENTORY.csv [--production-manifest DIST_RIGHTS_MANIFEST.json]');
  console.log(JSON.stringify(measure(fs.readFileSync(inventory,'utf8'),manifestPath?JSON.parse(fs.readFileSync(manifestPath,'utf8')):null),null,2));
}
