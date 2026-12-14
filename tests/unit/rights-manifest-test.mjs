// synthetic files exercise split-edition provenance and fail-closed input handling
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildManifest } from '../../scripts/build/build-rights-manifest.mjs';
import { editionDigest } from '../../scripts/lib/rights-lib.mjs';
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
  // count reads too, b/c the rights decisions must stay the same when the second read is removed
  write('b/ordinary.json', {
    title: 'Ordinary', he: ['Hebrew'], en: ['English'],
    heV: { title: 'Hebrew', license: 'CC0' },
    enV: { title: 'English', license: 'CC-BY-NC' }
  });
  write('b/unknown.json', {
    title: 'Unknown', he: ['Unknown license'], heV: { title: 'Edition' }
  });
  write('names.json', { books: { Split: 'split', Ordinary: 'ordinary', Unknown: 'unknown' }, dafs: {} });
  const counts = new Map(), readFile = fs.readFileSync;
  try {
    fs.readFileSync = function(file, ...args) {
      if (typeof file === 'string' && file.startsWith(path.join(tmp, 'b') + path.sep))
        counts.set(path.basename(file), (counts.get(path.basename(file)) || 0) + 1);
      return readFile.call(this, file, ...args);
    };
    m = buildManifest(tmp, 'open', {});
  } finally {
    fs.readFileSync = readFile;
  }
  assert.equal(counts.get('ordinary.json'), 1);
  assert.equal(counts.get('unknown.json'), 1);
  assert.equal(m.books.ordinary.action, 'strip-en');
  assert.equal(m.books.unknown.action, 'withhold');
  assert.equal(m.books['split.p1'].action, 'strip-en');
  assert.equal(m.counts['strip-en'], 3);
  assert.equal(m.counts.withhold, 1);
  m = buildManifest(tmp, 'allow-nc', {});
  assert.equal(m.books.ordinary.action, 'ship');
  assert.equal(m.books.unknown.action, 'withhold');
  m = buildManifest(tmp, 'transition', {});
  assert.equal(m.books.unknown.action, 'ship');
  const approved = {
    unknown: { he: { license: 'open', edition: 'Edition', sha256: editionDigest(['Unknown license']) } }
  };
  assert.equal(buildManifest(tmp, 'open', approved).books.unknown.action, 'ship');
  write('b/unknown.json', {
    title: 'Unknown', he: ['Changed source'], heV: { title: 'Edition' }
  });
  assert.equal(buildManifest(tmp, 'open', approved).books.unknown.action, 'withhold');
  write('daf/orphan.json', { tractate: 'Orphan', dapim: [] });
  assert.throws(() => buildManifest(tmp, 'open', {}), /Unindexed daf/);
  console.log('rights manifest checks passed');
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
