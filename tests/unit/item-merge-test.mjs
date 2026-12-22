// item-level merge (src/js/item-merge.js) on its own: every shape, order, lost answers, text joins, and a random two-device run that checks nothing disappears unless a device removed it, run: node tests/unit/item-merge-test.mjs
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const M = createRequire(import.meta.url)(path.join(root, 'src/js/item-merge.js'));
let failed = 0,
  total = 0;
const ok = (n, c, d = '') => {
  total++;
  if (!c) failed++;
  console.log((c ? '  ✓ ' : '  ✗ ') + n + (!c && d ? ' → ' + d : ''));
};
const j = (v) => JSON.stringify(v);
const HL = 'iyun.daf.highlights.v1',
  COL = 'iyun.daf.collections.v1',
  SH = 'iyun.sheet.draft',
  NET = 'iyun.daf.networks.v1',
  TITLE = 'iyun.sheet.title',
  BM = 'iyun.book.Genesis.1.marks';
// a device save the way cloud.js and the servers do it
const save = (key, server, local, base) => M.mergeSave(key, server, local, JSON.parse(j(M.delta(key, local, base && M.slim(key, base)))));

console.log('shapes');
for (const [k, v] of [
  [HL, { '2a': { g1: 'yellow', g2: 'blue' }, 'shabbat-59b49f:2a': { m0: 'pink' } }],
  ['iyun.daf.marks.v4', { '2a': { g1: null, __seedVersion: 3 } }],
  [BM, { '0:1': 'proof' }],
  [COL, [{ name: 'a', daf: '2a', segment: 1 }, { name: 'a', daf: '2a', segment: 1 }]],
  [NET, { empty: [], two: [1, 2] }],
  [TITLE, 'My sheet'],
  ['iyun.write.doc', { title: 't', blocks: [] }],
]) ok(k + ' splits and goes back unchanged', j(M.build(k, M.items(k, v))) === j(v), j(M.build(k, M.items(k, v))));
ok('other keys and wrong shapes are left alone', M.shapeOf('iyun.daf.notes') === null && M.shapeOf('iyun.book.Genesis.1.notes') === null && M.shapeOf('iyun.daf.bm') === null && !M.valid(HL, [1]) && !M.valid(HL, { '2a': 'x' }) && !M.valid(SH, 'damaged'));
ok('a value with no change sends nothing', M.delta(HL, { '2a': { b: 1, a: 2 } }, M.slim(HL, { '2a': { a: 2, b: 1 } })) === null);

console.log('two devices');
{
  const base = { '2a': { g1: 'yellow', g2: 'blue' } };
  let r = save(HL, { '2a': { g1: 'yellow', g2: 'blue', g9: 'pink' } }, { '2a': { g2: 'blue', g3: 'green' } }, base);
  ok('an addition there, an addition and a removal here all apply', j(r.value) === j({ '2a': { g2: 'blue', g9: 'pink', g3: 'green' } }) && !r.clashes.length, j(r));
  r = save(HL, { '2a': { g1: 'pink', g2: 'blue' } }, { '2a': { g1: 'green', g2: 'blue' } }, base);
  ok('one word coloured two ways: the saved colour stays and the other is reported', r.value['2a'].g1 === 'pink' && j(r.clashes) === j([{ id: '2a\ng1', kept: 'pink', other: 'green' }]), j(r));
  r = save(HL, { '2a': { g2: 'blue' } }, { '2a': { g1: 'green', g2: 'blue' } }, base);
  ok('changed here, removed there: the change stays and the removal is reported', r.value['2a'].g1 === 'green' && r.clashes.length === 1 && !('other' in r.clashes[0]), j(r));
  r = save(HL, { '2a': { a: 1 } }, { '2a': { b: 2 } }, null);
  ok('no record of an earlier sync: both copies are joined', j(r.value) === j({ '2a': { a: 1, b: 2 } }));
  ok('an old page (no delta) is not merged', M.mergeSave(HL, base, {}, undefined) === null);
}
{
  const p = (r) => ({ type: 'passage', ref: r, he: r, en: '' }),
    n = (t) => ({ type: 'note', text: t }),
    show = (v) => v.map((b) => b.ref || b.text).join();
  const base = [p('A'), n('old'), p('B')];
  ok('blocks added at the end on both devices are both kept in order', show(save(SH, [...base, p('X')], [...base, p('Y')], base).value) === 'A,old,B,X,Y');
  ok('one text block edited on both devices: both texts stay in the draft', show(save(SH, [p('A'), n('there'), p('B')], [p('A'), n('here'), p('B')], base).value) === 'A,there,here,B', show(save(SH, [p('A'), n('there'), p('B')], [p('A'), n('here'), p('B')], base).value));
  ok('an edit and a removal of another block both apply', show(save(SH, [p('A'), n('old')], [p('A'), n('here'), p('B')], base).value) === 'A,here');
  ok('an edited block keeps its place when the other device added one after it', show(save(SH, [n('old'), p('X')], [n('here')], [n('old')]).value) === 'here,X');
  ok('a new order made here is kept, with the block added there', show(save(SH, [...base, p('X')], [p('B'), p('A'), n('old')], base).value) === 'B,X,A,old', show(save(SH, [...base, p('X')], [p('B'), p('A'), n('old')], base).value));
  ok('a new order made there is kept, with the block added here', show(save(SH, [p('B'), p('A'), n('old')], [...base, p('Y')], base).value) === 'B,Y,A,old', show(save(SH, [p('B'), p('A'), n('old')], [...base, p('Y')], base).value));
  ok('an empty group is kept', j(save(NET, { a: [1], b: [] }, { a: [1, 2] }, { a: [1] }).value) === j({ a: [1, 2], b: [] }));
}
{
  const r = save(TITLE, 'There', 'Here', 'Old');
  ok('a title changed twice keeps one and reports the other', r.value === 'There' && r.clashes[0].other === 'Here');
}

console.log('a save whose answer was lost');
{
  const base = { '2a': { g1: 'yellow' } },
    sent = { '2a': { g2: 'blue' } }; // g1 removed, g2 added
  const entry = { b: M.slim(HL, base), s: M.slim(HL, sent) };
  const local = { '2a': { g2: 'pink' } }; // recoloured after the save went out
  let b = M.settle(entry, M.slim(HL, sent));
  ok('it was stored: the later change is a plain change, no clash', !M.merge(HL, sent, local, b).clashes.length && M.merge(HL, sent, local, b).value['2a'].g2 === 'pink');
  b = M.settle(entry, M.slim(HL, base));
  ok('it was not stored: the removal still counts', j(M.merge(HL, base, local, b).value) === j({ '2a': { g2: 'pink' } }));
}

console.log('text typed in two tabs at once');
ok('changes in different places are joined', M.mergeText('one two three', 'ONE two three', 'one two THREE') === 'ONE two THREE' && M.mergeText('one two three', 'one two THREE', 'ONE two three') === 'ONE two THREE');
ok('changes in the same place are both kept', ((t) => t.includes('abcX') && t.includes('abcY'))(M.mergeText('abc', 'abcX', 'abcY')));
ok('one side unchanged takes the other', M.mergeText('a', 'a', 'ab') === 'ab' && M.mergeText('a', 'ab', 'a') === 'ab');

console.log('random work on three devices');
{
  let seed = 7;
  const rnd = (n) => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n;
  let bad = '';
  for (let run = 0; run < 400 && !bad; run++) {
    const key = [HL, COL][run % 2],
      list = key === COL;
    let server = null,
      id = 0;
    const dev = [0, 1, 2].map(() => ({ local: list ? [] : { d: {} }, base: null, removed: new Set() })),
      made = new Set(),
      removed = new Set();
    const has = (v, x) => (list ? v.includes(x) : !!v.d && x in v.d);
    const sync = (d) => {
      const dl = M.delta(key, d.local, d.base);
      if (dl) {
        const r = M.mergeSave(key, server, d.local, JSON.parse(j(dl)));
        server = JSON.parse(j(r.value));
      }
      const m = M.merge(key, server, d.local, dl ? M.slim(key, d.local) : d.base);
      d.local = JSON.parse(j(m.value));
      d.base = M.slim(key, server);
    };
    for (let i = 0; i < 40; i++) {
      const d = dev[rnd(3)];
      if (rnd(3) === 0) sync(d);
      else if (rnd(4) === 0) {
        const all = list ? d.local : Object.keys(d.local.d || {});
        if (!all.length) continue;
        const x = all[rnd(all.length)];
        removed.add(x);
        if (list) d.local = d.local.filter((y) => y !== x);
        else delete d.local.d[x];
      } else {
        const x = 'i' + id++;
        made.add(x);
        if (list) d.local.push(x);
        else (d.local.d = d.local.d || {})[x] = 'c';
      }
    }
    for (let i = 0; i < 2; i++) dev.forEach(sync);
    const canon = dev.map((d) => M.canon(d.local));
    if (new Set(canon).size !== 1) bad = 'devices differ in run ' + run;
    for (const x of made) if (has(server, x) === removed.has(x)) bad = 'run ' + run + ': ' + x + (removed.has(x) ? ' came back' : ' was lost');
  }
  ok('nothing is lost, nothing removed comes back, all devices agree (400 runs)', !bad, bad);
}
{
  // the largest list a save can hold used to take over 15 seconds to join
  const t = Date.now(),
    r = M.mergeSave('iyun.daf.collections.v1', Array(74000).fill(1), Array(74000).fill(2), { all: 1 });
  ok('two very long lists join quickly', r.value.length === 148000 && Date.now() - t < 5000, Date.now() - t + 'ms');
}
console.log(failed ? `\n${failed} of ${total} failed` : `\nall ${total} passed`);
process.exit(failed ? 1 : 0);
