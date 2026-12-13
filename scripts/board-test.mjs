// board logic: cleaning, limits, undo, thinning, run: node scripts/board-test.mjs
import { createRequire } from 'node:module';
const B = createRequire(import.meta.url)('../board.js');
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
console.log(fail ? fail + ' failed' : 'all passed');
process.exit(fail ? 1 : 0);
