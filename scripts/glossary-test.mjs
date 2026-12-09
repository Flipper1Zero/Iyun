// checks glossary.js (the starter glossary of common Gemara words): well-formed entries and the matching used by the dictionary card
import { createRequire } from 'module';
const G = createRequire(import.meta.url)('../glossary.js');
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
if (bad) {
  console.log(bad + ' of ' + n + ' checks failed');
  process.exit(1);
}
console.log('All ' + n + ' checks passed');
