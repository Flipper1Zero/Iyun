// no page may use the same id twice: a duplicated block (it happened once with a whole card on the daf yomi page after a merge) leaves a second, dead copy that the scripts never fill, b/c they find the first one by its id
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import clientPaths from '../../scripts/lib/client-paths.cjs';
const { clientPath, pageFiles } = clientPaths;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
let total = 0,
  failed = 0;
// the icon sprite shell.js puts at the top of every page counts too, b/c getElementById finds the first match and a symbol named bookmark or sheet once shadowed the real button and heading of the same name
const sprite = [...fs.readFileSync(clientPath(root, 'shell.js'), 'utf8').matchAll(/<symbol id="([^"]+)"/g)].map((m) => m[1]);
for (const f of pageFiles) {
  const html = fs
    .readFileSync(clientPath(root, f), 'utf8')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<script[\s\S]*?<\/script>/g, '');
  const seen = new Map();
  for (const m of html.matchAll(/\sid="([^"]+)"/g)) seen.set(m[1], (seen.get(m[1]) || 0) + 1);
  for (const id of sprite) if (seen.has(id)) seen.set(id, seen.get(id) + 1);
  const dup = [...seen].filter(([, n]) => n > 1).map(([id, n]) => id + ' x' + n);
  total++;
  if (dup.length) {
    failed++;
    console.log('  ✗ ' + f + ' uses an id more than once: ' + dup.join(', '));
  } else console.log('  ✓ ' + f + ': every id is used once');
}
console.log(
  failed ? `\n${failed} of ${total} pages have duplicate ids` : `\nAll ${total} pages passed`
);
process.exit(failed ? 1 : 0);
