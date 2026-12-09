// Writes texts/commentary-index.json: for every Bavli tractate, the commentaries on it that are in the library (other than Rashi and Tosafot, which
// the daf reader already shows) and the amudim each one has comments on, so the daf reader can link to a commentary at the amud being read and
// never to a place where it has nothing. Only reads files `npm run build:texts` already wrote. Run: node scripts/build-commentary-index.mjs
// shape: { "Berakhot": [ { "t": "Rashba on Berakhot", "h": "<Hebrew title>", "a": "2a,2b,3a,..." }, ... ], ... }
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'),
  texts = path.join(root, 'texts');
export function buildIndex(names, readBook) {
  const out = {};
  // Berakhot is the hand-built reader, so it is not in names.dafs but is a Bavli tractate like the rest
  for (const tractate of ['Berakhot', ...Object.keys(names.dafs || {})]) {
    const list = [];
    for (const title of (names.commentaries || {})[tractate] || []) {
      // the reader shows Rashi and Tosafot itself, and a commentary on the Mishnah is not a commentary on the daf
      if (/^(Rashi|Tosafot) on /.test(title) || / on Mishnah /.test(title)) continue;
      const slug = (names.books || {})[title];
      if (!slug) continue;
      const book = readBook(slug);
      const ids = ((book && book.outline) || []).map((o) => o && o.id).filter((id) => /^\d{1,3}[ab]$/.test(id || ''));
      if (!ids.length) continue;
      list.push({ t: title, h: String((book && book.heTitle) || '').replace(/[֑-ׇ]/g, ''), a: ids.join(',') });
    }
    if (list.length) out[tractate] = list;
  }
  return out;
}
if (process.argv[1] && path.resolve(process.argv[1]) === new URL(import.meta.url).pathname) {
  const names = JSON.parse(fs.readFileSync(path.join(texts, 'names.json'), 'utf8'));
  const index = buildIndex(names, (slug) => {
    try {
      return JSON.parse(fs.readFileSync(path.join(texts, 'b', slug + '.json'), 'utf8'));
    } catch {
      return null;
    }
  });
  fs.writeFileSync(path.join(texts, 'commentary-index.json'), JSON.stringify(index));
  const n = Object.values(index).reduce((s, l) => s + l.length, 0);
  console.log('commentary index: ' + Object.keys(index).length + ' tractates, ' + n + ' commentaries, ' + fs.statSync(path.join(texts, 'commentary-index.json')).size + ' bytes');
}
