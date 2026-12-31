// writes texts/commentary-index.json: for every bavli tractate, the commentaries on it that are in the library (other than rashi and tosafot, which the daf reader already shows) and the amudim each one has comments on, so the daf reader can link to a commentary at the amud being read and never to a place where it has nothing, only reads files `npm run build:texts` already wrote, run: node scripts/build/build-commentary-index.mjs shape: { "Berakhot": [ { "t": "Rashba on Berakhot", "h": "<Hebrew title>", "a": "2a,2b,3a,..." }, ... ], ... }
import fs from 'node:fs';
import path from 'node:path';
import { byDaf } from '../lib/comment-places.mjs';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..'),
  texts = path.join(root, 'texts');
export function buildIndex(names, readBook) {
  const out = {};
  // berakhot is the hand-built reader, so it is not in names.dafs but is a bavli tractate like the rest
  for (const tractate of ['Berakhot', ...Object.keys(names.dafs || {})]) {
    const list = [];
    for (const title of (names.commentaries || {})[tractate] || []) {
      // the reader shows rashi and tosafot itself, and a commentary on the mishnah is not a commentary on the daf
      if (/^(Rashi|Tosafot) on /.test(title) || / on Mishnah /.test(title)) continue;
      const slug = (names.books || {})[title];
      if (!slug) continue;
      const book = readBook(slug);
      const ids = ((book && book.outline) || []).map((o) => o && o.id).filter((id) => /^\d{1,3}[ab]$/.test(id || ''));
      if (!ids.length) continue;
      // a commentary arranged by chapter (Rosh, Yerushalmi-style) got its chapters labelled 1a, 1b, 2a... by the outline builder, and there is no daf 1a in the Bavli, so those labels are not amudim: linking them would open a chapter at the wrong daf, so the commentary is left out of the daf links until chapters can be mapped to dapim (IY-T030)
      if (!byDaf(title, ids)) continue;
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
