// tests the Limud Yomi page: every daily cycle for one day in five sections with the owner's drawings, the readings link only to texts the library has, the day can move, cycles worked out on the device still answer past the end of the saved calendar, run: node tests/browser/limud-yomi-test.mjs (needs the built library + playwright)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { freePort } from '../../scripts/lib/free-port.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  console.error('Playwright is not installed.');
  process.exit(1);
}
const calFile = path.join(root, 'texts/calendar.json');
if (!fs.existsSync(calFile)) {
  console.error('The library is missing. Run: npm run build');
  process.exit(1);
}
const cal = JSON.parse(fs.readFileSync(calFile, 'utf8'));
let failed = 0,
  total = 0;
function ok(name, condition, detail = '') {
  total++;
  if (!condition) failed++;
  console.log((condition ? '  ✓ ' : '  ✗ ') + name + (!condition && detail ? '  → ' + detail : ''));
}
const DAY = '2026-12-21'; // 11 Tevet 5787
const idx = Math.round((Date.parse(DAY) - Date.parse(cal.start)) / 864e5);
const PORT = await freePort(),
  BASE = 'http://127.0.0.1:' + PORT,
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'ly-'));
const srv = spawn(process.execPath, ['server.js'], {
  cwd: root,
  env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', IYUN_DATA_DIR: data },
  stdio: 'ignore',
});
for (let i = 0; i < 50; i++) {
  try {
    if ((await fetch(BASE + '/api/status')).ok) break;
  } catch {}
  await new Promise((r) => setTimeout(r, 200));
}
const browser = await chromium.launch();
async function open(day) {
  const ctx = await browser.newContext({ serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.clock.install({ time: new Date(day + 'T12:00:00') });
  await page.goto(BASE + '/limud-yomi.html');
  await page.waitForFunction(() => !document.getElementById('ldStatus').hasAttribute('data-loading') && /readings/.test(document.getElementById('ldStatus').textContent));
  return { ctx, page, errors };
}
const rows = (page) =>
  page.$$eval('#ldGroups .ly-row', (rs) =>
    Object.fromEntries(rs.map((r) => [r.querySelector('.ly-name').textContent, { text: r.querySelector('.ly-ref').textContent, href: r.getAttribute('href') || '' }]))
  );
const ORDER = 'Daf Yomi|Amud Yomi|Yerushalmi Yomi|Daf a Week|Mishnah Yomi|Weekly Parsha|Tanach Yomi|Nach Yomi|Tehillim|Rambam, 1 Chapter|Rambam, 3 Chapters|Halacha Yomit|Aruch HaShulchan Yomi|Tanya Yomi';
const DRAWINGS = { 'Daf Yomi': 'gemara', 'Amud Yomi': 'amud', 'Yerushalmi Yomi': 'jerusalem', 'Daf a Week': 'week', 'Mishnah Yomi': 'mishnah', 'Weekly Parsha': 'torah', 'Tanach Yomi': 'luchos', 'Nach Yomi': 'nach', Tehillim: 'harp', 'Rambam, 1 Chapter': 'perek1', 'Rambam, 3 Chapters': 'perek3', 'Halacha Yomit': 'scale', 'Aruch HaShulchan Yomi': 'table', 'Tanya Yomi': 'candle' };
try {
  const { ctx, page, errors } = await open(DAY);
  let r = await rows(page);
  // five sections, each a heading with a count and a list of rows: drawing, name, reading, arrow
  ok('the cycles are in five sections with headings and counts', (await page.$$eval('#ldGroups .ly-sec', (ss) => ss.map((x) => x.querySelector('h2').textContent + ':' + x.querySelector('.ly-count').textContent + ':' + x.querySelectorAll('.ly-row').length))).join('|') === 'Gemara:4 cycles:4|Mishnah:1 cycle:1|Torah & Tanach:4 cycles:4|Halacha:4 cycles:4|Chassidus:1 cycle:1');
  ok('the cycles are in order', (await page.$$eval('#ldGroups .ly-name', (h) => h.map((x) => x.textContent))).join('|') === ORDER);
  ok('Shnayim Mikra is gone, the Weekly Parsha row covers it', !/Shnayim/.test(await page.textContent('#ldGroups')));
  ok('no Daily, Weekly or Monthly tags', !/\b(Daily|Weekly|Monthly)\b/.test((await page.$$eval('#ldGroups .ly-row', (rs) => rs.map((r) => r.textContent.replace(r.querySelector('.ly-name').textContent, '')).join(' ')))));
  ok('every row carries its own drawing, as a mask in the accent colour', await page.$$eval('#ldGroups .ly-row', (rs, D) => rs.every((r) => { const i = r.querySelector('.ly-ic'), n = r.querySelector('.ly-name').textContent, cs = getComputedStyle(i); return i.getAttribute('data-icon') === D[n] && i.offsetWidth === 24 && new RegExp('icons/' + D[n] + '\\.png').test(cs.webkitMaskImage || cs.maskImage) && cs.backgroundColor !== 'rgba(0, 0, 0, 0)'; }), DRAWINGS));
  ok('every drawing file loads', (await page.evaluate(async (D) => (await Promise.all(Object.values(D).map((n) => fetch('icons/' + n + '.png').then((r) => r.ok && /image\/png/.test(r.headers.get('content-type') || ''))))).every(Boolean), DRAWINGS)));
  ok('a row holds its heading in a block, not in a span', (await page.$$('#ldGroups span h3')).length === 0);
  ok('every row has an arrow and opens something', await page.$$eval('#ldGroups .ly-row', (rs) => rs.length === 14 && rs.every((r) => r.tagName === 'A' && r.getAttribute('href') && r.querySelector('svg.ly-go'))));
  ok('two columns on a wide screen', await page.$$eval('#ldGroups .ly-sec:first-child .ly-row', (rs) => rs.length === 4 && rs[0].offsetTop === rs[1].offsetTop && rs[1].offsetLeft >= rs[0].offsetLeft + rs[0].offsetWidth));
  ok('no intro line, sources line or visible count', await page.evaluate(() => !document.querySelector('.tools-hero p') && !document.querySelector('.limud-sources') && document.getElementById('ldStatus').classList.contains('visually-hidden')));
  ok('the page is called Daily Learning', (await page.textContent('h1')) === 'Daily Learning' && /^Daily Learning/.test(await page.title()));
  ok('the Shulchan Arukh, which the live site does not carry, opens at Sefaria and says so', await page.$$eval('#ldGroups .ly-row', (cs) => cs.some((c) => /^https:\/\/www\.sefaria\.org\/Shulchan_Arukh%2C_Orach_Chayim\.\d+$/.test(c.getAttribute('href')) && /on Sefaria/.test(c.textContent) && c.rel === 'noopener')));
  ok('the site spellings are used', !/Tanakh|Halakhah|Arukh HaShulchan|Psalms|Jerusalem Talmud/.test(await page.textContent('#ldGroups')), await page.textContent('#ldGroups'));
  ok('every cycle has a row', Object.keys(r).length === 14, Object.keys(r).join(', '));
  ok('the date shows the civil and the Hebrew date', /Monday, December 21, 2026\s*11 Tevet 5787/.test(await page.textContent('#ldDate')), await page.textContent('#ldDate'));
  ok('Daf Yomi is the calendar daf and opens it in the reader', r['Daf Yomi'].text === cal.daf[idx] && r['Daf Yomi'].href.startsWith('gemara.html?tractate=') && /daf=\d+a$/.test(r['Daf Yomi'].href), JSON.stringify(r['Daf Yomi']));
  ok('Mishnah Yomi is the calendar reading', r['Mishnah Yomi'].text === cal.mishnah[idx] && /Mishnah/.test(r['Mishnah Yomi'].href), JSON.stringify(r['Mishnah Yomi']));
  ok('monthly Tehillim on 11 Tevet is Tehillim 60 to 65 (the printed and Hebcal division)', r['Tehillim'].text === 'Tehillim 60 to 65' && /name=Tehillim.*ref=60/.test(r['Tehillim'].href), JSON.stringify(r['Tehillim']));
  ok('Nach Yomi and Amud Yomi are worked out on the device', /\d/.test(r['Nach Yomi'].text) && /\d+[ab]/.test(r['Amud Yomi'].text));
  for (const [name, key] of [['Daf a Week', 'dafWeek'], ['Yerushalmi Yomi', 'yerushalmi'], ['Tanach Yomi', 'tanakh'], ['Rambam, 1 Chapter', 'rambam'], ['Rambam, 3 Chapters', 'rambam3'], ['Halacha Yomit', 'halakhahYomit'], ['Aruch HaShulchan Yomi', 'arukhHaShulchan'], ['Tanya Yomi', 'tanya']])
    ok(name + ' shows the calendar reading for the day', !!cal[key] && !!cal[key][idx] && r[name].text.replace(' · on Sefaria ↗', '') === cal[key][idx].replace(/^Jerusalem Talmud /, 'Yerushalmi ').replace(/^Arukh HaShulchan/, 'Aruch HaShulchan'), JSON.stringify([key, cal[key] && cal[key][idx], r[name]]));
  ok('the weekly parasha is the coming Shabbat', /Vayechi/.test(r['Weekly Parsha'].text), JSON.stringify(r['Weekly Parsha']));
  ok('the page uses the study tools page frame (hero band, shell) and has no side list', await page.evaluate(() => !!document.querySelector('body.tools-page header.tools-hero h1') && !!document.querySelector('main > .shell') && !document.getElementById('ldSide')));
  ok('the only card that leaves Iyun is the Shulchan Arukh one', (await page.$$eval('#ldGroups a.ly-row[href]', (a) => a.filter((x) => /^https?:/.test(x.getAttribute('href'))).map((x) => x.querySelector('.ly-name').textContent))).join() === 'Halacha Yomit');
  ok('the parsha row opens with Rashi', /name=Bereishit&.*ref=47&seg=28&com=Rashi$/.test(r['Weekly Parsha'].href), r['Weekly Parsha'].href);
  await page.click('#ldNext');
  r = await rows(page);
  ok('the next day moves the date and the daf', /Tuesday, December 22, 2026\s*12 Tevet 5787/.test(await page.textContent('#ldDate')) && r['Daf Yomi'].text === cal.daf[idx + 1], JSON.stringify(r['Daf Yomi']));
  ok('and the Tehillim portion with it', r['Tehillim'].text === 'Tehillim 66 to 68');
  await page.click('#ldToday');
  ok('Today comes back', /December 21, 2026/.test(await page.textContent('#ldDate')));
  ok('no script errors', errors.length === 0, errors.join(' | '));
  await ctx.close();
  // the 29th of a 29-day month joins the 29th and 30th portions
  const j = await open('2027-01-08'); // 29 Tevet 5787, Tevet has 29 days
  const jr = await rows(j.page);
  ok('the 29th of a 29-day month joins the 29th and 30th portions', /Tehillim 140 to 150/.test(jr['Tehillim'].text), JSON.stringify(jr['Tehillim']));
  await j.ctx.close();
  // past the end of the saved calendar
  const far = await open('2029-03-05');
  const fr = await rows(far.page);
  ok('past the saved calendar the calendar cycles say so and the computed ones still answer', fr['Daf Yomi'].text === 'Not published for this day' && /\d/.test(fr['Nach Yomi'].text) && /Tehillim/.test(fr['Tehillim'].text), JSON.stringify([fr['Daf Yomi'], fr['Nach Yomi'], fr['Tehillim']]));
  ok('no script errors past the calendar', far.errors.length === 0, far.errors.join(' | '));
  await far.ctx.close();
  // the home page link, and a phone
  const ctx2 = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 390, height: 800 } });
  const p2 = await ctx2.newPage();
  await p2.goto(BASE + '/index.html');
  ok('the home Limud Yomi header links here', (await p2.getAttribute('#daily .section-head a', 'href')) === 'limud-yomi.html');
  await p2.goto(BASE + '/limud-yomi.html');
  await p2.waitForSelector('.ly-row');
  ok('on a phone nothing overflows sideways', await p2.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  ok('on a phone the list is one column', await p2.$$eval('#ldGroups .ly-sec:first-child .ly-row', (rs) => rs[1].offsetTop >= rs[0].offsetTop + rs[0].offsetHeight - 1));
  await ctx2.close();
  // the older daf yomi page is gone, and nothing on the site still points at it
  ok('the old Daf Yomi page answers 404', (await fetch(BASE + '/daf-yomi.html')).status === 404);
  const left = ['src/pages', 'src/js', 'worker', 'sitemap.xml', 'sw.js'].flatMap((d) => (fs.statSync(path.join(root, d)).isDirectory() ? fs.readdirSync(path.join(root, d)).map((f) => d + '/' + f) : [d])).filter((f) => /\.(html|js|xml)$/.test(f) && /daf-(yomi|zmanim)\.(html|js|css)|shnayimMikra/.test(fs.readFileSync(path.join(root, f), 'utf8')));
  ok('no page, script or listing names it', left.length === 0, left.join(', '));
  const ctxNav = await browser.newContext({ serviceWorkers: 'block' });
  const pNav = await ctxNav.newPage();
  await pNav.goto(BASE + '/index.html');
  ok('the daily learning section links to the current daf', (await pNav.getAttribute('#todayDaf', 'href')).includes('.html') && (await pNav.textContent('#todayDaf')).includes('Daf Yomi'));
  ok('the header menu stays short and does not repeat the daily learning links', (await pNav.$$eval('.iy-head a[href="limud-yomi.html"], .iy-head a[href="chavruta.html"]', (a) => a.length)) === 0);
  for (const f of ['about', 'notes', 'chavruta', 'privacy', 'terms', 'review']) {
    await pNav.goto(BASE + '/' + f + '.html');
    ok(f + ' page has the site header with the Library link', (await pNav.$$eval('header a[href="index.html#library"]', (a) => a.length)) >= 1);
  }
  await ctxNav.close();
  // on the hebrew interface the english counts and dates keep their word order: the number is to the left of its word
  const ctxHe = await browser.newContext({ serviceWorkers: 'block' });
  const pHe = await ctxHe.newPage();
  await pHe.goto(BASE + '/limud-yomi.html');
  await pHe.waitForSelector('.ly-row');
  const numberFirst = () =>
    pHe.evaluate(() =>
      ['.ly-count', '#ldHebrew'].every((q) => {
        const t = document.querySelector(q).firstChild, at = (from, to) => { const g = document.createRange(); g.setStart(t, from); g.setEnd(t, to); return g.getBoundingClientRect().left; };
        return at(0, 1) < at(t.length - 1, t.length);
      })
    );
  await pHe.evaluate(() => (document.documentElement.dir = 'rtl'));
  ok('right to left, "4 cycles" and the Hebrew date keep their order', await numberFirst());
  await ctxHe.close();
  // with less motion asked for, every row is simply there, scrolled into view or not
  const ctx3 = await browser.newContext({ serviceWorkers: 'block', reducedMotion: 'reduce' });
  const p3 = await ctx3.newPage();
  await p3.goto(BASE + '/limud-yomi.html');
  await p3.waitForSelector('.ly-row');
  ok('with reduced motion every row shows at once', await p3.$$eval('#ldGroups .ly-row', (rs) => rs.length === 14 && rs.every((x) => getComputedStyle(x).opacity === '1')));
  await ctx3.close();
  // with motion, the sections come in as they scroll into view
  const ctx4 = await browser.newContext({ serviceWorkers: 'block', reducedMotion: 'no-preference', viewport: { width: 1280, height: 700 } });
  const p4 = await ctx4.newPage();
  await p4.goto(BASE + '/limud-yomi.html');
  await p4.waitForSelector('.ly-row');
  // the last section has not been scrolled to yet, and a printed page still has to show it
  await p4.emulateMedia({ media: 'print' });
  ok('printed before scrolling, every section shows', await p4.$$eval('#ldGroups .ly-row, #ldGroups h2', (xs) => xs.length === 19 && xs.every((x) => getComputedStyle(x).opacity === '1')));
  await p4.emulateMedia({ media: 'screen' });
  await p4.evaluate(() => document.querySelector('.ly-sec:last-child').scrollIntoView());
  await p4.waitForFunction(() => document.querySelector('.ly-sec:last-child').classList.contains('in'), null, { timeout: 5000 });
  await p4.waitForTimeout(1500);
  ok('with motion, a section scrolled into view comes in and its rows end fully shown', await p4.$$eval('.ly-sec:last-child .ly-row', (rs) => rs.length === 1 && rs.every((x) => getComputedStyle(x).opacity === '1')));
  await ctx4.close();
} catch (e) {
  ok('the browser checks ran to the end', false, String(e.message || e).split('\n')[0]);
} finally {
  await browser.close();
  srv.kill();
  fs.rmSync(data, { recursive: true, force: true });
}
console.log(failed ? `\n${failed} of ${total} checks failed` : `\nAll ${total} checks passed`);
process.exit(failed ? 1 : 0);
