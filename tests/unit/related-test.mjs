// res-01: typed links to related-source shards, uses scripts/fixtures/links-sample.csv (hand-written for this test, not a copy of any dataset)
import clientPaths from '../../scripts/lib/client-paths.cjs';
const { clientPath } = clientPaths;
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const R = createRequire(import.meta.url)(clientPath(root, 'related.js'));
let failed = 0,
  total = 0;
const ok = (n, c, d = '') => {
  total++;
  if (!c) failed++;
  console.log((c ? '  ✓ ' : '  ✗ ') + n + (!c && d ? ' → ' + d : ''));
};
const csv = fs.readFileSync(path.join(root, 'scripts/fixtures/links-sample.csv'), 'utf8');
const rows = R.parseCsv(csv);
{
  const candidate = { title: 'sample', edition: 'sample', verified: true, section: '1', segment: 2,
    url: 'book.html?name=sample&category=Library&ref=1&seg=2' };
  const check = (change, status = 'exact', ref = 'sample 1:2') =>
    R.editionTarget(ref, { status, candidates: [{ ...candidate, ...change }] });
  ok('a verified edition and the reader destination must agree', check({})?.url === candidate.url);
  ok('missing verification and different titles cannot support a graph link',
    !check({ verified: false }) && !check({ edition: 'other' }) && !check({}, 'ambiguous'));
  ok('a section, range and sibling are not a verified line',
    !check({}, 'exact', 'sample 1') && !check({}, 'exact', 'sample 1:2-3') &&
    !check({}, 'exact', 'sample 1:2:1') && !check({ segment: 3 }));
  ok('unexpected addresses cannot replace the stored destination',
    !check({ url: 'https://example.test' }) && !check({ url: candidate.url + '&seg=3' }));
}
console.log('csv');
ok(
  'quoted fields with commas stay in one cell',
  rows.some((r) => r[1] === 'A note, with a comma') && rows[1].length === 7,
  JSON.stringify(rows[1])
);
ok(
  'doubled quotes and line breaks inside quotes survive',
  JSON.stringify(R.parseCsv('a,b\n"x ""y"" z","l1\nl2"\r\n')) ===
    JSON.stringify([
      ['a', 'b'],
      ['x "y" z', 'l1\nl2'],
    ])
);
ok('CRLF, BOM and blank lines are tolerated', R.parseCsv('﻿a,b\r\n\r\n1,2\r\n').length === 2);
console.log('refs');
const p = R.parseRef('Genesis 1:3-5'),
  d = R.parseRef('Berakhot 2a:3'),
  b = R.parseRef('Genesis');
ok('a verse range', p.book === 'Genesis' && p.sec === '1' && p.seg === '3' && !p.sectionOnly);
ok('a daf with a line', d.book === 'Berakhot' && d.sec === '2a' && d.seg === '3');
ok(
  'a name alone is section-only with no address',
  b.sectionOnly && b.sec === '' && b.book === 'Genesis'
);
ok('a chapter is section-only', R.parseRef('Genesis 1').sectionOnly);
ok(
  'a commentary ref keeps the whole title as the book',
  R.parseRef('Rashi on Genesis 1:1:1').book === 'Rashi on Genesis'
);
console.log('edges');
const has = (bk) => bk !== 'Missing Book';
const { shards, stats } = R.buildEdges(rows, { has });
ok(
  'a row is listed at both ends',
  shards.Genesis['1'].some((e) => e.o === 'Rashi on Genesis 1:1:1' && e.d === 'out') &&
    shards['Rashi on Genesis']['1'].some((e) => e.o === 'Genesis 1:1' && e.d === 'in')
);
ok(
  'the same relation given twice in opposite order is stored once',
  (shards['Mishnah Berakhot']['1'] || []).filter((e) => e.t === 'Mishnah in Talmud').length === 1 &&
    stats.duplicates >= 2,
  JSON.stringify(stats)
);
ok(
  'unknown types are shown as "type not stated", never made up',
  shards.Genesis['1'].some((e) => e.o === 'Psalms 33:6' && e.t === 'Related (type not stated)') &&
    stats.unknownTypes['mystery-type'] === 1
);
ok(
  'a missing type is also "type not stated"',
  shards.Genesis['1'].some(
    (e) => e.o === 'A note, with a comma' && e.t === 'Related (type not stated)'
  )
);
ok(
  'books the library does not carry are not indexed as a source, but are kept as targets',
  !shards['Missing Book'] && shards.Genesis['2'].some((e) => e.o === 'Missing Book 3:1')
);
ok('a link to itself is dropped', stats.skipped === 1);
ok(
  'a file without the citation columns is refused loudly',
  (() => {
    try {
      R.buildEdges([['x', 'y']]);
      return false;
    } catch (e) {
      return /Citation 1/.test(e.message);
    }
  })()
);
console.log('lookup');
let g = R.forRef(shards.Genesis, 'Genesis 1:1');
ok(
  'verse 1 shows Quotation, Commentary, the covering range link and the chapter-wide link, in reading order',
  JSON.stringify(g.map((x) => x.type)) ===
    JSON.stringify(['Quotation', 'Commentary', 'Related', 'Related (type not stated)']),
  JSON.stringify(g.map((x) => x.type))
);
g = R.forRef(shards.Genesis, 'Genesis 1:3');
ok(
  'verse 3 gets the range 1-3 link and the comma note, not the verse-1 commentary',
  g.flatMap((x) => x.edges).some((e) => e.o === 'Berakhot 2a:3') &&
    !g.flatMap((x) => x.edges).some((e) => /Rashi/.test(e.o))
);
ok(
  'a section-only link (a whole chapter) shows on every verse of it',
  R.forRef(shards.Genesis, 'Genesis 1:2')
    .flatMap((x) => x.edges)
    .some((e) => e.o === 'Psalms 33:6')
);
ok(
  'no data for a place gives no groups, not an error',
  R.forRef(shards.Genesis, 'Genesis 40:1').length === 0 &&
    R.forRef(undefined, 'Genesis 1:1').length === 0
);
ok(
  'Mesoras HaShas is listed before generic types',
  R.forRef(shards.Berakhot, 'Berakhot 2a')[0].type === 'Mesoras HaShas',
  JSON.stringify(R.forRef(shards.Berakhot, 'Berakhot 2a').map((x) => x.type))
);
const nested = { 1: [{ r: 'Book 1:2:3-5', o: 'Other 1', t: 'Reference' }] };
ok('a nested link matches the enclosing verse and a comment in range',
  R.forRef(nested, 'Book 1:2').length === 1 && R.forRef(nested, 'Book 1:2:5').length === 1);
ok('a sibling comment or unrelated work cannot inherit that link',
  !R.forRef(nested, 'Book 1:2:6').length && !R.forRef(nested, 'Other 1:2:3').length);
ok('a cross-chapter endpoint does not become a verse in the first chapter',
  !R.forRef({ 1: [{ r: 'Book 1:2-2:5', o: 'Other 1', t: 'Reference' }] }, 'Book 1:3').length);
ok('a prototype key is never a link type', R.typeLabel('constructor') === 'Related (type not stated)');
console.log('builder and approval gate');
{
  const B = await import(path.join(root, 'scripts/build/build-related.mjs'));
  const had = process.env.IYUN_LINKS_APPROVED;
  delete process.env.IYUN_LINKS_APPROVED;
  ok(
    'the shipped links source is not approved until the owner records a name and reason',
    B.approval().ok === false
  );
  process.env.IYUN_LINKS_APPROVED = '1';
  ok(
    'a local trial can be switched on and is marked as a trial, not for release',
    B.approval().ok === true && B.approval().trial === true
  );
  if (had === undefined) delete process.env.IYUN_LINKS_APPROVED;
  else process.env.IYUN_LINKS_APPROVED = had;
  const out = B.build([path.join(root, 'scripts/fixtures/links-sample.csv')], {
    books: {
      Genesis: 'g',
      'Rashi on Genesis': 'r',
      'Mishnah Berakhot': 'mb',
      Berakhot: 'b',
      Shabbat: 's',
      Psalms: 'p',
      'Mishnah Chagigah': 'mc',
    },
  });
  ok(
    'the builder keeps only books the library carries as shard owners',
    !out.shards['Missing Book'] && !!out.shards.Genesis
  );
  const cap = B.build(
    [path.join(root, 'scripts/fixtures/links-sample.csv')],
    { books: { Genesis: 'g' } },
    { cap: 2 }
  );
  ok(
    'a per-place cap keeps one very linked verse from making a huge shard',
    Object.values(cap.shards.Genesis).every((l) => l.length <= 2)
  );
}
console.log(failed ? `\n${failed} of ${total} failed` : `\nall ${total} passed`);
process.exit(failed ? 1 : 0);
