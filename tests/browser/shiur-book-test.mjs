// follows a made-up shiur in the book reader: pointed text, a section change without leaving the page, and the hand links of each section
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { freePort } from '../../scripts/lib/free-port.mjs';
let chromium;
try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PORT = await freePort(), BASE = 'http://127.0.0.1:' + PORT, data = fs.mkdtempSync(path.join(os.tmpdir(), 'shiur-book-'));
const srv = spawn(process.execPath, ['server.js'], { cwd: root, env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', IYUN_DATA_DIR: data }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/api/status')).ok) break; } catch {} await new Promise((r) => setTimeout(r, 200)); }
let total = 0, failed = 0;
const ok = (n, c, d = '') => { total++; if (!c) failed++; console.log((c ? '  ✓ ' : '  ✗ ') + n + (!c && d ? ' :: ' + d : '')); };
function wav(seconds) {
  const n = 8000 * seconds, b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(8000, 24); b.writeUInt32LE(16000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  const f = path.join(data, 'Parsha.wav'); fs.writeFileSync(f, b); return f;
}
// a Chromium switch; WebKit refuses to start when given it. In WebKit this throwaway context is like a private window, where a recording is kept as bytes
const browser = await chromium.launch({ args: chromium.name() === 'webkit' ? [] : ['--autoplay-policy=no-user-gesture-required'] });
const errors = [];
try {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 850 } })).newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  const same = () => page.evaluate(() => window.samePage === true); // gone once another page loads
  await page.goto(BASE + '/book.html?name=Genesis&category=Tanakh&ref=1');
  await page.waitForSelector('#bookText .word');
  await page.evaluate(() => { window.samePage = true; });
  // verse 3 of chapter 1, some talk, then verse 4 of chapter 2, as a recogniser would write them (no vowels, a word at a time)
  const verse = (part, line) => page.evaluate(async ([p, l]) => (await window.IYUN_BOOK.linesOf(p))[l].he.split(/\s+/).filter(Boolean), [part, line]);
  const one = await verse('1', 5), two = await verse('2', 6), heard = [];
  let t = 6;
  const read = (list) => list.forEach((w) => { heard.push([w.replace(/[\u0591-\u05bd\u05bf-\u05c7]/g, ''), t, t + 0.45]); t += 0.5; });
  read(one);
  'so what is he saying to us in this place'.split(' ').forEach((w) => { heard.push([w, t, t + 0.25]); t += 0.3; });
  const second = t; read(two);
  const transcript = path.join(data, 'words.json');
  fs.writeFileSync(transcript, JSON.stringify({ words: heard }));

  await page.click('#appsToggle');
  await page.click('#appsList button:has-text("Audio sync")');
  await page.waitForSelector('.shiur-list input[type=file]', { state: 'attached' });
  ok('linking by hand is still there', (await page.locator('.sync-by-hand .audio-sync').count()) === 1);
  await page.setInputFiles('.shiur-list input[type=file]', wav(Math.ceil(t) + 2));
  await page.waitForSelector('.shiur-setup');
  ok('it asks for sections, not dapim', !/dapim|daf\b/i.test(await page.textContent('.shiur-panel')), await page.textContent('.shiur-panel'));
  await page.setInputFiles('.shiur-setup input[type=file]', transcript);
  await page.waitForSelector('.shiur-bar');
  await page.waitForFunction(() => window.IYUN_SHIUR.player().audio.duration > 1);
  const lit = () => page.evaluate(() => { const n = document.querySelectorAll('.shiur-now'); return { section: window.IYUN_BOOK.section, at: n[0] ? n[0].dataset.segment + ':' + n[0].dataset.word : null, n: n.length, line: window.IYUN_BOOK.active }; });
  const seek = async (s) => { await page.evaluate((x) => { window.IYUN_SHIUR.player().audio.currentTime = x; }, s); await page.waitForTimeout(500); };
  await seek(6 + 0.5 * 4 + 0.1);
  let now = await lit();
  ok('the word being read lights up in a pointed text', now.section === '1' && now.at === '5:4' && now.n === 1 && now.line === 5, JSON.stringify(now));
  await seek(second + 0.5 * 5 + 0.1);
  await page.waitForFunction(() => window.IYUN_BOOK.section === '2' && document.querySelector('.shiur-now'), null, { timeout: 8000 }).catch(() => {});
  now = await lit();
  ok('the next chapter opens when the shiur gets there', now.section === '2' && now.at === '6:5', JSON.stringify(now));
  ok('without leaving the page', (await same()) && (await page.evaluate(() => new URL(location.href).searchParams.get('ref'))) === '2' && (await page.locator('.shiur-bar').isVisible()));
  ok('the lit word comes to rest between the player and the bottom strip', await page.waitForFunction(() => { const n = document.querySelector('.shiur-now'); if (!n) return false; const r = n.getBoundingClientRect(); return r.top > document.querySelector('.shiur-bar').getBoundingClientRect().bottom && r.bottom < document.querySelector('.translation-strip').getBoundingClientRect().top; }, null, { timeout: 5000 }).then(() => true, () => false));
  ok('the player does not cover the side panels', await page.evaluate(() => { const roof = document.querySelector('.shiur-bar').getBoundingClientRect().bottom; return ['#toolPanel', '#sectionsPane'].every((q) => document.querySelector(q).getBoundingClientRect().top >= roof - 1); }));
  ok('the title and the section list follow', /2/.test(await page.textContent('#reference')) && (await page.getAttribute('#sectionsList [aria-current]', 'href')).includes('ref=2'));
  // hand links belong to the section on screen
  await page.evaluate(() => localStorage.setItem('iyun.book.' + window.IYUN_BOOK.canonical + '.1.sync', JSON.stringify([{ segment: 5, time: 3 }])));
  await page.click('#toolClose');
  await page.click('#prev');
  await page.waitForFunction(() => window.IYUN_BOOK.section === '1');
  ok('changing chapter yourself keeps the player and stops the following', (await same()) && (await page.locator('.shiur-bar').isVisible()) && /Back to 2/.test(await page.textContent('.shiur-where')), await page.textContent('.shiur-where'));
  await page.click('.shiur-where');
  await page.waitForFunction(() => window.IYUN_BOOK.section === '2');
  await page.click('.shiur-bar button:has-text("Tap a word to hear it")');
  await page.waitForSelector('#bookText .word[data-segment="6"]');
  await page.locator('#bookText .word[data-segment="6"][data-word="2"]').click();
  await page.waitForTimeout(200);
  const at = await page.evaluate(() => { const a = window.IYUN_SHIUR.player().audio; a.pause(); return a.currentTime; });
  ok('tapping a word plays from there', Math.abs(at - second - 1) < 0.9, at + ' vs ' + (second + 1));
  await page.click('.shiur-close');
  await page.click('#prev');
  await page.waitForLoadState('load');
  await page.waitForFunction(() => window.IYUN_BOOK?.section === '1' && document.querySelector('#bookText .word'));
  ok('with the player closed a chapter opens as before', !(await same()));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(BASE + '/book.html?name=Exodus&category=Tanakh&ref=1');
  await page.waitForSelector('#bookText .word');
  await page.click('#appsToggle');
  await page.click('#appsList button:has-text("Audio sync")');
  await page.waitForSelector('.shiur-list input[type=file]', { state: 'attached' });
  ok('another book does not list it', (await page.locator('.shiur-list .ws-row').count()) === 0);
  ok('no script errors', errors.length === 0, errors.join(' | '));
} catch (e) { failed++; console.log('  ✗ stopped: ' + String(e.stack || e).slice(0, 600)); }
await browser.close();
srv.kill();
fs.rmSync(data, { recursive: true, force: true });
console.log(failed ? `\n${failed} of ${total} checks failed` : `\nAll ${total} checks passed`);
process.exit(failed ? 1 : 0);
