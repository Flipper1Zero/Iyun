// synthetic files exercise split-edition provenance and fail-closed input handling
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildManifest } from './build-rights-manifest.mjs';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'iyun-rights-'));
const write = (name, data) => fs.writeFileSync(path.join(tmp, name), JSON.stringify(data));
try {
  fs.mkdirSync(path.join(tmp, 'b'));
  fs.mkdirSync(path.join(tmp, 'daf'));
  write('names.json', { books: { Split: 'split' }, dafs: {} });
  write('b/split.json', {
    title: 'Split', he: null, en: null, hasHe: true, hasEn: true,
    heV: { title: 'Hebrew', license: 'CC0' }, enV: { title: 'English', license: 'CC-BY-NC' },
    keys: ['chapter'], parts: { chapter: 'split.p1' }
  });
  write('b/split.p1.json', { he: { chapter: ['hebrew'] }, en: { chapter: ['english'] } });
  let m = buildManifest(tmp, 'open', {});
  assert.equal(m.books.split.action, 'strip-en');
  assert.equal(m.books['split.p1'].action, 'strip-en');
  assert.equal(m.books['split.p1'].parent, 'split');
  m = buildManifest(tmp, 'allow-nc', {});
  assert.equal(m.books['split.p1'].action, 'ship');
  write('b/split.p1.json', { he: { chapter: ['hebrew'], hidden: ['extra'] }, en: {} });
  assert.throws(() => buildManifest(tmp, 'open', {}), /Unexpected split text/);
  write('b/split.p1.json', { he: { chapter: ['hebrew'] }, en: { chapter: ['english'] } });
  write('b/broken.json', null);
  assert.throws(() => buildManifest(tmp, 'open', {}), /Invalid rights record/);
  fs.writeFileSync(path.join(tmp, 'b/broken.json'), '{');
  assert.throws(() => buildManifest(tmp, 'open', {}), SyntaxError);
  fs.rmSync(path.join(tmp, 'b/broken.json'));
  write('b/orphan.p1.json', { he: { x: ['unclassified'] } });
  assert.throws(() => buildManifest(tmp, 'open', {}), /Orphan/);
  fs.rmSync(path.join(tmp, 'b/orphan.p1.json'));
  write('daf/orphan.json', { tractate: 'Orphan', dapim: [] });
  assert.throws(() => buildManifest(tmp, 'open', {}), /Unindexed daf/);
  console.log('rights manifest checks passed');
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
