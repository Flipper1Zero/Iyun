// follows a made-up shiur on the real daf page: add a recording, match it (by transcript, and through a stand-in for the speech service), play it, let the daf turn, fix a place, skip, come back after a reload, delete
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { freePort } from '../../scripts/lib/free-port.mjs';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PORT = await freePort(), BASE = 'http://127.0.0.1:' + PORT, data = fs.mkdtempSync(path.join(os.tmpdir(), 'shiur-'));
const srv = spawn(process.execPath, ['server.js'], { cwd: root, env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', IYUN_DATA_DIR: data }, stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/api/status')).ok) break; } catch {} await new Promise((r) => setTimeout(r, 200)); }
let total = 0, failed = 0;
const ok = (n, c, d = '') => { total++; if (!c) failed++; console.log((c ? '  ✓ ' : '  ✗ ') + n + (!c && d ? ' :: ' + d : '')); };

// a soft tone as the recording; what was "said" comes from the transcript below
function wav(seconds) {
  const rate = 8000, n = rate * seconds, b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(i * 0.3) * 6000), 44 + i * 2);
  const f = path.join(data, 'My shiur.wav'); fs.writeFileSync(f, b); return f;
}
globalThis.window = {};
require(path.join(root, 'src/js/daf-data.js'));
const words = (daf) => { const d = globalThis.window.IYUN_DAFS.find((x) => x.dafEn === daf); return (d.mishnah + ' ' + d.gemara).trim().split(/\s+/); };
const A = words('15a'), B = words('15b');
// 0-8 s nothing, then a line of 15a, talk, 6 s of nothing, a line of 15b
const heard = []; let t = 8;
const read = (list, a, b) => { for (let i = a; i < b; i++) { heard.push([list[i].replace(/[^\u05D0-\u05EA"']/g, ''), t, t + 0.45]); t += 0.5; } };
read(A, 462, 478);
for (const w of 'so here he is telling you what the reason is'.split(' ')) { heard.push([w, t, t + 0.25]); t += 0.3; }
t += 6; const second = t; read(B, 14, 30);
const LENGTH = Math.ceil(t) + 3, shiur = wav(LENGTH), transcript = path.join(data, 'words.json');
fs.writeFileSync(transcript, JSON.stringify({ words: heard }));

// a Chromium switch; WebKit refuses to start when given it
const browser = await chromium.launch({ args: chromium.name() === 'webkit' ? [] : ['--autoplay-policy=no-user-gesture-required'] });
const errors = [];
// the recording is kept in IndexedDB as a file. WebKit refuses to store a file there in a throwaway context (like private browsing), so it gets a profile on disk; the others keep the throwaway one
let profiles = 0;
const newContext = (options) => chromium.name() === 'webkit' ? chromium.launchPersistentContext(path.join(data, 'profile-' + ++profiles), options) : browser.newContext(options);
async function open(ctx, daf = '14b') {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(BASE + '/gemara.html?daf=' + daf);
  await page.waitForSelector('.w');
  await page.evaluate(() => window.IYUN_OPEN_TOOL('sync'));
  await page.waitForSelector('.shiur-list input[type=file]', { state: 'attached' });
  return page;
}
const seek = async (page, s) => { await page.evaluate((x) => { window.IYUN_SHIUR.player().audio.currentTime = x; }, s); await page.waitForTimeout(500); };
const lit = (page) => page.evaluate(() => ({ daf: window.IYUN_READER.daf().dafEn, key: document.querySelector('.shiur-now')?.dataset.key || null, n: document.querySelectorAll('.shiur-now').length }));
const offset = (daf) => (globalThis.window.IYUN_DAFS.find((x) => x.dafEn === daf).mishnah.trim() ? globalThis.window.IYUN_DAFS.find((x) => x.dafEn === daf).mishnah.trim().split(/\s+/).length : 0);
const key = (daf, i) => 'g' + (i - offset(daf));
try {
  const ctx = await newContext({ viewport: { width: 1280, height: 850 } });
  let page = await open(ctx);
  console.log('With a transcript');
  await page.setInputFiles('.shiur-list input[type=file]', shiur);
  await page.waitForSelector('.shiur-setup');
  ok('automatic listening says plainly that it is off', await page.locator('.shiur-setup button:has-text("Listen and match")').isDisabled() && /not switched on/.test(await page.textContent('.shiur-setup')));
  await page.setInputFiles('.shiur-setup input[type=file]', transcript);
  await page.waitForSelector('.shiur-bar');
  await page.waitForFunction(() => window.IYUN_SHIUR.player().audio.duration > 1);
  ok('the match says where the shiur is and that a computer made it', /15a to 15b/.test(await page.textContent('.shiur-panel > .ws-status')) && /made by computer/.test(await page.textContent('.shiur-panel > .ws-status')));
  await page.click('#toolClose');
  ok('the player stays when the tool panel closes', await page.locator('.shiur-bar').isVisible());

  await seek(page, 8 + 0.5 * 5 + 0.1);
  let now = await lit(page);
  ok('the daf turns to where the shiur is and one word lights up', now.daf === '15a' && now.n === 1, JSON.stringify(now));
  ok('it is the word being read', now.key === key('15a', 467), now.key + ' not ' + key('15a', 467));
  ok('the lit word comes to rest on the screen, below the player', await page.waitForFunction(() => { const r = document.querySelector('.shiur-now').getBoundingClientRect(); return r.top > document.querySelector('.shiur-bar').getBoundingClientRect().bottom - 1 && r.bottom < innerHeight; }, null, { timeout: 4000 }).then(() => true, () => false));
  await seek(page, second + 0.5 * 4 + 0.1);
  await page.waitForFunction(() => window.IYUN_READER.daf().dafEn === '15b' && document.querySelector('.shiur-now'));
  now = await lit(page);
  ok('it turns the daf when the shiur moves on', now.daf === '15b' && now.key === key('15b', 18), JSON.stringify(now));

  await page.selectOption('.shiur-bar select', '2');
  await seek(page, 0);
  await page.click('.shiur-play');
  await page.waitForFunction(() => window.IYUN_SHIUR.player().audio.currentTime > 7, null, { timeout: 3000 }).then(() => ok('the empty start is skipped', true), () => ok('the empty start is skipped', false));
  ok('the speed changes', (await page.evaluate(() => window.IYUN_SHIUR.player().audio.playbackRate)) === 2);
  const first = (await lit(page)).key;
  await page.waitForTimeout(900);
  ok('the light moves on by itself while it plays', (await lit(page)).key !== first);
  await page.click('.shiur-play');
  ok('the same button pauses', await page.evaluate(() => window.IYUN_SHIUR.player().audio.paused));

  await seek(page, 8 + 0.5 * 5 + 0.1);
  await page.evaluate(() => window.IYUN_READER.openDaf('2a'));
  await page.waitForTimeout(300);
  ok('turning the daf yourself stops the following', (await page.evaluate(() => window.IYUN_READER.daf().dafEn)) === '2a' && /Back to 15a/.test(await page.textContent('.shiur-where')));
  await page.click('.shiur-where');
  await page.waitForFunction(() => window.IYUN_READER.daf().dafEn === '15a');
  ok('and one press goes back to the shiur', true);

  await page.click('.shiur-bar button:has-text("Tap a word to hear it")');
  await page.locator('.w[data-key="' + key('15a', 470) + '"]').click();
  await page.waitForTimeout(200);
  const at = await page.evaluate(() => window.IYUN_SHIUR.player().audio.currentTime);
  ok('tapping a word plays from there', at > 11.5 && at < 13.5, String(at));
  await page.evaluate(() => window.IYUN_SHIUR.player().audio.pause());

  await page.click('.shiur-bar button:has-text("Fix the place")');
  await seek(page, 10);
  await page.locator('.w[data-key="' + key('15a', 440) + '"]').click();
  await page.waitForTimeout(300);
  ok('a wrong place is fixed by tapping the right word', (await lit(page)).key === key('15a', 440), JSON.stringify(await lit(page)));

  await page.reload();
  await page.waitForSelector('.w');
  await page.evaluate(() => window.IYUN_OPEN_TOOL('sync'));
  await page.waitForSelector('.shiur-list .ws-row');
  await page.click('.shiur-list button:has-text("Open")');
  await page.waitForFunction(() => window.IYUN_SHIUR.player()?.audio.duration > 1);
  await page.waitForTimeout(500);
  const kept = await page.evaluate(() => new Promise((yes) => { const r = indexedDB.open('iyun-shiurim', 1); r.onsuccess = () => { const q = r.result.transaction('sound').objectStore('sound').getAll(); q.onsuccess = () => yes(q.result.map((x) => (x instanceof Blob ? x.size : x.bytes.byteLength))); }; }));
  ok('the whole recording is kept, not a part of it', kept.length === 1 && kept[0] > 100000, JSON.stringify(kept));
  ok('after a reload the recording, the place and the fix are still there', (await lit(page)).key === key('15a', 440), JSON.stringify(await lit(page)));
  await page.click('.shiur-bar button:has-text("Fix the place")');
  await page.click('.shiur-bar button:has-text("Undo fix")');
  await page.waitForTimeout(300);
  ok('a fix can be undone', (await lit(page)).key !== key('15a', 440));
  await page.keyboard.press('Escape');
  ok('Escape ends fixing', (await page.locator('.shiur-mend').isHidden()));

  await page.evaluate(() => window.IYUN_OPEN_TOOL('sync'));
  await page.waitForSelector('.shiur-list .ws-row');
  await page.click('.shiur-list button:has-text("Delete")');
  ok('deleting asks first', (await page.locator('.shiur-list .ws-row').count()) === 1);
  await page.click('.shiur-list button:has-text("Delete for good?")');
  await page.waitForFunction(() => !document.querySelector('.shiur-list .ws-row'));
  ok('then the recording and the player are gone', (await page.locator('.shiur-bar').count()) === 0 && (await page.locator('.shiur-now').count()) === 0);
  await ctx.close();

  console.log('With automatic listening');
  // this half answers /api/listen itself. In WebKit a page under a service worker is out of reach of that, so none is registered there
  const ctx2 = await newContext({ viewport: { width: 390, height: 844 }, ...(chromium.name() === 'webkit' ? { serviceWorkers: 'block' } : {}) });
  let pieces = 0, fail = true, bytes = 0;
  await ctx2.route('**/api/listen**', async (route) => {
    const q = route.request();
    if (q.method() === 'GET') return route.fulfill({ json: { enabled: true } });
    const b = q.postDataBuffer(); bytes += b.length;
    if (fail) { fail = false; return route.fulfill({ status: 502, json: { error: 'The listening service did not answer.' } }); }
    if (b.toString('latin1', 0, 4) !== 'RIFF' || b.readUInt32LE(24) !== 16000 || b.readUInt16LE(22) !== 1) return route.fulfill({ status: 400, json: { error: 'bad sound' } });
    pieces++;
    return route.fulfill({ json: { words: heard } });
  });
  page = await open(ctx2, '15a');
  await page.evaluate(() => { window.IYUN_CLOUD.user = { id: 'tester' }; });
  await page.setInputFiles('.shiur-list input[type=file]', shiur);
  await page.waitForSelector('.shiur-setup');
  ok('it says where the sound goes before anything is sent', /Cloudflare/.test(await page.textContent('.shiur-setup')) && bytes === 0);
  await page.click('.shiur-setup button:has-text("Listen and match")');
  await page.waitForSelector('.shiur-bar', { timeout: 30000 });
  ok('the recording is sent as 16 kHz pieces, a failed one again, and matched', pieces === 1 && bytes > LENGTH * 32000, pieces + ' pieces ' + bytes);
  await page.click('#toolClose');
  await page.waitForFunction(() => window.IYUN_SHIUR.player().audio.duration > 1);
  await seek(page, 10.6);
  ok('it follows on a phone too', (await lit(page)).key === key('15a', 467), JSON.stringify(await lit(page)));
  ok('the player fits a phone without sideways scrolling', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.querySelector('.shiur-bar').getBoundingClientRect().height < 150), String(await page.evaluate(() => document.querySelector('.shiur-bar').getBoundingClientRect().height)));
  await page.evaluate(() => { window.IYUN_CLOUD.user = { id: 'someone-else' }; window.IYUN_OPEN_TOOL('sync'); });
  await page.waitForTimeout(500);
  ok('another account on this browser does not see it', (await page.locator('.shiur-list .ws-row').count()) === 0);
  ok('no script errors', errors.length === 0, errors.join(' | '));
} catch (e) { failed++; console.log('  ✗ stopped: ' + String(e.stack || e).slice(0, 600)); }
await browser.close();
srv.kill();
fs.rmSync(data, { recursive: true, force: true });
console.log(failed ? `\n${failed} of ${total} checks failed` : `\nAll ${total} checks passed`);
process.exit(failed ? 1 : 0);
