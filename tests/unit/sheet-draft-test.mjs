import clientPaths from '../../scripts/lib/client-paths.cjs';
const { clientPath } = clientPaths;
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const store = new Map();
const localStorage = {
  getItem(k) {
    return store.has(k) ? store.get(k) : null;
  },
  setItem(k, v) {
    store.set(k, v);
  },
};
const src = fs.readFileSync(clientPath(root, 'sheet-draft.js'), 'utf8');
const sandbox = { window: { localStorage }, globalThis: {} };
sandbox.globalThis = sandbox.window;
vm.runInNewContext(src, sandbox);
const draft = sandbox.window.IYUN_SHEET_DRAFT;

// the last code unit can be half a character, no field should be silently cut
{
  const block = { type: 'passage', ref: 'r'.repeat(160), he: 'x'.repeat(4000),
    en: 'y'.repeat(4000), license: 'c'.repeat(240), url: 'book.html?' + 'a'.repeat(390) };
  assert.equal(draft.addPassage(block).ok, true);
  assert.deepEqual(JSON.parse(JSON.stringify(draft.read())), [block]);
  const prior = store.get(draft.key);
  for (const key of ['ref', 'he', 'en', 'license', 'url']) {
    const result = draft.addPassage({ ...block, [key]: block[key].slice(0, -1) + '📖' });
    assert.equal(result.error, 'too-long', key);
    assert.match(result.message, /too long/);
    assert.equal(store.get(draft.key), prior);
  }
  store.delete(draft.key);
}
const r = draft.addPassage({
  type: 'passage',
  ref: 'Berakhot 2a',
  he: 'מאימתי',
  en: 'From when',
  url: 'gemara.html?tractate=Berakhot&daf=2a',
  license: 'Test',
});
assert.equal(r.ok, true);
assert.equal(r.count, 1);
assert.equal(draft.read().length, 1);
assert.equal(draft.addPassage({ type: 'passage', ref: 'x', he: '', en: '' }).ok, false);
draft.addPassage({
  type: 'passage',
  ref: 'Safe',
  he: 'ב',
  en: '',
  url: 'https://evil.example/x',
});
const saved = draft.read()[0];
assert.equal(saved.url, 'gemara.html?tractate=Berakhot&daf=2a');
assert.equal(draft.read()[1].url, '');
// adding the same passage again is refused instead of making a 2nd copy
const again = draft.addPassage({
  type: 'passage',
  ref: 'Berakhot 2a',
  he: 'מאימתי',
  en: 'From when',
  url: 'gemara.html?tractate=Berakhot&daf=2a',
  license: 'Test',
});
assert.equal(again.ok, false);
assert.equal(again.error, 'duplicate');
assert.equal(draft.read().length, 2);
// draft stops at maxBlocks, and notes.js reads the same limit
for (let i = 0; i < draft.maxBlocks + 5; i++)
  draft.addPassage({ type: 'passage', ref: 'Line ' + i, he: 'א', en: '' });
assert.equal(draft.read().length, draft.maxBlocks);
assert.equal(draft.addPassage({ type: 'passage', ref: 'One more', he: 'ב', en: '' }).error, 'full');
const notesSrc = fs.readFileSync(clientPath(root, 'notes.js'), 'utf8');
assert.match(notesSrc, /IYUN_SHEET_DRAFT\.maxBlocks/);

for (const raw of ['{"bad":true}', 'null', '[null]', '{bad']) {
  store.set(draft.key, raw);
  assert.equal(draft.readStatus().ok, false);
  assert.equal(draft.addPassage({type:'passage',ref:'x',he:'א'}).error,'damaged');
  assert.equal(draft.write([]), false);
  assert.equal(store.get(draft.key), raw);
  assert.equal(draft.clearDamaged('different'), false);
  assert.equal(draft.clearDamaged(raw), true);
  assert.equal(draft.read().length,0);
}
assert.equal(draft.addNotes(['First note','Second note']).ok,true);
assert.equal(draft.read().length,2);
assert.equal(draft.addNotes(['First note','Second note']).error,'duplicate');
assert.equal(draft.addNotes(['a'.repeat(4001)]).error,'invalid');
const before=draft.readStatus().raw;
assert.equal(draft.addNotes(Array(59).fill('extra')).error,'full');
assert.equal(draft.readStatus().raw,before);
store.set(draft.key,'{broken');
assert.equal(draft.addNotes(['new']).error,'damaged');
assert.equal(store.get(draft.key),'{broken');
console.log('sheet-draft: existing and damaged-data recovery checks passed');
{
  const source = { url: 'book.html?name=sample&ref=1', verified: true, edition: 'sample' };
  const passage = { url: source.url, he: 'א', en: 'sample text', license: 'test credit' };
  const original = JSON.stringify(passage);
  const check = (change, candidate = source) =>
    draft.checkPassage({ ...passage, ...change }, candidate, passage);
  assert.match(check({}), /match the displayed edition/);
  assert.match(check({ url: 'book.html?name=sample&ref=2' }), /differs from the resolved/);
  assert.match(check({ en: 'sample' }), /wording differs/);
  assert.match(check({ he: 'ב' }), /wording differs/);
  assert.match(check({ he: '', en: '' }), /Reference only/);
  assert.match(check({ license: '' }), /credit is missing/);
  assert.match(check({ license: 'other' }), /credit is missing/);
  assert.match(check({}, { ...source, verified: false }), /Open this page/);
  assert.equal(JSON.stringify(passage), original);
}
