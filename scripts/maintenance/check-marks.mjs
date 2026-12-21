// no built text may carry the same Hebrew point or cantillation mark twice in a row (IY-T031) or leftover <p>, <br> and <sup> tags (IY-T032), the build cleans both and this checks the built texts: node scripts/maintenance/check-marks.mjs
import fs from 'node:fs';
import path from 'node:path';
import { REPEATED_HEBREW_MARK } from '../lib/hebrew-marks.mjs';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const bad = [];
let files = 0;
for (const sub of ['texts/b', 'texts/daf']) {
  const dir = path.join(root, sub);
  if (!fs.existsSync(dir)) continue;
  for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.json'))) {
    files++;
    const t = fs.readFileSync(path.join(dir, f), 'utf8');
    const m = new RegExp(REPEATED_HEBREW_MARK.source, 'u').exec(t);
    const h = /<\/?(p|br|sup)(\s[^>]*)?\/?>/i.exec(t);
    if (h) bad.push(sub + '/' + f + ' near "' + t.slice(Math.max(0, h.index - 10), h.index + 30) + '" (leftover tag)');
    if (m) bad.push(sub + '/' + f + ' near "' + t.slice(Math.max(0, m.index - 6), m.index + 8) + '" (U+' + m[1].codePointAt(0).toString(16).toUpperCase() + ' twice)');
  }
}
if (!files) {
  console.log('skipped: no built texts');
  process.exit(0);
}
if (bad.length) {
  console.log(bad.length + ' files with a repeated Hebrew mark or a leftover tag:\n  ' + bad.slice(0, 20).join('\n  '));
  process.exit(1);
}
console.log('no repeated Hebrew marks or leftover tags in ' + files + ' built files');
