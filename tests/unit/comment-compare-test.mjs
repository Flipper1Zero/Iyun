// rashi and tosafot pairing by opening words: node tests/unit/comment-compare-test.mjs
import clientPaths from '../../scripts/lib/client-paths.cjs';
import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const C = createRequire(import.meta.url)(clientPaths.clientPath(root, 'comment-compare.js'));
let failed = 0, total = 0;
const ok = (n, c, d = '') => { total++; if (!c) failed++; console.log((c ? '  ✓ ' : '  ✗ ') + n + (!c && d ? ' → ' + d : '')); };

const rashi = [
  { dh: 'לאתויי נשים', text: ' — שחייבות במקרא מגילה:' },
  { dh: 'מזמנות לעצמן', text: ' — שלש נשים' },
  { dh: 'אין', text: ' — קצר' },
];
const tos = [
  { dh: 'לאתויי נשים', text: ' — שחייבות גם כן' },
  { dh: 'מזמנות', text: ' — אחר' },
  { dh: 'אין', text: ' — קצר' },
  { dh: 'לאתויי נשים', text: ' — עוד אחד' },
];
const p = C.pairs(rashi, tos);
ok('a Rashi comment is paired with the Tosafot that open the same way', p.length === 1 && p[0].rashi.index === 0 && p[0].tosafot.length === 2, JSON.stringify(p));
ok('the leading dash is dropped from the text', p[0].rashi.text.startsWith('שחייבות') && p[0].tosafot[0].text.startsWith('שחייבות'));
ok('a one word headword needs more than a particle', C.key('אין') === '' && C.key('מזמנות') === 'מזמנות');
ok('points and quote marks do not hide a match', C.key('לְאַתּוֹיֵי נָשִׁים') === C.key('לאתויי נשים'));
ok('different second words do not pair', C.pairs([{ dh: 'שלש נשים', text: 'x' }], [{ dh: 'שלש עבדים', text: 'y' }]).length === 0);
ok('empty or missing lists give no pairs', C.pairs([], []).length === 0 && C.pairs(null, undefined).length === 0 && C.pairs([{}], [{}]).length === 0);
{
  const a = { edition: 'A', place: '1', text: '📘 a b c b' };
  const b = { edition: 'B', place: '2', text: '📘 a z c b g' };
  const diff = (x, y) => C.collate('sample', { ...a, text: x }, { ...b, text: y }).changes;
  const edits = diff(a.text, b.text);
  ok('differences retain exact source spans and a trailing gap',
    edits.length === 2 && edits[0][0].start === 5 && edits[0][1].text === 'z' &&
    edits[1][0].start === a.text.length && edits[1][0].text === '' && edits[1][1].text === 'g');
  ok('initial and internal gaps keep both locations',
    diff('a b c', 'b')[0][1].start === 0 && diff('a c', 'a b c')[0][0].start === 2);
  ok('only whitespace differences disappear',
    !diff('a  b', 'a\nb').length && diff('א', 'אָ').length && diff('a!', 'a').length);
  ok('multiple identical tokens have a consistent placement', diff('x x', 'x')[0][0].start === 2);
  ok('reject missing references or locators and duplicate IDs',
    C.collate(' ', a, b).error && C.collate('r', a, { ...b, place: '' }).error &&
    C.collate('r', a, { ...b, edition: ' A ' }).error);
  ok('bound both input length and alignment work',
    C.collate('r', a, { ...b, text: 'x'.repeat(6001) }).error &&
    C.collate('r', a, { ...b, text: 'x '.repeat(501) }).error &&
    diff('x '.repeat(500), 'y '.repeat(500))[0][0].text.length === 999);
}
// real daf: the pairing only reads the text, so run it on the library's first tractate file when it is there
const dir = path.join(root, 'texts/daf');
const file = fs.existsSync(dir) ? fs.readdirSync(dir).find((f) => /\.json$/.test(f)) : null;
if (file) {
  const d = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
  const withPairs = d.dapim.filter((x) => C.pairs(x.rashi, x.tosafot).length > 0);
  ok('real dapim have pairs, and every pair has text on both sides', withPairs.length > 0 && withPairs.every((x) => C.pairs(x.rashi, x.tosafot).every((q) => q.rashi.text && q.tosafot.every((t) => t.text))), String(withPairs.length));
}
console.log(failed ? failed + ' of ' + total + ' failed' : 'all ' + total + ' passed');
process.exit(failed ? 1 : 0);
