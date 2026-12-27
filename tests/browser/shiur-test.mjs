// browser test for shiur rooms + assignments: questions, assignments with opt-in progress, recap, late joiner, teacher pointer on the daf run: node tests/browser/shiur-test.mjs (needs the built library + playwright; api rules are in api-test.mjs)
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
if (!fs.existsSync(path.join(root, 'texts/names.json'))) {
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
const PORT = await freePort(),
  BASE = 'http://127.0.0.1:' + PORT,
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'shiur-'));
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
async function user(name, keepToolsFolded = false) {
  const ctx = await browser.newContext({ serviceWorkers: 'block' });
  // the questions and assignments are folded for a plain group member; most of this test uses them, so open them as they appear
  if (!keepToolsFolded)
    await ctx.addInitScript(() => {
      new MutationObserver(() =>
        document.querySelectorAll('details.sr-tools:not([open])').forEach((d) => (d.open = true))
      ).observe(document, { childList: true, subtree: true });
    });
  const r = await ctx.request.post(BASE + '/api/auth/signup', {
    data: {
      name,
      email: name + Date.now() + '@example.com',
      password: 'password-' + name,
      ageConfirmed: true,
    },
  });
  if (!r.ok()) throw new Error('signup failed for ' + name);
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  page.on('dialog', (d) => d.accept());
  return { ctx, page, api: ctx.request };
}
// the csv builder on its own
{
  const SH = require('../../src/js/shiur.js');
  ok('a CSV cell with a comma or quote is quoted', SH.csvCell('A "B", C') === '"A ""B"", C"');
  ok(
    'a name that looks like a formula is defused',
    SH.csvCell('=1+1') === "'=1+1" && SH.csvCell('@x') === "'@x" && SH.csvCell('-5') === "'-5"
  );
  ok(
    'only students who shared are listed, with the count',
    SH.progressCsv([{ id: 'a', ref: 'Berakhot 2a' }], {
      a: { shared: [{ name: 'Ann', done_at: 't' }], members: 3 },
    }).includes('Ann,done') &&
      SH.progressCsv([{ id: 'a', ref: 'Berakhot 2a' }], { a: { shared: [], members: 3 } }).includes(
        '0 of 3 students chose to share'
      )
  );
  const csv = SH.progressCsv(
    [{ id: 'a', ref: 'Berakhot 2a', due_at: '2026-12-20T09:00:00.000Z' }],
    {
      a: {
        shared: [
          {
            name: 'Ann',
            opened_at: '2026-12-10T14:03:22.123Z',
            done_at: '2026-12-10T14:09:01.000Z',
          },
        ],
        members: 1,
      },
    }
  );
  ok(
    'times are written as readable UTC times, not raw ISO strings',
    csv.includes('2026-12-10 14:03 UTC') &&
      csv.includes('2026-12-10 14:09 UTC') &&
      csv.includes('2026-12-20 09:00 UTC') &&
      !csv.includes('T14:03'),
    csv.split('\r\n')[1]
  );
  ok(
    'the file says the times are UTC and what equal Opened and Done mean',
    /Times are in UTC.*same/.test(csv)
  );
}
try {
  const A = await user('teacher'),
    B = await user('student');
  const room = (await (await A.api.post(BASE + '/api/rooms', { data: { name: 'Shiur' } })).json())
    .room;
  await B.api.post(BASE + '/api/rooms/join', { data: { code: room.code } });
  // the group page keeps the shiur behind its own tab
  const shiurTab = async (page) => {
    await page.waitForSelector('[data-room-view="shiur"]', { timeout: 15000 });
    await page.click('[data-room-view="shiur"]');
  };
  await A.page.goto(BASE + '/chavruta.html');
  await B.page.goto(BASE + '/chavruta.html');
  await shiurTab(A.page);
  await shiurTab(B.page);
  await A.page.waitForSelector('#shiurPanel .sr-card', { timeout: 15000 });
  await B.page.waitForSelector('#shiurPanel .sr-card', { timeout: 15000 });
  console.log('Group page');
  ok(
    'the owner has the assign form and the recap',
    (await A.page.$('input[aria-label="Passage to assign"]')) !== null &&
      (await A.page.$('text=Show recap')) !== null
  );
  ok(
    'a student has neither',
    (await B.page.$('input[aria-label="Passage to assign"]')) === null &&
      (await B.page.$('text=Show recap')) === null
  );
  await A.page.fill('input[aria-label="Passage to assign"]', 'Berakhot 2a');
  await A.page.fill('input[aria-label="Assign up to"]', 'Berakhot 3b');
  await A.page.fill('input[aria-label="Note for students"]', 'bring one question');
  await A.page.fill('input[aria-label="Due date (optional)"]', '2031-01-05');
  await A.page.click('text=Assign >> nth=-1');
  await B.page.waitForSelector('text=Berakhot 2a to Berakhot 3b', { timeout: 8000 });
  ok(
    'the student sees the assignment live, with the note',
    /bring one question/.test(await B.page.textContent('#shiurPanel'))
  );
  await A.page.click('text=See who shared');
  await A.page.waitForSelector('text=Nobody has shared progress yet.', { timeout: 5000 });
  ok(
    'the owner sees nobody shared yet',
    /Nobody has shared progress yet\./.test(await A.page.textContent('#shiurPanel'))
  );
  await B.page.click('text=I have read this (tell the group owner)');
  await B.page.waitForSelector('text=Undo: I have read this');
  await A.page.click('text=See who shared');
  await A.page.waitForSelector('text=student (done)', { timeout: 5000 });
  ok(
    'after the student opts in, the owner sees their name',
    /student \(done\)/.test(await A.page.textContent('#shiurPanel')) &&
      /1 of \d+ shared/.test(await A.page.textContent('#shiurPanel'))
  );
  // the owner can download the shared progress as a csv file
  const [csvDownload] = await Promise.all([
    A.page.waitForEvent('download'),
    A.page.click('text=Download progress (CSV)'),
  ]);
  const csv = fs.readFileSync(await csvDownload.path(), 'utf8');
  ok(
    'the progress downloads as a CSV file',
    csvDownload.suggestedFilename() === 'iyun-class-progress.csv'
  );
  ok(
    'with the student who shared, as done, and how many chose to share',
    /student,done,/.test(csv) && /of \d+ students chose to share/.test(csv),
    csv.slice(0, 250)
  );
  ok(
    'a student does not get the button',
    (await B.page.$('text=Download progress (CSV)')) === null
  );
  await B.page.fill(
    'textarea[aria-label="Your question"]',
    '<img src=x onerror="window.__x=1"> why ערבין?'
  );
  await B.page.click('text=Ask');
  await A.page.waitForSelector('#shiurPanel >> text=why ערבין', { timeout: 8000 });
  ok(
    'the owner sees the question live',
    /why ערבין/.test(await A.page.textContent('#shiurPanel'))
  );
  ok(
    'markup in a question stays text',
    (await A.page.$('#shiurPanel img')) === null &&
      (await A.page.evaluate(() => window.__x)) === undefined
  );
  ok(
    'the button says Mark answered while the reply box is empty',
    (await A.page.textContent('#shiurPanel >> text=Mark answered')) === 'Mark answered'
  );
  await A.page.fill(
    'textarea[aria-label="Reply to this question"]',
    'Look at the first line of Rashi.'
  );
  ok('and Send reply once there is text', await A.page.isVisible('#shiurPanel >> text=Send reply'));
  await A.page.click('#shiurPanel >> text=Send reply');
  await B.page.waitForSelector('.sr-answered', { timeout: 8000 });
  ok(
    'the student sees it marked answered',
    (await B.page.$('.sr-answered')) !== null &&
      /answered/.test(await B.page.textContent('.sr-answered'))
  );
  await B.page.waitForSelector('.sr-reply', { timeout: 8000 });
  ok(
    'and the written reply under their question',
    /Look at the first line of Rashi/.test(await B.page.textContent('.sr-reply'))
  );
  ok(
    'a reply the student has not seen is marked New',
    (await B.page.$('.sr-reply .sr-new')) !== null
  );
  await A.page.fill(
    'textarea[aria-label="Edit the reply to this question"]',
    'Edited: look at the second line.'
  );
  await A.page.click('#shiurPanel >> text=Save reply');
  await B.page.waitForFunction(
    () =>
      /Edited: look at the second line/.test(
        document.querySelector('.sr-reply')?.textContent || ''
      ),
    null,
    { timeout: 8000 }
  );
  ok(
    'the teacher can edit the reply and the student sees the change',
    /Edited: look at the second line\./.test(await B.page.textContent('.sr-reply'))
  );
  await A.page.click('#shiurPanel >> text=Remove reply');
  await B.page.waitForFunction(() => !document.querySelector('.sr-reply'), null, { timeout: 8000 });
  ok('and remove it', (await B.page.$('.sr-answered')) !== null);
  // late joiner lands on the teacher's passage
  await A.api.post(BASE + '/api/rooms/' + room.id + '/live', {
    data: { ref: 'Berakhot.2a', segment: 2, url: 'gemara.html?tractate=Berakhot&daf=2a' },
  });
  const C = await user('latecomer', true);
  await C.api.post(BASE + '/api/rooms/join', { data: { code: room.code } });
  await C.page.goto(BASE + '/chavruta.html');
  // the live banner is under "Members & Live", the folded questions under the shiur tab
  await C.page.waitForSelector('[data-room-view="members"]', { timeout: 15000 });
  await C.page.click('[data-room-view="members"]');
  await C.page.waitForSelector('#liveBanner:not([hidden])', { timeout: 10000 });
  ok(
    'a late joiner is shown where the teacher is',
    /Berakhot\.2a/.test(await C.page.textContent('#liveBanner')) &&
      (await C.page.$('#liveBanner a')) !== null
  );
  await shiurTab(C.page);
  await C.page.waitForSelector('#shiurPanel details.sr-tools', { timeout: 8000 });
  ok(
    'a plain group member sees the questions and assignments folded away',
    (await C.page.$eval('details.sr-tools', (d) => !d.open)) &&
      /Questions and assignments/.test(await C.page.textContent('details.sr-tools summary'))
  );
  await A.page.click('text=Show recap');
  await A.page.waitForSelector('.sr-recap', { timeout: 5000 });
  const recap = await A.page.textContent('.sr-recap');
  ok(
    'the recap lists the passage and the question',
    /Berakhot\.2a/.test(recap) && /why ערבין/.test(recap)
  );

  console.log('Pointer on the daf');
  for (const U of [A, B]) {
    await U.page.goto(BASE + '/gemara.html?tractate=Berakhot&daf=2a'+(process.env.IYUN_SHARD_TEST === '1'?'&dafShards=1':''));
    if(process.env.IYUN_SHARD_TEST === '1') await U.page.waitForFunction(()=>!!window.IYUN_DAF_STORE);
    await U.page.waitForSelector('#colMain .w', { timeout: 20000 });
  }
  await A.page.evaluate((id) => {
    window.IYUN_CLOUD.setLiveRoom(id);
    window.IYUN_CLOUD.setLiveMode('lead');
  }, room.id);
  await B.page.evaluate((id) => {
    window.IYUN_CLOUD.setLiveRoom(id);
    window.IYUN_CLOUD.setLiveMode('follow');
  }, room.id);
  await B.page.waitForTimeout(800);
  await A.page.waitForSelector('#pnPoint', { state: 'visible', timeout: 5000 }).catch(() => {}); // leading opens the folded markup toolbar
  ok(
    'only a leading owner sees the point button',
    (await A.page.isVisible('#pnPoint')) && !(await B.page.isVisible('#pnPoint'))
  );
  await A.page.click('#pnPoint');
  await A.page.click('#colMain .w >> nth=2');
  await A.page.click('#colMain .w >> nth=4');
  await B.page.waitForSelector('#colMain .w[data-pointer]', { timeout: 8000 });
  ok(
    'the followers see the 3 words light up',
    (await B.page.$$('#colMain .w[data-pointer]')).length === 3
  );
  await B.page.waitForFunction(() => !document.querySelector('#colMain .w[data-pointer]'), null, {
    timeout: 12000,
  });
  ok(
    'and it fades by itself, nothing is saved',
    (await B.page.evaluate(
      () => Object.keys(localStorage).filter((k) => /point/i.test(k)).length
    )) === 0
  );
  await B.page.evaluate(() => window.IYUN_CLOUD.setLiveMode('off'));
  await A.page.click('#pnPoint');
  await A.page.click('#colMain .w >> nth=6');
  await A.page.click('#colMain .w >> nth=7');
  await B.page.waitForTimeout(1200);
  // live follow on the daf reader: the leader changes daf and phrase, the follower goes along
  console.log('Live follow on the daf');
  await A.page.evaluate(() => window.IYUN_CLOUD.setLiveMode('lead'));
  await B.page.evaluate(() => window.IYUN_CLOUD.setLiveMode('follow'));
  ok(
    'the Live chip shows the mode and is not hidden for a signed-in user',
    (await B.page.textContent('#dafLiveChip')) === '● Live: following' &&
      (await B.page.$eval('#liveBlock', (e) => !e.hidden))
  );
  await A.page.evaluate(() => window.IYUN_READER.openDaf('2b'));
  await B.page.waitForFunction(() => window.IYUN_READER.daf().dafEn === '2b', null, {
    timeout: 10000,
  });
  ok(
    'when the leader turns to 2b the follower does too',
    (await B.page.evaluate(() => window.IYUN_READER.daf().dafEn)) === '2b'
  );
  ok(
    'the chip names who is being followed',
    /following teacher/.test(await B.page.textContent('#dafLiveChip')),
    await B.page.textContent('#dafLiveChip')
  );
  await A.page.evaluate(() => window.IYUN_READER.goSegment(3));
  await B.page.waitForFunction(() => window.IYUN_READER.segment() === 3, null, { timeout: 10000 });
  ok(
    'and when the leader moves to phrase 4 the follower follows',
    (await B.page.evaluate(() => window.IYUN_READER.segment())) === 3
  );
  await B.page.evaluate(() => window.IYUN_CLOUD.setLiveMode('off'));
  await A.page.evaluate(() => window.IYUN_READER.openDaf('3a'));
  await B.page.waitForTimeout(1500);
  ok(
    'a follower who switches Live off is not pulled along',
    (await B.page.evaluate(() => window.IYUN_READER.daf().dafEn)) === '2b'
  );
  await A.page.evaluate(() => window.IYUN_CLOUD.setLiveMode('off'));
  ok(
    'someone reading ahead (follow off) is not pulled around',
    (await B.page.$('#colMain .w[data-pointer]')) === null
  );
  ok(
    'no script errors',
    A.page.errors.length + B.page.errors.length + C.page.errors.length === 0,
    [...A.page.errors, ...B.page.errors, ...C.page.errors].join(' | ')
  );
} catch (e) {
  ok('the browser checks ran to the end', false, String(e.message || e).split('\n')[0]);
} finally {
  await browser.close();
  srv.kill();
  fs.rmSync(data, { recursive: true, force: true });
}
console.log(failed ? `\n${failed} of ${total} checks failed` : `\nAll ${total} checks passed`);
process.exit(failed ? 1 : 0);
