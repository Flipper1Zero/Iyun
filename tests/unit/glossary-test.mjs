// checks glossary.js (the starter glossary of common gemara words): well-formed entries and the matching used by the dictionary card
import { createRequire } from 'module';
const G = createRequire(import.meta.url)('../../src/js/glossary.js');
let n = 0,
  bad = 0;
function ok(name, cond, detail = '') {
  n++;
  if (!cond) {
    bad++;
    console.log('FAIL', name, detail);
  }
}
ok('there is a useful number of entries', G.ENTRIES.length >= 30);
ok(
  'every entry has a group, Hebrew letters, a way to say it and a meaning',
  G.ENTRIES.every(
    (e) =>
      e.g &&
      /^[א-ת״ ]+$/.test(e.he.normalize('NFD').replace(/[֑-ׇ]/g, '')) &&
      e.say.length > 1 &&
      e.en.length >= 3
  )
);
ok('no two entries share a key', new Set(G.ENTRIES.map((e) => e.key)).size === G.ENTRIES.length);
ok(
  'the groups come in four runs, each entry next to its group',
  ['Asking and answering', 'Sources and proofs', 'Linking words', 'The law'].every((g) =>
    G.ENTRIES.some((e) => e.g === g)
  ) &&
    G.ENTRIES.every(
      (e, i) =>
        i === 0 || e.g === G.ENTRIES[i - 1].g || !G.ENTRIES.slice(0, i - 1).some((x) => x.g === e.g)
    )
);
ok(
  'a word is found, with or without vowels',
  G.find('מאי').say === 'mai' && G.find('מַאי').say === 'mai' && G.find('תניא').say === 'tanya'
);
ok(
  'final letters are folded the way the dictionary folds them',
  G.find('מנלן') && G.find('מנלן').he === 'מנלן' && G.find('מנלנ') && G.find('מנלנ').he === 'מנלן'
);
ok(
  'a letter that attaches in front (and, that, the) is taken off',
  G.find('ומאי').he === 'מאי' &&
    G.find('דתניא').he === 'דתניא' &&
    G.find('ודתניא').he === 'דתניא' &&
    G.find('דהכא').he === 'הכא'
);
ok(
  'only one letter is taken off, and only those three',
  G.find('בהכא') === null && G.find('ודהכא') === null
);
ok(
  'a word that is not in the list is not guessed',
  G.find('שלום') === null &&
    G.find('את') === null &&
    G.find('') === null &&
    G.find(undefined) === null
);
ok(
  'a phrase is not matched from one of its words alone, and a phrase typed whole is not matched either (the card works on single words)',
  G.find('טעמא') === null && G.find('מאי טעמא') === null
);
ok('text that is not Hebrew is ignored', G.find('what') === null && G.find('123') === null);
// the practice game's loose matching
const entry = (he) => G.ENTRIES.find((e) => e.he === he);
const plain = (e) => e.en.replace(/\s*\(.*?\)/g, '').replace(/[?.,]/g, '').trim();
ok('every meaning is accepted as the glossary writes it, or without its bracket', G.ENTRIES.every((e) => G.matches(e, plain(e))), G.ENTRIES.filter((e) => !G.matches(e, plain(e))).map((e) => e.he).join(' '));
for (const typed of ['it is obvious', 'its obvious', 'it’s obvious', 'obvious', 'that it is obvious', 'It Is Obvious!', 'clear'])
  ok('"' + typed + '" is right for פשיטא', G.matches(entry('פשיטא'), typed));
ok('the opposite is not accepted', !G.matches(entry('פשיטא'), 'not obvious') && !G.matches(entry('איכא'), 'there is not') && G.matches(entry('ליכא'), 'there is not'));
ok('there is and there are two different words', G.matches(entry('איכא'), 'there is') && !G.matches(entry('התם'), 'there is') && G.matches(entry('התם'), 'there'));
ok('the question words may be left out', G.matches(entry('מאי טעמא'), 'the reason') && G.matches(entry('מאי טעמא'), 'what is the reason?'));
ok('but not a different question', !G.matches(entry('מאי טעמא'), 'what is the law') && !G.matches(entry('מהו'), 'what is the reason') && !G.matches(entry('מאי'), 'what is the reason'));
ok('a refutation is a refutation however it is worded', G.matches(entry('תיובתא'), 'refuted') && G.matches(entry('תיובתא'), 'a refutation'));
ok('nothing and the way a word is said are not meanings', !G.matches(entry('פשיטא'), '') && !G.matches(entry('פשיטא'), 'pshita') && !G.matches(entry('הכא'), 'hakha'));
const crossed = [];
for (const e of G.ENTRIES) for (const o of G.ENTRIES) if (o !== e && G.matches(o, plain(e))) crossed.push(e.he + ' for ' + o.he);
ok('only one pair of words is mixed up by the loose check (it was taught, as it was taught)', crossed.length <= 1, crossed.join(', '));
if (bad) {
  console.log(bad + ' of ' + n + ' checks failed');
  process.exit(1);
}
console.log('All ' + n + ' checks passed');
