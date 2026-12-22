// tests the Limud Yomi page: every daily cycle for one day, the readings link only to texts the library has, the day can move, cycles worked out on the device still answer past the end of the saved calendar, run: node tests/browser/limud-yomi-test.mjs (needs the built library + playwright)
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
  page.$$eval('#ldGroups .limud-card', (rs) =>
    Object.fromEntries(
      rs.map((r) => [r.querySelector('h3').textContent, { text: r.querySelector('.limud-ref').textContent, href: r.tagName === 'A' ? r.getAttribute('href') || '' : '' }])
    )
  );
try {
  const { ctx, page, errors } = await open(DAY);
  let r = await rows(page);
  // the readings are the home page's cards (icon, kind of text, cycle, portion), not a list
  ok('each reading is a home-page style card with an icon and a kind of text', await page.$$eval('#ldGroups .limud-card', (cs) => cs.length === 15 && cs.every((c) => c.classList.contains('daily-item') && c.querySelector('.meta svg.cycle-icon use, .meta .meta-icon') && c.querySelector('.meta span:last-child').textContent.trim() && c.querySelector('h3'))));
  ok('every cycle has a symbol that draws', await page.$$eval('#ldGroups .limud-card .meta', (m) => m.every((x) => { const u = x.querySelector('svg.cycle-icon use'); if (u) return !!document.querySelector(u.getAttribute('href')); const i = x.querySelector('.meta-icon'); return !!i && i.getBoundingClientRect().width > 0 && /icons\/(gemara|mishnah|torah)\.png/.test(getComputedStyle(i).webkitMaskImage || getComputedStyle(i).maskImage); })));
  ok('every card has an arrow and opens something', await page.$$eval('#ldGroups .limud-card', (cs) => cs.length === 15 && cs.every((c) => c.tagName === 'A' && c.querySelector('svg.arrow'))));
  ok('no section headings, intro line, sources line or visible count', await page.evaluate(() => !document.querySelector('#ldGroups h2') && !document.querySelector('.tools-hero p') && !document.querySelector('.limud-sources') && document.getElementById('ldStatus').classList.contains('visually-hidden')));
  ok('the page is called Daily Learning', (await page.textContent('h1')) === 'Daily Learning' && /^Daily Learning/.test(await page.title()));
  ok('the cycles the home page shows carry its logos', await page.$$eval('#ldGroups .limud-card', (cs) => ['Daf Yomi:gemara', 'Mishnah Yomi:mishnah', 'Weekly Parsha:torah', 'Shnayim Mikra V’Echad Targum:torah'].every((x) => { const [n, i] = x.split(':'); const c = cs.find((y) => y.querySelector('h3').textContent === n); return c && c.querySelector('.meta-icon')?.getAttribute('data-icon') === i; })));
  ok('each kind of text is its own block and every row is full', await page.$$eval('.limud-grid', (g) => g.map((x) => x.children.length).join() === '4,2,2,3,4' && (() => { const w = document.querySelector('.limud-board').getBoundingClientRect().width; const rows = {}; g.forEach((x) => { const r = x.getBoundingClientRect(); rows[Math.round(r.top)] = (rows[Math.round(r.top)] || 0) + r.width; }); return Object.values(rows).every((s) => s > w - 20); })()));
  ok('the Shulchan Arukh, which the live site does not carry, opens at Sefaria and says so', await page.$$eval('#ldGroups .limud-card', (cs) => cs.some((c) => /^https:\/\/www\.sefaria\.org\/Shulchan_Arukh%2C_Orach_Chayim\.\d+$/.test(c.getAttribute('href')) && /on Sefaria/.test(c.textContent) && c.rel === 'noopener')));
  ok('the site spellings are used', !/Tanakh|Halakhah|Arukh HaShulchan|Psalms|Jerusalem Talmud/.test(await page.textContent('#ldGroups')), await page.textContent('#ldGroups'));
  ok('every cycle has a row', Object.keys(r).length === 15, Object.keys(r).join(', '));
  ok('the date shows the civil and the Hebrew date', /Monday, December 21, 2026\s*11 Tevet 5787/.test(await page.textContent('#ldDate')), await page.textContent('#ldDate'));
  ok('Daf Yomi is the calendar daf and opens it in the reader', r['Daf Yomi'].text === cal.daf[idx] && r['Daf Yomi'].href.startsWith('gemara.html?tractate=') && /daf=\d+a$/.test(r['Daf Yomi'].href), JSON.stringify(r['Daf Yomi']));
  ok('Mishnah Yomi is the calendar reading', r['Mishnah Yomi'].text === cal.mishnah[idx] && /Mishnah/.test(r['Mishnah Yomi'].href), JSON.stringify(r['Mishnah Yomi']));
  ok('monthly Tehillim on 11 Tevet is Tehillim 60 to 65 (the printed and Hebcal division)', r['Tehillim'].text === 'Tehillim 60 to 65' && /name=Tehillim.*ref=60/.test(r['Tehillim'].href), JSON.stringify(r['Tehillim']));
  ok('Nach Yomi and Amud Yomi are worked out on the device', /\d/.test(r['Nach Yomi'].text) && /\d+[ab]/.test(r['Amud Yomi'].text));
  for (const [name, key] of [['Daf a Week', 'dafWeek'], ['Yerushalmi Yomi', 'yerushalmi'], ['Tanach Yomi', 'tanakh'], ['Rambam, 1 Chapter', 'rambam'], ['Rambam, 3 Chapters', 'rambam3'], ['Halacha Yomit', 'halakhahYomit'], ['Aruch HaShulchan Yomi', 'arukhHaShulchan'], ['Tanya Yomi', 'tanya']])
    ok(name + ' shows the calendar reading for the day', !!cal[key] && !!cal[key][idx] && r[name].text.replace(' · on Sefaria ↗', '') === cal[key][idx].replace(/^Jerusalem Talmud /, 'Yerushalmi ').replace(/^Arukh HaShulchan/, 'Aruch HaShulchan'), JSON.stringify([key, cal[key] && cal[key][idx], r[name]]));
  ok('the weekly parasha is the coming Shabbat', /Vayechi/.test(r['Weekly Parsha'].text), JSON.stringify(r['Weekly Parsha']));
  ok('the cycles are grouped by sefer', (await page.$$eval('#ldGroups h3', (h) => h.map((x) => x.textContent))).join('|') === 'Daf Yomi|Daf a Week|Yerushalmi Yomi|Amud Yomi|Weekly Parsha|Shnayim Mikra V’Echad Targum|Mishnah Yomi|Tanya Yomi|Tehillim|Tanach Yomi|Nach Yomi|Rambam, 1 Chapter|Rambam, 3 Chapters|Halacha Yomit|Aruch HaShulchan Yomi');
  ok('the page uses the study tools page frame (hero band, shell) and has no side list', await page.evaluate(() => !!document.querySelector('body.tools-page header.tools-hero h1') && !!document.querySelector('main > .shell') && !document.getElementById('ldSide')));
  ok('the only card that leaves Iyun is the Shulchan Arukh one', (await page.$$eval('#ldGroups a.limud-card', (a) => a.filter((x) => /^https?:/.test(x.getAttribute('href'))).map((x) => x.querySelector('h3').textContent))).join() === 'Halacha Yomit');
  ok('the parsha cards open with Rashi', await page.$$eval('#ldGroups a.limud-card', (a) => a.some((x) => /name=Bereishit&.*ref=47&seg=28&com=Rashi$/.test(x.getAttribute('href'))) && a.some((x) => /^daf-yomi\.html(\?week=[\d-]+)?#shnayimMikra$/.test(x.getAttribute('href')))));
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
  await p2.waitForSelector('.limud-card');
  ok('on a phone nothing overflows sideways', await p2.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await ctx2.close();
} catch (e) {
  ok('the browser checks ran to the end', false, String(e.message || e).split('\n')[0]);
} finally {
  await browser.close();
  srv.kill();
  fs.rmSync(data, { recursive: true, force: true });
}
console.log(failed ? `\n${failed} of ${total} checks failed` : `\nAll ${total} checks passed`);
process.exit(failed ? 1 : 0);
