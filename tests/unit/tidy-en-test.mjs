// run: node tests/unit/tidy-en-test.mjs
import { tidyEnglish } from '../../scripts/build/tidy-en.mjs';
let failed = 0;
function ok(name, cond, detail = '') {
  console.log((cond ? '  ✓ ' : '  ✗ ') + name + (cond || !detail ? '' : '  → ' + detail));
  if (!cond) failed++;
}
ok(
  'a doubled full stop at the end of a verse becomes one',
  tidyEnglish('but his father kept the saying in mind. .') ===
    'but his father kept the saying in mind.'
);
ok('in the middle of a line too', tidyEnglish('in mind. . And he went') === 'in mind. And he went');
ok(
  'a real ellipsis is left alone',
  tidyEnglish('and then . . . nothing') === 'and then . . . nothing'
);
ok('and one after a word', tidyEnglish('and then. . . nothing') === 'and then. . . nothing');
ok(
  'normal text is untouched',
  tidyEnglish('He said: “Yes.” Then left.') === 'He said: “Yes.” Then left.'
);
ok('a non-string passes through', tidyEnglish(null) === null);
console.log(failed ? `\n${failed} checks failed` : '\nAll checks passed');
process.exit(failed ? 1 : 0);
