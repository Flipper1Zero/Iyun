// shiur builder: cleaning, order, time, the student copy never carries teacher only parts, templates, run: node tests/unit/lesson-test.mjs
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const S = require('../../src/js/lesson.js');
let failed = 0;
const ok = (name, cond, detail) => {
  console.log((cond ? '  ✓ ' : '  ✗ ') + name + (!cond && detail ? '  → ' + detail : ''));
  if (!cond) failed++;
};
const mem = () => {
  const m = {};
  return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => (m[k] = String(v)), m };
};
const SECRET_NOTE = 'SECRET teacher note about a student';
const SECRET_ANSWER = 'SECRET answer key text';
const lesson = {
  id: 'l1',
  title: 'Opening of Berakhot',
  blocks: [
    {
      type: 'source',
      title: 'The first mishnah',
      text: 'Quoted lines',
      ref: 'Berakhot 2a',
      url: 'gemara.html?tractate=Berakhot&daf=2a',
      attribution: 'Edition name',
      minutes: 10,
    },
    { type: 'note', title: 'Remember', text: SECRET_NOTE, minutes: 2 },
    {
      type: 'question',
      title: 'Why?',
      text: 'Why start with the evening?',
      answer: SECRET_ANSWER,
      minutes: 8,
    },
    {
      type: 'activity',
      title: 'Chavruta pairs',
      text: 'Pairs read the mishnah aloud\nthen swap',
      minutes: 15,
    },
  ],
};
const c = S.clean(lesson);
ok(
  'a lesson is cleaned with all four blocks',
  c.blocks.length === 4 && c.blocks[0].url.includes('daf=2a')
);
ok(
  'an unknown block type is dropped',
  S.clean({
    id: 'a',
    blocks: [
      { type: 'video', text: 'x' },
      { type: 'note', text: 'ok' },
    ],
  }).blocks.length === 1
);
ok(
  'an empty block is dropped',
  S.clean({ id: 'a', blocks: [{ type: 'note', text: ' ' }] }).blocks.length === 0
);
ok(
  'at most sixty blocks',
  S.clean({ id: 'a', blocks: Array(100).fill({ type: 'note', text: 'n' }) }).blocks.length === 60
);
ok(
  'a link to another site is dropped',
  S.cleanBlock({ type: 'source', text: 'x', url: 'https://example.test' }).url === '' &&
    S.cleanBlock({ type: 'source', text: 'x', url: 'javascript:1' }).url === ''
);
ok(
  'an answer is only kept on a question',
  S.cleanBlock({ type: 'note', text: 'x', answer: 'a' }).answer === '' &&
    S.cleanBlock({ type: 'question', text: 'x', answer: 'a' }).answer === 'a'
);
ok(
  'minutes outside range become zero',
  S.cleanBlock({ type: 'note', text: 'x', minutes: 9999 }).minutes === 0 &&
    S.cleanBlock({ type: 'note', text: 'x', minutes: -4 }).minutes === 0
);
ok('total time adds the blocks', S.totalMinutes(lesson) === 35);
ok('an empty lesson has no time', S.totalMinutes({ id: 'a', blocks: [] }) === 0);
const m = S.move(c.blocks, 0, 1);
ok('a block moves down', m[1].type === 'source' && m[0].type === 'note');
ok(
  'a move past the end changes nothing',
  JSON.stringify(S.move(c.blocks, 0, -1)) === JSON.stringify(c.blocks) &&
    JSON.stringify(S.move(c.blocks, 3, 1)) === JSON.stringify(c.blocks)
);
const stu = S.studentCopy(lesson);
const stuJson = JSON.stringify(stu);
ok(
  'the student copy has no teacher note',
  !stuJson.includes(SECRET_NOTE) && !stu.blocks.some((b) => b.type === 'note')
);
ok(
  'the student copy has no answer',
  !stuJson.includes(SECRET_ANSWER) && stu.blocks.every((b) => !('answer' in b))
);
ok(
  'the student copy has no minutes',
  stu.blocks.every((b) => !('minutes' in b))
);
ok(
  'the student copy keeps source and question',
  stu.blocks.length === 3 && stu.blocks[0].attribution === 'Edition name'
);
const st = S.toText(lesson, false);
ok(
  'the student text leaks nothing',
  !st.includes('SECRET') &&
    !/Planned time/.test(st) &&
    !/min\)/.test(st) &&
    !/Teacher note/.test(st) &&
    !/Answer:/.test(st),
  st
);
const tt = S.toText(lesson, true);
ok(
  'the teacher text has note, answer and time',
  tt.includes(SECRET_NOTE) &&
    tt.includes(SECRET_ANSWER) &&
    /Planned time: 35 minutes/.test(tt) &&
    /\(10 min\)/.test(tt)
);
ok(
  'a source that quotes text with no source named is a problem',
  S.problems({ id: 'a', blocks: [{ type: 'source', text: 'quote', ref: 'x' }] }).length === 1
);
ok(
  'a source with nothing is a problem',
  S.problems({ id: 'a', blocks: [{ type: 'source', title: 'only a title' }] }).length === 1
);
ok('a good lesson has no problems', S.problems(lesson).length === 0, S.problems(lesson).join('|'));
ok('an empty lesson is a problem', S.problems({ id: 'a', blocks: [] }).length === 1);
const d = S.duplicate(lesson, 'l2');
ok(
  'a copy has a new id and says so',
  d.id === 'l2' && /^Copy of Opening/.test(d.title) && d.blocks.length === 4
);
const store = mem();
ok(
  'a lesson is saved and read back',
  S.save(store, lesson, 5).at === 5 && S.load(store)[0].blocks.length === 4
);
S.save(store, d, 6);
ok('a copy is a second lesson', S.load(store).length === 2);
ok('an empty lesson is not saved', S.save(store, { id: 'e', title: ' ', blocks: [] }) === null);
for (let i = 0; i < 60; i++) S.save(store, { ...lesson, id: 'n' + i }, i);
ok('at most forty lessons', S.load(store).length === 40);
S.remove(store, 'n59');
ok('a lesson is removed', !S.load(store).some((x) => x.id === 'n59'));
const five = S.load(store)[5];
S.remove(store, five.id);
ok('a deleted lesson can be put back in its place, unchanged', S.restore?.(store, five, 5) === true && JSON.stringify(S.load(store)[5]) === JSON.stringify(five));
ok('and only once', S.restore?.(store, five, 5) === true && S.load(store).filter((x) => x.id === five.id).length === 1);
store.m[S.KEY] = '{"x":1}';
ok('a broken value reads as nothing', S.load(store).length === 0);
console.log(failed ? failed + ' failed' : 'all passed');
process.exit(failed ? 1 : 0);
