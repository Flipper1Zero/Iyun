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
// ml-51: english snippets are cut from the passage as shown, so hyphens and capitals stay (L-rd, G-d), the match itself is still found in the normalized text
const E = S.LANGS.en;
eq('english display text keeps hyphens and capitals', E.display('<b>Blessed</b> is the L-rd,&amp; our G-d'), 'Blessed is the L-rd, our G-d');
eq('the normalized form of the display text is unchanged', E.normalize(E.display('<i>Rabbi Akiva\'s</i> G-d')), E.normalize('<i>Rabbi Akiva\'s</i> G-d'));
const mapped = E.normalizeMap('Rabbi Akiva\'s view: the L-rd is One.');
eq('normalizing with a map gives the plain normalized text', mapped.text, E.normalize('Rabbi Akiva\'s view: the L-rd is One.'));
eq('each normalized letter knows where it stands in the shown text', 'Rabbi Akiva\'s view: the L-rd is One.'.charAt(mapped.map[mapped.text.indexOf('rd')]), 'r');
eq('an already normalized passage maps to itself', E.normalizeMap('the l rd is one').map.join(','), '0,1,2,3,4,5,6,7,8,9,10,11,12,13,14');
{
  const fs = await import('node:fs');
  const os = await import('node:os');
  const { buildIndex, writeIndex } = await import('../../scripts/build/build-search-index.mjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'iyun-en-'));
  const tractates = [{ title: 'Test', he: '', dapim: [{ dafEn: '2a', translations: [{ en: 'And they said: <b>Blessed</b> be the L-rd, our G-d, King of the world.' }], rashi: [], tosafot: [] }] }];
  writeIndex(buildIndex(tractates, { lang: 'en' }), dir);
  const read = async (u) => JSON.parse(fs.readFileSync(path.join(dir, u.replace(/^x\//, '')), 'utf8'));
  const result = await S.createSearch('x/', read, 'en').search('blessed lord');
  let hits = await result.more(5);
  eq('"blessed lord" is not a match, l-rd is two words', hits.length, 0);
  hits = await (await S.createSearch('x/', read, 'en').search('blessed rd')).more(5);
  const snip = hits[0] ? hits[0].snippet.before + '[' + hits[0].snippet.match + ']' + hits[0].snippet.after : '';
  eq('an english snippet keeps the hyphen and capitals of the text', /L-rd, our G-d, King/.test(snip) && /\[Blessed\]/.test(snip), true);
  const phrase = await (await S.createSearch('x/', read, 'en').search('"our g d"')).more(5);
  eq('a quoted phrase is cut from the shown text', phrase[0] && phrase[0].snippet.match, 'our G-d');
  fs.rmSync(dir, { recursive: true, force: true });
}
// V4-049: hebrew snippets are cut from the text as printed, so abbreviations keep their marks; what matches is still decided on the bare letters
{
  const H = S.LANGS.he;
  const texts = ['<b>אֲמַר</b> רַבִּי יִצְחָק, א"ר יוחנן: פי\' רש״י וכו\'', 'שׁלום־רב (תהלים כ"ג, ד) ״אמר״', '"רש"י" ר\'\'ל &quot;כו&quot; 12 א', ' , ', 'א'];
  for (const t of texts) {
    const shown = H.display(t), m = H.normalizeMap(shown);
    eq('the shown text and its map give the same letters: ' + t.slice(0, 18), m.text + '|' + S.normalize(shown), n(t) + '|' + n(t));
    eq('and every letter is found in the shown text', [...m.text].every((c, i) => c === ' ' || shown[m.map[i]] === c), true);
    eq('bare letters map to themselves', H.normalizeMap(n(t)).text, n(t));
  }
  const fs = await import('node:fs');
  const os = await import('node:os');
  const { buildIndex, writeIndex } = await import('../../scripts/build/build-search-index.mjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'iyun-he-'));
  writeIndex(buildIndex([{ title: 'Test', he: '', dapim: [{ dafEn: '2a', mishnah: '', gemara: 'תנו רבנן, <b>אָמַר</b> ליה א"ר יצחק וכו\' והאמר רש"י הכי.', rashi: [], tosafot: [] }] }]), dir);
  const read = async (u) => JSON.parse(fs.readFileSync(path.join(dir, u.replace(/^x\//, '')), 'utf8'));
  const find = async (q) => {
    const [h] = await (await S.createSearch('x/', read).search(q)).more(1);
    return h ? h.snippet.before + '[' + h.snippet.match + ']' + h.snippet.after : '';
  };
  eq('a match is cut from the printed text', await find('ליה אר יצחק'), 'תנו רבנן, אמר [ליה א"ר יצחק] וכו\' והאמר רש"י הכי.');
  eq('an abbreviation is found and shown with its mark', await find('רש"י'), 'תנו רבנן, אמר ליה א"ר יצחק וכו\' והאמר [רש"י] הכי.');
  eq('the mark that closes a word is part of the match', /\[וכו'\]/.test(await find('וכו')), true);
  eq('punctuation between words does not break a phrase', /\[רבנן, אמר\]/.test(await find('רבנן אמר')), true);
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log(failed ? `\n${failed} of ${total} failed` : `\nall ${total} passed`);
process.exit(failed ? 1 : 0);
