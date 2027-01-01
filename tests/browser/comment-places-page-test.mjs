// comments numbered through a section stand at their own line in the commentary panel, at phone width
import { spawn } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { createRequire } from 'node:module';
import { freePort } from '../../scripts/lib/free-port.mjs';
let chromium;
try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const port = await freePort(), BASE = 'http://127.0.0.1:' + port;
const srv = spawn('node', ['--no-warnings', 'server.js'], { cwd: root, env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', IYUN_DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'comment-places-')) }, stdio: 'ignore' });
let n = 0, failed = 0;
const ok = (name, value, detail = '') => { n++; if (!value) failed++; console.log((value ? '  ✓ ' : '  ✗ ') + name + (value || !detail ? '' : ' :: ' + detail)); };
const names = JSON.parse(fs.readFileSync(path.join(root, 'texts/names.json'), 'utf8'));
const book = (t) => JSON.parse(fs.readFileSync(path.join(root, 'texts/b', names.books[t] + '.json'), 'utf8'));
const sections = (t) => { const he = book(t).he; return Array.isArray(he) ? he : he['']; };
let browser;
try {
  for (let i = 0; i < 60; i++) { try { await fetch(BASE); break; } catch { await new Promise((r) => setTimeout(r, 200)); } }
  browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  const sma = "Me'irat Einayim on Shulchan Arukh, Choshen Mishpat";
  // a siman where the Sma has several comments on one se'if and their numbers run ahead of the se'ifim
  const at = book(sma).at, siman = at.findIndex((x) => x.length > 5 && x.filter((l) => l === 0).length > 1 && x.filter((l) => l === 1).length);
  const drawn = () => page.locator('#commentBody .comment-item > .comment-he').allTextContents();
  const show = async (k) => page.waitForFunction((n) => document.querySelectorAll('#commentBody .comment-item > .comment-he').length === n, k, { timeout: 8000 }).catch(() => {});
  const open = async (name, category, ref, title) => {
    await page.goto(BASE + '/book.html?name=' + encodeURIComponent(name) + '&category=' + category + '&ref=' + ref);
    await page.waitForSelector('#commentToggle:not([hidden])', { state: 'attached' });
    await page.evaluate(() => document.getElementById('commentPanel').hidden && document.getElementById('commentToggle').click());
    await page.selectOption('#commentSelect', title);
  };
  const flat = (v) => [v].flat(9).filter(Boolean);
  await open('Shulchan Arukh, Choshen Mishpat', 'Halacha', siman + 1, sma);
  const lines = (l) => flat(sections(sma)[siman].filter((_, k) => at[siman][k] === l));
  await show(lines(0).length);
  ok("the first se'if has the Sma's comments that are marked in it, " + lines(0).length, (await drawn()).join() === lines(0).join(), String((await drawn()).length));
  await page.evaluate(() => document.querySelectorAll('#bookText .verse, .verse')[1].click());
  await show(lines(1).length);
  ok("the second se'if has its own", (await drawn()).join() === lines(1).join(), (await drawn()).join().slice(0, 90));
  ok('nothing is wider than the phone', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await open('Mishnah Berakhot', 'Mishnah', 1, 'Yachin on Mishnah Berakhot');
  const yachin = flat(sections('Yachin on Mishnah Berakhot')[0]);
  await show(yachin.length);
  ok('the Yachin is shown for the whole chapter, ' + yachin.length, (await drawn()).length === yachin.length);
  ok('and says so', /not matched to single lines/.test(await page.locator('#commentBody').innerText()));
  await page.selectOption('#commentSelect', 'Bartenura on Mishnah Berakhot');
  const bart = flat(sections('Bartenura on Mishnah Berakhot')[0][0]);
  await show(bart.length);
  ok('the Bartenura stays by mishnah', (await drawn()).join() === bart.join());
  const loose = 'Netivot HaMishpat, Beurim on Shulchan Arukh, Choshen Mishpat', la = book(loose).at, ls = la.findIndex((x, i) => x.some((l, k) => l === null && flat(sections(loose)[i][k]).length));
  await open('Shulchan Arukh, Choshen Mishpat', 'Halacha', ls + 1, loose);
  await page.waitForSelector('#commentBody .comment-loose', { timeout: 8000 }).catch(() => {});
  ok('a comment without a mark is kept and said to have no line', /not matched to a line/.test(await page.locator('#commentBody').innerText()));
  // comment 2 of siman 141 has no english and comment 3 has
  const pt = "Pitchei Teshuva on Shulchan Arukh, Yoreh De'ah", pr = book(pt);
  await open("Shulchan Arukh, Yoreh De'ah", 'Halacha', '141&seg=3', pt);
  await show(pr.at[140].filter((l) => l === 2).length);
  const boxes = await page.locator('#commentBody .comment-item').evaluateAll((all) => all.map((b) => [b.querySelector('.comment-he')?.textContent, b.querySelector('.comment-en')?.textContent || '']));
  const wantBoxes = pr.at[140].flatMap((l, k) => (l === 2 ? [[pr.he[140][k], pr.en?.[140]?.[k] || '']] : []));
  ok('the English stands under its own Hebrew', wantBoxes.some((b) => b[1]) && !wantBoxes[0][1] && JSON.stringify(boxes) === JSON.stringify(wantBoxes), JSON.stringify(boxes).slice(0, 200));
  await open('Derush al HaTorah', 'Musar', 'Introduction, 1', 'Notes by Rabbi Yehoshua Hartman on Derush al HaTorah');
  ok('an introduction does not get the comments of chapter 1', /not shown for this part/.test(await page.locator('#commentBody').innerText()));
  const ma = book('Magen Avraham').at, ms = ma.findIndex((x) => x.length > 4 && x.filter((l) => l === 0).length > 1);
  await open('Shulchan Arukh, Orach Chayim', 'Halacha', ms + 1, 'Magen Avraham');
  const mine = flat(sections('Magen Avraham')[ms].filter((_, k) => ma[ms][k] === 0));
  await show(mine.length);
  ok("the Magen Avraham stands on the first se'if of Orach Chayim, " + mine.length, (await drawn()).join() === mine.join(), String((await drawn()).length));
  // the number 9 is printed twice in this siman, the comment on the last se'if was without a line
  const bs = flat(sections('Beit Shmuel')[84].filter((_, k) => book('Beit Shmuel').at[84][k] === 0));
  await open('Shulchan Arukh, Even HaEzer', 'Halacha', 85, 'Beit Shmuel');
  await show(bs.length);
  ok("the Beit Shmuel stands on the first se'if of Even HaEzer 85, " + bs.length, bs.length === 2 && (await drawn()).join() === bs.join(), String((await drawn()).length));
  const taz = 'Turei Zahav on Shulchan Arukh, Choshen Mishpat', whole = flat(sections(taz)[11]);
  await open('Shulchan Arukh, Choshen Mishpat', 'Halacha', 12, taz);
  await show(whole.length);
  ok('the Taz on Choshen Mishpat is shown for the whole siman and says so', (await drawn()).length === whole.length && /not matched to single lines/.test(await page.locator('#commentBody').innerText()), String((await drawn()).length));
  await open('Yevamot', 'Talmud', '2a', 'Ritva on Yevamot');
  const ritva = flat(sections('Ritva on Yevamot')[2]);
  await show(ritva.length);
  ok('the Ritva is shown for the whole daf, ' + ritva.length, (await drawn()).join() === ritva.join(), String((await drawn()).length));
  await page.selectOption('#commentSelect', 'Korban Netanel on Yevamot');
  const link = page.locator('#commentBody a');
  await link.waitFor();
  ok('a book by simanim does not stand on 2a', (await drawn()).length === 0 && /does not follow the daf/.test(await page.locator('#commentBody').innerText()));
  await link.click();
  await page.waitForFunction(() => document.querySelectorAll('.verse, .bk-row').length > 0);
  const first = book('Korban Netanel on Yevamot').outline[0].id;
  ok('and opens at its beginning, ' + first, first !== '2a' && new URL(page.url()).searchParams.get('ref') === first && /Korban Netanel/.test(await page.title()), page.url() + ' ' + (await page.title()));
  await open('Tamid', 'Talmud', '27b', 'Chidushei Agadot on Tamid');
  const tamid = flat(sections('Chidushei Agadot on Tamid')[53]);
  await show(tamid.length);
  ok('Tamid, which begins on 25b, too', tamid.length > 1 && (await drawn()).join() === tamid.join(), String(tamid.length));
  // a chapter of the yerushalmi is divided by halachah, line 2 of the chapter is the first or second line of a halachah and not halachah 2
  const pm = 'Penei Moshe on Jerusalem Talmud Berakhot', yer = book('Jerusalem Talmud Berakhot').he[0], want = book(pm).he[0];
  await open('Jerusalem Talmud Berakhot', 'Talmud', '1', pm);
  const spots = yer.flatMap((h, i) => h.flatMap((x, k) => (x ? [[i, k]] : [])));
  for (const line of [0, 1, 2, 10, spots.length - 1]) {
    const [h, k] = spots[line], mineHere = flat(want[h]?.[k] || []);
    await page.evaluate((n) => document.querySelectorAll('#bookText .verse, .verse')[n].click(), line);
    await show(mineHere.length);
    ok('line ' + (line + 1) + ' of the Yerushalmi has the Penei Moshe of its own place, ' + mineHere.length, (await drawn()).join() === mineHere.join(), (await drawn()).join().slice(0, 90));
  }
  ok('no script errors', !errors.length, errors.join(' | '));
} finally {
  await browser?.close();
  srv.kill();
}
console.log(failed ? n - failed + '/' + n + ' checks passed, ' + failed + ' FAILED' : n + '/' + n + ' checks passed');
process.exit(failed ? 1 : 0);
