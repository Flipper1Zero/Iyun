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

console.log('sheet-draft: ' + 11 + ' checks passed');
