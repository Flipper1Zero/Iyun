// writes texts/packs.json, the list of files offline-packs.js saves for each tractate (with sizes so the page can show the download size first), run after build:dapim: node scripts/build/build-pack-list.mjs
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import clientPaths from '../lib/client-paths.cjs';
const { clientPath } = clientPaths;

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

// med-06: every file carries its size and sha256 so offline-packs.js can refuse a download that is not the file the list describes
const entryIn = (rootDir) => (rel) => {
  const data = fs.readFileSync(clientPath(rootDir, rel));
  return { url: rel, bytes: data.length, sha256: crypto.createHash('sha256').update(data).digest('hex') };
};

// the scripts and styles gemara.html links, plus the ones daf-loader.js loads itself, plus the fonts the reader uses, so if gemara.html gains a file it is picked up here without a change
export function readerFiles(rootDir = root) {
  const html = fs.readFileSync(clientPath(rootDir, 'gemara.html'), 'utf8');
  const linked = [...html.matchAll(/(?:src|href)="([\w./-]+\.(?:js|css))"/g)].map((m) => m[1]);
  const loader = fs.readFileSync(clientPath(rootDir, 'daf-loader.js'), 'utf8');
  const loaded = [...loader.matchAll(/load\('([\w./-]+\.js)'\)/g)].map((m) => m[1]);
  const fonts = fs
    .readdirSync(path.join(rootDir, 'fonts'))
    .filter((f) => /^(frank-ruhl-libre|noto-rashi-hebrew|open-sans)-.*\.woff2$/.test(f))
    .map((f) => 'fonts/' + f);
  // Optional tools are loaded through a table, not literal load() calls.
  const optional = ['personal-flow.js', 'audio-sync.js', 'shiur-match.js', 'shiur-sync.js', 'shiur-voices.js', 'media-manager.js', 'chipus-log.js', 'comment-compare.js'];
  return [...new Set(['gemara.html', 'texts/names.json', ...linked, ...loaded, ...optional, ...fonts])];
}

export function buildPackList(rootDir = root) {
  const entry = entryIn(rootDir);
  const names = JSON.parse(fs.readFileSync(path.join(rootDir, 'texts', 'names.json'), 'utf8'));
  const tractates = {};
  // berakhots hebrew comes w/ the reader (daf-data.js) so its pack only adds the english
  const berakhot = names.books && names.books.Berakhot;
  tractates.Berakhot = { files: berakhot ? [entry('texts/b/' + berakhot + '.json')] : [] };
  for (const [title, file] of Object.entries(names.dafs || {}))
    tractates[title] = {
      files: [entry('texts/daf/' + file + '.json')],
      annotations: 'annotations/' + file + '.json',
    };
  tractates.Berakhot.annotations = 'annotations/berakhot.json';
  for (const t of Object.values(tractates)) t.bytes = t.files.reduce((n, f) => n + f.bytes, 0);
  const shared = readerFiles(rootDir)
    .filter((f) => fs.existsSync(clientPath(rootDir, f)))
    .map(entry);
  return {
    version: 2,
    shared,
    sharedBytes: shared.reduce((n, f) => n + f.bytes, 0),
    tractates,
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const list = buildPackList();
  fs.writeFileSync(path.join(root, 'texts', 'packs.json'), JSON.stringify(list));
  const sizes = Object.values(list.tractates).map((t) => t.bytes);
  console.log(
    'pack list:',
    sizes.length,
    'tractates, from',
    (Math.min(...sizes) / 1e6).toFixed(1),
    'to',
    (Math.max(...sizes) / 1e6).toFixed(1),
    'MB, plus',
    (list.sharedBytes / 1e6).toFixed(1),
    'MB of reader files in',
    list.shared.length,
    'files'
  );
}
