// board logic: cleaning, limits, undo, thinning, run: node tests/unit/board-test.mjs
import { createRequire } from 'node:module';
const B = createRequire(import.meta.url)('../../src/js/board.js');
let fail = 0;
const ok = (n, c) => {
  console.log((c ? 'ok   ' : 'FAIL ') + n);
  if (!c) fail++;
};
const stroke = {
  type: 'stroke',
  points: [
    [1, 1],
    [50, 60],
  ],
  width: 6,
  color: '#ffd166',
};
let l = B.add([], stroke);
ok('a stroke is added', l.length === 1 && l[0].width === 6);
l = B.add(l, { type: 'label', text: 'Why?', x: 5, y: 9 });
ok('a label is added with default size', l.length === 2 && l[1].size === 36);
ok('an empty label is dropped', B.add(l, { type: 'label', text: '  ' }).length === 2);
ok('an unknown type is dropped', B.add(l, { type: 'image', src: 'x' }).length === 2);
ok('a stroke without points is dropped', B.add(l, { type: 'stroke', points: [] }).length === 2);
ok('undo removes the last', B.undo(l).length === 1 && B.undo([]).length === 0);
const odd = B.clean([{ type: 'stroke', points: [[-50, 99999]], width: 7, color: 'red' }])[0];
ok('points are clamped to the board', odd.points[0][0] === 0 && odd.points[0][1] === B.H);
ok('odd width and colour fall back', odd.width === 3 && odd.color === '#ffffff');
const big = { type: 'stroke', points: Array.from({ length: 5000 }, (_, i) => [i % 100, i % 50]) };
ok('long strokes are cut', B.clean([big])[0].points.length === B.MAX_POINTS);
let many = [];
for (let i = 0; i < B.MAX_ITEMS + 20; i++)
  many = B.add(many, { type: 'label', text: 'n' + i, x: 1, y: 1 });
ok(
  'the board keeps the newest items',
  many.length === B.MAX_ITEMS && many[many.length - 1].text === 'n' + (B.MAX_ITEMS + 19)
);
ok(
  'long labels are cut',
  B.clean([{ type: 'label', text: 'x'.repeat(500), x: 1, y: 1 }])[0].text.length === B.MAX_LABEL
);
ok(
  'thin drops near duplicates',
  B.thin([
    [1, 1],
    [1, 1],
    [2, 1],
    [9, 9],
  ]).length === 2
);
ok(
  'thin keeps a single dot',
  B.thin([
    [4, 4],
    [4, 4],
  ]).length === 1
);
const m = {};
const st = { getItem: (k) => m[k] ?? null, setItem: (k, v) => (m[k] = v) };
B.save(st, l);
ok('saves and loads back', B.load(st).length === 2);
m[B.KEY] = '{bad';
ok('bad json loads empty', B.load(st).length === 0);
m[B.KEY] = '{"a":1}';
ok('wrong shape loads empty', B.load(st).length === 0);
// pinned sources
const sm = B.cleanSources([
  { label: ' Berakhot 2a ', url: 'gemara.html?tractate=Berakhot&daf=2a' },
  { label: 'Same again', url: 'gemara.html?tractate=Berakhot&daf=2a' },
  { label: 'Elsewhere', url: 'https://example.test/x' },
  { label: 'Script', url: 'javascript:alert(1)' },
  { label: ' ', url: 'book.html?name=Tehillim' },
  null,
]);
ok(
  'only reader links with a label are kept, once each',
  sm.length === 1 && sm[0].label === 'Berakhot 2a'
);
ok(
  'at most twenty sources',
  B.cleanSources(
    Array.from({ length: 30 }, (_, i) => ({ label: 'x' + i, url: 'book.html?ref=' + i }))
  ).length === B.MAX_SOURCES
);
B.saveSources(st, sm);
ok('sources save and load back', B.loadSources(st).length === 1);
m[B.SKEY] = '{bad';
ok('bad sources json loads empty', B.loadSources(st).length === 0);

/* The Phase 1 editor writes the same legacy arrays, and refuses to replace
   a newer snapshot or a record belonging to another account. */
const local = {};
const store = { getItem: (k) => local[k] ?? null, setItem: (k, v) => { local[k] = v; } };
const one = B.snapshot(store, B.KEY);
const two = B.snapshot(store, B.KEY);
ok('an initial legacy array is saved', B.saveIfCurrent(store, B.KEY, one, l) === 'saved' && Array.isArray(JSON.parse(local[B.KEY])));
ok('a stale board edit is refused without replacing the newer array',
  B.saveIfCurrent(store, B.KEY, two, []) === 'changed' && JSON.stringify(B.load(store)) === JSON.stringify(l));
const v2 = '{"version":2,"boards":[{"name":"Secondary"}]}';
local[B.KEY] = v2;
const foreign = B.snapshot(store, B.KEY);
ok('an unrecognised board record remains byte-for-byte unchanged',
  B.saveIfCurrent(store, B.KEY, foreign, []) === 'unreadable' && local[B.KEY] === v2);
const pinA = B.snapshot(store, B.SKEY), pinB = B.snapshot(store, B.SKEY);
ok('first tab can pin a source', B.saveIfCurrent(store, B.SKEY, pinA, sm) === 'saved');
ok('stale source edit cannot remove the other tabs pin',
  B.saveIfCurrent(store, B.SKEY, pinB, []) === 'changed' && B.loadSources(store).length === 1);
local[B.OWNER] = 'alpha';
const owned = B.snapshot(store, B.SKEY);
local[B.OWNER] = 'beta';
ok('an account switch is refused even when content has not changed',
  B.saveIfCurrent(store, B.SKEY, owned, []) === 'owner' && B.loadSources(store).length === 1);
const quota = { getItem: store.getItem, setItem: () => { throw Error('quota'); } };
ok('a quota failure is reported and cannot alter the prior bytes',
  B.saveIfCurrent(quota, B.SKEY, B.snapshot(quota, B.SKEY), []) === 'storage' && B.loadSources(store).length === 1);
console.log(fail ? fail + ' failed' : 'all passed');
process.exit(fail ? 1 : 0);
