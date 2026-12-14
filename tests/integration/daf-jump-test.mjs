// checks the typed daf jump parser (daf-jump.js): english + hebrew cites, the period + colon amud marks, other spellings for every tractate, and dapim out of range
import clientPaths from '../../scripts/lib/client-paths.cjs';
const { clientPath } = clientPaths;
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const src = fs.readFileSync(clientPath(root, 'daf-jump.js'), 'utf8');
const sandbox = { window: {} };
vm.runInNewContext(src, sandbox);
const { parseDafJump, resolveTractate, tractates } = sandbox.window.IYUN_DAF_JUMP;

let checks = 0;
function expect(input, tractate, daf, opts = {}) {
  const got = parseDafJump(input, opts);
  assert.ok(got, `"${input}" should parse`);
  assert.equal(got.tractate, tractate, `"${input}" tractate`);
  assert.equal(got.daf, daf, `"${input}" daf`);
  assert.equal(got.error, undefined, `"${input}" should be in range`);
  checks++;
}
function none(input, opts = {}) {
  assert.equal(parseDafJump(input, opts), null, `"${input}" should not parse`);
  checks++;
}
function outOfRange(input) {
  const got = parseDafJump(input);
  assert.ok(got && got.error, `"${input}" should be flagged as out of range`);
  assert.match(got.error, /runs from/);
  checks++;
}

// all 37 tractates w/ a vilna daf, and the list matches the built library when it exists
assert.equal(tractates.length, 37);
checks++;
const namesFile = path.join(root, 'texts', 'names.json');
if (fs.existsSync(namesFile)) {
  const built = [
    'Berakhot',
    ...Object.keys(JSON.parse(fs.readFileSync(namesFile, 'utf8')).dafs || {}),
  ];
  const names = JSON.parse(fs.readFileSync(namesFile, 'utf8'));
  assert.equal(
    JSON.stringify([...built].sort()),
    JSON.stringify(tractates.map((t) => t.name).sort())
  );
  // first + last daf listed for each tractate match its built data
  for (const t of tractates) {
    if (t.name === 'Berakhot') continue;
    const doc = JSON.parse(
      fs.readFileSync(path.join(root, 'texts', 'daf', names.dafs[t.name] + '.json'), 'utf8')
    );
    assert.equal(t.first, doc.dapim[0].dafEn, t.name + ' first daf');
    assert.equal(t.last, doc.dapim[doc.dapim.length - 1].dafEn, t.name + ' last daf');
  }
  checks++;
}
// every english + hebrew name resolves to itself, so no 2 tractates share a key
for (const t of tractates) {
  assert.equal(resolveTractate(t.name), t.name, t.name);
  assert.equal(resolveTractate(t.he), t.name, t.he);
  expect(`${t.name} ${t.first}`, t.name, t.first);
  expect(
    `${t.he} ${t.first
      .replace(/b$/, ':')
      .replace(/a$/, '.')
      .replace(/^\d+/, (n) => hebrewNumber(+n))}`,
    t.name,
    t.first
  );
  checks += 2;
}
function hebrewNumber(n) {
  const ones = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'];
  const tens = ['', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ'];
  const hundreds = ['', 'ק', 'ר', 'ש', 'ת'];
  let s = hundreds[Math.floor(n / 100)] + tens[Math.floor((n % 100) / 10)] + ones[n % 10];
  return s.replace('יה', 'טו').replace('יו', 'טז');
}

// english cites
expect('Shabbat 10a', 'Shabbat', '10a');
expect('berakhot 2b', 'Berakhot', '2b');
expect('Berakhot2a', 'Berakhot', '2a');
expect('Bava Metzia 59b', 'Bava Metzia', '59b');
expect('bava metzia 59 b', 'Bava Metzia', '59b');
expect('Shabbat 10', 'Shabbat', '10a');
expect('Shabbat daf 10b', 'Shabbat', '10b');
// period = amud a, colon = amud b
expect('Shabbat 10.', 'Shabbat', '10a');
expect('Shabbat 10:', 'Shabbat', '10b');
// common spellings
expect('Berachot 5a', 'Berakhot', '5a');
expect('Brachot 5a', 'Berakhot', '5a');
expect('Shabbos 31a', 'Shabbat', '31a');
expect('Kesubos 10b', 'Ketubot', '10b');
expect('Baba Kamma 2b', 'Bava Kamma', '2b');
expect('Bava Basra 3a', 'Bava Batra', '3a');
expect('Rosh Hashana 16a', 'Rosh Hashanah', '16a');
expect('Avoda Zara 2a', 'Avodah Zarah', '2a');
expect('Sukka 2a', 'Sukkah', '2a');
expect('Chulin 2a', 'Chullin', '2a');
expect('Sukkos 2a', 'Sukkah', '2a');
expect('Succos 2b', 'Sukkah', '2b');
expect('Sukka 3a', 'Sukkah', '3a');
// hebrew abbreviations w/ gershayim, a plain double quote, an apostrophe or no mark at all
for (const [abbr, name] of [
  ['ב"ק', 'Bava Kamma'],
  ['ב"מ', 'Bava Metzia'],
  ['ב"ב', 'Bava Batra'],
  ['ע"ז', 'Avodah Zarah'],
  ['ר"ה', 'Rosh Hashanah'],
  ['מו"ק', 'Moed Katan'],
]) {
  for (const mark of ['"', '״', "'", '']) {
    const written = abbr.replace('"', mark);
    expect(written + ' ב:', name, '2b');
    expect(written + ' י.', name, '10a');
  }
}
// other hebrew spellings
expect('קדושין ב.', 'Kiddushin', '2a');
expect('ערובין ב.', 'Eruvin', '2a');
expect('סכה ב:', 'Sukkah', '2b');
// hebrew cites
expect('שבת י.', 'Shabbat', '10a');
expect('שבת י:', 'Shabbat', '10b');
// the four ways the katz audit spelled the same daf, plus the gaps found while checking it
for (const q of [
  'Berachos 46a',
  'Berakhot 46a',
  'Brachot 46a',
  'ברכות מו ע״א',
  'ברכות מו ע"א',
  'ברכות מ״ו א',
  'ברכות מו עמוד א',
  'Brachos 46a.',
  'berachos46a',
])
  expect(q, 'Berakhot', '46a');
expect('ברכות מו ע״ב', 'Berakhot', '46b');
expect('ברכות מו ב', 'Berakhot', '46b');
expect('ברכות', 'Berakhot', '2a');
expect('Berachos', 'Berakhot', '2a');
expect('ברכות ב', 'Berakhot', '2a');
expect('ברכות ב:', 'Berakhot', '2b');
expect('בבא מציעא נט:', 'Bava Metzia', '59b');
expect('בבא קמא ב.', 'Bava Kamma', '2a');
expect('שבת ט״ו ע״ב', 'Shabbat', '15b');
expect('שבת דף יא עמוד א', 'Shabbat', '11a');
expect('מסכת ראש השנה טז.', 'Rosh Hashanah', '16a');
expect('שַׁבָּת קנז:', 'Shabbat', '157b');
// a bare daf uses the tractate thats open
expect('10b', 'Shabbat', '10b', { current: 'Shabbat' });
expect('י:', 'Shabbat', '10b', { current: 'Shabbat' });
// out of range
outOfRange('Berakhot 65a');
outOfRange('Berakhot 64b');
outOfRange('Shabbat 1a');
outOfRange('Tamid 2a');
outOfRange('שבת קס.');
// not cites at all
none('Notractate 1a');
none('');
// a tractate name or abbreviation on its own opens its first daf, even w/ a current tractate set
expect('Shabbat', 'Shabbat', '2a');
expect('Tamid', 'Tamid', '25b');
expect('Bava Metzia', 'Bava Metzia', '2a');
for (const abbr of ['ב"ק', 'ב״ק', "ב'ק", 'בק'])
  expect(abbr, 'Bava Kamma', '2a', { current: 'Shabbat' });
expect('ע"ז', 'Avodah Zarah', '2a', { current: 'Shabbat' });
expect('בבא מציעא', 'Bava Metzia', '2a', { current: 'Shabbat' });
expect('שבת', 'Shabbat', '2a', { current: 'Berakhot' });
// a daf on its own still uses the current tractate
expect('קב.', 'Shabbat', '102a', { current: 'Shabbat' });
none('10a');
none('Shabbat 10a', { tractates: ['Berakhot'] });

console.log('daf-jump: ' + checks + ' checks passed');
