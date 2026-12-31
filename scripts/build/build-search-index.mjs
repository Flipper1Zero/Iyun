// builds the index for searching every tractate at once (daf-search.js) into texts/search/, and the one of tanach and mishnah into texts/search-books/, reads berakhot from daf-data.js and the rest from texts/daf/, so run it after build:dapim, run: node scripts/build/build-search-index.mjs
import clientPaths from '../lib/client-paths.cjs';
const { clientPath } = clientPaths;
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { fillBerakhotEnglish } from './berakhot-english.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const S = createRequire(import.meta.url)(clientPath(root, 'daf-search.js'));
const out = path.join(root, 'texts', 'search');
const CHUNK_SIZE = 8;
// pairs of neighbouring words only get listed when both words are this common, b/c rare words already narrow a search well and listing every pair would make the index several times bigger
const PAIR_MIN = 1000;
const PAIR_BUCKETS = 512;

// each tractate in the order the bavli prints them, berakhot first
export function loadTractates(rootDir = root) {
  const sandbox = { window: {} };
  vm.runInNewContext(fs.readFileSync(clientPath(rootDir, 'daf-data.js'), 'utf8'), sandbox);
  const list = [{ title: 'Berakhot', he: 'ברכות', dapim: sandbox.window.IYUN_DAFS }];
  const namesFile = path.join(rootDir, 'texts', 'names.json');
  if (!fs.existsSync(namesFile)) return list;
  const names = JSON.parse(fs.readFileSync(namesFile, 'utf8'));
  // the hand-built berakhot data has no english, the reader fills it from the berakhot book in the same library, so the index does too, it reads the book under rootDir so a build from dist only sees english that passed the rights gate
  fillBerakhotEnglish(rootDir, names, list[0].dapim);
  for (const [title, file] of Object.entries(names.dafs || {})) {
    const doc = JSON.parse(
      fs.readFileSync(path.join(rootDir, 'texts', 'daf', file + '.json'), 'utf8')
    );
    list.push({ title, he: doc.heName || '', dapim: doc.dapim });
  }
  return list;
}

// text of one amud for each source: gemara with its mishnah, then all of rashi, then all of tosafot
function sourcesOf(daf, lang = 'he') {
  if (lang === 'en') {
    // the english translations, the strip under the page (gemara with its mishnah), then english rashi, then english tosafot
    const en = (list) => (list || []).map((c) => c.en || '').join(' ');
    return [
      S.LANGS.en.display(en(daf.translations)),
      S.LANGS.en.display(en(daf.rashi)),
      S.LANGS.en.display(en(daf.tosafot)),
    ];
  }
  const comments = (list) => (list || []).map((c) => c.dh + ' ' + c.text).join(' ');
  return [
    S.LANGS.he.display((daf.mishnah || '') + ' ' + (daf.gemara || '')),
    S.LANGS.he.display(comments(daf.rashi)),
    S.LANGS.he.display(comments(daf.tosafot)),
  ];
}

// the books of tanach and of the mishnah that are in this library, no commentaries, a place in their index is one verse or one mishnah instead of an amud, so a match opens on its own line
export function loadBooks(rootDir = root) {
  const list = [];
  const namesFile = path.join(rootDir, 'texts', 'names.json');
  if (!fs.existsSync(namesFile)) return list;
  for (const file of Object.values(JSON.parse(fs.readFileSync(namesFile, 'utf8')).books || {})) {
    const at = path.join(rootDir, 'texts', 'b', file + '.json');
    if (!fs.existsSync(at)) continue;
    const text = fs.readFileSync(at, 'utf8');
    // the category stands at the start of the file, so the other two thousand books are not parsed
    if (!/"categories":\["(?:Tanakh","(?:Torah|Prophets|Writings)|Mishnah","Seder [A-Z][a-z]+)"\]/.test(text.slice(0, 500))) continue;
    const book = JSON.parse(text), dapim = [];
    (book.he || []).forEach((chapter, c) => {
      if (Array.isArray(chapter)) chapter.forEach((line, i) => typeof line === 'string' && line.trim() && dapim.push({ dafEn: c + 1 + ':' + (i + 1), line }));
    });
    if (dapim.length) list.push({ title: book.title, he: book.heTitle || '', kind: book.categories[0] === 'Mishnah' ? 'Mishnah' : 'Tanach', edition: book.heV?.title || '', dapim });
  }
  // the names list has its own order, so the tanach is put first
  return list.sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'Tanach' ? -1 : 1));
}
// where the masorah reads a word otherwise than it is written both stand in the line, (written) [read], and a phrase across them would match neither, so the line is listed once as it is read and once as it is written
export function linesOfVerse(place, kind) {
  const line = place.line.replace(/\{[\u05D0-\u05EA]\}/g, ' ');
  if (kind !== 'Tanach' || !/[([]/.test(line)) return [S.LANGS.he.display(line)];
  const read = S.LANGS.he.display(line.replace(/\([^()]*\)/g, ' ')), written = S.LANGS.he.display(line.replace(/\[[^[\]]*\]/g, ' '));
  return S.normalize(read) === S.normalize(written) ? [read] : [read, written];
}
// smaller than the talmud, so fewer files, and pairs start at a lower count b/c a verse is short and the common words are in thousands of them
export const buildBooksIndex = (books) => buildIndex(books, { pairMin: 300, pairBuckets: 64, chunkSize: 128, linesOf: linesOfVerse });

export function buildIndex(tractates, { pairMin, pairBuckets = PAIR_BUCKETS, chunkSize = CHUNK_SIZE, linesOf, lang = 'he' } = {}) {
  // english has no prefix letters and its common words are far more common, so it has no word pairs, a phrase is checked against the text
  if (pairMin === undefined) pairMin = lang === 'en' ? 0 : PAIR_MIN;
  const L = S.LANGS[lang];
  const manifest = {
    version: 2,
    normalizer: S.NORMALIZER_VERSION,
    chunkSize,
    pairMin,
    pairBuckets,
    tractates: [],
    shards: [],
  };
  const words = new Map();
  const chunks = [];
  const texts = []; // [posting, text] for the pair pass
  let place = 0;
  for (const t of tractates) {
    manifest.tractates.push({
      title: t.title,
      he: t.he,
      start: place,
      amudim: t.dapim.map((d) => d.dafEn),
      ...(t.kind ? { kind: t.kind, edition: t.edition } : {}),
    });
    for (const daf of t.dapim) {
      const sources = linesOf ? linesOf(daf, t.kind) : sourcesOf(daf, lang);
      const chunk = Math.floor(place / chunkSize);
      chunks[chunk] ||= [[], [], []];
      sources.forEach((shown, source) => {
        // the text is stored as shown and listed by its normalized words
        chunks[chunk][source][place % chunkSize] = shown;
        const text = L.normalize(shown);
        const posting = place * 4 + source;
        if (text) texts.push([posting, text]);
        for (const word of text ? text.split(' ') : []) {
          for (const form of lang === 'en' ? [word] : S.variants(word)) {
            if (form.length < 2) continue;
            if (!words.has(form)) words.set(form, new Set());
            words.get(form).add(posting);
          }
        }
      });
      place++;
    }
  }
  const shards = new Map();
  for (const [word, set] of words) {
    const key = L.shardKey(word);
    if (!shards.has(key)) shards.set(key, {});
    shards.get(key)[word] = S.encodePostings([...set].sort((a, b) => a - b));
  }
  // left word of a pair can carry front letters like the first word of a search, the right word is listed as written postings come in order b/c texts are in order
  const common = (w) => pairMin > 0 && words.has(w) && words.get(w).size >= pairMin;
  const pairs = new Map();
  for (const [posting, text] of texts) {
    const list = text.split(' ');
    for (let i = 0; i + 1 < list.length; i++) {
      if (!common(list[i + 1])) continue;
      for (const left of S.variants(list[i])) {
        if (!common(left)) continue;
        const key = left + ' ' + list[i + 1];
        let p = pairs.get(key);
        if (!p) pairs.set(key, (p = []));
        if (p[p.length - 1] !== posting) p.push(posting);
      }
    }
  }
  const pairFiles = Array.from({ length: pairBuckets }, () => ({}));
  for (const [key, list] of pairs)
    pairFiles[S.pairBucket(key, pairBuckets)][key] = S.encodePostings(list);
  manifest.shards = [...shards.keys()].sort();
  manifest.amudim = place;
  manifest.words = words.size;
  manifest.pairs = pairs.size;
  return { manifest, shards, chunks, pairFiles };
}

// everything but the manifest goes in a folder named after a hash of its contents, and the manifest names that folder, so a deploy never mixes an old manifest with new files, b/c the old folder stays where it was until its cleaned up
export function writeIndex(index, dir = out) {
  const files = [];
  for (const [key, shard] of index.shards)
    files.push(['w/' + key + '.json', JSON.stringify(shard)]);
  index.pairFiles.forEach((bucket, n) => files.push(['p/' + n + '.json', JSON.stringify(bucket)]));
  index.chunks.forEach((chunk, n) =>
    chunk.forEach((texts, source) => {
      if (texts.length) files.push(['t/' + source + '/' + n + '.json', JSON.stringify(texts)]);
    })
  );
  const hash = crypto.createHash('sha256');
  for (const [rel, text] of files) hash.update(rel + '\n' + text + '\n');
  const folder = hash.digest('hex').slice(0, 12);
  const manifest = { ...index.manifest, dir: folder + '/' };
  fs.rmSync(dir, { recursive: true, force: true });
  for (const sub of ['w', 'p', 't/0', 't/1', 't/2'])
    fs.mkdirSync(path.join(dir, folder, sub), { recursive: true });
  let bytes = 0;
  for (const [rel, text] of files) {
    bytes += text.length;
    fs.writeFileSync(path.join(dir, folder, rel), text);
  }
  const top = JSON.stringify(manifest);
  fs.writeFileSync(path.join(dir, 'manifest.json'), top);
  index.manifest.dir = manifest.dir;
  return bytes + top.length;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const started = Date.now();
  const tractates = loadTractates();
  // the english index (translations) goes next to the hebrew one
  const en = buildIndex(tractates, { lang: 'en' });
  const enBytes = writeIndex(en, path.join(root, 'texts', 'search-en'));
  console.log(
    'english index:',
    en.manifest.amudim,
    'amudim,',
    en.manifest.words,
    'words,',
    en.manifest.shards.length,
    'word files,',
    en.chunks.length,
    'text files,',
    (enBytes / 1e6).toFixed(1),
    'MB'
  );
  const books = buildBooksIndex(loadBooks());
  const bookBytes = writeIndex(books, path.join(root, 'texts', 'search-books'));
  console.log('tanach and mishnah index:', books.manifest.tractates.length, 'books,', books.manifest.amudim, 'lines,', books.manifest.words, 'words,', (bookBytes / 1e6).toFixed(1), 'MB');
  const index = buildIndex(tractates);
  const bytes = writeIndex(index);
  console.log(
    'search index:',
    index.manifest.tractates.length,
    'tractates,',
    index.manifest.amudim,
    'amudim,',
    index.manifest.words,
    'words,',
    index.manifest.pairs,
    'word pairs,',
    index.manifest.shards.length,
    'word files,',
    index.chunks.length,
    'text files,',
    (bytes / 1e6).toFixed(1),
    'MB in',
    ((Date.now() - started) / 1000).toFixed(1) + 's'
  );
}
