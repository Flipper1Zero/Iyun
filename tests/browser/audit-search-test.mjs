// header search faults found by the December audit: commentaries that could not be found, Hebrew places, short tractate names, places in other books, and the order of the rows
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { freePort } from '../../scripts/lib/free-port.mjs';
const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright'));
}
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const PORT = await freePort(),
  BASE = 'http://127.0.0.1:' + PORT;
const srv = spawn(process.execPath, ['server.js'], {
  cwd: root,
  env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', IYUN_DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'audit-search-')) },
  stdio: 'ignore',
});
for (let i = 0; i < 50; i++) {
  try {
    if ((await fetch(BASE + '/api/status')).ok) break;
  } catch {}
  await new Promise((r) => setTimeout(r, 200));
}
let fail = 0;
const ok = (n, c, d) => {
  console.log((c ? 'ok   ' : 'FAIL ') + n + (c ? '' : ' ' + (d || '')));
  if (!c) fail++;
};
const b = await chromium.launch();
try {
  const page = await (await b.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' })).newPage();
  await page.goto(BASE + '/index.html#search');
  const ask = async (q, want) => {
    await page.fill('#searchInput', q);
    const read = () => page.evaluate(() => {
      const rows = (label) => [...document.querySelectorAll('#searchResults [aria-label="' + label + '"] a')].map((a) => ({ t: a.querySelector('strong').textContent, s: a.querySelector('small')?.textContent || '', u: a.getAttribute('href') }));
      return { go: rows('Go to'), books: rows('Books'), hint: document.getElementById('searchHint').textContent };
    });
    // the index and a checked place both arrive a moment after typing
    let r;
    for (let i = 0; i < 60; i++) {
      r = await read();
      if (want(r)) return [true, ''];
      await page.waitForTimeout(100);
    }
    return [false, JSON.stringify({ go: r.go.slice(0, 3), books: r.books.slice(0, 6), hint: r.hint })];
  };
  const has = (name) => (r) => r.books.some((x) => x.t.startsWith(name));
  const check = async (n, q, want) => ok(n, ...(await ask(q, want)));
  for (const [q, name] of [['Ohr HaChaim', 'Or HaChaim'], ['אור החיים', 'Or HaChaim'], ['Sforno', 'Sforno'], ['ספורנו', 'Sforno'], ['Kli Yakar', 'Kli Yakar'], ['Maharsha', 'Chidushei Agadot'], ['מהרש"א', 'Chidushei Agadot']])
    await check(q + ' finds the commentary', q, has(name));
  const to = (text, url) => (r) => r.go[0] && r.go[0].t === text && url.test(decodeURIComponent(r.go[0].u));
  await check('BM 59b', 'BM 59b', to('Bava Metzia 59b', /tractate=Bava Metzia&daf=59b/));
  await check('BB is not read as one letter', 'BB 3a', to('Bava Batra 3a', /tractate=Bava Batra&daf=3a/));
  await check('ב"מ נט:', 'ב"מ נט:', to('Bava Metzia 59b', /daf=59b/));
  await check('בראשית א א is chapter and verse', 'בראשית א א', to('Bereishis 1:1', /ref=1&seg=1/));
  await check('תהלים without its yud', 'תהלים כג', to('Tehillim 23', /ref=23/));
  await check('a Hebrew daf and amud is still a daf', 'ברכות ב ב', to('Berachos 2b', /daf=2b/));
  if (fs.existsSync(path.join(root, 'texts/names.json'))) {
    for (const [q, name] of [['Bereishis Rabbah 1:1', 'Bereshit Rabbah'], ['Hilchos Shabbos 1:1', 'Hilchos Shabbos']])
      await check(q + ' shows the book and the place', q, (r) => has(name)(r) && r.go[0]?.t === name + ' 1:1');
  }
  await check('Esther 1:1 lists Esther first and nothing that only has a 1', 'Esther 1:1', (r) => r.books[0]?.t === 'Esther' && !r.books.some((x) => /Volume|Shmuel/.test(x.t)));
  await check('a title that ends in a number is still found by it', 'Radbaz Volume 1', has('Teshuvot HaRadbaz Volume 1'));
  await check('Rambam leads with the Mishneh Torah', 'Rambam', (r) => r.books[0]?.t.startsWith('Mishneh Torah') && r.books.length > 5);
  await check('no book is listed twice', 'Sefer Yetzirah', (r) => r.books.length > 1 && r.books.filter((x) => /Gra Version/.test(x.t)).length === 1);
  // the recorded search cases that still fell short
  const first = (name) => (r) => r.books[0]?.t.startsWith(name);
  for (const [q, name] of [['Rosh Berachos', 'Rosh on Berachos'], ['Rif Berachos', 'Rif on Berachos'], ['Rif on Shabbos', 'Rif on Shabbos'], ['Rashba Kesubos', 'Rashba on Kesubos'], ['Hilkhot Teshuvah', 'Hilchos Teshuvah'], ['Megillas Esther', 'Esther'], ['מגילת אסתר', 'Esther'], ['רש"י', 'Rashi']])
    await check(q + ' lists ' + name + ' first', q, first(name));
  await check('a commentator beside the daf is named in the same spelling', 'Tosafos Berachos 2a', to('Tosafos on Berachos 2a', /tractate=Berakhot&daf=2a/));
  await check('a daf past the end leads to the last one, named as everywhere else', 'Berachos 64b', (r) => /^Open Berachos 64a/.test(r.go[0]?.t || ''));
  await check('a daf of Shekalim leads to the Yerushalmi', 'Shekalim 2a', (r) => /^Shekalim/.test(r.go[0]?.t || '') && /Yerushalmi/.test(decodeURIComponent(r.go[0].u)));
  await check('a Mishnah of Shekalim is not taken for a daf', 'Shekalim 1:1', (r) => r.books.length > 1 && !r.go.some((x) => /^Shekalim \(Talmud Yerushalmi\)$/.test(x.t)));
  // a pasuk or a mishnah is looked up in the library's edition; it used to say "location not verified" for every one
  const says = (text, sub) => (r) => r.go.some((x) => x.t === text && sub.test(x.s));
  const found = /· Checked against the edition in the library$/;
  await check('a pasuk is looked up', 'Bereishis 1:1', says('Bereishis 1:1', found));
  await check('a perek of Tehillim in Hebrew is looked up', 'תהלים כג', says('Tehillim 23', found));
  await check('a mishnah is looked up, and "Mishnah" is said once', 'Mishnah Sanhedrin 10:1', says('Sanhedrin 10:1', /^Mishnah · Checked/));
  await check('a pasuk that does not exist says so', 'Bereishis 1:99', says('Bereishis 1:99', /no line or verse 99/));
  await page.route('**/texts/**', (r) => r.abort());
  await page.route('**/api/**', (r) => r.abort());
  await check('a text that cannot be loaded is not said to be checked, or missing', 'Shoftim 3:4', says('Shoftim 3:4', /^Tanach · verse · The edition could not be checked/));
  await page.unroute('**/texts/**');
  await page.unroute('**/api/**');
  await check('one letter asks for more', 'א', (r) => !r.books.length && /two letters/.test(r.hint));
} finally {
  await b.close();
  srv.kill();
}
console.log(fail ? fail + ' failed' : 'all passed');
process.exitCode = fail ? 1 : 0;
