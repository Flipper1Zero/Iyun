// prints a seeded sample of canonical words that did not match the vocalized edition, with the neighbouring words of our text, for a human reviewer (no vocalized text is printed or stored)
import clientPaths from '../scripts/client-paths.cjs';
const { clientPath } = clientPaths;
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { align, splitDicta } from './nikud-align-lib.mjs';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const w = {};
vm.runInNewContext(fs.readFileSync(clientPath(root, 'daf-data.js'), 'utf8'), { window: w });
const theirs = splitDicta(fs.readFileSync(process.argv[2], 'utf8'));
let seed = 12345;
const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;
const miss = [];
for (const d of w.IYUN_DAFS) {
  const text = [d.mishnah, d.gemara]
    .filter(Boolean)
    .join(' ')
    .replace(/\([^)]*\)/g, ' ');
  const r = align(text, theirs[d.dafEn]);
  r.map.forEach((m, i) => {
    if (m === null)
      miss.push({
        id: d.dafEn,
        i,
        ctx:
          r.canonical.slice(Math.max(0, i - 3), i).join(' ') +
          ' [' +
          r.canonical[i] +
          '] ' +
          r.canonical.slice(i + 1, i + 4).join(' '),
      });
  });
}
const n = +(process.argv[3] || 30),
  out = [];
for (let k = 0; k < n && miss.length; k++)
  out.push(miss.splice(Math.floor(rnd() * miss.length), 1)[0]);
out.sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));
for (const o of out) console.log(o.id + '\t' + o.ctx);
console.log('total unmatched words:', out.length + miss.length);
