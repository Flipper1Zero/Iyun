// worksheet builder: cleaning, limits, problems found before printing, text and answer key, cards to questions, run: node tests/unit/worksheet-test.mjs
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const W = require('../../src/js/worksheet.js');
let failed = 0;
const ok = (name, cond, detail) => {
  console.log((cond ? '  ✓ ' : '  ✗ ') + name + (!cond && detail ? '  → ' + detail : ''));
  if (!cond) failed++;
};
const mem = () => {
  const m = {};
  return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => (m[k] = String(v)), m };
};
const sheet = {
  id: 'w1',
  title: 'Chapter 1 quiz',
  intro: 'Answer in your own words.',
  questions: [
    {
      type: 'open',
      text: 'Why is the first case needed?',
      answer: 'To show the exception.',
      lines: 4,
    },
    {
      type: 'choice',
      text: 'Which is the earliest time?',
      options: ['Dawn', 'Noon', ''],
      correct: 0,
      source: 'Berakhot 2a',
    },
    { type: 'blank', text: 'The ___ is read at night.', answer: 'Shema' },
  ],
};
const c = W.clean(sheet);
ok(
  'a sheet is cleaned',
  c.questions.length === 3 && c.questions[1].options.length === 2,
  JSON.stringify(c.questions[1])
);
ok(
  'an unknown type becomes an open question',
  W.cleanQuestion({ type: 'essay', text: 'x' }).type === 'open'
);
ok(
  'open questions get a line count in range',
  c.questions[0].lines === 4 && W.cleanQuestion({ text: 'x', lines: 99 }).lines === 3
);
ok(
  'a correct option out of range becomes none',
  W.cleanQuestion({ type: 'choice', text: 'x', options: ['a', 'b'], correct: 7 }).correct === -1
);
ok(
  'at most five options',
  W.cleanQuestion({ type: 'choice', text: 'x', options: Array(9).fill('o'), correct: 0 }).options
    .length === 5
);
ok(
  'questions with no text are dropped',
  W.clean({ id: 'a', questions: [{ text: ' ' }, { text: 'ok' }, null] }).questions.length === 1
);
ok(
  'at most sixty questions',
  W.clean({ id: 'a', questions: Array(100).fill({ text: 'q' }) }).questions.length === 60
);
ok('a missing id is refused', W.clean({ title: 'x' }) === null);
ok(
  'there are no problems in a good sheet',
  W.problems(sheet).length === 0,
  W.problems(sheet).join('|')
);
ok(
  'a choice question with one option is a problem',
  W.problems({ id: 'a', questions: [{ type: 'choice', text: 'x', options: ['a'], correct: 0 }] })
    .length === 1
);
ok(
  'a choice question with no marked answer is a problem',
  /no correct option/.test(
    W.problems({
      id: 'a',
      questions: [{ type: 'choice', text: 'x', options: ['a', 'b'], correct: -1 }],
    })[0]
  )
);
ok(
  'a blank without ___ is a problem',
  /needs ___/.test(W.problems({ id: 'a', questions: [{ type: 'blank', text: 'no gap' }] })[0])
);
ok('an empty worksheet is a problem', W.problems({ id: 'a', questions: [] }).length === 1);
const t = W.toText(sheet, false);
ok(
  'the worksheet text numbers the questions',
  /1\. Why is the first case needed\?/.test(t) &&
    /2\. Which is the earliest time\? \(Berakhot 2a\)/.test(t)
);
ok('options are lettered', /   A\. Dawn/.test(t) && /   B\. Noon/.test(t));
ok('there is a name and date line', /Name: ___/.test(t));
ok('the worksheet text has no answers', !/Answer key/.test(t) && !/To show the exception/.test(t));
const k = W.toText(sheet, true);
ok(
  'the key lists every answer',
  /Answer key/.test(k) &&
    /1\. To show the exception\./.test(k) &&
    /2\. A\. Dawn/.test(k) &&
    /3\. Shema/.test(k)
);
ok(
  'a missing answer is said so',
  W.answerLine(W.cleanQuestion({ text: 'x' })) === 'No answer written'
);
const cards = [
  { front: 'q1', back: 'a1', source: { label: 'Berakhot 2a' } },
  { front: '', back: 'x' },
  { front: 'q2', back: ' ' },
  { front: 'q3', back: 'a3' },
];
const fq = W.fromCards(cards, 10);
ok(
  'cards with both sides become questions',
  fq.length === 2 && fq[0].text === 'q1' && fq[0].answer === 'a1' && fq[0].source === 'Berakhot 2a'
);
const st = mem();
ok(
  'a sheet is saved and read back',
  W.save(st, sheet, 5).at === 5 && W.load(st)[0].title === 'Chapter 1 quiz'
);
ok(
  'saving again replaces it',
  (W.save(st, { ...sheet, title: 'New' }, 6),
  W.load(st).length === 1 && W.load(st)[0].title === 'New')
);
ok('an empty sheet is not saved', W.save(st, { id: 'e', title: ' ', questions: [] }) === null);
for (let i = 0; i < 60; i++) W.save(st, { ...sheet, id: 's' + i }, i);
ok('at most forty sheets', W.load(st).length === 40);
W.remove(st, 's59');
ok('a sheet is removed', !W.load(st).some((x) => x.id === 's59'));
st.m[W.KEY] = '{"x":1}';
ok('a broken value reads as nothing', W.load(st).length === 0);
console.log(failed ? failed + ' failed' : 'all passed');
process.exit(failed ? 1 : 0);
