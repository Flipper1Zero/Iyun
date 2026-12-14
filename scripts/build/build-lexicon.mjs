// builds the tap-a-word dictionary from a dictionary dump you supply, it never invents entries and never downloads anything on its own (see docs/DICTIONARY.md for where the data can come from + the license check)
//
// input: json lines, one entry per line:
//   {"headword":"מילתא","definition":"word, matter ...","lexicon":"Jastrow Dictionary","license":"Public Domain"}
// run: node scripts/build/build-lexicon.mjs path/to/entries.jsonl (writes texts/lexicon/ + patches texts/names.json)
//        node scripts/build/build-lexicon.mjs path/to/entries.jsonl --out dir  (writes only into dir, names.json untouched)
// no input file -> prints what's missing + exits 0 (the site just has no dictionary until a dump is supplied)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

// same normalizer the browser uses (lexicon.js keyNorm), so a tapped word finds its headword
export function keyNorm(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[֑-ׇ]/g, '') // cantillation + niqqud + points
    .replace(/[^א-ת]/g, '') // keep only the 27 letters
    .replace(/ך/g, 'כ')
    .replace(/ם/g, 'מ')
    .replace(/ן/g, 'נ')
    .replace(/ף/g, 'פ')
    .replace(/ץ/g, 'צ');
}
// definitions come w/ html from some sources, we only keep text (+ line breaks) so nothing can inject markup
export function plainText(s) {
  return String(s || '')
    .replace(/<br\s*\/?>|<\/p>|<\/li>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
}

export function buildLexicon(lines) {
  const shards = {};
  const names = new Set(),
    licenses = new Set();
  let count = 0,
    skipped = 0;
  for (const line of lines) {
    if (!line.trim()) continue;
    let e;
    try {
      e = JSON.parse(line);
    } catch {
      skipped++;
      continue;
    }
    const key = keyNorm(e.headword);
    const def = plainText(e.definition);
    // an entry w/o a headword or a definition is skipped, never filled in
    if (!key || !def) {
      skipped++;
      continue;
    }
    const shard = key[0];
    (shards[shard] = shards[shard] || {})[key] = shards[shard][key] || [];
    shards[shard][key].push({ h: String(e.headword).trim(), d: def });
    if (e.lexicon) names.add(String(e.lexicon));
    if (e.license) licenses.add(String(e.license));
    count++;
  }
  return {
    shards,
    count,
    skipped,
    lexicon: [...names].join(' + '),
    license: [...licenses].join(' + '),
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const outIdx = args.indexOf('--out');
  const outDir = outIdx >= 0 ? path.resolve(args[outIdx + 1]) : path.join(root, 'texts/lexicon');
  const patchNames = outIdx < 0;
  const input = args.find((a, i) => !a.startsWith('--') && (outIdx < 0 || i !== outIdx + 1));
  if (!input) {
    console.log('No dictionary file given, so no dictionary is built (nothing is invented).');
    console.log(
      'See docs/DICTIONARY.md for the source + license check, then: node scripts/build/build-lexicon.mjs entries.jsonl'
    );
    process.exit(0);
  }
  if (!fs.existsSync(input)) {
    console.error('File not found: ' + input);
    process.exit(1);
  }
  const r = buildLexicon(fs.readFileSync(input, 'utf8').split('\n'));
  if (!r.count) {
    console.error(
      'No usable entries in ' + input + ' (' + r.skipped + ' skipped), nothing written.'
    );
    process.exit(1);
  }
  if (!r.license) {
    console.error(
      'The entries carry no "license" field. Every entry needs one so the site can credit it, nothing written.'
    );
    process.exit(1);
  }
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });
  for (const [letter, map] of Object.entries(r.shards)) {
    fs.writeFileSync(
      path.join(outDir, letter.codePointAt(0).toString(16) + '.json'),
      JSON.stringify(map)
    );
  }
  if (patchNames) {
    const f = path.join(root, 'texts/names.json');
    const s = JSON.parse(fs.readFileSync(f, 'utf8'));
    s.lexicon = { name: r.lexicon, license: r.license, count: r.count };
    fs.writeFileSync(f, JSON.stringify(s));
  }
  console.log(
    `Built ${r.count} entries (${r.skipped} skipped) from ${r.lexicon}, license: ${r.license}`
  );
  console.log('Shards: ' + Object.keys(r.shards).length + ' -> ' + outDir);
}
