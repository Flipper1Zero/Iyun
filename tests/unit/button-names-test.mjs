// icon-only buttons on the daf reader need a name a screen reader can say, the gear used to be read as just its symbol, run: node tests/unit/button-names-test.mjs
import fs from 'node:fs';
const html = fs.readFileSync(new URL('../../src/pages/gemara.html', import.meta.url), 'utf8');
let failed = 0;
const ok = (n, c) => {
  if (!c) failed++;
  console.log((c ? '  ✓ ' : '  ✗ ') + n);
};
const tag = (id) => (html.match(new RegExp('<button[^>]*id="' + id + '"[^>]*>', 's')) || [''])[0];
for (const [id, name] of [
  ['controlToggle', 'Control Center'],
  ['searchBtn', 'Search'],
  ['langToggle', 'Switch interface language'],
  ['appsToggle', 'Apps'],
  ['fabAnnotate', 'Argument map'],
  ['chipusFab', 'Search this daf'],
])
  ok(id + ' is named "' + name + '"', tag(id).includes('aria-label="' + name + '"'));
// the label around the book reader's size slider names its <output> (the first labelable thing inside), not the slider, so the slider needs its own name
const book = fs.readFileSync(new URL('../../src/pages/book.html', import.meta.url), 'utf8');
ok('book reader size slider is named "Hebrew size"', /<input[^>]*id="size"[^>]*aria-label="Hebrew size"/s.test(book));
console.log(failed ? failed + ' failed' : 'all passed');
process.exit(failed ? 1 : 0);
