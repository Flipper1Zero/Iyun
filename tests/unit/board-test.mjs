// board logic: cleaning, limits, undo, thinning, run: node tests/unit/board-test.mjs
import { createRequire } from 'node:module';
const B = createRequire(import.meta.url)('../../src/js/board.js');
const SKEY = B.SKEY;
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
const badSrc = {};
badSrc[SKEY] = '{bad';
ok('bad legacy sources json loads empty', B.loadSources({ getItem: (k) => badSrc[k] ?? null, setItem() {} }).length === 0);

// legacy single-board data and pinned sources migrate into a v2 store without loss
const leg = {};
const legStore = {
  getItem: (k) => leg[k] ?? null,
  setItem: (k, v) => (leg[k] = String(v)),
  removeItem: (k) => delete leg[k],
};
leg[B.KEY] = JSON.stringify([stroke, { type: 'label', text: 'Old label', x: 10, y: 20 }]);
leg[SKEY] = JSON.stringify([{ label: 'Berakhot 2a', url: 'gemara.html?tractate=Berakhot&daf=2a' }]);
const migrated = B.migrate(legStore);
const vm = JSON.parse(leg[B.KEY]);
ok(
  'legacy board array migrates to a named v2 board',
  vm.v === 2 && vm.activeId === B.DEFAULT_ID && vm.boards.length === 1 &&
    vm.boards[0].name === B.DEFAULT_NAME && vm.boards[0].items.length === 2
);
ok(
  'legacy pinned sources move to the first board and the old key is removed',
  vm.boards[0].sources.length === 1 && vm.boards[0].sources[0].label === 'Berakhot 2a' &&
    leg[SKEY] === undefined && migrated.activeId === B.DEFAULT_ID
);
ok('loading the same migrated store twice changes nothing', JSON.stringify(B.migrate(legStore)) === JSON.stringify(vm));
// multiple saved boards: create, fill separately, switch, rename, persist and delete
let state = B.loadStore(legStore);
const added = B.addBoard(state, 'Chazarah board', 'b-second', 123);
state = added.state;
ok(
  'a new board is added and opened empty',
  added.board && added.board.id === 'b-second' && state.boards.length === 2 &&
    state.activeId === 'b-second' && B.activeBoard(state).items.length === 0 &&
    added.board.name === 'Chazarah board'
);
state = B.setItems(state, 'b-second', [stroke, { type: 'label', text: 'Second', x: 3, y: 4 }]);
state = B.setSources(state, 'b-second', [{ label: 'Shabbat 3a', url: 'gemara.html?tractate=Shabbat&daf=3a' }]);
state = B.setActive(state, B.DEFAULT_ID);
ok(
  'each board keeps its own drawing and sources',
  B.activeBoard(state).items.length === 2 &&
    B.activeBoard(state).sources.length === 1 &&
    state.boards.find((b) => b.id === 'b-second').items.length === 2 &&
    state.boards.find((b) => b.id === 'b-second').sources[0].label === 'Shabbat 3a' &&
    state.boards.find((b) => b.id === B.DEFAULT_ID).items.length === 2 &&
    state.boards.find((b) => b.id === B.DEFAULT_ID).sources[0].label === 'Berakhot 2a'
);
const savedState = B.saveStore(legStore, state);
ok(
  'all boards survive a save and load round trip',
  B.loadStore(legStore).boards.length === 2 &&
    B.loadStore(legStore).activeId === B.DEFAULT_ID &&
    B.loadStore(legStore).boards.find((b) => b.id === 'b-second').name === 'Chazarah board' &&
    JSON.stringify(savedState) === leg[B.KEY]
);
state = B.renameBoard(state, 'b-second', '  Big   ideas ');
ok('rename trims and keeps the active board', state.boards.find((b) => b.id === 'b-second').name === 'Big ideas' && state.activeId === B.DEFAULT_ID);
ok('blank rename keeps the old name', B.renameBoard(state, 'b-second', '   ').boards.find((b) => b.id === 'b-second').name === 'Big ideas');
state = B.setActive(state, 'b-second');
const deleted = B.deleteBoard(state, 'b-second');
ok(
  'deleting the active board opens its neighbour',
  deleted.boards.length === 1 && deleted.activeId === B.DEFAULT_ID && B.activeBoard(deleted).items.length === 2
);
ok('the last board cannot be deleted', B.deleteBoard(deleted, B.DEFAULT_ID).boards.length === 1);
let full = deleted;
for (let i = 0; i < B.MAX_BOARDS + 3; i++) full = B.addBoard(full, 'Board ' + i, 'x' + i).state;
ok('the board count is capped', full.boards.length === B.MAX_BOARDS);
ok('a full store refuses a new board', B.addBoard(full, 'One more', 'x-extra').board === null && B.addBoard(full, 'One more', 'x-extra').state.boards.length === B.MAX_BOARDS);
ok(
  'bad board store loads a clean default board',
  B.loadStore({ getItem: () => '{"v":2,"boards":[]}' }).boards.length === 1 &&
    B.loadStore({ getItem: () => '{"v":2,"boards":[]}' }).activeId === B.DEFAULT_ID
);
const dup = {
  v: 2,
  activeId: 'missing',
  boards: [
    { id: 'a', name: 'A', items: [{ type: 'label', text: 'one' }] },
    { id: 'a', name: 'A again', items: [{ type: 'label', text: 'two' }] },
    { id: 'b', name: '', items: [] },
  ],
};
const cleaned = B.loadStore({ getItem: () => JSON.stringify(dup) });
ok(
  'store cleaning drops duplicate ids, fixes the active id and names a blank board',
  cleaned.boards.length === 2 && cleaned.activeId === 'a' && cleaned.boards[1].name === 'Board 2'
);
console.log(fail ? fail + ' failed' : 'all passed');
process.exit(fail ? 1 : 0);
