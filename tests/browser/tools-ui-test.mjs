// study tools page and the home link to it, run: node tests/browser/tools-ui-test.mjs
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
await page.goto(base + '/index.html');
await page.waitForSelector('#toolGrid a');
const link = page.locator('#tools .section-head a');
ok(
  'the home heading link says all study tools',
  (await link.textContent()).trim().startsWith('All study tools')
);
ok('and goes to the tools page', (await link.getAttribute('href')) === 'tools.html');
// if-040: the header's Study tools link goes straight to the tools page, not to a second hub on the home page
ok(
  'the header Study tools link goes to the tools page',
  (await page.locator('nav.nav a[data-i18n="nav.tools"]').getAttribute('href')) === 'tools.html'
);
await page.goto(base + '/tools.html');
// an icon drawn past the edge of its box is cut off there, the line itself has a width too
const cut = await page.evaluate(() => {
  const half = parseFloat(getComputedStyle(document.querySelector('a.tool svg')).strokeWidth) / 2;
  return [...document.querySelectorAll('symbol[id^=icon-]')].filter((s) => {
    const v = s.viewBox.baseVal, g = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    g.setAttribute('viewBox', [v.x, v.y, v.width, v.height].join(' '));
    g.append(...[...s.childNodes].map((n) => n.cloneNode(true)));
    document.body.append(g);
    const b = g.getBBox();
    g.remove();
    return Math.min(b.x - v.x, b.y - v.y, v.x + v.width - b.x - b.width, v.y + v.height - b.y - b.height) < half - 0.01;
  }).map((s) => s.id);
});
ok('no icon is cut off at its edge', cut.length === 0, cut.join());
// the tools page moves like the home page, and only when motion is allowed (system setting and the site's own switch)
{
  const anim = (sel) => page.$eval(sel, (e) => getComputedStyle(e).animationName);
  ok('with reduced motion nothing on the tools page animates', (await anim('.tools-hero h1')) === 'none' && (await anim('.tool-grid > *')) === 'none');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.evaluate(() => (document.documentElement.dataset.uiMotion = 'on'));
  ok(
    'with motion allowed the title, the groups and the tools rise in',
    (await anim('.tools-hero h1')) === 'iy-rise' && (await anim('.section')) === 'iy-rise' && (await anim('.tool-grid > *')) === 'iy-rise'
  );
  const first = page.locator('a.tool').first();
  await first.hover();
  await page.waitForTimeout(600);
  const fill = await first.evaluate((e) => getComputedStyle(e).backgroundSize);
  ok('a tool fills in from the side under the pointer', /^100%/.test(fill), fill);
  await page.mouse.move(0, 0);
  await page.evaluate(() => (document.documentElement.dataset.uiMotion = 'off'));
  ok('with motion effects switched off in the settings nothing animates', (await anim('.tools-hero h1')) === 'none' && (await anim('.tool-grid > *')) === 'none');
  await page.emulateMedia({ reducedMotion: 'reduce' });
}
// IF-040: the tools page has a skip link, and it is the first thing a keyboard reaches and it is hidden until then
await page.keyboard.press('Tab');
ok(
  'the tools page has a skip link to the main part that shows on the first Tab',
  await page.evaluate(() => {
    const a = document.activeElement;
    return !!a && a.classList.contains('skip-link') && a.getAttribute('href') === '#main' && a.getBoundingClientRect().top >= 0;
  })
);
const hrefs = await page.$$eval('main a.tool', (as) => as.map((a) => a.getAttribute('href')));
const toolIcons = await page.$$eval('main a.tool', (as) => as.map((a) => a.querySelector('use')?.getAttribute('href') + ' ' + a.querySelector('strong').textContent.trim()));
const iconUsers = {};
toolIcons.forEach((t) => { const [id, ...name] = t.split(' '); (iconUsers[id] = iconUsers[id] || []).push(name.join(' ')); });
ok('no two tools share an icon', Object.values(iconUsers).every((v) => v.length === 1), JSON.stringify(Object.values(iconUsers).filter((v) => v.length > 1)));
ok(
  'the reader shortcuts are limited to flowcharts and audio, partner and group study share a card',
  ['chavruta.html', 'notes.html', 'plans.html', 'sets.html', 'chazarah.html'].every((h) => hrefs.includes(h)) &&
    hrefs.filter((h) => /tool=/.test(h)).map(h => h.split('tool=')[1]).join() === 'flowcharts,sync',
  hrefs.join()
);
ok(
  'the newer tools are listed',
  ['chiddush.html', 'bechina.html', 'board.html'].every((h) => hrefs.includes(h)) &&
    (await page.$$eval('.tool-pair > a + a', list => list.map(a => a.getAttribute('href')))).join() === 'flowchart.html,chavruta.html#chaburahs,journal.html,write.html,selftest.html'
);
// IF-049: the markup page's control centre button is a symbol, so it needs a real name
await page.goto(base + '/markup.html');
ok(
  'the markup page names its settings button',
  (await page.locator('#controlToggle').getAttribute('aria-label')) === 'Control Center'
);
// IF-049: words can be marked from the keyboard, one tab stop for the text, arrows between words
await page.waitForSelector('#text .w');
ok('the text has one tab stop', (await page.locator('#text .w[tabindex="0"]').count()) === 1);
await page.locator('#text .w[tabindex="0"]').focus();
await page.keyboard.press('1');
await page.keyboard.press('ArrowLeft');
const second = await page.evaluate(() => document.activeElement.dataset.key);
ok('the left arrow moves to the next word', second === 'v1w1', second);
await page.keyboard.press('Enter');
ok('Enter marks the word with the chosen color', (await page.locator('#text .w[data-key="v1w1"]').getAttribute('data-cat')) !== null);
ok('the page no longer calls itself a prototype', !/prototype/i.test(await page.locator('.page-foot').textContent()));
await page.goto(base + '/tools.html');
const broken = [];
for (const h of new Set(hrefs.map((x) => x.split(/[?#]/)[0]))) {
  const r = await page.request.get(base + '/' + h);
  if (r.status() !== 200) broken.push(h);
}
ok('every listed page exists', broken.length === 0, broken.join());
const over = await page.evaluate(
  () => document.documentElement.scrollWidth - document.documentElement.clientWidth
);
ok('no sideways scroll at 375px', over <= 0, over + 'px');
ok('no script errors or failed files', errs.length === 0, errs.join(' | '));
await b.close();
srv.close();
console.log(fail ? fail + ' failed' : 'all passed');
process.exit(fail ? 1 : 0);
