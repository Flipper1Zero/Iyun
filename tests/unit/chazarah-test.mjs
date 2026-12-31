// lrn-01: the chazarah review engine with the real vendored ts-fsrs, a fake storage and a controllable clock, run: TZ=America/New_York node tests/unit/chazarah-test.mjs (it sets TZ itself)
process.env.TZ = 'America/New_York';
import clientPaths from '../../scripts/lib/client-paths.cjs';
const { clientPath } = clientPaths;
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(import.meta.url);
const C = require(clientPath(root, 'chazarah.js'));
const ctx = vm.createContext({});
ctx.globalThis = ctx;
vm.runInContext(fs.readFileSync(path.join(root, 'vendor/ts-fsrs.umd.js'), 'utf8'), ctx);
const FSRS = ctx.FSRS;
let failed = 0,
  total = 0;
const ok = (n, c, d = '') => {
  total++;
  if (!c) failed++;
  console.log((c ? '  ✓ ' : '  ✗ ') + n + (!c && d ? ' → ' + d : ''));
};
{
  const url = 'book.html?name=Example+work&category=Library&ref=1&seg=2';
  const source = { ref: 'Example work.1', readerName: 'Example work', segment: '1', url };
  ok('a displayed line opens at the one-based reader location', C.bookLink(source) === url);
  ok('a section card never guesses a line', !C.bookLink({ ref: source.ref, segment: '' }));
  ok('a stale or inconsistent reader address is not linked',
    !C.bookLink({ ...source, segment: '2' }) && !C.bookLink({ ...source, ref: 'Example work.2' }) &&
    !C.bookLink({ ...source, readerName: 'Other' }));
  ok('unexpected parameters, fragments and outside links are never opened',
    [url + '&extra=1', url + '#abc', 'https://example.test/' + url, url + '&seg=1',
      'javascript:void(0)'].every((bad) => !C.bookLink({ ...source, url: bad })));
}
const store = (init = {}) => {
  const m = { ...init };
  return {
    m,
    getItem: (k) => (k in m ? m[k] : null),
    setItem: (k, v) => {
      m[k] = String(v);
    },
    removeItem: (k) => {
      delete m[k];
    },
  };
};
let T = new Date(2026, 11, 13, 10, 0, 0);
const mk = (storage, extra = {}) => C.create({ storage, now: () => T, FSRS, ...extra });

console.log('empty and broken stores');
{
  const s = store(),
    z = mk(s);
  ok(
    'empty store: nothing due, nothing new, no next date',
    JSON.stringify([z.stats().due, z.stats().new, z.stats().next, z.queue().length]) ===
      '[0,0,null,0]'
  );
  ok('uses ts-fsrs when it is loaded', z.scheduler === 'fsrs');
  ok(
    'without the library the box scheduler takes over',
    C.create({ storage: store(), now: () => T }).scheduler === 'box'
  );
  const bad = mk(store({ 'iyun.chazarah.v1': '{not json' }));
  ok('a corrupt store reads as empty instead of crashing', bad.stats().total === 0);
  ok(
    'a store of the wrong shape reads as empty',
    mk(store({ 'iyun.chazarah.v1': '[1,2]' })).stats().total === 0
  );
}
console.log('adding cards');
{
  const s = store(),
    z = mk(s);
  const a = z.addManual('Who said it?', 'Rav');
  ok('a manual card is saved as new', a.added && z.stats().new === 1 && z.stats().due === 0);
  ok(
    'the same card twice changes nothing',
    !z.addManual('Who said it?', 'Rav').added && z.stats().total === 1
  );
  let err = null;
  try {
    z.addManual('  ', 'x');
  } catch (e) {
    err = e;
  }
  ok('an empty question is refused', !!err);
  const w = { id: 'w1', head: 'אמר', form: 'אמרי', def: 'to say' };
  const r1 = z.addWord({ ...w, source: 'Berakhot 2a', segment: '3' });
  const r2 = z.addWord({ ...w, source: 'Shabbat 10b', segment: '1' });
  ok(
    'the same word from two different sources is two cards',
    r1[0].added && r2[0].added && z.stats().total === 3
  );
  ok(
    'saving the same word from the same source again adds nothing',
    !z.addWord({ ...w, source: 'Berakhot 2a', segment: '3' })[0].added
  );
  ok(
    'a reverse card is made only when asked',
    z.addWord({ ...w, id: 'w2', head: 'בעי', form: 'בעי', def: 'to ask' }, { reverse: true })
      .length === 2
  );
  err = null;
  try {
    z.addWord({ head: 'x', form: 'x' });
  } catch (e) {
    err = e;
  }
  ok('a word with no meaning is refused, not guessed', !!err);
  ok(
    'remove deletes the card',
    z.remove(a.card.id) && !z.remove(a.card.id) && z.stats().total === 4
  );
}
console.log('review with FSRS');
{
  const z = mk(store());
  const c = z.addManual('Q', 'A').card;
  ok('a new card is in the queue', z.queue().length === 1 && z.queue()[0].id === c.id);
  const r = z.review(c.id, 3);
  ok('first Good moves it out of New into learning', r.sched.state === 1 && r.sched.reps === 1);
  ok(
    'a card just answered Good is not due again until its minute comes',
    z.queue().length === 0 && z.stats().due === 0 && new Date(r.sched.due) > T && z.stats().next === r.sched.due
  );
  T = new Date(T.getTime() + 11 * 60e3);
  ok('and it is back in the queue when it does', z.queue().length === 1 && z.stats().due === 1);
  const r2 = z.review(c.id, 3);
  ok(
    'the second Good makes it a review card due in days',
    r2.sched.state === 2 && r2.sched.scheduled_days >= 1,
    JSON.stringify(r2.sched)
  );
  ok("it leaves today's queue", z.queue().length === 0 && z.stats().due === 0);
  const before = JSON.stringify(z.load().cards[c.id].sched);
  T = new Date(new Date(r2.sched.due).getTime());
  const r3 = z.review(c.id, 1);
  ok(
    'Again counts a lapse and returns the card soon',
    r3.sched.lapses === 1 && new Date(r3.sched.due) - T < 864e5,
    JSON.stringify(r3.sched)
  );
  ok(
    'undo restores the exact previous schedule',
    z.undo() === c.id &&
      JSON.stringify(z.load().cards[c.id].sched) === JSON.stringify(r2.sched) &&
      before === JSON.stringify(r2.sched)
  );
  ok('undo with nothing to undo is harmless', (z.undo(), z.undo(), z.undo(), z.undo() === null));
  let err = null;
  try {
    z.review(c.id, 7);
  } catch (e) {
    err = e;
  }
  ok('a rating outside 1 to 4 is refused', !!err);
  err = null;
  try {
    z.review('nope', 3);
  } catch (e) {
    err = e;
  }
  ok('a missing card is refused', !!err);
}
console.log('box fallback');
{
  T = new Date(2026, 11, 13, 10, 0, 0);
  const z = C.create({ storage: store(), now: () => T });
  const c = z.addManual('Q', 'A').card;
  const g = z.review(c.id, 3);
  ok(
    'Good: back after 1 day at local midnight',
    new Date(g.sched.due).getTime() === new Date(2026, 11, 14).getTime() && g.sched.box === 1
  );
  const a = z.review(c.id, 1);
  ok(
    'Again: back today, box reset',
    a.sched.box === 0 && new Date(a.sched.due).getTime() === T.getTime() && z.queue().length === 1
  );
}
console.log('migration from the old stores');
{
  T = new Date(2026, 11, 13, 10, 0, 0);
  const quiz = {
    'Berakhot-2a': [
      { segment: 1, question: 'Q known', answer: 'A', box: 2, due: '2026-12-20' },
      { segment: 2, question: 'Q missed', answer: 'A', box: 0, due: '2026-12-13' },
      { segment: 3, question: 'Q never reviewed', answer: 'A' },
      { segment: 4, question: '', answer: 'no question' },
    ],
    'Shabbat-10b': [{ segment: 0, question: 'Same text', answer: 'A', box: 5, due: '2027-01-01' }],
  };
  const s = store({
    'iyun.daf.quiz.v1': JSON.stringify(quiz),
    'iyun.words.v1': JSON.stringify([{ id: 'a', head: 'x', form: 'x', def: 'y' }]),
  });
  const z = mk(s),
    before = s.m['iyun.daf.quiz.v1'];
  const rep = z.migrate();
  ok(
    'three valid cards copied, one invalid skipped, words counted not converted',
    rep.quiz === 4 && rep.skipped === 1 && rep.wordsAvailable === 1,
    JSON.stringify(rep)
  );
  const cards = Object.values(z.load().cards);
  const known = cards.find((c) => c.front === 'Q known');
  ok(
    'a known card keeps its due date (local midnight of 20 Dec) and box',
    new Date(known.sched.due).getTime() === new Date(2026, 11, 20).getTime() &&
      known.sched.state === 2 &&
      known.sched.box === 2
  );
  ok(
    'a missed card is due on its day',
    new Date(cards.find((c) => c.front === 'Q missed').sched.due).getTime() ===
      new Date(2026, 11, 13).getTime()
  );
  ok(
    'a never reviewed card is new',
    cards.find((c) => c.front === 'Q never reviewed').sched.state === 0
  );
  ok(
    'box 5 maps to the 16-day gap',
    cards.find((c) => c.front === 'Same text').sched.stability === 16
  );
  ok(
    'today: the missed card is due, the known one is not, the new card is offered',
    z.stats().due === 1 && z.queue().length === 2
  );
  ok('the old store is untouched', s.m['iyun.daf.quiz.v1'] === before);
  const again = z.migrate();
  ok('migrating twice adds nothing', again.quiz === 0 && Object.keys(z.load().cards).length === 4);
  // a known card reviewed under fsrs afterwards still works from the migrated state
  T = new Date(2026, 11, 20, 9, 0, 0);
  const r = z.review(known.id, 3);
  ok(
    'a migrated card can be reviewed with FSRS and moves later',
    r.sched.state === 2 && new Date(r.sched.due) > T && r.sched.reps === 3,
    JSON.stringify(r.sched)
  );
}
console.log('queue, daily new limit, session length');
{
  T = new Date(2026, 11, 13, 10, 0, 0);
  const z = mk(store(), { newPerDay: 3 });
  for (let i = 0; i < 8; i++) z.addManual('Q' + i, 'A' + i);
  ok('only the daily allowance of new cards is offered', z.queue().length === 3);
  ok('a session length cuts the queue', z.queue({ limit: 2 }).length === 2);
  z.review(z.queue()[0].id, 3);
  ok(
    "reviewing a new card uses up one of today's new slots",
    z.queue().filter((c) => c.sched.state === 0).length === 2
  );
  ok(
    'stats count what was reviewed today',
    z.stats().reviewedToday === 1 && z.stats().reviews7d === 1 && z.stats().recall7d === 1
  );
}
console.log('large deck');
{
  const cards = {};
  for (let i = 0; i < 5000; i++)
    cards['c' + i] = {
      id: 'c' + i,
      kind: 'manual',
      front: 'Q' + i,
      back: 'A',
      source: {},
      created: '2026-01-01T00:00:00.000Z',
      sched: {
        due: new Date(2026, 11, 10 + (i % 10)).toISOString(),
        state: 2,
        reps: 3,
        lapses: 0,
        stability: 5,
        difficulty: 5,
        scheduled_days: 5,
        learning_steps: 0,
        last_review: null,
        box: 0,
      },
    };
  const z = mk(
    store({ 'iyun.chazarah.v1': JSON.stringify({ v: 1, cards, log: [], migrated: {} }) })
  );
  const t0 = Date.now();
  const q = z.queue({ limit: 50 }),
    st = z.stats();
  const ms = Date.now() - t0;
  ok(
    '5,000 cards: queue and stats in well under a second',
    ms < 500 && q.length === 50 && st.total === 5000,
    ms + ' ms'
  );
  ok('the queue is oldest-due first', new Date(q[0].sched.due) <= new Date(q[49].sched.due));
}
console.log('time zones and DST (TZ=America/New_York)');
{
  const day = C.endOfLocalDay(new Date(2026, 2, 8, 12, 0)) - new Date(2026, 2, 8, 0, 0);
  ok(
    'the spring-forward day is 23 hours long and still one day',
    day === 23 * 3600e3,
    String(day / 3600e3)
  );
  T = new Date(2026, 2, 7, 23, 30);
  const z = C.create({ storage: store(), now: () => T });
  const c = z.addManual('Q', 'A').card;
  z.review(c.id, 3); // box scheduler, so good is due at the next local midnight, which is 8 march here
  T = new Date(2026, 2, 8, 0, 5);
  ok('a card due on the DST day is due that morning', z.queue().length === 1);
  T = new Date(2026, 2, 7, 23, 59);
  ok('and not the evening before', z.queue().length === 0);
  const fall = C.endOfLocalDay(new Date(2026, 10, 1, 12, 0)) - new Date(2026, 10, 1, 0, 0);
  ok(
    'the fall-back day is 25 hours long and still one day',
    fall === 25 * 3600e3,
    String(fall / 3600e3)
  );
}
console.log('storage failures');
{
  const s = store(),
    z = mk(s),
    c = z.addManual('Q', 'A').card;
  const snapshot = s.m['iyun.chazarah.v1'];
  s.setItem = () => {
    throw new DOMException('full', 'QuotaExceededError');
  };
  let err = null;
  try {
    z.review(c.id, 3);
  } catch (e) {
    err = e;
  }
  ok(
    'a full storage makes review fail loudly and keeps the old data',
    !!err && s.m['iyun.chazarah.v1'] === snapshot && z.load().cards[c.id].sched.state === 0
  );
}
console.log('consolidation: book TouchQuiz cards, deletion, and merging two devices');
{
  const P = require(clientPath(root, 'progress.js'));
  const s = store({
    'iyun.book.Rambam.Hilchot_Teshuva.1.touchquiz': JSON.stringify([
      { q: 'What is teshuva?', a: 'Returning' },
      { q: '', a: 'x' },
    ]),
    'iyun.daf.quiz.v1': JSON.stringify({
      'Berakhot 2a': [{ segment: 1, question: 'Q1', answer: 'A1' }],
    }),
  });
  s.length = 2;
  s.key = (i) => Object.keys(s.m)[i];
  const z = mk(s);
  const r = z.migrate();
  ok(
    'book TouchQuiz cards are brought in, empty ones skipped',
    r.book === 1 && r.skipped === 1 && r.quiz === 1,
    JSON.stringify(r)
  );
  ok(
    'the book card keeps its source',
    Object.values(z.load().cards).some(
      (c) => c.front === 'What is teshuva?' && /Hilchot_Teshuva/.test(c.source.ref)
    )
  );
  const id = Object.values(z.load().cards).find((c) => c.front === 'Q1').id;
  const book = Object.values(z.load().cards).find((c) => c.front === 'What is teshuva?');
  T = new Date(2026, 11, 13, 10, 30);
  z.remove(id);
  z.remove(book.id);
  T = new Date(2026, 11, 13, 10, 45);
  z.migrate();
  ok(
    'deleted legacy cards do not return on a later migration',
    !z.load().cards[id] && z.load().deleted[id] &&
      !z.load().cards[book.id] && z.load().deleted[book.id]
  );
  s.m['iyun.daf.quiz.v1'] = JSON.stringify({
    'Berakhot 2a': [{ segment: 1, question: 'Q1', answer: 'A1' },
      { segment: 2, question: 'New from another device', answer: 'A2' }],
  });
  z.migrate();
  ok('new legacy cards still migrate without restoring deleted cards',
    !z.load().cards[id] && Object.values(z.load().cards).some((c) => c.front === 'New from another device'));
  ok('a learner can explicitly add the deleted card again',
    z.addManual('Q1', 'A1', { ref: 'Berakhot 2a', segment: '1' }).card.id === id &&
      !!z.load().cards[id]);
  // two devices
  const a = mk(store()),
    b = mk(store());
  const ca = a.addManual('Shared', 'S').card;
  b.addManual('Shared', 'S');
  T = new Date(2026, 11, 13, 11, 0);
  a.review(ca.id, 3);
  b.addManual('Only B', 'B');
  const m = P.mergeStateValue('iyun.chazarah.v1', a.load(), b.load());
  ok(
    'merge keeps the card with the later review and cards from both devices',
    Object.keys(m.cards).length === 2 && m.cards[ca.id].sched.reps === 1,
    JSON.stringify(Object.keys(m.cards))
  );
  ok(
    'merge joins review logs without duplicates',
    m.log.length === 1 && P.mergeChazarah(m, m).log.length === 1
  );
  const gone = JSON.parse(JSON.stringify(b.load()));
  gone.deleted[ca.id] = new Date(2026, 11, 14).toISOString();
  delete gone.cards[ca.id];
  ok(
    'a deletion on one device wins over an older copy on the other',
    !P.mergeChazarah(a.load(), gone).cards[ca.id]
  );
  {
    // device a deletes an old card, device b moves the same old card in afterwards
    const old = () => {
      const s = store();
      s.setItem('iyun.daf.quiz.v1', JSON.stringify({ 'Berakhot 2a': [{ segment: 1, question: 'Old', answer: 'Card' }] }));
      return mk(s);
    };
    const one = old(), two = old();
    T = new Date(2026, 11, 13, 12, 0);
    one.migrate();
    const oid = Object.keys(one.load().cards)[0];
    T = new Date(2026, 11, 13, 12, 5);
    one.remove(oid);
    T = new Date(2026, 11, 13, 12, 10);
    two.migrate();
    ok('both devices know the old card by the same id', !!oid && !!two.load().cards[oid] && two.load().cards[oid].created > one.load().deleted[oid]);
    ok('a deleted old card stays deleted when another device moves it in later',
      !P.mergeChazarah(one.load(), two.load()).cards[oid] && !P.mergeChazarah(two.load(), one.load()).cards[oid]);
    T = new Date(2026, 11, 13, 12, 15);
    one.addManual('Old', 'Card', { ref: 'Berakhot 2a', segment: '1' });
    ok('a deleted old card that is made again by hand is kept', !!P.mergeChazarah(two.load(), one.load()).cards[oid]);
    const three = old();
    three.migrate();
    T = new Date(2026, 11, 13, 12, 20);
    three.remove(oid);
    three.restore(oid);
    ok('and so is one whose deletion was undone', !!P.mergeChazarah(one.load(), three.load()).cards[oid]);
  }
  ok(
    'garbage on either side does not crash the merge',
    P.mergeChazarah('x', { v: 1 }).v === 1 && P.mergeChazarah(null, a.load()).cards[ca.id]
  );
  const evil = JSON.parse(
    '{"v":1,"cards":{"__proto__":{"sched":{"reps":1},"front":"x"},"ok":{"id":"ok","front":"F","back":"B","created":"2026-01-01T00:00:00.000Z","sched":{"reps":1,"last_review":null}},"long":{"id":"long","front":"' +
      'x'.repeat(700) +
      '","sched":{}}},"deleted":{"__proto__":"2030-01-01"},"log":[]}'
  );
  let merged = null,
    threw = false;
  try {
    merged = P.mergeChazarah(a.load(), evil);
  } catch (e) {
    threw = true;
  }
  ok(
    'a hostile state (__proto__ keys, oversized fields) neither crashes nor pollutes the merge',
    !threw &&
      Object.keys(merged.cards).includes('ok') &&
      !Object.keys(merged.cards).includes('long') &&
      !('x' in {}.__proto__) &&
      Object.getPrototypeOf(merged.cards) === Object.prototype
  );
  ok('the key is merged by the server, not replaced', P.isMergedKey('iyun.chazarah.v1'));
}
console.log('editing a card and undoing a delete');
{
  const P = require(clientPath(root, 'progress.js'));
  const K = 'iyun.chazarah.v1';
  const sync = (server, dev) => P.mergeStateValue(K, server, JSON.parse(dev.m[K]));
  const give = (dev, v) => (dev.m[K] = JSON.stringify(v));
  const A = store(), B = store(), za = mk(A), zb = mk(B);
  T = new Date(2026, 11, 13, 10, 0, 0);
  const id = za.addManual('Q1', 'A1', {}).card.id;
  za.review(id, 3);
  let server = sync(null, A);
  give(B, server);
  const before = za.load();
  // deleted on A, the deletion reaches the account and B, then A undoes it
  T = new Date(2026, 11, 13, 11, 0, 0);
  za.remove(id);
  server = sync(server, A);
  give(B, sync(server, B));
  ok('the delete reaches the other device', !zb.load().cards[id]);
  ok('undo brings the card back', za.restore?.(id) === true && !!za.load().cards[id]);
  const now = za.load();
  ok('with its schedule and its reviews', JSON.stringify(now.cards[id]?.sched) === JSON.stringify(before.cards[id].sched) && JSON.stringify(now.log) === JSON.stringify(before.log));
  server = sync(server, A);
  ok('the next sync keeps it (undone in the same instant as the delete)', !!server.cards[id] && server.log.length === 1);
  give(B, sync(server, B));
  ok('and it is back on the other device', !!zb.load().cards[id]);
  server = sync(server, B);
  ok('a later sync from that device does not take it away', !!server.cards[id]);
  zb.remove(id);
  ok('deleting it again works everywhere', !sync(sync(server, B), A).cards[id]);
  ok('undo does nothing in a store that has no record of the delete', mk(store()).restore?.(id) === false);
}
{
  const P = require(clientPath(root, 'progress.js'));
  const K = 'iyun.chazarah.v1';
  const A = store(), B = store(), za = mk(A), zb = mk(B);
  T = new Date(2026, 11, 13, 10, 0, 0);
  const id = za.addManual('Q1', 'A1', {}).card.id;
  B.m[K] = A.m[K];
  T = new Date(2026, 11, 13, 11, 0, 0);
  za.edit?.(id, 'Q1 better', 'A1');
  T = new Date(2026, 11, 13, 12, 0, 0);
  zb.review(id, 3);
  for (const [x, y] of [[A, B], [B, A]]) {
    const c = P.mergeStateValue(K, JSON.parse(x.m[K]), JSON.parse(y.m[K])).cards[id];
    ok('an edit here and a review there are both kept', c.front === 'Q1 better' && c.sched.reps === 1, JSON.stringify(c));
  }
  zb.remove(id);
  T = new Date(2026, 11, 13, 13, 0, 0);
  za.edit?.(id, 'Q1 best', 'A1');
  ok('a card reworded after it was deleted elsewhere is kept', P.mergeStateValue(K, JSON.parse(B.m[K]), JSON.parse(A.m[K])).cards[id]?.front === 'Q1 best');
  let msg = '';
  const two = za.addManual('Q2', 'A2', {}).card.id;
  try { za.edit(two, 'Q1 best', 'A1'); } catch (e) { msg = e.message; }
  ok('an edit cannot make two of the same card', /already have/.test(msg), msg);
  ok('nor leave one empty', (() => { try { za.edit(two, ' ', 'A2'); return false; } catch (e) { return za.load().cards[two].front === 'Q2'; } })());
}
{
  const s = store({ 'iyun.daf.quiz.v1': JSON.stringify({ '2a': [{ segment: 0, question: 'old q', answer: 'old a' }] }) });
  const z = mk(s);
  z.migrate();
  const c = Object.values(z.load().cards)[0];
  z.edit?.(c.id, 'new q', 'old a');
  z.migrate();
  ok('a reworded TouchQuiz card is not brought in again beside itself', Object.values(z.load().cards).map((x) => x.front).join() === 'new q');
}
{
  const old = T, storage = store(), z = mk(storage);
  T = new Date(2026, 2, 7, 23, 59);
  const id = z.addManual('Front', 'Back').card.id;
  z.review(id, 1);
  T = new Date(2026, 2, 8, 23, 50);
  z.review(id, 3);
  const saved = storage.getItem(C.KEY), days = z.reviewDays();
  ok('calendar days stay separate over a short clock-change weekend',
    days.length === 7 && days[0].good === 1 && days[1].again === 1);
  ok('history is read-only, including the existing schedule', storage.getItem(C.KEY) === saved);
  z.undo();
  ok('undo removes the rating from its day', z.reviewDays()[0].total === 0);
  z.remove(id);
  ok('deleted cards leave no daily history', z.reviewDays().every((d) => d.total === 0));
  T = old;
}
console.log('ownership');
{
  const cloud = fs.readFileSync(clientPath(root, 'cloud.js'), 'utf8');
  ok(
    'the store key is an iyun.* key and not on the device-only list, so it syncs with the account and is cleared on sign-out',
    C.KEY.startsWith('iyun.') && !/LOCAL_PRIVATE = \[[^\]]*chazarah/.test(cloud)
  );
}
console.log(failed ? `\n${failed} of ${total} failed` : `\nall ${total} passed`);
process.exit(failed ? 1 : 0);
