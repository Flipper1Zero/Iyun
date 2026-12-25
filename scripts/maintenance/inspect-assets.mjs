// count files and raw bytes only, b/c this is not a network or browser timing measurement
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import clientPaths from '../lib/client-paths.cjs';
const { clientPath } = clientPaths;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const pages = ['index.html', 'gemara.html', 'book.html', 'limud-yomi.html', 'chazarah.html'];
const read = (file) => fs.readFileSync(clientPath(root, file), 'utf8');
function summarize(files) {
  const unique = [...new Set(files)];
  return {
    files: unique.length,
    bytes: unique.reduce((n, f) => n + fs.statSync(clientPath(root, f)).size, 0),
  };
}
const report = pages.map((page) => {
  const html = read(page);
  const refs = [...html.matchAll(/<(?:script|link)\b[^>]*?(?:src|href)="([^"?#]+\.(?:js|css))[^"]*"/g)]
    .map((m) => m[1]).filter((s) => !/^(?:https?:)?\/\//.test(s));
  const dynamic = page === 'gemara.html'
    ? [...read('daf-loader.js').matchAll(/load\('([\w./-]+\.js)'\)/g)].map((m) => m[1])
    : [];
  return {
    page,
    javascript: summarize(refs.filter((f) => f.endsWith('.js'))),
    css: summarize(refs.filter((f) => f.endsWith('.css'))),
    loaderCandidates: summarize(dynamic),
  };
});
const precache = [...read('sw.js').match(/var PRECACHE = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)]
  .map((m) => m[1]).filter((f) => f !== './' && !f.startsWith('texts/'));
console.log(JSON.stringify({ pages: report, trackedPrecache: summarize(precache) }, null, 2));
