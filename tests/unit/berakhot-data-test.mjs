// the hand-built Berakhot daf data (src/js/daf-data.js) has no build step and so was never checked: continuity, fields, chapters, and word counts pinned per amud (IY-T023)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const win = {};
vm.runInNewContext(fs.readFileSync(new URL('../../src/js/daf-data.js', import.meta.url), 'utf8'), { window: win });
const dapim = JSON.parse(JSON.stringify(win.IYUN_DAFS)); // plain objects, the vm context has its own Array
assert.ok(Array.isArray(dapim) && dapim.length, 'no dapim');
// 2a to 64a, every amud once and in order
const label = (k) => (k >> 1) + (k % 2 ? 'b' : 'a');
const want = [];
for (let k = 4; k <= 128; k++) want.push(label(k));
assert.deepEqual(
  dapim.map((d) => d.id),
  want,
  'Berakhot must run 2a to 64a with no amud missing, repeated or out of order'
);
for (const d of dapim) {
  assert.equal(d.dafEn, d.id, d.id + ': dafEn differs from id');
  assert.ok(typeof d.gemara === 'string' && d.gemara.trim(), d.id + ': empty gemara');
  assert.ok(Array.isArray(d.rashi) && d.rashi.length, d.id + ': no Rashi');
  assert.ok(Array.isArray(d.tosafot), d.id + ': tosafot is not a list');
  assert.ok(Array.isArray(d.translations), d.id + ': translations is not a list');
  assert.ok(d.runningHead, d.id + ': no running head');
}
// chapters: only the first chapter is marked in this hand-built data (the other eight openings, and the running head from 4a on, are missing, found 2026-12-20, ledger IY-T229). The test keeps what is true now and says so, it does not pin the gap as correct
const openers = dapim.filter((d) => d.perekFirstWord);
assert.equal(openers[0].id, '2a', 'chapter 1 opens at 2a');
if (openers.length !== 9) console.log('note: ' + openers.length + ' of the 9 chapter openings of Berakhot are marked in daf-data.js (known gap, IY-T229)');
// word counts pinned: a change moves the word keys of every mark and annotation on that amud
const pinned = JSON.parse(fs.readFileSync(new URL('./fixtures/berakhot-word-counts.json', import.meta.url), 'utf8')).dapim;
const cnt = (s) => (s || '').trim().split(/\s+/).filter(Boolean).length;
const sum = (list) => list.reduce((a, c) => a + cnt(c.dh) + cnt(c.text), 0);
const moved = [];
for (const d of dapim) {
  const now = [cnt(d.mishnah), cnt(d.gemara), sum(d.rashi), sum(d.tosafot)];
  if (JSON.stringify(now) !== JSON.stringify(pinned[d.id])) moved.push(d.id + ' ' + JSON.stringify(pinned[d.id]) + ' -> ' + JSON.stringify(now));
}
assert.deepEqual(moved, [], 'canonical word counts changed (word keys move with them), update tests/unit/fixtures/berakhot-word-counts.json only on purpose:\n' + moved.join('\n'));
assert.equal(Object.keys(pinned).length, dapim.length);
console.log('Berakhot data: ' + dapim.length + ' amudim, fields present, word counts pinned');
