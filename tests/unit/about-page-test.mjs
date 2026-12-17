// about page must not contradict the classrooms the site offers, run: node tests/unit/about-page-test.mjs
import fs from 'node:fs';
const t = fs.readFileSync(new URL('../../src/pages/about.html', import.meta.url), 'utf8').replace(/\s+/g, ' ');
const priv = fs.readFileSync(new URL('../../src/pages/privacy.html', import.meta.url), 'utf8');
let failed = 0;
const ok = (n, c) => {
  if (!c) failed++;
  console.log((c ? '  ✓ ' : '  ✗ ') + n);
};
ok('it no longer says classroom accounts are not offered', !/does not offer school or classroom accounts/.test(t));
ok('it says what a classroom is and points to the privacy section', /closed classroom/.test(t) && /privacy\.html#groups/.test(t));
ok('that privacy section exists', /id="groups"/.test(priv));
ok('it links to the study tools page and names tools that exist', /href="tools\.html"/.test(t) && /learning journal/.test(t) && /teaching board/.test(t));
for (const page of ['journal', 'chiddush', 'plans', 'chazarah', 'selftest', 'bechina', 'lesson', 'worksheet', 'board'])
  ok(page + '.html exists', fs.existsSync(new URL('../../src/pages/' + page + '.html', import.meta.url)));
console.log(failed ? failed + ' failed' : 'all passed');
process.exit(failed ? 1 : 0);
