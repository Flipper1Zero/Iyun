// the source numbers the chapters of the Rosh and the Yerushalmi 1a, 1b, 2a..., which read as amudim (V4-097), run: node tests/unit/chapter-sections-test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const win = {};
vm.runInNewContext(fs.readFileSync(new URL('../../src/js/library.js', import.meta.url), 'utf8'), { window: win, fetch: () => Promise.reject(Error('no network')) });
const { chapterOf } = win.IYUN_LIB;
const upTo = (n, from = 1) => Array.from({ length: n }, (_, i) => Math.ceil((i + from) / 2) + ((i + from) % 2 ? 'a' : 'b'));
const at = (title, ids, id) => chapterOf(title, ids, id);
assert.equal(at('Rosh on Shabbat', upTo(24), '1a'), 1);
assert.equal(at('Rosh on Shabbat', upTo(24), '2a'), 3);
assert.equal(at('Rosh on Shabbat', upTo(24), '12b'), 24);
assert.equal(at('Jerusalem Talmud Berakhot', upTo(9), '5a'), 9);
assert.equal(at('Haggahot RaDO on Jerusalem Talmud Peah', upTo(8), '4b'), 8);
assert.equal(at('Tractate Soferim', upTo(21), '11a'), 21);
// chapters the source has nothing on leave gaps, the numbers stay right
assert.equal(at('Rosh on Pesachim', ['1a', '1b', '2a', '2b', '5b'], '5b'), 10);
// real pages stay pages: the daf, the pages of the Rif, and a commentary with more of them than the tractate has chapters
assert.equal(at('Shabbat', upTo(20, 3), '2a'), 0);
assert.equal(at('Rashba on Shabbat', upTo(20, 3), '3b'), 0);
assert.equal(at('Rif Berakhot', upTo(89), '2a'), 0);
assert.equal(at('Rif Makkot', upTo(8), '2a'), 0);
assert.equal(at('Rabbeinu Yonah on Berakhot', upTo(89), '2a'), 0);
assert.equal(at('Rosh on Taanit', upTo(41), '2a'), 0);
assert.equal(at('Korban Netanel on Eruvin', upTo(146), '2a'), 0);
// books numbered another way are untouched
assert.equal(at('Genesis', ['1', '2'], '2'), 0);
// the numbered cells may be short, but their identities and order survive a change in part
const shelf = { IYUN_LIB: {
  load: async () => ({}),
  unavailable: () => '',
  resolve: async (category, name) => ({ title: category + ' ' + name }),
  book: async () => ({ outline: [{ id: '1a' }, { id: '1b' }] }),
} };
vm.runInNewContext(fs.readFileSync(new URL('../../src/js/reader-library.js', import.meta.url), 'utf8'), {
  window: shelf, fetch: () => { throw Error('unexpected lookup in the Bavli index'); },
});
const nav = shelf.IYUN_NAV;
const ids = ['Preface', 'Part I; A, 1', 'Part I; A, 2', 'Part II; B, 1', 'Appendix', 'Part I; A, 3'];
const parts = nav.partsOf({ name: 'Sections', refs: ids });
assert.equal(parts.length, 5);
assert.equal(parts[1].name, 'Part I · A');
assert.equal(parts[2].name, 'Part II · B');
assert.deepEqual(Array.from(parts.flatMap(part => part.refs)), ids);
for (const id of ids) assert.equal(new URL(nav.href('Example', 'Musar', id), 'https://example.test/').searchParams.get('ref'), id);
assert.equal(nav.partsOf({refs: ['Text, 1']})[0].prefix, '');
const yer = await nav.detail('Shabbat', 'Talmud Yerushalmi', 'Moed');
assert.equal(yer.groups[0].refs.join(), '1a,1b');
assert.equal(yer.edition, 'TALMUD YERUSHALMI');
// a short gloss book has no more pages than the tractate has chapters, and they are still pages
assert.equal(at('Hagahot MeAlfas Yashan on Yoma', ['1a', '2a'], '2a'), 0);
assert.equal(at('Hagahot HaBach on Rif Yoma', ['1a', '2a'], '2a'), 0);
console.log('chapter-sections: ok');
