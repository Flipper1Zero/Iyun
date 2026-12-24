// tests the daf yomi page: today's daf from the built calendar, learned state shared with the reader, streak, last-14-days, coming week run: node tests/browser/dafyomi-test.mjs (needs the built library + playwright, like the smoke test)
import clientPaths from '../../scripts/lib/client-paths.cjs';
const { clientPath } = clientPaths;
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
const PORT = await freePort(),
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
  // the other daily cycles from sefaria's calendar: today and three more days, each opening its chapter in the reader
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
    const mishnahRef = cal.mishnah[idx];
    const mishnahLink = await page.getAttribute('#dyCyclesList ul:nth-of-type(3) li:first-child a', 'href');
    const mishnahParams = new URLSearchParams((mishnahLink || '').split('?')[1] || '');
    const mishnahChapter = / (\d+):/.exec(mishnahRef)?.[1];
    ok(
      "today's Mishnah Yomi reading uses the traditional title and keeps the calendar chapter",
      rows[2][0].includes(mishnahRef.replace('Meilah', "Me'ilah")) &&
        mishnahParams.get('category') === 'Mishnah' &&
        mishnahParams.get('ref') === mishnahChapter,
      rows[2][0] + ' vs ' + mishnahRef + ' / ' + mishnahLink
    );
    const CY = require('../../src/js/learning-cycles.js'),
      nowD = new Date(DAY + 'T12:00:00'),
      nachToday = CY.nachYomi(nowD.getFullYear(), nowD.getMonth(), nowD.getDate()),
      amudToday = CY.amudYomi(nowD.getFullYear(), nowD.getMonth(), nowD.getDate());
    ok(
      "today's Nach Yomi and Amud Yomi readings are the computed ones",
      rows[0][0].includes(nachToday.book + ' ' + nachToday.chapter) &&
        rows[1][0].includes(amudToday.cycleName + ' ' + amudToday.daf + amudToday.side),
      JSON.stringify([rows[0][0], rows[1][0], nachToday, amudToday])
    );
    const JC = require('../../src/js/jewish-calendar.js'),
      jline = await page.$eval('#dyJewishDay', (e) => e.textContent),
      jobs = JC.observances(nowD.getFullYear(), nowD.getMonth(), nowD.getDate());
    ok(
      "today's Hebrew date and any holiday are shown under the daf",
      jline.startsWith(JC.label(nowD.getFullYear(), nowD.getMonth(), nowD.getDate())) &&
        jobs.every((o) => jline.includes(o)),
      jline
    );
    // the times panel: nothing is shown until a place is chosen, then the times come from zmanim.js, and the place stays on this device
    const ZM = require('../../src/js/zmanim.js'),
      zNote = await page.$eval('#dyZmanimNote', (e) => e.hidden),
      zRows0 = await page.$$eval('#dyZmanimList li', (l) => l.length);
    ok(
      'the times panel starts empty with a note about what stays on the device',
      zNote && zRows0 === 0 && /not sent anywhere/.test(await page.textContent('#dyZmanimIntro'))
    );
    const jIdx = ZM.PLACES.findIndex((p) => p.name === 'Jerusalem');
    await page.selectOption('#dyPlace', String(jIdx));
    const jp = ZM.PLACES[jIdx],
      jd = ZM.today(jp.tz, nowD),
      jt = ZM.zmanim(jd[0], jd[1], jd[2], jp.lat, jp.lon),
      zRows = await page.$$eval('#dyZmanimList li', (l) => l.map((x) => x.textContent));
    ok(
      'choosing Jerusalem shows sunrise and sunset from the calculation, in 24-hour time',
      zRows.some(
        (r) => r.startsWith(ZM.clock(jt.sunrise, jp.tz, 'nearest')) && /Sunrise/.test(r)
      ) && zRows.some((r) => r.startsWith(ZM.clock(jt.sunset, jp.tz, 'down')) && /Sunset/.test(r)),
      zRows.join(' | ')
    );
    ok(
      'every row says which opinion it follows',
      zRows.filter((r) => /Gra|Magen Avraham|Rabbeinu Tam|°/.test(r)).length >= 5
    );
    ok(
      'the caveat about customs and rulings is shown',
      !(await page.$eval('#dyZmanimNote', (e) => e.hidden)) &&
        /ask\s+your\s+rabbi/.test(await page.textContent('#dyZmanimNote'))
    );
    const stored = await page.evaluate(() => localStorage.getItem('iyun.zmanim.place'));
    ok('the place is kept in this browser', !!stored && /Asia\/Jerusalem/.test(stored), stored);
    ok(
      'and the sync leaves that key out',
      /k !== 'iyun\.zmanim\.place'/.test(fs.readFileSync(clientPath(root, 'cloud.js'), 'utf8'))
    );
    await page.selectOption('#dyPlace', '__other');
    await page.fill('#dyLat', '95');
    await page.fill('#dyLon', '10');
    await page.fill('#dyTz', 'Europe/Paris');
    await page.press('#dyTz', 'Enter');
    ok(
      'a latitude out of range is refused with a message that says what is allowed',
      /from -90/.test(await page.textContent('#dyZmanimMsg'))
    );
    await page.fill('#dyLat', '48,86');
    await page.fill('#dyTz', 'Nowhere/Land');
    await page.click('#dyPlaceSave');
    ok(
      'an unknown time zone is refused with an example',
      /such as Asia\/Jerusalem/.test(await page.textContent('#dyZmanimMsg'))
    );
    await page.fill('#dyTz', 'Europe/Paris');
    await page.click('#dyPlaceSave');
    ok(
      'a comma works as the decimal mark and a typed place shows times',
      (await page.$$eval('#dyZmanimList li', (l) => l.length)) >= 10 &&
        /"lat":48.86/.test(await page.evaluate(() => localStorage.getItem('iyun.zmanim.place')))
    );
    await page.click('#dyPlaceForget');
    ok(
      'forgetting the place clears the times and the stored place',
      (await page.$$eval('#dyZmanimList li', (l) => l.length)) === 0 &&
        (await page.evaluate(() => localStorage.getItem('iyun.zmanim.place'))) === null
    );
    ok(
      'the page offers no audio and links to no audio site',
      (await page.$('#dyListen')) === null &&
        !/audio/i.test(await page.evaluate(() => document.querySelector('main').innerText)) &&
        (await page.$$eval('a[href*="dafyomi.org"]', (a) => a.length)) === 0
    );
    // worth a second look: dapim learned a week ago or more and not gone over again, a quiet list that can be switched off
    await page.evaluate(() => {
      const day = 864e5,
        n = Date.now();
      localStorage.setItem(
        'iyun.progress.berakhot',
        JSON.stringify({
          title: 'Berakhot',
          total: 64,
          learned: { '3a': n - 10 * day, '4a': n - 3 * day, '5a': n - 20 * day },
          cleared: {},
          reviews: { '5a': ['2026-12-01'] },
        })
      );
      window.dispatchEvent(new CustomEvent('iyun:progress', { detail: {} }));
    });
    await page.waitForTimeout(300);
    const dueRows = await page.$$eval('#dyReviewList li', (l) =>
      l.map((x) => x.textContent.replace(/\s+/g, ' ').trim())
    );
    ok(
      'the list shows only an amud learned a week or more ago and not gone over again, with how long ago',
      dueRows.length === 1 && /^Berakhot 3a · learned 10 days ago$/.test(dueRows[0]),
      JSON.stringify(dueRows)
    );
    ok(
      'its link opens that amud in the reader',
      /gemara\.html\?tractate=Berakhot&daf=3a/.test(
        await page.getAttribute('#dyReviewList a', 'href')
      )
    );
    ok(
      'the note says it is a suggestion that only the learner sees',
      /not a debt, and only you see it/.test(
        (await page.textContent('#dyReview')).replace(/\s+/g, ' ')
      )
    );
    await page.uncheck('#dyReviewShow');
    ok(
      'turning the list off empties it but keeps the box so it can be turned on again',
      (await page.$$eval('#dyReviewList li', (l) => l.length)) === 0 &&
        !(await page.$eval('#dyReview', (e) => e.hidden))
    );
    await page.check('#dyReviewShow');
    ok(
      'turning it on shows the list again',
      (await page.$$eval('#dyReviewList li', (l) => l.length)) === 1
    );
    const links = await page.$$eval('#dyCyclesList a', (as) =>
      as.map((a) => a.getAttribute('href'))
    );
    ok(
      'the readings link to the book reader (Mishnah and Tanakh at their chapter, the Yerushalmi at its halachah)',
      links.length >= 15 &&
        links
          .filter((h) => /^book\.html/.test(h))
          .every((h) => /^book\.html\?name=.+&category=.+&group=.+/.test(h)) &&
        links
          .filter((h) => /category=Talmud%20Yerushalmi/.test(h))
          .every((h) => /&ref=\d+&halakhah=\d+(%3A\d+)?$/.test(h)) &&
        links
          .filter((h) => /^book\.html/.test(h) && !/Yerushalmi/.test(h))
          .every((h) => /&ref=\d+$/.test(h)) &&
        links
          .filter((h) => /^gemara\.html/.test(h))
          .every((h) => /^gemara\.html\?tractate=.+&daf=\d+[ab]$/.test(h)),
      links.slice(0, 3).join(' | ')
    );
  }
  // the siyum: days until niddah 73a, from the built calendar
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
  await page.waitForSelector('#shnayimWorkspace:not([hidden])', {timeout:15000});
  ok('Shnayim Mikra uses the weekly calendar range', (await page.textContent('#shnayimStatus')).includes(cal.parasha['2026-03-14'].ref));
  ok('the weekly text has a double reading and Onkelos', (await page.locator('.shnayim-verse').first().locator('input[type=checkbox]').count())===3);
  const firstReading=page.locator('.shnayim-verse').first().locator('input[type=checkbox]').first();
  await firstReading.check();
  await page.reload();
  await page.waitForSelector('#shnayimWorkspace:not([hidden])', {timeout:15000});
  ok('weekly reading progress persists', await firstReading.isChecked());
  ok('a portion that starts a chapter opens the reader at the chapter', /&ref=35$/.test(await page.getAttribute('#shnayimReader', 'href')), await page.getAttribute('#shnayimReader', 'href'));
  // ml-58: a portion that starts mid-chapter (ki tisa, exodus 30:11) opens the reader at its own first verse
  {
    const kc = await browser.newContext({ serviceWorkers: 'block' });
    const kp = await kc.newPage();
    await kp.clock.install({ time: new Date('2026-03-03T12:00:00') });
    await kp.goto(BASE + '/daf-yomi.html');
    await kp.waitForSelector('#shnayimWorkspace:not([hidden])', { timeout: 15000 });
    const href = await kp.getAttribute('#shnayimReader', 'href');
    ok('a portion that starts mid-chapter opens the reader at its first verse', (await kp.textContent('#shnayimStatus')).includes('30:11') && /&ref=30&seg=11$/.test(href), href);
    await kc.close();
  }
  // daf yomi is reachable from the home page and from every page's top menu, also on a phone where the header text links fold away
  await page.goto(BASE + '/index.html');
  ok(
    'the daily learning section links to the current daf',
    (await page.getAttribute('#todayDaf','href')).includes('.html') && (await page.textContent('#todayDaf')).includes('Daf Yomi')
  );
  // the header is kept short (library, study tools, notes); daf yomi is one click from the home page's daily learning
  ok(
    'the header menu stays short and does not repeat the daily learning links',
    (await page.$$eval('.iy-head a[href="daf-yomi.html"], .iy-head a[href="chavruta.html"]', (a) => a.length)) === 0
  );
  for (const f of ['about', 'notes', 'chavruta', 'privacy', 'terms', 'review']) {
    await page.goto(BASE + '/' + f + '.html');
    ok(
      f + ' page has the site header with the Library link',
      (await page.$$eval('header a[href="index.html#library"]', (a) => a.length)) >= 1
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
