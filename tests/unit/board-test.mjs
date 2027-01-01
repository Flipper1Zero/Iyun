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
// more boards, the first stays where the one board always was
{
  const d = { [B.KEY]: JSON.stringify([{ type: 'label', text: 'old', x: 1, y: 1 }]) };
  const s = { getItem: (k) => (k in d ? d[k] : null), setItem: (k, v) => { d[k] = String(v); } };
  const before = d[B.KEY];
  ok('an old board is the first board, and reading it writes nothing', B.boards(s).length === 1 && B.loadOf(s, B.FIRST).items[0].text === 'old' && Object.keys(d).length === 1);
  const id = B.addBoard(s, '  Second   board ');
  B.saveOf(s, id, 'items', [{ type: 'label', text: 'two', x: 1, y: 1 }]);
  B.saveOf(s, id, 'sources', [{ label: 'x', url: 'book.html?name=Tehillim' }, { label: 'bad', url: 'https://example.test/' }]);
  ok('a new board has its own drawing and sources', B.boards(s)[1].name === 'Second board' && d[B.KEY] === before && B.loadOf(s, id).items[0].text === 'two' && B.loadOf(s, id).sources.length === 1);
  ok('both can be renamed, not to nothing', B.renameBoard(s, B.FIRST, 'Gemara') && B.renameBoard(s, id, 'Mishnah') && !B.renameBoard(s, id, ' ') && B.boards(s).map((b) => b.name).join() === 'Gemara,Mishnah');
  ok('deleting the first moves no other board', B.removeBoard(s, B.FIRST) === id && B.boards(s).map((b) => b.id).join() === id && B.loadOf(s, B.FIRST) === null && B.load(s).length === 0 && B.loadOf(s, id).items[0].text === 'two');
  ok('the only board stays', B.removeBoard(s, id) === '' && B.loadOf(s, id).items.length === 1);
  B.save(s, [{ type: 'label', text: 'from an older page', x: 1, y: 1 }]);
  ok('a drawing an older page puts on the deleted first board is shown', B.boards(s).length === 2 && B.loadOf(s, B.FIRST).items.length === 1);
  B.removeBoard(s, id);
  ok('a deleted board is not written again', B.saveOf(s, id, 'items', []) === false && B.loadOf(s, id) === null);
  for (let i = 0; i < 30; i++) B.addBoard(s, 'n' + i);
  ok('twenty boards at most', B.boards(s).length === B.MAX_BOARDS && B.addBoard(s, 'x') === '');
  B.removeBoard(s, B.FIRST);
  ok('after the first is deleted there is room for one again', B.boards(s).length === B.MAX_BOARDS - 1 && B.addBoard(s, 'Again') === B.FIRST && B.boards(s).length === B.MAX_BOARDS && B.boards(s)[0].name === 'Again' && B.loadOf(s, B.FIRST).items.length === 0);
  d[B.BKEY] = '{bad';
  ok('a damaged list leaves the first board', B.boards(s).length === 1);
}
console.log(fail ? fail + ' failed' : 'all passed');
process.exit(fail ? 1 : 0);
