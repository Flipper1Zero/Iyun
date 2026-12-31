// checks scripts/build/build-commentary-index.mjs with a small made-up library (no real data): which commentaries are listed, which are left out, what is kept
import { buildIndex } from '../../scripts/build/build-commentary-index.mjs';
let n = 0,
  bad = 0;
function ok(name, cond, detail = '') {
  n++;
  if (!cond) {
    bad++;
    console.log('FAIL', name, detail);
  }
}
const books = {
  'rashba-x': {
    heTitle: 'רשב״א על שבת',
    outline: [{ id: '2a' }, { id: '2b' }, { id: '5a' }, { id: 'Introduction' }, { id: '9z' }, null],
  },
  'rashi-x': { heTitle: 'רש״י על שבת', outline: [{ id: '2a' }] },
  'empty-x': { heTitle: 'ריק', outline: [] },
  'noutline-x': { heTitle: 'x' },
  'ritva-x': { heTitle: 'ריטב״א על ברכותְ', outline: [{ id: '3b' }] },
  'bartenura-x': { heTitle: 'x', outline: [{ id: '2a' }] },
  // a book arranged by chapter, its chapters were labelled 1a, 1b, 2a... (IY-T030)
  // the first two chapters are empty, or the first list is
  'rosh-late-x': { heTitle: 'רא״ש', outline: [{ id: '2a' }, { id: '2b' }] },
  'netanel-x': { heTitle: 'קרבן נתנאל', outline: [{ id: '1b' }, { id: '2a' }] },
  'rosh-x': { heTitle: 'רא״ש', outline: [{ id: '1a' }, { id: '1b' }, { id: '2a' }] },
};
const names = {
  dafs: { Shabbat: 's' },
  books: {
    'Rashba on Shabbat': 'rashba-x',
    'Rashi on Shabbat': 'rashi-x',
    'Tosafot on Shabbat': 'rashi-x',
    'Empty on Shabbat': 'empty-x',
    'Gone on Shabbat': 'missing-slug',
    'NoOutline on Shabbat': 'noutline-x',
    'Ritva on Berakhot': 'ritva-x',
    'Rosh on Shabbat': 'rosh-x',
    'Rosh on Shevuot': 'rosh-late-x',
    'Korban Netanel on Shabbat': 'netanel-x',
    'Bartenura on Mishnah Shabbat': 'bartenura-x',
  },
  commentaries: {
    Shabbat: [
      'Rashba on Shabbat',
      'Rashi on Shabbat',
      'Tosafot on Shabbat',
      'Empty on Shabbat',
      'Gone on Shabbat',
      'NoOutline on Shabbat',
      'Bartenura on Mishnah Shabbat',
      'Rosh on Shabbat',
      'Rosh on Shevuot',
      'Korban Netanel on Shabbat',
    ],
    Berakhot: ['Ritva on Berakhot'],
    Genesis: ['Rashi on Genesis'],
  },
};
const idx = buildIndex(names, (slug) => books[slug] || null);
ok(
  'Berakhot is listed even though it is not in names.dafs',
  Array.isArray(idx.Berakhot) && idx.Berakhot[0].t === 'Ritva on Berakhot'
);
ok('a book that is not a Bavli tractate is not listed', !('Genesis' in idx));
ok(
  'Rashi, Tosafot, commentaries on the Mishnah, empty ones, missing files and files with no outline are left out',
  idx.Shabbat.length === 1 && idx.Shabbat[0].t === 'Rashba on Shabbat',
  JSON.stringify(idx.Shabbat)
);
ok('a commentary arranged by chapter (ids start at 1a) is not offered as amud links', !idx.Shabbat.some((c) => /Rosh|Netanel/.test(c.t)), JSON.stringify(idx.Shabbat));
ok('only real amud ids are kept, in order', idx.Shabbat[0].a === '2a,2b,5a', idx.Shabbat[0].a);
ok(
  'the Hebrew title is kept without vowel marks',
  idx.Berakhot[0].h === 'ריטב״א על ברכות' && idx.Shabbat[0].h === 'רשב״א על שבת'
);
ok(
  'a tractate with no commentaries has no entry',
  !('Eruvin' in buildIndex({ dafs: { Eruvin: 'e' }, books: {}, commentaries: {} }, () => null))
);
if (bad) {
  console.log(bad + ' of ' + n + ' checks failed');
  process.exit(1);
}
console.log('All ' + n + ' checks passed');
