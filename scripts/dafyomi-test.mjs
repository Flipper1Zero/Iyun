// tests the Daf Yomi page: today's daf from the built calendar, learned state shared with the reader, streak, last-14-days, coming week
// run: node scripts/dafyomi-test.mjs   (needs the built library + playwright, like the smoke test)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  console.error('Playwright is not installed. Run: npm install && npx playwright install chromium');
  process.exit(1);
}
if (!fs.existsSync(path.join(root, 'texts/calendar.json'))) {
  console.error('The library is missing. Run: npm run build');
  process.exit(1);
}
let failed = 0,
  total = 0;
function ok(name, condition, detail = '') {
  total++;
  if (!condition) failed++;
  console.log((condition ? '  ✓ ' : '  ✗ ') + name + (!condition && detail ? '  → ' + detail : ''));
}
const cal = JSON.parse(fs.readFileSync(path.join(root, 'texts/calendar.json'), 'utf8'));
const DAY = '2026-03-10'; // a fixed day inside the built calendar
const idx = Math.round((Date.parse(DAY) - Date.parse(cal.start)) / 864e5);
const parse = (r) => {
  const m = /^(.*?)\s+(\d+)$/.exec(r);
  return { name: m[1], num: m[2] };
};
const today = parse(cal.daf[idx]),
  yest = parse(cal.daf[idx - 1]),
  tomorrow = parse(cal.daf[idx + 1]);
const PORT = 8600 + Math.floor(Math.random() * 40),
  BASE = 'http://127.0.0.1:' + PORT,
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'dy-'));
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
try {
  const ctx = await browser.newContext({ serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.clock.install({ time: new Date(DAY + 'T12:00:00') });
  await page.goto(BASE + '/daf-yomi.html');
  await page.waitForSelector('#dyToday:not([hidden])', { timeout: 15000 });
  console.log('Daf Yomi page');
  ok(
    'the page is styled (stylesheets linked)',
    (await page.$$eval('link[rel=stylesheet]', (l) => l.length)) >= 3
  );
  ok(
    "today's daf is the one in the calendar",
    (await page.textContent('#dyTodayName')) === today.name + ' ' + today.num,
    await page.textContent('#dyTodayName')
  );
  ok(
    'both sides open the reader on that daf',
    (await page.getAttribute('#dyOpenA', 'href')).endsWith('daf=' + today.num + 'a') &&
      (await page.getAttribute('#dyOpenB', 'href')).endsWith('daf=' + today.num + 'b')
  );
  ok(
    'the coming week lists 7 days starting tomorrow',
    (await page.$$('#dyNextList li')).length === 7 &&
      (await page.textContent('#dyNextList li')).includes(tomorrow.name + ' ' + tomorrow.num)
  );
  ok(
    'with nothing learned, all 14 past days are listed as missed',
    (await page.$$('#dyBehindList li')).length === 14
  );
  ok('no streak yet', /No streak yet/.test(await page.textContent('#dyStreak')));
  await page.click('#dyMark');
  const rec = await page.evaluate(
    () => window.IYUN_PROGRESS.tractates().filter((r) => Object.keys(r.learned).length)[0]
  );
  ok(
    "marking learns BOTH sides, in the reader's own progress store",
    rec && !!rec.learned[today.num + 'a'] && !!rec.learned[today.num + 'b'],
    JSON.stringify(rec)
  );
  ok(
    'the button and streak update',
    (await page.getAttribute('#dyMark', 'aria-pressed')) === 'true' &&
      /Daf Yomi streak: 1 daf in a row/.test(await page.textContent('#dyStreak'))
  );
  ok(
    'the learning streak line shows too',
    /Learning streak: 1 day in a row/.test(await page.textContent('#dyStreak')),
    await page.textContent('#dyStreak')
  );
  // yesterday done too -> streak 2 and it leaves the missed list
  await page.evaluate(
    ([n, u]) => {
      window.IYUN_PROGRESS.setLearned(window.IYUN_PROGRESS.titleFor(n), u + 'a', true);
      window.IYUN_PROGRESS.setLearned(window.IYUN_PROGRESS.titleFor(n), u + 'b', true);
    },
    [yest.name, yest.num]
  );
  await page.waitForFunction(
    () => /Daf Yomi streak: 2/.test(document.getElementById('dyStreak').textContent),
    null,
    { timeout: 5000 }
  );
  ok(
    'learning yesterday in the reader makes the streak 2 live',
    (await page.$$('#dyBehindList li')).length === 13
  );
  // one side only is not a learned daf
  await page.evaluate(
    ([n, u]) => window.IYUN_PROGRESS.setLearned(window.IYUN_PROGRESS.titleFor(n), u + 'b', false),
    [yest.name, yest.num]
  );
  await page.waitForFunction(
    () => /Daf Yomi streak: 1/.test(document.getElementById('dyStreak').textContent),
    null,
    { timeout: 5000 }
  );
  ok('one side alone does not count as learned', (await page.$$('#dyBehindList li')).length === 14);
  await page.click('#dyMark');
  ok('tapping again clears it', (await page.getAttribute('#dyMark', 'aria-pressed')) === 'false');
  // catch-up: one button marks every missed daf of the last 14 days, after a second tap to confirm
  ok(
    'the catch-up button is offered with the missed count',
    !(await page.$eval('#dyCatchUp', (e) => e.hidden)) &&
      /mark all 14/.test(await page.textContent('#dyCatchUp')),
    await page.textContent('#dyCatchUp')
  );
  await page.click('#dyCatchUp');
  ok(
    'the first tap only asks to confirm and learns nothing',
    /Tap again/.test(await page.textContent('#dyCatchUp')) &&
      (await page.$$('#dyBehindList li')).length === 14
  );
  await page.click('#dyCatchUp');
  ok(
    'the second tap marks them all learned',
    (await page.$$('#dyBehindList li')).length === 0 &&
      (await page.$eval('#dyCatchUp', (e) => e.hidden))
  );
  // the other daily cycles from Sefaria's calendar: today and three more days, each opening its chapter in the reader
  if (cal.mishnah) {
    ok(
      'the other daily cycles section is shown',
      !(await page.$eval('#dyCycles', (e) => e.hidden))
    );
    const heads = await page.$$eval('#dyCyclesList h3', (ns) => ns.map((n) => n.textContent));
    ok(
      'with Nach Yomi, Amud Yomi, Mishnah Yomi, Yerushalmi Yomi and Tanakh Yomi',
      heads.join() === 'Nach Yomi,Amud Yomi (Dirshu),Mishnah Yomi,Yerushalmi Yomi,Tanakh Yomi',
      heads.join()
    );
    const rows = await page.$$eval('#dyCyclesList ul', (ul) =>
      ul.map((u) => [...u.querySelectorAll('li')].map((li) => li.textContent))
    );
    ok(
      'each shows today and the next three days',
      rows.length === 5 && rows.every((r) => r.length === 4 && /^Today/.test(r[0])),
      JSON.stringify(rows[0])
    );
    ok(
      "today's Mishnah Yomi reading is the calendar's",
      rows[2][0].includes(cal.mishnah[idx]),
      rows[2][0] + ' vs ' + cal.mishnah[idx]
    );
    const CY = require('../learning-cycles.js'),
      nowD = new Date(DAY + 'T12:00:00'),
      nachToday = CY.nachYomi(nowD.getFullYear(), nowD.getMonth(), nowD.getDate()),
      amudToday = CY.amudYomi(nowD.getFullYear(), nowD.getMonth(), nowD.getDate());
    ok(
      "today's Nach Yomi and Amud Yomi readings are the computed ones",
      rows[0][0].includes(nachToday.book + ' ' + nachToday.chapter) &&
        rows[1][0].includes(amudToday.cycleName + ' ' + amudToday.daf + amudToday.side),
      JSON.stringify([rows[0][0], rows[1][0], nachToday, amudToday])
    );
    const JC = require('../jewish-calendar.js'),
      jline = await page.$eval('#dyJewishDay', (e) => e.textContent),
      jobs = JC.observances(nowD.getFullYear(), nowD.getMonth(), nowD.getDate());
    ok(
      "today's Hebrew date and any holiday are shown under the daf",
      jline.startsWith(JC.label(nowD.getFullYear(), nowD.getMonth(), nowD.getDate())) &&
        jobs.every((o) => jline.includes(o)),
      jline
    );
    const links = await page.$$eval('#dyCyclesList a', (as) =>
      as.map((a) => a.getAttribute('href'))
    );
    ok(
      'the readings link to the book reader (Mishnah and Tanakh at their chapter, the Yerushalmi at the tractate)',
      links.length >= 15 &&
        links
          .filter((h) => /^book\.html/.test(h))
          .every((h) => /^book\.html\?name=.+&category=.+&group=.+/.test(h)) &&
        links
          .filter((h) => /category=Talmud%20Yerushalmi/.test(h))
          .every((h) => !/&ref=/.test(h)) &&
        links
          .filter((h) => /^book\.html/.test(h) && !/Yerushalmi/.test(h))
          .every((h) => /&ref=\d+$/.test(h)) &&
        links
          .filter((h) => /^gemara\.html/.test(h))
          .every((h) => /^gemara\.html\?tractate=.+&daf=\d+[ab]$/.test(h)),
      links.slice(0, 3).join(' | ')
    );
  }
  // the siyum: days until Niddah 73a, from the built calendar
  const endIdx = cal.daf.findIndex((d) => /^Niddah 73a?$/.test(d));
  const left = endIdx - idx;
  ok(
    'the siyum card says how many days are left to the last daf of Shas',
    endIdx > idx &&
      new RegExp('Niddah 73\\) is .*, ' + left + ' days from now').test(
        await page.textContent('#dySiyumText')
      ),
    await page.textContent('#dySiyumText')
  );
  {
    const ctx2 = await browser.newContext({ serviceWorkers: 'block' });
    const p2 = await ctx2.newPage();
    const endDay = new Date(Date.parse(cal.start) + endIdx * 864e5).toISOString().slice(0, 10);
    await p2.clock.install({ time: new Date(endDay + 'T12:00:00') });
    await p2.goto(BASE + '/daf-yomi.html');
    await p2.waitForSelector('#dyToday:not([hidden])', { timeout: 15000 });
    ok(
      'on the day itself the page names the siyum and the one sided last daf',
      /Today is the siyum/.test(await p2.textContent('#dySiyumText')) &&
        /Niddah 73/.test(await p2.textContent('#dyTodayName'))
    );
    await p2.click('#dyMark');
    ok(
      'Niddah 73a alone counts as learned',
      (await p2.getAttribute('#dyMark', 'aria-pressed')) === 'true' &&
        (await p2.evaluate(() => window.IYUN_PROGRESS.isLearned('Niddah', '73a'))) &&
        !(await p2.evaluate(() => window.IYUN_PROGRESS.isLearned('Niddah', '73b')))
    );
    await ctx2.close();
  }
  // daily reminder: a calendar file with a repeating event, made in the browser
  await page.fill('#dyRemindTime', '06:45');
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#dyRemindBtn')]);
  const icsPath = await download.path();
  const ics = fs.readFileSync(icsPath, 'utf8');
  ok(
    'the reminder downloads as an .ics file',
    download.suggestedFilename() === 'iyun-daily-daf.ics'
  );
  ok(
    'it is a daily repeating event at the chosen local time, with CRLF line ends',
    /BEGIN:VCALENDAR\r\n/.test(ics) &&
      /RRULE:FREQ=DAILY/.test(ics) &&
      /DTSTART:\d{8}T064500\r\n/.test(ics),
    ics.slice(0, 200)
  );
  ok('and links back to the Daf Yomi page', /URL:http:\/\/[^\r\n]+\/daf-yomi\.html/.test(ics));
  ok(
    'a missing time makes no file',
    (await page.evaluate(() => window.IYUN_DAFYOMI.makeIcs('', 'http://x/'))) === null
  );
  // Daf Yomi is reachable from the home page and from every page's top menu, also on a phone where the header text links fold away
  await page.goto(BASE + '/index.html');
  ok(
    'the home hero links to the Daf Yomi page',
    (await page.$$eval('.hero-shortcuts a[href="daf-yomi.html"]', (a) => a.length)) === 1
  );
  ok(
    'and so does the header menu',
    (await page.$$eval('.header-actions a[href="daf-yomi.html"]', (a) => a.length)) === 1
  );
  for (const f of ['about', 'notes', 'chavruta', 'privacy', 'terms', 'review']) {
    await page.goto(BASE + '/' + f + '.html');
    ok(
      f + ' page has Daf Yomi in its top menu',
      (await page.$$eval('header a[href="daf-yomi.html"]', (a) => a.length)) === 1
    );
  }
  ok('no script errors', errors.length === 0, errors.join(' | '));
  await ctx.close();
} catch (e) {
  ok('the browser checks ran to the end', false, String(e.message || e).split('\n')[0]);
} finally {
  await browser.close();
  srv.kill();
  fs.rmSync(data, { recursive: true, force: true });
}
console.log(failed ? `\n${failed} of ${total} checks failed` : `\nAll ${total} checks passed`);
process.exit(failed ? 1 : 0);
