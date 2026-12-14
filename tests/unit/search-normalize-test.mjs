// rdr-04: hebrew search normalization (nfkc, abbreviation quotes, maqaf, punctuation word joins) and index version agreement, run: node tests/unit/search-normalize-test.mjs
import clientPaths from '../../scripts/lib/client-paths.cjs';
const { clientPath } = clientPaths;
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const S = createRequire(import.meta.url)(clientPath(root, 'daf-search.js'));
let failed = 0,
  total = 0;
function eq(name, got, want) {
  total++;
  if (got !== want) {
    failed++;
    console.log(
      '  ✗ ' + name + ' → ' + JSON.stringify(got) + ' (wanted ' + JSON.stringify(want) + ')'
    );
  } else console.log('  ✓ ' + name);
}
const n = S.normalize;
eq('vowels and cantillation removed', n('בְּרֵאשִׁ֖ית'), 'בראשית');
eq('presentation form shin-dot folds to a plain letter', n('שׁלום'), 'שלום');
eq('alef-lamed ligature folds to two letters', n('ﭏ'), 'אל');
eq('wide alef folds to alef', n('ﬡמר'), 'אמר');
eq('no Hebrew letter is lost to a presentation form', n('שׁשׂבּתּ'), 'ששבת');
eq('gershayim inside an abbreviation joins (ASCII quote)', n('רמב"ם'), 'רמבם');
eq('gershayim inside an abbreviation joins (U+05F4)', n('רמב״ם'), 'רמבם');
eq('mem-tet', n('מ״ט'), 'מט');
eq(
  'geresh after a letter before a space is dropped, the next word stays separate',
  n("ר' יוחנן"),
  'ר יוחנן'
);
eq('maqaf separates words', n('על־כן'), 'על כן');
eq('paseq separates words', n('אמר׀רב'), 'אמר רב');
eq('sof pasuq separates words', n('אמר׃רב'), 'אמר רב');
for (const [name, sep] of [
  ['colon', ':'],
  ['em dash', '—'],
  ['slash', '/'],
  ['comma', ','],
  ['period', '.'],
  ['semicolon', ';'],
  ['parenthesis', '('],
  ['bracket', ']'],
  ['question mark', '?'],
])
  eq('no false word join across ' + name, n('אמר' + sep + 'רב'), 'אמר רב');
eq('trailing punctuation leaves no extra space', n('אמר רב:'), 'אמר רב');
eq('punctuation only gives an empty string', n('...:;'), '');
eq('digits and Latin are dropped', n('abc 12 אמר'), 'אמר');
eq('whitespace is collapsed', n('  אמר \n\t רב  '), 'אמר רב');
eq('idempotent', n(n('רמב"ם — על־כן: אמר')), n('רמב"ם — על־כן: אמר'));
eq('wordsOf agrees with normalize', S.wordsOf('אמר:רב').join(' '), 'אמר רב');
eq(
  'a query and an indexed text meet on the same tokens',
  S.wordsOf('רמב"ם').join('|'),
  S.wordsOf('רמב״ם').join('|')
);
eq('normalizer version is exported', typeof S.NORMALIZER_VERSION, 'number');
// an index from another normalizer would tokenise words differently, so the stale flag is what tells the app to rebuild it
const mk = (m) => S.createSearch('x/', async () => m);
eq(
  'matching index is not stale',
  await mk({ normalizer: S.NORMALIZER_VERSION, dir: '' }).stale(),
  false
);
eq('index built before versioning is stale', await mk({ version: 2, dir: '' }).stale(), true);
eq(
  'index from another normalizer is stale',
  await mk({ normalizer: S.NORMALIZER_VERSION + 1, dir: '' }).stale(),
  true
);
console.log(failed ? `\n${failed} of ${total} failed` : `\nall ${total} passed`);
process.exit(failed ? 1 : 0);
