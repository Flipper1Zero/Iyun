// the study backup: every private list goes into the file and comes back, a restore never replaces, cuts or half-writes what is here
import assert from 'node:assert';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), js = (f) => require('../../src/js/' + f + '.js');
const B = js('backup');
const m = { words: js('words'), sets: js('study-sets'), lesson: js('lesson'), worksheet: js('worksheet'), chiddush: js('chiddush'), journal: js('journal'), plans: js('plans'), bechina: js('bechina'), selftest: js('selftest'), board: js('board'), flowchart: js('flowchart') };
let n = 0;
const check = (name, fn) => { fn(); n++; console.log('ok   ' + name); };
function store(data = {}, limit = Infinity) {
  const d = new Map(Object.entries(data));
  return {
    getItem: (k) => (d.has(k) ? d.get(k) : null),
    setItem(k, v) {
      const size = [...d].reduce((s, [a, b]) => s + (a === k ? 0 : b.length), 0) + String(v).length;
      if (size > limit) throw Error('QuotaExceededError');
      d.set(k, String(v));
    },
    removeItem: (k) => d.delete(k),
    all: () => Object.fromEntries(d),
  };
}
const J = JSON.stringify, now = Date.UTC(2026, 11, 31), at = '2026-12-31T00:00:00.000Z';
// a list item the way its tool writes it
const made = (tool, x) => {
  const [y] = m[tool].load({ getItem: () => J([x]) });
  assert(y, tool + ' refuses the sample');
  return y;
};
const data = (id, text = 'text ' + id) => ({
  'iyun.words.v1': J([{ id, form: 'אמר ' + id, head: 'אמר', gloss: text, at: 1 }]),
  'iyun.sets.v1': J({ v: 1, sets: [{ id, title: text, updated: at, cards: [{ id: 'c1', t: 'א', d: 'one', star: true }] }] }),
  'iyun.lessons.v1': J([made('lesson', { id, title: text, blocks: [{ type: 'text', text: 'Hello' }] })]),
  'iyun.worksheets.v1': J([made('worksheet', { id, title: text, questions: [{ q: 'Who?', type: 'short', answer: 'A' }] })]),
  'iyun.chiddush.v1': J([made('chiddush', { id, title: text, question: 'Why?' })]),
  'iyun.journal.v1': J([made('journal', { id, date: '2026-12-30', text })]),
  'iyun.plans.v1': J([made('plans', { id, name: text, tractate: 'Berakhot', from: '2a', perDay: 1, start: '2026-12-01' })]),
  'iyun.bechina.v1': J([made('bechina', { id, name: text, date: '2027-01-05', topics: [{ name: 'Shema' }], questions: [{ q: 'When?', key: 'Evening' }] })]),
  'iyun.tests.v1': J([{ id, at: 1, scope: 'all', total: 2, right: 1, missed: ['x'], knownIds: ['y'] }]),
  'iyun.verbs.score.v1': J({ ['stem:' + id]: { right: 1, total: 3 } }),
  'iyun.workspace.flow.v1': J({ ['book:' + id]: [{ id: 'n1', segment: 2, role: '', label: text, parent: null, x: 1, y: 2 }] }),
  'iyun.board.v1': J([{ type: 'label', text, x: 1, y: 1, size: 36, color: '#ffffff' }]),
  'iyun.board.sources.v1': J([{ label: text, url: 'gemara.html?tractate=Berakhot&daf=2a' }]),
  'iyun.boards.v1': J({ first: 'Shiur', boards: [{ id: 'b' + id, name: text, items: [], sources: [] }] }),
  'iyun.golem.v1': J({ conversations: [{ id, ref: 'daf:2a', label: text, created: 1, turns: [{ q: 'What?', a: 'This.', at: 1 }] }] }),
});
const file = (s) => B.parse(J(B.make(s, m, now).file));
const by = (report) => Object.fromEntries(report.map((r) => [r.name, r]));

check('every private key is in the backup, except the bookkeeping ones', () => {
  const list = /LOCAL_PRIVATE = \[([^\]]+)\]/.exec(fs.readFileSync(new URL('../../src/js/cloud.js', import.meta.url), 'utf8'))[1].match(/'[^']+'/g).map((x) => x.slice(1, -1));
  const books = ['iyun.recent.clearedAt', 'iyun.notesync.v1', 'iyun.clashes.v1'];
  assert.deepEqual(B.keys(m).sort(), list.filter((k) => !books.includes(k)).sort());
  assert.deepEqual(Object.keys(data('a')).sort(), B.keys(m).sort());
});
check('the name of the first board comes along, a damaged list of boards does not stop the rest', () => {
  const to = store();
  B.restore(to, m, file(store(data('a'))));
  assert.equal(m.board.boards(to)[0].name, 'Shiur');
  const odd = file(store(data('a')));
  odd.keys['iyun.boards.v1'] = null;
  assert.equal(by(B.restore(store(), m, odd)).Lessons.added, 1);
});
check('an empty browser gets every tool back, and each tool reads it', () => {
  const from = store(data('a')), to = store();
  const report = B.restore(to, m, file(from));
  assert.equal(report.length, 15);
  assert(report.every((r) => r.added === 1 && !r.bad && !r.full && !r.kept), J(report));
  assert.equal(m.lesson.load(to)[0].title, 'text a');
  assert.equal(m.plans.load(to)[0].tractate, 'Berakhot');
  assert.equal(m.words.store(to).list()[0].gloss, 'text a');
  assert.equal(m.sets.create({ storage: to }).get('a').cards[0].star, true);
  assert.equal(m.flowchart.list(to).length, 1);
  assert.deepEqual(Object.keys(to.all()).sort(), Object.keys(from.all()).sort());
});
check('restoring the same file twice changes nothing', () => {
  const s = store(data('a')), before = J(s.all());
  const report = B.restore(s, m, file(s));
  assert(report.every((r) => r.same === 1 && !r.added && !r.kept), J(report));
  assert.equal(J(s.all()), before);
});
check('other work is joined, an item changed here since stays as it is', () => {
  const s = store(data('a', 'newer')), old = file(store(data('a', 'older'))), other = file(store(data('b')));
  const before = J(s.all());
  assert(B.restore(s, m, old).every((r) => !r.added && (r.kept === 1 || r.same === 1)));
  assert.equal(J(s.all()), before);
  const r = by(B.restore(s, m, other));
  for (const name of ['My words', 'Study sets', 'Lessons', 'Worksheets', 'Chiddushim', 'Journal entries', 'Learning plans', 'Test preparation', 'Verb practice scores', 'Flowcharts', 'Saved conversations']) assert.equal(r[name].added, 1, name);
  // a drawing cannot be joined with another drawing
  assert.equal(r['Teaching board'].kept, 1);
  assert.equal(m.board.load(s)[0].text, 'newer');
  assert.equal(m.lesson.load(s).length, 2);
});
check('a full list keeps all it has, and the limits are the ones of the tools', () => {
  const many = (k, len, wrap) => { const v = JSON.parse(data('a')[k]), one = wrap ? v[wrap][0] : v[0]; const list = Array.from({ length: len }, (_, i) => ({ ...one, id: 'x' + i })); return J(wrap ? { ...v, [wrap]: list } : list); };
  const full = { 'iyun.words.v1': 500, 'iyun.sets.v1': 50, 'iyun.lessons.v1': 40, 'iyun.worksheets.v1': 40, 'iyun.chiddush.v1': 200, 'iyun.journal.v1': 1000, 'iyun.plans.v1': 20, 'iyun.bechina.v1': 30, 'iyun.tests.v1': 50, 'iyun.golem.v1': 30 };
  const wraps = { 'iyun.sets.v1': 'sets', 'iyun.golem.v1': 'conversations' };
  const s = store(Object.fromEntries(Object.entries(full).map(([k, c]) => [k, many(k, c, wraps[k])]))), before = J(s.all());
  assert.equal(m.lesson.save(s, { ...m.lesson.load(s)[0], id: 'new' }), null);
  assert.equal(m.worksheet.save(s, { ...m.worksheet.load(s)[0], id: 'new' }), null);
  assert.equal(m.chiddush.save(s, { ...m.chiddush.load(s)[0], id: 'new' }), null);
  assert.equal(m.journal.save(s, { ...m.journal.load(s)[0], id: 'new' }), null);
  assert.equal(m.bechina.save(s, { ...m.bechina.load(s)[0], id: 'new' }), null);
  assert.equal(m.plans.add(s, { ...m.plans.load(s)[0], id: 'new' }, 126).ok, false);
  const r = B.restore(s, m, file(store(Object.fromEntries(Object.keys(full).map((k) => [k, data('b')[k]])))));
  assert(r.every((x) => x.full === 1 && !x.added), J(r));
  assert.equal(J(s.all()), before);
});
check('a list with room for one takes one and says how many did not fit', () => {
  const plan = JSON.parse(data('a')['iyun.plans.v1'])[0], list = (p, c) => J(Array.from({ length: c }, (_, i) => ({ ...plan, id: p + i })));
  const s = store({ 'iyun.plans.v1': list('x', 19) });
  const [r] = B.restore(s, m, file(store({ 'iyun.plans.v1': list('y', 3) })));
  assert.deepEqual([r.added, r.full, m.plans.load(s).length], [1, 2, 20]);
});
check('a word that comes back is older than the ones here, so it is the first to go later', () => {
  const s = store(data('a'));
  B.restore(s, m, file(store(data('b'))));
  assert.deepEqual(m.words.store(s).list().map((w) => w.id), ['b', 'a']);
});
check('no room: nothing is changed, not even the lists that were already written', () => {
  const start = data('a'), sum = (d) => Object.values(d).reduce((x, v) => x + v.length, 0), room = store(start);
  B.restore(room, m, file(store(data('b'))));
  const size = sum(room.all());
  for (let limit = sum(start); limit < size; limit += 37) {
    const s = store(start, limit);
    assert.throws(() => B.restore(s, m, file(store(data('b')))), /not enough room/);
    assert.deepEqual(s.all(), start);
  }
  const e = store({}, 300);
  assert.throws(() => B.restore(e, m, file(store(data('b')))), /not enough room/);
  assert.deepEqual(e.all(), {});
});
check('a damaged, foreign or newer file is refused', () => {
  assert.throws(() => B.parse('{"format":"iyun-ba'), /damaged/);
  assert.throws(() => B.parse('[]'), /not a study backup/);
  assert.throws(() => B.parse('{"format":"iyun-backup","version":1}'), /not a study backup/);
  assert.throws(() => B.parse('{"app":"torah-study-notes","notes":[]}'), /notes export/);
  assert.throws(() => B.parse('{"format":"iyun-backup","version":2,"keys":{}}'), /newer version/);
});
check('entries a tool cannot use are counted and left out, and other keys are never written', () => {
  const s = store();
  const r = by(B.restore(s, m, {
    keys: {
      'iyun.cloud.owner': 'x', 'iyun.daf.notes': '{}', __proto__: { x: 1 },
      'iyun.lessons.v1': [null, 5, { title: 'x' }, { id: 7, title: 'a' }],
      'iyun.sets.v1': { sets: [{ id: 'q', cards: [{ id: 'c', t: 'a', d: '' }] }, 'no'] },
      'iyun.workspace.flow.v1': { 'http://example.test': [{ id: 'a', label: 'x' }], 'book:Genesis': 'no' },
      'iyun.verbs.score.v1': { a: { right: 5, total: 2 }, b: 3 },
      'iyun.board.sources.v1': [{ label: 'x', url: 'https://example.test/' }],
      'iyun.words.v1': 'text',
    },
  }));
  assert.deepEqual(s.all(), {});
  assert.equal(r.Lessons.bad, 4);
  assert.equal(r['Study sets'].bad, 2);
  assert.equal(r.Flowcharts.bad, 2);
});
check('a link to another site does not come in with a word', () => {
  const s = store();
  B.restore(s, m, { keys: { 'iyun.words.v1': [{ id: 'a', form: 'א', head: 'א', source: { url: 'https://example.test/', label: 'x' } }] } });
  assert.equal(JSON.parse(s.getItem('iyun.words.v1'))[0].source.url, '');
});
check('damaged data here is left alone, and the backup says it is not in the file', () => {
  const s = store({ ...data('a'), 'iyun.lessons.v1': '[{"id":', 'iyun.sets.v1': '{"v":2,"boxes":[1]}' });
  const b = B.make(s, m, now);
  assert.deepEqual(b.unreadable, ['Study sets', 'Lessons']);
  const r = by(B.restore(s, m, file(store(data('b')))));
  assert(r.Lessons.blocked && r['Study sets'].blocked);
  assert.equal(s.getItem('iyun.lessons.v1'), '[{"id":');
  assert.equal(s.getItem('iyun.sets.v1'), '{"v":2,"boxes":[1]}');
});
check('a word with something else than text in it cannot break the list', () => {
  const odd = { toString: 1, valueOf: 1 }, s = store();
  B.restore(s, m, { keys: { 'iyun.words.v1': [{ id: 'h', head: 'x', form: 'x', gloss: odd, note: odd, def: odd, sense: odd, extra: odd }] } });
  const list = m.words.store(s).list();
  assert.equal(list[0].gloss, '');
  m.words.search(list, { q: 'x' });
  m.words.csv(list);
});
check('one word saved on two devices stays one word', () => {
  const word = (id, gloss) => J([{ id, head: 'אמר', form: 'אמר', def: '', gloss, sense: '', at: 1 }]), s = store({ 'iyun.words.v1': word('a', 'said') });
  assert.equal(B.restore(s, m, file(store({ 'iyun.words.v1': word('b', 'said') })))[0].same, 1);
  assert.equal(B.restore(s, m, file(store({ 'iyun.words.v1': word('b', 'spoke') })))[0].kept, 1);
  assert.equal(m.words.store(s).list().length, 1);
});
check('test results stay newest first, b/c weak cards are read from the newest', () => {
  const run = (id, at) => ({ id, at, scope: 'all', total: 1, right: 1, missed: [], knownIds: [] }), s = store({ 'iyun.tests.v1': J([run('b', 20), run('a', 10)]) });
  B.restore(s, m, file(store({ 'iyun.tests.v1': J([run('d', 30), run('c', 15)]) })));
  assert.deepEqual(m.selftest.load(s).map((r) => r.id), ['d', 'b', 'c', 'a']);
});
check('an emptied chart is not counted, and a board this page cannot read is left alone', () => {
  const s = store({ 'iyun.workspace.flow.v1': J({ 'book:a': [], 'book:b': [{ id: 'n', label: 'x' }] }) });
  assert.equal(B.make(s, m, now).saved[0].n, 1);
  assert.equal(B.restore(store(), m, file(s))[0].bad, 0);
  const board = store({ 'iyun.board.v1': '[{"type":"shape"}]' });
  assert(by(B.restore(board, m, file(store(data('a')))))['Teaching board'].blocked);
  assert.equal(board.getItem('iyun.board.v1'), '[{"type":"shape"}]');
});
console.log('Study backup: ' + n + ' checks passed');
