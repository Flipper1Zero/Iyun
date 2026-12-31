// Browser exercise of the new preview using ONLY the frozen synthetic fixture.
// The mock is deliberately not an authentication test; production routes get
// their separate server permission tests. No external network or real media.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); }
catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const frozenRoot = path.join(root, 'tests/fixtures/shiur-v1');
const route = '/api/shiur-v1/sample/';
const assets = new Map([
  ['player', [path.join(root, 'src/private/shiur-v1/player.html'), 'text/html; charset=utf-8']],
  ['player.css', [path.join(root, 'src/private/shiur-v1/player.css'), 'text/css; charset=utf-8']],
  ['player.js', [path.join(root, 'src/private/shiur-v1/player.js'), 'text/javascript; charset=utf-8']],
  ['iyun-shiur.js', [path.join(frozenRoot, 'iyun-shiur.js'), 'text/javascript; charset=utf-8']],
  ['shiur.json', [path.join(frozenRoot, 'sample/shiur.json'), 'application/json']],
  ['clean.wav', [path.join(frozenRoot, 'sample/clean.wav'), 'audio/wav']],
]);
let allowed = false;
let requests = [];
const srv = createServer((req, res) => {
  // the reader is its own page, a stand-in is enough to see where a source link leads
  if (req.url.startsWith('/gemara.html?')) { res.writeHead(200, {'Content-Type':'text/html'}).end('<title>Reader</title>'); return; }
  requests.push(req.url);
  const name = req.url.startsWith(route) && req.url.slice(route.length);
  res.setHeader('Cache-Control', 'no-store');
  // A mock may return the page and assets while refusing status. This
  // deliberately verifies the page fails closed even in that scenario.
  if (name === 'status') {
    if (!allowed) { res.writeHead(404).end(); return; }
    res.writeHead(200, {'Content-Type':'application/json'}).end(JSON.stringify({
      enabled:true, preview:true, synthetic:true, originalAvailable:false
    }));
    return;
  }
  if (!assets.has(name) || (!allowed && ['shiur.json', 'clean.wav'].includes(name))) {
    res.writeHead(404).end(); return;
  }
  const [file, mime] = assets.get(name);
  const data = readFileSync(file);
  const r = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
  const from = r ? +r[1] : 0, to = r && r[2] ? Math.min(+r[2], data.length - 1) : data.length - 1;
  if (r && (from > to || from >= data.length)) { res.writeHead(416, {'Content-Range':'bytes */'+data.length}).end(); return; }
  res.writeHead(r ? 206 : 200, {
    'Content-Type': mime,
    'Content-Length': to - from + 1,
    'Accept-Ranges': 'bytes',
    ...(r ? { 'Content-Range': 'bytes ' + from + '-' + to + '/' + data.length } : {})
  }).end(data.subarray(from, to + 1));
});
await new Promise(r => srv.listen(0,'127.0.0.1',r));
const base = 'http://127.0.0.1:' + srv.address().port;
const chromiumPath = process.env.CHROMIUM_PATH;
let browser;
try { browser = await chromium.launch(chromiumPath ? {executablePath:chromiumPath,args:['--no-sandbox']} : {}); }
catch (error) { await new Promise(resolve => srv.close(resolve)); throw error; }
const issues=[];
const check=(name, predicate)=>{assert.ok(predicate,name); console.log('✓ '+name);};
const page=await browser.newPage({viewport:{width:393,height:852}});
page.on('pageerror', e=>issues.push(e.message));
try {
  await page.goto(base + route + 'player');
  await page.waitForFunction(()=>document.getElementById('preview-status').textContent==='Shiur preview unavailable.');
  check('status denial hides the player', await page.locator('#player').isHidden());
  check('denied player never requests JSON or audio', !requests.some(x=>/\/(shiur\.json|clean\.wav)$/.test(x)));
  allowed = true; requests=[];
  await page.reload();
  await page.waitForFunction(()=>!document.getElementById('player').hidden);
  await page.waitForFunction(()=>document.getElementById('audio').duration===25);
  check('authorized synthetic fixture renders', /Made-up sample/.test(await page.locator('#recording-title').textContent()));
  check('original is explicitly unavailable', /Original audio is not supplied/.test(await page.locator('#player').textContent()));
  check('no autoplay', await page.evaluate(()=>document.getElementById('audio').paused));
  check('mobile preview fits viewport', await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth));
  async function seek(seconds) {
    await page.evaluate(t=>{ const a=document.getElementById('audio'); a.pause(); a.currentTime=t; },seconds);
    await page.waitForFunction(t=>Math.abs(document.getElementById('audio').currentTime-t)<.1,seconds);
    await page.waitForTimeout(150);
  }
  await seek(4.2);
  check('ornamental null key is not falsely highlighted', await page.locator('.word.is-current').count()===0);
  await seek(4.6);
  check('prepared snippet word highlight follows clean/original time', await page.locator('.word.is-current').count()===1);
  const help = page.locator('#help-content');
  const meaning = help.locator('section:has(> h5:text-is("What it means"))');
  await seek(16.1); // original 25.1, supporting phrase ends at 27.4.
  await page.click('#lost-button');
  check("I'm lost shows the current Gemara and English", /מִשָּׁעָה/.test(await help.textContent()) && /From the time the priests go in to eat/.test(await help.textContent()));
  check("I'm lost does not mark the answer finished early", /still open/.test((await meaning.allTextContents()).join(' ')) && !/From the time the priests go in to eat/.test((await meaning.allTextContents()).join(' ')));
  check('help transcript and computer meaning are separate', await help.locator('h5:text-is("Transcript")').count()===1 && /No rabbi has checked them./.test((await meaning.allTextContents()).join(' ')));
  check('completed previous step offers Hear it', await meaning.locator('h6:text-is("A question")').count()===1 && await help.getByRole('button',{name:/Hear it/}).count()===1);
  await help.getByRole('button',{name:/Hear it/}).click();
  check('Hear it seeks to the earlier clean interval', await page.waitForFunction(()=>{const t=document.getElementById('audio').currentTime;return t>=4&&t<6.5;}).then(()=>true));
  await page.click('#return-button');
  check('return restores place after Hear it', Math.abs(await page.evaluate(()=>document.getElementById('audio').currentTime)-16.1)<.2);
  await seek(16.8);
  await page.click('#evidence-button');
  const evidenceTranscript = help.locator('h5:text-is("Transcript") + p');
  check('incomplete evidence shows completed transcript words but not future speech', /Mishaah/.test(await evidenceTranscript.textContent()) && !/shehakohanim/.test(await evidenceTranscript.textContent()));
  check('incomplete evidence immediately shows source excerpt and exact location', /still in progress/.test(await help.textContent()) && /Berakhot 2a · segment 0 · words 5–8/.test(await help.textContent()) && /מִשָּׁעָה/.test(await help.textContent()));
  check('incomplete evidence meaning does not reveal future speech', !/From the time the priests go in to eat/.test((await meaning.allTextContents()).join(' ')));
  await page.click('#last-button');
  check('previous replay uses the original time range', /original timeline/.test(await help.textContent()));
  check('past meaning only while supporting phrase unfinished', !/priests go in/.test((await meaning.allTextContents()).join(' ')) && /No rabbi has checked them./.test((await meaning.allTextContents()).join(' ')));
  check('clean timeline cut is acknowledged', /seconds were skipped/.test(await help.textContent()));
  await help.getByRole('button',{name:'Hear the previous 20 seconds of clean sound'}).click();
  const clean = help.locator('section:has(> h5:text-is("Clean replay evidence"))');
  check('clean replay has separate transcript and labeled meaning', await clean.locator('h5:text-is("Transcript")').count()===1 && /No rabbi has checked them./.test(await clean.locator('section:has(> h5:text-is("What it means"))').textContent()));
  await page.click('#return-button');
  check('return restores place', Math.abs(await page.evaluate(()=>document.getElementById('audio').currentTime)-16.8)<.2);
  await seek(18.6); // original 27.6, evidence completed but reading line remains current
  await page.click('#evidence-button');
  check('completed evidence opens exact text location', /Berakhot 2a · segment 0 · words 5–8/.test(await help.textContent()));
  const source = help.locator('a').last();
  check('the source link names the page and opens apart from the player', await source.textContent() === 'Open Berakhot 2a' && await source.getAttribute('target') === '_blank' && await source.getAttribute('rel') === 'noopener');
  const [reader] = await Promise.all([page.context().waitForEvent('page'), source.click()]);
  await reader.waitForURL(/gemara\.html/);
  check('the source link leads to that daf', new URL(reader.url()).pathname + new URL(reader.url()).search === '/gemara.html?tractate=Berakhot&daf=2a');
  await reader.close();
  check('completed reading translation is Gemara excerpt, not AI meaning', /From the time the priests go in to eat/.test(await help.textContent()) && !/From the time the priests go in to eat/.test((await meaning.allTextContents()).join(' ')) && /Mishaah/.test(await evidenceTranscript.textContent()));
  await seek(19.1);
  await page.click('#lost-button');
  check('answered state appears after completion', /answered/.test((await meaning.allTextContents()).join(' ')));
  await page.click('#last-button');
  check('completed reading lines are excerpted separately, not labeled AI', /From when do we read Shema in the evenings\?/.test(await help.textContent()) && /From the time the priests go in to eat/.test(await help.textContent()) && !/From when do we read Shema in the evenings\?|From the time the priests go in to eat/.test((await meaning.allTextContents()).join(' ')));
  await help.getByRole('button',{name:'Hear the previous 20 seconds of clean sound'}).click();
  check('completed reading lines in clean replay are excerpted separately', /From the time the priests go in to eat/.test(await clean.textContent()) && !/From the time the priests go in to eat/.test(await clean.locator('section:has(> h5:text-is("What it means"))').textContent()));
  await seek(8);
  await page.click('#last-button');
  await page.click('#return-button');
  check('repeated last replay returns to original 19.1, not intermediate 8', Math.abs(await page.evaluate(()=>document.getElementById('audio').currentTime)-19.1)<.2);
  await seek(19.1);
  await page.click('#lost-button');
  await help.getByRole('button',{name:/Hear it/}).click();
  check('earlier Hear it reaches its mapped clean interval', await page.waitForFunction(()=>{const t=document.getElementById('audio').currentTime;return t>=4&&t<6.5;}).then(()=>true));
  await page.click('#last-button');
  await page.click('#return-button');
  check('last replay after earlier Hear it returns to original 19.1', Math.abs(await page.evaluate(()=>document.getElementById('audio').currentTime)-19.1)<.2);
  // Exercise bounded replay with elapsed native media time. Faster
  // playback keeps this deterministic without faking a timeupdate.
  await seek(19.1);
  await page.evaluate(()=>{document.getElementById('audio').playbackRate=8;});
  await page.click('#last-button');
  await page.waitForFunction(()=>{const a=document.getElementById('audio');return a.paused&&a.currentTime>=19.08;},null,{timeout:15000});
  check('replay auto-stop preserves Return',await page.locator('#return-button').isVisible());
  await page.evaluate(()=>document.getElementById('audio').dispatchEvent(new Event('timeupdate')));
  check('post-auto-pause timeupdate preserves Return',await page.locator('#return-button').isVisible());
  await page.click('#return-button');
  check('Return after auto-stop reaches original position',Math.abs(await page.evaluate(()=>document.getElementById('audio').currentTime)-19.1)<.2);
  await page.click('#last-button');
  await page.waitForFunction(()=>{const a=document.getElementById('audio');return a.paused&&a.currentTime>=19.08;},null,{timeout:15000});
  await page.evaluate(async()=>{const a=document.getElementById('audio');a.playbackRate=1;await a.play();});
  const newPlace=await page.waitForFunction(()=>{
    const a=document.getElementById('audio');
    if(a.currentTime>19.3&&document.getElementById('return-button').hidden){a.pause();return a.currentTime;}
    return false;
  },null,{timeout:10000}).then(x=>x.jsonValue());
  check('normal listening past saved place hides Return',newPlace>19.3);
  await page.click('#last-button');
  await page.click('#return-button');
  check('new replay after ordinary listening returns to new place',Math.abs(await page.evaluate(()=>document.getElementById('audio').currentTime)-newPlace)<.2);
  await seek(19.1);
  await page.click('#last-button');
  await seek(21.2);
  check('manual seek past saved place during replay clears Return',await page.locator('#return-button').isHidden());
  await page.click('#last-button');
  await page.click('#return-button');
  check('new replay after manual seek returns to new place',Math.abs(await page.evaluate(()=>document.getElementById('audio').currentTime)-21.2)<.2);
  check('Leviathan resting and no new question controls', /Leviathan is resting/.test(await page.locator('#player').textContent()));
  check('no unexpected route requests', requests.every(x=>x.startsWith(route) && ['player','player.css','player.js','iyun-shiur.js','status','shiur.json','clean.wav'].includes(x.slice(route.length)) || x==='/favicon.ico'));
  check('no browser script errors', issues.length===0);
  console.log('All player assertions passed using the frozen synthetic fixture.');
} finally {
  await browser.close(); srv.close();
}
