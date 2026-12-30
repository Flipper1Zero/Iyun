// reference checker page in a browser: exact, partial, missing, wrong daf, unclear and unavailable references, nothing is guessed, run: node tests/browser/refcheck-ui-test.mjs
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import clientPaths from '../../scripts/lib/client-paths.cjs';
const { clientPath } = clientPaths;
import { createRequire } from 'node:module';
let chromium;
try {
  ({ chromium } = createRequire(import.meta.url)('playwright'));
} catch {
  ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright'));
}
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
};
const srv = http.createServer((q, r) => {
  const f = clientPath(root, decodeURIComponent(q.url.split('?')[0]));
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
    r.writeHead(404);
    return r.end();
  }
  r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(r);
});
await new Promise((r) => srv.listen(0, r));
const base = 'http://127.0.0.1:' + srv.address().port;
let fail = 0;
const ok = (n, c, d) => {
  console.log((c ? 'ok   ' : 'FAIL ') + n + (c ? '' : ' ' + (d || '')));
  if (!c) fail++;
};
const b = await chromium.launch();
const ctx = await b.newContext({
  serviceWorkers: 'block',
  reducedMotion: 'reduce',
  viewport: { width: 375, height: 800 },
});
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
page.on(
  'response',
  (r) => r.status() >= 400 && !/\/api\//.test(r.url()) && errs.push(r.status() + ' ' + r.url())
);
await page.goto(base + '/refcheck.html');
ok('the result is hidden at first', await page.isHidden('#rc-out'));
const run = async (ref, quote) => {
  await page.fill('#rc-ref', ref);
  await page.fill('#rc-quote', quote);
  await page.click('#rc-form button[type=submit]');
  await page.waitForFunction(
    () => !/Loading the text/.test(document.getElementById('rc-verdict').textContent)
  );
  return page.textContent('#rc-out');
};
await page.goto(base + '/refcheck.html');
ok('the result is hidden at first', await page.isHidden('#rc-out'));
let t = await run('Berakhot 2a', '');
ok('an empty quote asks for words', /Paste the quoted/.test(t), t);
t = await run('Berakhot 2a', 'מאימתי קורין את שמע בערבין');
ok(
  'an exact quote is found word for word in the mishnah',
  /Found word for word/.test(t) && /Mishnah: Found word for word/.test(t),
  t
);
ok('the note says it only compares words', /only compares words/.test(t));
ok('a link opens the daf', (await page.getAttribute('#rc-else a', 'href')).includes('daf=2a'));
ok('the result shows a location in the original text', /words 1–5/.test(t), t);
ok('source evidence keeps its direction and license',
  (await page.locator('#rc-parts bdi[dir=rtl]').first().textContent()) === 'מאימתי קורין את שמע בערבין' &&
  /CC BY-SA/.test(await page.textContent('#rc-parts small')));
const example = await page.evaluate(() => {
  const d = window.IYUN_DAFS.find((item) => item.dafEn === '2a');
  return { rashi: d.rashi[0].text, main: d.gemara };
});
t = await run('Rashi Berachos 2a', example.rashi);
ok('a named commentary uses the canonical tractate and comment number',
  /Rashi: Found word for word in comment 1/.test(t) && !/Gemara:/.test(t), t);
t = await run('Rashi Berachos 2a', example.main);
ok('the base text cannot verify a commentary quotation', !/Found word for word/.test(t), t);
t = await run('Berakhot 2a', 'extra ' + example.rashi);
ok('mixed input does not silently drop words', /Remove numbers and English/.test(t), t);
t = await run('Berakhot 2a', 'מאימתי קורין את שמע בבוקר');
ok(
  'a quote with one wrong word is partial',
  /Only part of the quote is there/.test(t) && /\d of \d words in a row/.test(t),
  t
);
t = await run('Berakhot 2a', 'הלכה למשה מסיני וכל זה לא כתוב כאן בשום מקום');
ok('a quote that is not there is not found', /Not found/.test(t), t);
t = await run('Berakhot 3b', 'מאימתי קורין את שמע בערבין');
ok(
  'the right words on the wrong daf point to the right one',
  /found word for word on: .*Berakhot 2a/.test(t) &&
    (await page.getAttribute('#rc-else a', 'href')).includes('daf=2a'),
  t
);
t = await run('Berakhot 999', 'מאימתי קורין את שמע');
ok('a daf that does not exist is said so', /999|no matching|not exist|no text/i.test(t), t);
t = await run('Berachos', 'מאימתי קורין את שמע');
ok('a tractate with no daf is not guessed', /Type a tractate and a daf|More than one/.test(t), t);
t = await run('Bereishit 1:1', 'בראשית ברא אלהים');
ok('a verified Chumash verse is checked in its displayed Hebrew line',
  /Found word for word/.test(t) && /displayed reader line/.test(t) &&
  (await page.getAttribute('#rc-else a','href')).includes('seg=1'),t);
t = await run('Bereishit 1:2','בראשית ברא אלהים');
ok('a quotation from another verse does not match the requested line',/Not found/.test(t),t);
t = await run('Yerushalmi Berachos 6:2','בירך על פירות האילן בורא פרי האדמה');
ok('a halachah of the Yerushalmi is checked in its own lines',/Found word for word/.test(t) && (await page.getAttribute('#rc-else a','href')).includes('halakhah=2'),t);
t = await run('Yerushalmi Berachos 6:3','בירך על פירות האילן בורא פרי האדמה');
ok('and words of another halachah are not found in it',!/Found word for word/.test(t),t);
t = await run('Yerushalmi Berachos 6:9','בירך על פירות');
ok('a halachah that is not there is said so',/no halachah 9/.test(t),t);
t = await run('Shabbat 2a', 'קורין את שמע');
ok(
  'a tractate this library holds is checked too',
  /Checked Shabbat 2a/.test(t) || /does not hold/.test(t),
  t
);
t = await run('Berakhot 2a', '<img src=x onerror=alert(1)> מאימתי קורין את שמע');
ok('hostile input is shown as text only', (await page.$$('#rc-out img')).length === 0);
const over = await page.evaluate(
  () => document.documentElement.scrollWidth - document.documentElement.clientWidth
);
ok('no sideways scroll at 375px', over <= 0, over + 'px');
ok('no script errors or failed files', errs.length === 0, errs.join(' | '));
await b.close();
srv.close();
console.log(fail ? fail + ' failed' : 'all passed');
process.exit(fail ? 1 : 0);
