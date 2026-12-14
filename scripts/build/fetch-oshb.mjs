// downloads the 39 open scriptures hebrew bible book files (data only, tags cc by 4.0) into .oshb-src/ for scripts/build/build-oshb.mjs the files are only ever read as text and picked apart with patterns; nothing in them is run
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
const { BOOKS } = createRequire(import.meta.url)('../../src/js/oshb-align.js');
const dest = path.join(path.dirname(new URL(import.meta.url).pathname), '../..', '.oshb-src');
fs.mkdirSync(dest, { recursive: true });
const base = 'https://raw.githubusercontent.com/openscriptures/morphhb/master/wlc/';
let words = 0;
for (const f of Object.values(BOOKS)) {
  const file = path.join(dest, f + '.xml');
  let xml = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  for (let tries = 0; !xml && tries < 3; tries++) {
    try {
      const r = await fetch(base + f + '.xml');
      if (r.ok) xml = await r.text();
    } catch {}
    if (!xml) await new Promise((r) => setTimeout(r, 1500 * (tries + 1)));
  }
  if (!/<osis[\s>]/.test(xml.slice(0, 600))) {
    console.error('Could not get a usable', f + '.xml');
    process.exit(1);
  }
  fs.writeFileSync(file, xml);
  words += (xml.match(/<w /g) || []).length;
}
// the hebrew bible has about 306,785 words in this data; far fewer means a file changed shape or went missing
if (words < 300000) {
  console.error('Only', words, 'words found, expected about 306,785. Not building the grammar data.');
  process.exit(1);
}
console.log('fetched 39 books,', words, 'words');
