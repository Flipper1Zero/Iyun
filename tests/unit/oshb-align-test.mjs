// checks oshb-align.js: matching what the reader shows to the words of the grammar data, and giving nothing when they do not line up
import { createRequire } from 'module';
const A = createRequire(import.meta.url)('../../src/js/oshb-align.js');
let n = 0,
  bad = 0;
function ok(name, cond, detail = '') {
  n++;
  if (!cond) {
    bad++;
    console.log('FAIL', name, detail);
  }
}
// genesis 1:1 as the reader shows it (the first letter is wrapped in a tag in the source text) and as the data has it
const verse = '<big>בְּ</big>רֵאשִׁ֖ית בָּרָ֣א אֱלֹהִ֑ים אֵ֥ת הַשָּׁמַ֖יִם וְאֵ֥ת הָאָֽרֶץ׃';
const data = [
  'בראשית|b/7225|HR/Ncfsa',
  'ברא|1254 a|HVqp3ms',
  'אלהים|430|HNcmpa',
  'את|853|HTo',
  'השמים|d/8064|HTd/Ncmpa',
  'ואת|c/853|HC/To',
  'הארץ|d/776|HTd/Ncbsa',
];
const r = A.align(verse, data);
ok('every word lines up', r && r.length === 7, r && r.length);
ok(
  'the tapped word gives its data word',
  r && r[1].length === 1 && r[1][0].split('|')[2] === 'HVqp3ms'
);
// two words joined by a maqaf are one tap but two data words
const joined = A.align('אֶל־יְהוָ֖ה דִּבֵּר', ['אל|413|HR', 'יהוה|3068|HNp', 'דבר|1696|HVpp3ms']);
ok(
  'a maqaf joins two data words into one token',
  joined && joined.length === 2 && joined[0].length === 2 && joined[1].length === 1
);
// a word spelled as two in the data and as one in the text still lines up, b/c the letters are compared joined
const split = A.align('וַיֵּ֣לֶךְ מִבֵּיתאֵל', ['וילך|1980|HVqw3ms', 'מבית|c|HR', 'אל|410|HNp']);
ok('one token may cover several data words', split && split.length === 2 && split[1].length === 2);
// section markers are not words
const marked = A.align('בְּרֵאשִׁית {פ} בָּרָא', ['בראשית|a|b', 'ברא|c|d']);
ok('a section marker is skipped', marked && marked.length === 2);
// when the sources differ there is no answer
ok('a different spelling gives null', A.align('בראשית ברא', ['בראשית|a|b', 'ברו|c|d']) === null);
ok('a missing word gives null', A.align('בראשית ברא אלהים', ['בראשית|a|b', 'ברא|c|d']) === null);
ok('an extra data word gives null', A.align('בראשית', ['בראשית|a|b', 'ברא|c|d']) === null);
ok('a token ending inside a data word gives null', A.align('בר אשית', ['בראשית|a|b']) === null);
ok('an empty verse and empty data line up', JSON.stringify(A.align('', [])) === '[]');
ok('empty verse with data gives null', A.align('', ['בראשית|a|b']) === null);
// the tap: the reader counts section markers and maqaf-joined words as pieces of the verse, the data does not
const marked2 = ['בראשית|a|b', 'ברא|c|d'];
ok(
  "at: the word after a section marker is found by the reader's own count",
  JSON.stringify(A.at('בראשית {פ} ברא', marked2, 2)) === JSON.stringify(['ברא|c|d'])
);
ok('at: a tap on the section marker gives nothing', A.at('בראשית {פ} ברא', marked2, 1) === null);
ok(
  'at: a maqaf pair is one tap covering two data words',
  A.at('אל־יהוה דבר', ['אל|a|b', 'יהוה|c|d', 'דבר|e|f'], 0).length === 2
);
ok(
  'at: an index outside the verse gives nothing',
  A.at('בראשית', ['בראשית|a|b'], 3) === null && A.at('בראשית', ['בראשית|a|b'], -1) === null
);
ok(
  'at: a verse that does not line up gives nothing',
  A.at('בראשית ברא', ['בראשית|a|b'], 0) === null
);
// the book titles
ok('39 books', Object.keys(A.BOOKS).length === 39);
ok('file names are not repeated', new Set(Object.values(A.BOOKS)).size === 39);
ok('Samuel is I Samuel in the library', A.BOOKS['I Samuel'] === '1Sam');
console.log(bad ? bad + ' of ' + n + ' checks FAILED' : 'All ' + n + ' checks passed');
process.exit(bad ? 1 : 0);
