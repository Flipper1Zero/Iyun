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
// nine chapters: 2a keeps the old perekFirstWord opener, the other eight are perekOpening (key-preserving: the word stays in the word keys, see OD-30). The opening word must sit at its key, the running head must change exactly at each opening
const openers = dapim.filter((d) => d.perekFirstWord || d.perekOpening);
assert.equal(openers.length, 9, 'Berakhot has nine chapters, found ' + openers.length);
assert.deepEqual(openers.map((d) => d.id), ['2a', '13a', '17b', '26a', '30b', '35a', '45a', '51b', '54a']);
const strip = (w) => w.replace(/[֑-ׇ]/g, '').replace(/[.,:?;]/g, '');
for (const d of dapim.filter((x) => x.perekOpening)) {
  const m = (d.mishnah || '').trim() ? d.mishnah.trim().split(/\s+/) : [];
  const toks = Object.fromEntries(m.map((w, i) => ['m' + i, w]).concat(d.gemara.trim().split(/\s+/).map((w, i) => ['g' + i, w])));
  assert.ok(d.perekOpeningKey in toks, d.id + ': opening key is not a word of the amud');
  assert.equal(strip(toks[d.perekOpeningKey]), strip(d.perekOpening), d.id + ': the word at the opening key is not the opening word');
}
for (let i = 1; i < dapim.length; i++) {
  const opens = !!(dapim[i].perekFirstWord || dapim[i].perekOpening);
  assert.equal(dapim[i].runningHead !== dapim[i - 1].runningHead, opens, dapim[i].id + ': running head must change exactly at a chapter opening');
}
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
// every seeded English line of Rashi or Tosafot names its source, or says its source is not yet verified, so the strip never shows a translation with no credit (IY-T041)
const noCredit = [];
for (const d of dapim)
  for (const kind of ['rashi', 'tosafot'])
    for (const c of d[kind]) if (c.en && !(typeof c.enCredit === 'string' && c.enCredit.trim())) noCredit.push(d.id + ' ' + kind + ' ' + String(c.dh).slice(0, 20));
assert.deepEqual(noCredit, [], 'seeded English with no credit: ' + noCredit.slice(0, 5).join('; '));
// the English beside the Gemara comes from the library copy, line for line by amud: every line has its English, and the library's words are those of the page they are shown on, so no amud is off by one
const texts = new URL('../../texts/', import.meta.url);
if (fs.existsSync(new URL('names.json', texts))) {
  const slug = JSON.parse(fs.readFileSync(new URL('names.json', texts), 'utf8')).books.Berakhot,
    book = JSON.parse(fs.readFileSync(new URL('b/' + slug + '.json', texts), 'utf8')),
    plain = (s) => String(s || '').replace(/<[^>]+>/g, ' ').replace(/[֑-ׇ]/g, '').replace(/[^א-ת ]/g, '').split(/\s+/).filter(Boolean);
  // how much of two word lists is the same words, 1 for all
  const alike = (a, b) => {
    const left = new Map();
    a.forEach((w) => left.set(w, (left.get(w) || 0) + 1));
    const both = b.filter((w) => left.get(w) > 0 && left.set(w, left.get(w) - 1)).length;
    return (2 * both) / (a.length + b.length);
  };
  let lines = 0;
  dapim.forEach((d, k) => {
    const i = k + 2, // 2a is the third slot
      he = book.he[i],
      en = book.en[i];
    assert.equal(en.length, he.length, d.id + ': English and Hebrew have a different number of lines');
    he.forEach((h, n) => assert.ok(!String(h).trim() || String(en[n]).trim(), d.id + ' line ' + (n + 1) + ' has no English'));
    lines += he.length;
    const page = plain((d.mishnah || '') + ' ' + d.gemara);
    assert.ok(alike(page, he.flatMap(plain)) > 0.7, d.id + ': the library text is not that of this amud');
    if (book.he[i + 1]) assert.ok(alike(page, book.he[i + 1].flatMap(plain)) < 0.7, d.id + ': the check cannot tell this amud from the next');
  });
  console.log('Berakhot English: ' + lines + ' lines, each beside its own words');
}
console.log('Berakhot data: ' + dapim.length + ' amudim, nine chapters, fields present, word counts pinned');
