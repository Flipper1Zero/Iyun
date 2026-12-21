// the derived argument labels: the rule itself, and every shipped annotation record (arg labels well formed, groups contiguous and small, nothing marked reviewed by the import)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { deriveArguments, MAX_GROUP } from '../../scripts/editorial/argument-groups.mjs';
const cats = (s) => s.split(' ').map((cat) => ({ cat }));
// a question and what answers it is one argument, the next statement opens another, a lone range is not an argument
assert.deepEqual(deriveArguments(cats('question answer statement question answer')), ['a1', 'a1', 'a2', 'a2', 'a2']);
assert.deepEqual(deriveArguments(cats('statement statement question answer attack answer')), ['a1', 'a1', 'a1', 'a1', 'a1', 'a1']);
assert.deepEqual(deriveArguments(cats('answer statement question answer question answer')), [null, 'a1', 'a1', 'a1', 'a2', 'a2']);
// a question after a resolved exchange opens the next one, alone it is not labelled
assert.deepEqual(deriveArguments(cats('statement answer question')), ['a1', 'a1', null]);
assert.deepEqual(deriveArguments(cats('statement')), [null]);
// a chain longer than the cap is not labelled at all
const long = deriveArguments(cats('question ' + 'attack '.repeat(MAX_GROUP) + 'answer'));
assert.ok(long.every((x) => x === null), 'an over-long chain must stay unlabelled');
assert.deepEqual(deriveArguments([]), []);

const dir = new URL('../../annotations/', import.meta.url);
let tagged = 0,
  dapim = 0;
for (const name of fs.readdirSync(dir)) {
  if (!name.endsWith('.json') || name === 'index.json' || name.startsWith('review-') || name === 'reviewers.json') continue;
  const doc = JSON.parse(fs.readFileSync(new URL(name, dir)));
  for (const [daf, rec] of Object.entries(doc.dapim)) {
    dapim++;
    const where = name + ' ' + daf;
    const seen = new Map();
    rec.ranges.forEach((r, i) => {
      if (r.arg === undefined) return;
      assert.ok(typeof r.arg === 'string' && r.arg.length > 0 && r.arg.length <= 40, where + ': arg must be a short label');
      tagged++;
      const rows = seen.get(r.arg) || [];
      rows.push(i);
      seen.set(r.arg, rows);
    });
    for (const [label, rows] of seen) {
      assert.ok(rows.length >= 2, where + ': ' + label + ' labels a single range');
      if (rec.argSource) {
        assert.ok(rows.length <= MAX_GROUP, where + ': ' + label + ' is longer than the cap');
        assert.equal(rows[rows.length - 1] - rows[0] + 1, rows.length, where + ': ' + label + ' is not contiguous');
      }
    }
    if (seen.size) assert.ok(rec.argSource, where + ': labels without a note on how they were made');
    assert.ok(['draft', 'reviewed'].includes(rec.status));
    if (rec.status === 'reviewed') assert.ok(rec.reviewer, where + ': reviewed without a reviewer');
  }
}
assert.ok(dapim >= 5349, 'every daf still has a record');
console.log('argument groups ok: ' + dapim + ' dapim, ' + tagged + ' labelled ranges');
