// monthly tehillim: every psalm once, in order, and the short month, run: node tests/unit/tehillim-test.mjs
import { createRequire } from 'node:module';
const T = createRequire(import.meta.url)('../../src/js/tehillim.js');
let fail = 0;
const ok = (n, c) => {
  console.log((c ? 'ok   ' : 'FAIL ') + n);
  if (!c) fail++;
};
const cov = T.covered();
ok(
  'all 150 psalms appear once and in order',
  cov.length === 150 && cov.every((c, i) => c === i + 1)
);
ok('day 1 is psalms 1 to 9', T.describe(T.forDay(1)) === 'Psalms 1 to 9');
ok('day 30 is psalms 145 to 150', T.describe(T.forDay(30)) === 'Psalms 145 to 150');
ok(
  'psalm 119 is split at verse 96',
  T.describe(T.forDay(25)) === 'Psalm 119, verses 1 to 96' &&
    T.describe(T.forDay(26)) === 'Psalm 119, verses 97 to 176'
);
ok(
  'the 29th of a short month joins the 30th',
  T.describe(T.forDay(29, true)) === 'Psalms 140 to 150'
);
ok('the 29th of a long month does not', T.describe(T.forDay(29, false)) === 'Psalms 140 to 144');
ok(
  'days outside the month give nothing',
  T.forDay(0) === null && T.forDay(31) === null && T.forDay('x') === null
);
ok(
  'the link opens the first psalm of the reading',
  T.link(T.forDay(4)) === 'book.html?name=Tehillim&category=Tanach&ref=23'
);
console.log(fail ? fail + ' failed' : 'all passed');
process.exit(fail ? 1 : 0);
