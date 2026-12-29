// the hebrew and english of a section are paired by slot, an empty slot on one side must not shift the other side
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source = fs.readFileSync(new URL('../../src/js/library.js', import.meta.url), 'utf8');
const window = {};
const partFiles = new Map();
vm.runInNewContext(source, {
  window,
  fetch: async (url) => {
    const match = /texts\\/b\\/([^/]+)\\.json$/.exec(url);
    if (match && partFiles.has(match[1]))
      return { ok: true, json: async () => partFiles.get(match[1]) };
    return { ok: false, status: 404 };
  },
});
const lib = window.IYUN_LIB;
const P = (h, e) => JSON.parse(JSON.stringify(lib.pair(h, e)));
// the case that was wrong: hebrew slot 1 is empty, english has a line for it
assert.deepEqual(P(['a', '', 'c'], ['A', 'B', 'C']), [
  { he: 'a', en: 'A' },
  { he: '', en: 'B' },
  { he: 'c', en: 'C' },
]);
// english missing in the middle, hebrew kept
assert.deepEqual(P(['a', 'b', 'c'], ['A', '', 'C']), [
  { he: 'a', en: 'A' },
  { he: 'b', en: '' },
  { he: 'c', en: 'C' },
]);
// empty on both sides is dropped, nothing else moves
assert.deepEqual(P(['a', '', 'c'], ['A', '', 'C']), [
  { he: 'a', en: 'A' },
  { he: 'c', en: 'C' },
]);
// no english at all, and english that is shorter than the hebrew
assert.deepEqual(P(['a', 'b'], undefined), [{ he: 'a', en: '' }, { he: 'b', en: '' }]);
assert.deepEqual(P(['a', 'b'], ['A']), [{ he: 'a', en: 'A' }, { he: 'b', en: '' }]);
// nested verses pair by their own slot
assert.deepEqual(P([['a1', 'a2'], [], ['c']], [['A1', 'A2'], ['B'], ['C']]), [
  { he: 'a1', en: 'A1' },
  { he: 'a2', en: 'A2' },
  { he: '', en: 'B' },
  { he: 'c', en: 'C' },
]);
// text that was already aligned comes out as before
const he = ['x', 'y', 'z'], en = ['X', 'Y', 'Z'];
assert.deepEqual(P(he, en).map((p) => [p.he, p.en]), he.map((h, i) => [h, en[i]]));
// a chapter of the yerushalmi is divided into halachos: where each starts among the lines the reader shows, with empty slots dropped the same way
const S = (h, e) => JSON.parse(JSON.stringify(lib.starts(h, e)));
assert.equal(S(['a', 'b'], ['A']), null);
const divided = S([['a1', '', 'a3'], [], ['c1', 'c2']], [['A1', '', ''], [], ['', 'C2']]);
assert.deepEqual(divided, [0, 2, 2, 4]);
assert.deepEqual(['1', '1:2', '3', '3:2', '3:9'].map((x) => lib.lineOf(divided, x)), [1, 2, 3, 4, 3]);
// no such halachah, an empty one, a chapter that is not divided, and text that is no halachah
assert.deepEqual(['4', '0', '2', '', 'x', '1:2:3'].map((x) => lib.lineOf(divided, x)), [0, 0, 0, 0, 0, 0]);
assert.equal(lib.lineOf(null, '1'), 0);
// every reading of the Yerushalmi Yomi calendar opens in its chapter at the words it names
const texts = new URL('../../texts/', import.meta.url);
if (fs.existsSync(new URL('calendar.json', texts))) {
  const byTitle = {};
  for (const f of fs.readdirSync(new URL('b/', texts)).filter((n) => n.startsWith('jerusalem-talmud-'))) {
    const rec = JSON.parse(fs.readFileSync(new URL('b/' + f, texts), 'utf8'));
    byTitle[rec.title] = rec;
  }
  let exact = 0,
    readings = 0;
  for (const ref of JSON.parse(fs.readFileSync(new URL('calendar.json', texts), 'utf8')).yerushalmi) {
    const m = /^(Jerusalem Talmud .+?) (\d+):(\d+)(?::(\d+))?/.exec(ref || '');
    if (!m) continue;
    readings++;
    const rec = byTitle[m[1]],
      ids = rec.outline.map((o) => o.id),
      item = rec.outline.find((o) => lib.chapterOf(rec.title, ids, o.id) === Number(m[2]));
    assert.ok(item, ref + ' has a chapter');
    const { he, starts } = await lib.section(rec, item),
      line = lib.lineOf(starts, m[3] + (m[4] ? ':' + m[4] : ''));
    assert.ok(line > 0, ref + ' has its halachah');
    if (he[line - 1] === rec.he[m[2] - 1][m[3] - 1][(m[4] || 1) - 1]) exact++;
  }
  assert.ok(readings > 1000 && exact >= readings - 2, exact + ' of ' + readings + ' readings open at their words');
  console.log(exact + ' of ' + readings + ' Yerushalmi Yomi readings open at their own line');
}
console.log('section pairing ok');
// lib.section hands every caller the same slots, so a line number means the same line in the reader, a cite and a reference check
const sec = async (he, en) => JSON.parse(JSON.stringify(await lib.section({ he: [he], en: [en] }, { id: '1', i: 0 })));
let s = await sec(['a', '', 'c'], ['A', 'B', 'C']);
assert.deepEqual(s.he, ['a', '', 'c']);
assert.deepEqual(s.en, ['A', 'B', 'C']);
s = await sec(['a', 'b'], ['', '']);
assert.deepEqual(s.en, [], 'a side with no text stays empty');
assert.deepEqual(s.he, ['a', 'b']);
s = await sec(['', ''], ['A', 'B']);
assert.deepEqual(s.he, []);
assert.deepEqual(s.en, ['A', 'B']);
s = await sec(['a', 'b', 'c'], ['A', 'B', 'C']);
assert.equal(s.he.length, 3, 'aligned text is unchanged');
// Array-shaped books use outline indexes rather than dict paths. Split arrays store
// the indexed section in a part object; the reader must load that part before pairing.
partFiles.set('beityosef.p1', {
  he: { '0': ['he one', 'he two'] },
  en: { '0': ['en one', 'en two'] },
});
const splitSection = JSON.parse(JSON.stringify(await lib.section({
  title: 'Beit Yosef', he: null, en: null, hasHe: true, hasEn: true,
  parts: { '0': 'beityosef.p1' },
}, { id: '1', i: 0 })));
assert.deepEqual(splitSection.he, ['he one', 'he two']);
assert.deepEqual(splitSection.en, ['en one', 'en two']);
console.log('section slots and split-array parts ok');
