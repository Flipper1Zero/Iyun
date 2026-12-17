// the glossary and the Word Lab common-words list show english meanings nobody has signed off, so each says so, run: node tests/unit/draft-notes-test.mjs
import fs from 'node:fs';
const read = (p) => fs.readFileSync(new URL('../../src/pages/' + p, import.meta.url), 'utf8').replace(/\s+/g, ' ');
let failed = 0;
const ok = (n, c) => {
  if (!c) failed++;
  console.log((c ? '  ✓ ' : '  ✗ ') + n);
};
const note = /Draft: these English meanings have not yet been checked by a teacher or the Hebrew editor\./;
ok('the glossary says its meanings are a draft', note.test(read('glossary.html')));
ok('the Word Lab common words list says its meanings are a draft', note.test(read('wordlab.html')));
console.log(failed ? failed + ' failed' : 'all passed');
process.exit(failed ? 1 : 0);
