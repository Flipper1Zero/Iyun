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

// 0-8 s the teacher reads a line; 8-18 s explains; 18-26 s another voice; then the teacher reads, and wanders off into the traffic, and reads again
function classroom() {
  const R = 16000, talk = 'on the way here i was stuck on the highway for forty minutes a truck flipped over by the bridge and the police closed two lanes my wife calls and says you left the lights on in the garage and the guy next to me starts selling coffee for five dollars a cup so i bought two and my phone died'.split(' ');
  const heard = []; let t = 0;
  const say = (list, d) => list.forEach((w) => { heard.push([w, t, t + d * 0.9]); t += d; });
  const line = (a, b) => A.slice(a, b).map((w) => w.replace(/[^\u05D0-\u05EA"']/g, ''));
  say(line(462, 478), 0.5); say('so here he is telling you what the reason is and why it has to be that way because otherwise somebody could think it is not so and then he goes on'.split(' '), 0.32);
  t = 18; say('but why does he say it here if he said it there'.split(' '), 0.7); t = 26;
  say(line(480, 494), 0.5); const from = t; say(talk, 0.36); const to = t; say(line(496, 512), 0.5);
  const n = Math.ceil(t + 1) * R, o = new Float32Array(n), V = [[730, 1090, 2440], [270, 2290, 3010], [300, 870, 2240], [530, 1840, 2480], [570, 840, 2410]];
  let seed = 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const st = [[0, 0], [0, 0], [0, 0]]; let ph = 0, v = V[0], f = 105, amp = 1, scale = 1;
  for (let i = 0; i < n; i++) {
    if (i % 3200 === 0) { const other = i >= 18 * R && i < 26 * R; scale = other ? 1.22 : 1; v = V[Math.floor(rnd() * 5)]; f = (other ? 230 : 105) * (0.85 + rnd() * 0.3); amp = rnd() < 0.15 ? 0 : 1; }
    ph += f / R; let x = 0; if (ph >= 1) { ph -= 1; x = amp; } x += (rnd() - 0.5) * 0.01;
    for (let k = 0; k < 3; k++) { const r = Math.exp((-Math.PI * 90) / R), z = x + 2 * r * Math.cos((2 * Math.PI * v[k] * scale) / R) * st[k][0] - r * r * st[k][1]; st[k][1] = st[k][0]; st[k][0] = z; o[i] += z * [1, 0.6, 0.3][k] * 0.05; }
  }
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(R, 24); b.writeUInt32LE(R * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  o.forEach((x, i) => b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, x)) * 32000), 44 + i * 2));
  const file = path.join(data, 'A class.wav'), list = path.join(data, 'class.json');
  fs.writeFileSync(file, b); fs.writeFileSync(list, JSON.stringify({ words: heard }));
  return { file, words: list, tangent: { from, to, other: 18 } };
}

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

  console.log('A recorded class: other voices and a tangent');
  // the teacher and a second voice are made by the computer (a buzz shaped like changing vowels), so the real voice model is run and nobody's recording is needed
  const { file: lesson, words: said, tangent } = classroom();
  const ctx3 = await newContext({ viewport: { width: 1280, height: 900 } });
  page = await open(ctx3, '15a');
  const sent = []; ctx3.on('request', (q) => { if (q.method() !== 'GET') sent.push(q.url()); });
  await page.setInputFiles('.shiur-list input[type=file]', lesson);
  await page.waitForSelector('.shiur-setup');
  await page.setInputFiles('.shiur-setup input[type=file]', said);
  await page.waitForSelector('.shiur-bar');
  await page.waitForFunction(() => window.IYUN_SHIUR.player().audio.duration > 1);
  ok('the panel says that a part seems to be a tangent', /One part seems to be a tangent/.test(await page.textContent('.shiur-panel > .ws-status')), await page.textContent('.shiur-panel > .ws-status'));
  await page.click('#toolClose');
  const mid = (tangent.from + tangent.to) / 2, clock = () => page.evaluate(() => window.IYUN_SHIUR.player().audio.currentTime);
  await seek(page, mid);
  ok('while it plays the player says so', /may be a tangent/.test(await page.textContent('.shiur-tag')));
  await seek(page, tangent.from + 2);
  await page.click('.shiur-play'); await page.waitForTimeout(700);
  ok('a tangent is played unless the learner says otherwise', (await clock()) < tangent.to - 3);
  await page.click('.shiur-bar button:has-text("Skip tangents")');
  await page.waitForFunction((t) => window.IYUN_SHIUR.player().audio.currentTime >= t - 3, tangent.to, { timeout: 4000 }).then(() => ok('with “Skip tangents” it is passed over', true), () => ok('with “Skip tangents” it is passed over', false));
  await page.waitForSelector('.shiur-tag:has-text("Skipped a tangent")');
  await page.click('.shiur-tag button:has-text("Play it")');
  await page.waitForTimeout(600);
  ok('“Play it” brings that one back', (await clock()) < tangent.from + 8, String(await clock()));
  await page.click('.shiur-play');

  await page.click('.shiur-bar button:has-text("Voices and tangents")');
  ok('it says the work is done on the device before anything is downloaded', /not sent anywhere/.test(await page.textContent('.shiur-sheet')));
  ok('no switch for other voices before they are known', await page.locator('.shiur-bar button:has-text("Skip other voices")').isHidden());
  await page.click('.shiur-sheet button:has-text("Find the voices")');
  await page.waitForFunction(() => document.querySelectorAll('.shiur-voices input').length || /could not|cannot|No voices/.test(document.querySelector('.shiur-say').textContent), null, { timeout: 90000 });
  const heardVoices = await page.locator('.shiur-voices label').allTextContents();
  ok('two voices are told apart, the teacher ticked and first', heardVoices.length === 2 && /heard most/.test(heardVoices[0]) && await page.locator('.shiur-voices input').nth(0).isChecked() && !(await page.locator('.shiur-voices input').nth(1).isChecked()), heardVoices.join(' | ') + ' ' + await page.textContent('.shiur-say'));
  ok('no sound left the device', sent.length === 0, sent.join());
  await seek(page, tangent.other + 0.5);
  await page.click('.shiur-play');
  await page.waitForFunction((t) => window.IYUN_SHIUR.player().audio.currentTime >= t, tangent.other + 6, { timeout: 3000 }).then(() => ok('the other voice is skipped', true), () => ok('the other voice is skipped', false));
  await page.click('.shiur-play');
  await page.locator('.shiur-voices input').nth(1).check();
  await seek(page, tangent.other + 1);
  await page.click('.shiur-play'); await page.waitForTimeout(700);
  ok('ticking that voice plays it again', (await clock()) < tangent.other + 5, String(await clock()));
  await page.click('.shiur-bar button:has-text("Reduce background noise")');
  const from = await clock(); await page.waitForTimeout(700);
  ok('reducing the noise leaves the shiur playing', (await clock()) > from + 0.2 && await page.locator('.shiur-bar button:has-text("Reduce background noise")').getAttribute('aria-pressed') === 'true');
  await page.click('.shiur-play');
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(300);
  ok('the list fits a phone and leaves the text in view', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.querySelector('.shiur-bar').getBoundingClientRect().height < innerHeight * 0.75), String(await page.evaluate(() => document.querySelector('.shiur-bar').getBoundingClientRect().height)));
  await page.reload(); await page.waitForSelector('.w');
  await page.evaluate(() => window.IYUN_OPEN_TOOL('sync'));
  await page.click('.shiur-list button:has-text("Open")');
  await page.waitForFunction(() => window.IYUN_SHIUR.player()?.audio.duration > 1);
  ok('the voices and the choices are still there after a reload', await page.locator('.shiur-bar button:has-text("Skip tangents")').getAttribute('aria-pressed') === 'true' && await page.locator('.shiur-bar button:has-text("Skip other voices")').isVisible());
  await ctx3.close();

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
