// flowchart workspace helpers: refs, titles, saved charts, outline, run: node tests/unit/flowchart-test.mjs
import { createRequire } from 'node:module';
const F = createRequire(import.meta.url)('../../src/js/flowchart.js');
let fail = 0;
const ok = (n, c) => {
  console.log((c ? 'ok   ' : 'FAIL ') + n);
  if (!c) fail++;
};
ok(
  'a daf ref is read',
  JSON.stringify(F.parseRef('daf:Berakhot:2a')) ===
    '{"kind":"daf","tractate":"Berakhot","daf":"2a"}'
);
ok('a generated reader key opens the same daf',
  F.openUrl('daf:Shabbat:shabbat-abcdef:10b') === F.openUrl('daf:Shabbat:10b'));
ok('a book ref is read', F.parseRef('book:Genesis|1').kind === 'book');
ok(
  'junk refs are refused',
  F.parseRef('daf:Berakhot:2c') === null &&
    F.parseRef('x') === null &&
    F.parseRef(5) === null &&
    F.parseRef('daf::2a') === null
);
ok(
  'titles',
  F.title('daf:Berakhot:2a') === 'Berakhot 2a' &&
    F.title('book:Genesis|1') === 'Genesis 1' &&
    F.title('zzz') === 'Chart'
);
ok(
  'a daf chart opens its daf, a book chart has no link',
  F.openUrl('daf:Shabbat:10b') === 'gemara.html?tractate=Shabbat&daf=10b' &&
    F.openUrl('book:Genesis|1') === ''
);
ok(
  'a ref comes from a resolved link only in that form',
  F.refFromUrl('gemara.html?tractate=Berakhot&daf=2a') === 'daf:Berakhot:2a' &&
    F.refFromUrl('https://evil.example/') === null &&
    F.refFromUrl('book.html?name=Genesis') === null
);
const m = {};
const st = { getItem: (k) => m[k] ?? null, setItem: (k, v) => (m[k] = v) };
m[F.KEY] = JSON.stringify({
  'daf:Berakhot:2a': [
    { id: 'a', label: 'First', parent: null },
    { id: 'b', label: 'Second', parent: 'a', segment: 3 },
  ],
  'daf:Berakhot:2b': [],
  'daf:Arakhin:3a': [{ id: 'c', label: 'Only', parent: null }],
  __proto__x: [{ id: 'd', label: 'odd' }],
  bad: 'text',
});
ok(
  'only readable charts with steps are listed, sorted by title',
  F.list(st)
    .map((c) => c.title + ':' + c.count)
    .join() === 'Arakhin 3a:1,Berakhot 2a:2'
);
ok('a role and a reader segment stay with the step in an outline',
  F.outline([{ id: 'role', role: 'Support', label: 'Reason', segment: 0 }])[0].segment === 0 &&
  F.outlineText([{ id: 'role', role: 'Support', label: 'Reason' }]) === '- [Support] Reason');
const nodes = JSON.parse(m[F.KEY])['daf:Berakhot:2a'];
ok(
  'outline nests a step under its parent',
  F.outline(nodes)
    .map((l) => l.depth + l.label)
    .join() === '0First,1Second' && F.outline(nodes)[1].linked === true
);
ok('outline text is indented', F.outlineText(nodes) === '- First\n  - Second');
ok(
  'a step whose parent is missing becomes a top step',
  F.outline([{ id: 'x', label: 'Lost', parent: 'gone' }])[0].depth === 0
);
ok(
  'a loop of parents does not lose steps or hang',
  F.outline([
    { id: 'p', label: 'P', parent: 'q' },
    { id: 'q', label: 'Q', parent: 'p' },
  ])
    .map((l) => l.label)
    .join() === 'P,Q'
);
ok(
  'removing a chart leaves the others',
  F.remove(st, 'daf:Arakhin:3a') && F.list(st).length === 1 && F.remove(st, 'daf:Nope:1a') === false
);
m[F.KEY] = '{bad';
ok('bad stored data lists nothing', F.list(st).length === 0);
console.log(fail ? fail + ' failed' : 'all passed');
process.exit(fail ? 1 : 0);
