// adds the optional arg label to every range of every draft from the sequence of roles (see argument-groups.mjs), records how it was made on the daf, and raises the version because the content changed
// nothing is marked reviewed, and a reviewer's sign-off still covers the whole record: run: node scripts/editorial/derive-arguments.mjs [--write=1]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { deriveArguments, MAX_GROUP } from './argument-groups.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const dir = path.join(root, 'annotations');
const write = process.argv.includes('--write=1');
const SOURCE = 'groups derived from the sequence of roles (statement, question, answer...), no one has checked them';
let dapim = 0,
  tagged = 0,
  ranges = 0,
  groups = 0;
for (const name of fs.readdirSync(dir)) {
  if (!name.endsWith('.json') || name === 'index.json' || name.startsWith('review-') || name === 'reviewers.json') continue;
  const doc = JSON.parse(fs.readFileSync(path.join(dir, name)));
  for (const rec of Object.values(doc.dapim)) {
    if (rec.status !== 'draft') continue; // a reviewed record is somebody's signed work, never touched here
    if (rec.ranges.some((r) => r.arg !== undefined)) continue; // already grouped, by a person or an earlier run
    const labels = deriveArguments(rec.ranges);
    dapim++;
    if (!labels.some(Boolean)) continue;
    rec.ranges.forEach((r, i) => {
      if (labels[i]) {
        r.arg = labels[i];
        tagged++;
      }
    });
    groups += new Set(labels.filter(Boolean)).size;
    ranges += rec.ranges.length;
    rec.argSource = SOURCE;
    rec.version += 1;
  }
  if (write) fs.writeFileSync(path.join(dir, name), JSON.stringify(doc, null, 2) + '\n');
}
console.log(JSON.stringify({ dapim, rangesTagged: tagged, rangesTotalInTaggedDapim: ranges, groups, maxGroup: MAX_GROUP }));
