// pins the argument palette to the published colours; daf-load-test checks the two files agree with each other, this checks they agree with the colours readers know; run: node tests/unit/daf-palette-test.mjs
import fs from 'fs';
import vm from 'vm';
import path from 'path';
import { fileURLToPath } from 'url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');
const EXPECT = {
  statement: ['#3FABFF', '#B9E5FF'],
  proof: ['#EB6500', '#FFC9A1'],
  attack: ['#F03E1D', '#FFB3B8'],
  defense: ['#4DD509', '#A9FF7F'],
  question: ['#EDCB00', '#FFF35F'],
  answer: ['#A752F2', '#DDC8FF'],
};
let total = 0,
  failed = 0;
const ok = (n, c, d = '') => {
  total++;
  if (!c) failed++;
  console.log((c ? '  ✓ ' : '  ✗ ') + n + (!c && d ? ' :: ' + d : ''));
};
export function load(file) {
  const win = {};
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), { window: win });
  return win.IYUN_PALETTE;
}
const files = process.argv[2]
  ? [process.argv[2]]
  : ['src/js/daf-palette.js', 'src/js/daf-data.js'].map((f) => path.join(root, f));
for (const f of files) {
  const pal = load(f);
  const name = path.basename(f);
  const cats = (pal && pal.categories) || [];
  ok(
    name + ' has exactly the six categories in order',
    cats.map((c) => c.id).join() === Object.keys(EXPECT).join(),
    cats.map((c) => c.id).join()
  );
  for (const [id, [color, fill]] of Object.entries(EXPECT)) {
    const c = cats.find((x) => x.id === id) || {};
    ok(name + ' ' + id + ' colour ' + color, c.color === color, c.color);
    ok(name + ' ' + id + ' fill ' + fill, c.fill === fill, c.fill);
  }
}
console.log(`\n${total - failed}/${total} passed`);
process.exit(failed ? 1 : 0);
