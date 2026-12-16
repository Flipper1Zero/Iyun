// checks which annotation files count as reviewer drafts, the deploy sends only those to private storage and the api serves only those
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { draftFiles } from '../../scripts/release/upload-review-drafts.mjs';

const require = createRequire(import.meta.url);
const { isDraftFile, draftKey } = require('../../worker/review-access.js');
let n = 0;
const t = (name, fn) => {
  fn();
  n++;
  console.log('  ✓ ' + name);
};
t('tractate files are drafts', () => {
  assert.equal(isDraftFile('berakhot.json'), true);
  assert.equal(isDraftFile('sanhedrin-2d46f0.json'), true);
});
t('registry, ledger, index and state files are never drafts', () => {
  for (const f of ['index.json', 'reviewers.json', 'review-ledger.json', 'review-state.json', 'review-priority.json'])
    assert.equal(isDraftFile(f), false, f);
});
t('paths, odd names and other types are refused', () => {
  for (const f of ['../users.json', 'a/b.json', '.hidden.json', 'Berakhot.json', 'berakhot.md', 'berakhot.json.bak', ''])
    assert.equal(isDraftFile(f), false, f);
});
t('drafts are kept under the private prefix', () => {
  assert.equal(draftKey('berakhot.json'), 'private/review/annotations/berakhot.json');
});
t('the deploy sends only parseable files with dapim', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rev-'));
  fs.writeFileSync(path.join(dir, 'berakhot.json'), JSON.stringify({ dapim: { '2a': { ranges: [] } } }));
  fs.writeFileSync(path.join(dir, 'broken.json'), '{');
  fs.writeFileSync(path.join(dir, 'list.json'), JSON.stringify({ dapim: [] }));
  fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify({ dapim: {} }));
  fs.writeFileSync(path.join(dir, 'notes.md'), 'x');
  assert.deepEqual(draftFiles(dir), ['berakhot.json']);
});
t('every tractate in the repo goes out and nothing else', () => {
  const files = draftFiles('annotations');
  assert.ok(files.includes('berakhot.json'));
  assert.ok(!files.some((f) => /^(index|reviewers|review-)/.test(f)));
});
console.log('Review access: ' + n + ' checks passed');
