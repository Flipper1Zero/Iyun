// turns the Open Scriptures Hebrew Bible files (one OSIS XML file per book, tags CC BY 4.0, see about.html) into small json files for the grammar card:
// texts/oshb/<Book>.json = { "<chapter>:<verse>": [ "consonants|lemma|morph", ... ] } with the words in reading order
// run: node scripts/build-oshb.mjs <folder with the wlc xml files>    (the xml is downloaded by hand and never committed)
import fs from 'fs';
import path from 'path';

export function consonants(s) {
  // keeps only the letters: no vowels, accents, slashes or the sof pasuq mark
  return s.normalize('NFD').replace(/[^א-ת]/g, '');
}
export function parseBook(xml) {
  const out = {};
  for (const v of xml.matchAll(/<verse osisID="([^"]+)"[^>]*>([\s\S]*?)<\/verse>/g)) {
    const m = /^[^.]+\.(\d+)\.(\d+)$/.exec(v[1].split(' ')[0]);
    if (!m) continue;
    const words = [];
    for (const w of v[2].matchAll(/<w ([^>]*)>([^<]*)<\/w>/g)) {
      const lemma = /lemma="([^"]*)"/.exec(w[1]);
      const morph = /morph="([^"]*)"/.exec(w[1]);
      words.push(consonants(w[2]) + '|' + (lemma ? lemma[1] : '') + '|' + (morph ? morph[1] : ''));
    }
    out[m[1] + ':' + m[2]] = words;
  }
  return out;
}
if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)
) {
  const dir = process.argv[2];
  if (!dir) {
    console.error('Give the folder that holds Gen.xml and the other book files.');
    process.exit(1);
  }
  const dest = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'texts', 'oshb');
  fs.mkdirSync(dest, { recursive: true });
  let total = 0;
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.xml'))) {
    const book = parseBook(fs.readFileSync(path.join(dir, f), 'utf8'));
    const s = JSON.stringify(book);
    fs.writeFileSync(path.join(dest, f.replace(/\.xml$/, '.json')), s);
    total += s.length;
  }
  console.log('wrote', total, 'bytes to', dest);
}
