// drives the study tools in the daf reader the way a person does: flowchart editor, audio sync with a real recording from disk, media links (unsafe addresses refused), the conversation panel and the reader workspace
import { spawn } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import { freePort } from '../../scripts/lib/free-port.mjs';
const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright'));
}
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PORT = await freePort(),
  BASE = 'http://127.0.0.1:' + PORT,
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'tools-'));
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
let total = 0,
  failed = 0;
function ok(name, cond, detail = '') {
  total++;
  if (cond) console.log('  ✓ ' + name);
  else {
    failed++;
    console.log('  ✗ ' + name + (detail ? ' :: ' + detail : ''));
  }
}
// a two second 440 hz tone as a wav file, written to disk so the file chooser has a real recording
function wav(seconds = 2) {
  const rate = 8000,
    n = rate * seconds,
    buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + n * 2, 4);
  buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(rate, 24);
  buf.writeUInt32LE(rate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) buf.writeInt16LE(Math.round(Math.sin((i / rate) * 2 * Math.PI * 440) * 9000), 44 + i * 2);
  const file = path.join(data, 'tone.wav');
  fs.writeFileSync(file, buf);
  return file;
}
const browser = await chromium.launch();
async function openDaf(tool) {
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 860 }, acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(BASE + '/gemara.html?daf=2a' + (tool ? '&tool=' + tool : ''));
  await page.waitForSelector('#toolPanel:not([hidden])');
  return { ctx, page, errors };
}
const saved = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), key);

try {
  console.log('Flowchart');
  {
    const { ctx, page, errors } = await openDaf('flowcharts');
    const add = page.locator('.personal-flow button:has-text("Add this passage")');
    await add.click();
    await page.click('#toolContent button:has-text("Next phrase")');
    await add.click();
    await add.click();
    ok('three steps are drawn', (await page.locator('.pflow-node').count()) === 3);
    const flow = await saved(page, 'iyun.workspace.flow.v1');
    const nodes = Object.values(flow)[0];
    ok('they are saved with positions', nodes.length === 3 && nodes.every((n) => Number.isFinite(n.x) && Number.isFinite(n.y)));
    ok('a step is linked to its passage', nodes[0].segment === 0 && nodes[1].segment === 1);
    const before = nodes[1].x;
    const box = await page.locator('.pflow-node').nth(1).boundingBox();
    await page.mouse.move(box.x + 30, box.y + 20);
    await page.mouse.down();
    await page.mouse.move(box.x + 130, box.y + 60, { steps: 6 });
    await page.mouse.up();
    const moved = Object.values(await saved(page, 'iyun.workspace.flow.v1'))[0][1].x;
    ok('dragging a step moves it and saves the place', moved > before + 40, before + ' -> ' + moved);
    await page.click('.personal-flow button:has-text("Undo")');
    ok('Undo puts it back', Object.values(await saved(page, 'iyun.workspace.flow.v1'))[0][1].x === before);
    await page.click('.personal-flow button:has-text("Redo")');
    ok('Redo moves it again', Object.values(await saved(page, 'iyun.workspace.flow.v1'))[0][1].x === moved);
    // keyboard: select a step and nudge it
    await page.locator('.pflow-node').nth(0).focus();
    const x0 = Object.values(await saved(page, 'iyun.workspace.flow.v1'))[0][0].x;
    await page.keyboard.press('ArrowRight');
    ok('arrow keys move the focused step', Object.values(await saved(page, 'iyun.workspace.flow.v1'))[0][0].x === x0 + 10);
    // rename without dragging
    await page.fill('.pflow-inspector input[aria-label="Step name"]', '<img src=x onerror=alert(1)>');
    await page.locator('.pflow-inspector input[aria-label="Step name"]').dispatchEvent('change');
    ok('a name with markup is shown as text, not run', (await page.locator('.personal-flow img').count()) === 0 && (await page.locator('.pflow-node text').first().textContent()).includes('<img'));
    // connect: the second step now follows the first
    await page.locator('.pflow-node').nth(1).focus();
    const first = (await saved(page, 'iyun.workspace.flow.v1'));
    const firstId = Object.values(first)[0][0].id;
    await page.selectOption('.pflow-inspector select', firstId);
    ok('"Comes after" connects steps', Object.values(await saved(page, 'iyun.workspace.flow.v1'))[0][1].parent === firstId);
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('.personal-flow button:has-text("Export SVG")')]);
    const svgText = fs.readFileSync(await download.path(), 'utf8');
    ok('Export gives an SVG with the steps', svgText.includes('<svg') && svgText.includes('<rect') && svgText.includes('&lt;img'));
    await page.reload();
    await page.waitForSelector('#toolPanel:not([hidden])').catch(() => {});
    await page.evaluate(() => window.IYUN_OPEN_TOOL('flowcharts'));
    await page.waitForSelector('.personal-flow');
    ok('the chart is still there after a reload', (await page.locator('.pflow-node').count()) === 3);
    await page.locator('.pflow-node').first().focus();
    await page.locator('.pflow-inspector button:has-text("Remove step")').click();
    ok('removing a step keeps the others', (await page.locator('.pflow-node').count()) === 2);
    ok('no script errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  console.log('Audio Sync');
  {
    const { ctx, page, errors } = await openDaf('sync');
    await page.click('.sync-by-hand > summary');
    await page.setInputFiles('.audio-sync input[type=file]', wav());
    await page.waitForFunction(() => {
      const a = document.querySelector('.audio-sync audio');
      return a && a.readyState >= 1 && a.duration > 1;
    });
    const loaded = await page.evaluate(() => {
      const a = document.querySelector('.audio-sync audio');
      return a ? { ready: a.readyState, duration: a.duration } : null;
    });
    ok(
      'a recording from disk loads (blob playback is allowed)',
      loaded && loaded.ready >= 1 && loaded.duration > 1,
      JSON.stringify(loaded)
    );
    await page.waitForFunction(() => /Waveform ready/.test(document.querySelector('.audio-sync .ws-status').textContent));
    ok(
      'its waveform is drawn locally',
      /Waveform ready/.test(await page.textContent('.audio-sync .ws-status')) &&
        (await page.locator('.audio-sync canvas').count()) === 1
    );
    await page.evaluate(() => { document.querySelector('.audio-sync audio').currentTime = 0.5; });
    await page.click('.audio-sync button:has-text("Link this passage here")');
    let cues = Object.values(await saved(page, 'iyun.daf.audio-cues.v1'))[0];
    ok('linking a passage saves a cue at the playhead', cues.length === 1 && Math.abs(cues[0].time - 0.5) < 0.2, JSON.stringify(cues));
    ok('the cue appears as a marker and a row', (await page.locator('.sync-marker').count()) === 1 && (await page.locator('.sync-cue').count()) === 1);
    await page.fill('.sync-cue .sync-time', '0:01.2');
    await page.locator('.sync-cue .sync-time').dispatchEvent('change');
    cues = Object.values(await saved(page, 'iyun.daf.audio-cues.v1'))[0];
    ok('a cue time can be typed', Math.abs(cues[0].time - 1.2) < 0.01, JSON.stringify(cues));
    await page.locator('.sync-marker').focus();
    await page.keyboard.press('ArrowLeft');
    cues = Object.values(await saved(page, 'iyun.daf.audio-cues.v1'))[0];
    ok('Left arrow on a marker moves the cue earlier', Math.abs(cues[0].time - 0.7) < 0.01, JSON.stringify(cues));
    await page.selectOption('.sync-speed', '1.5');
    ok('speed changes the playback rate', (await page.evaluate(() => document.querySelector('.audio-sync audio').playbackRate)) === 1.5);
    await page.click('.sync-cue button:has-text("Remove")');
    ok('a cue can be removed', (Object.values(await saved(page, 'iyun.daf.audio-cues.v1'))[0] || []).length === 0);
    await page.click('#toolClose');
    ok('closing a tool does not drop focus to the top of the page', await page.evaluate(() => document.activeElement && document.activeElement !== document.body && !document.getElementById('toolPanel').contains(document.activeElement)), await page.evaluate(() => document.activeElement?.id || document.activeElement?.tagName));
    await page.evaluate(() => window.IYUN_OPEN_TOOL('markup'));
    ok('switching tools leaves no audio element behind', (await page.locator('audio').count()) === 0);
    ok('no script errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
  {
    // a file that is not audio gets a plain message, not a crash
    const { ctx, page, errors } = await openDaf('sync');
    const bad = path.join(data, 'notes.txt');
    fs.writeFileSync(bad, 'not audio');
    await page.click('.sync-by-hand > summary');
    await page.setInputFiles('.audio-sync input[type=file]', bad);
    await page.waitForFunction(() => /does not look like an audio file|cannot play/.test(document.querySelector('.audio-sync .ws-status').textContent));
    ok(
      'a file that is not audio is explained',
      /does not look like an audio file|cannot play/.test(
        await page.textContent('.audio-sync .ws-status')
      )
    );
    ok('no script errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  console.log('Media');
  {
    const { ctx, page } = await openDaf('media');
    const link = page.locator('.media-tool input[aria-label="Link"]');
    for (const bad of ['javascript:alert(1)', 'https://user:pw@example.org/x', 'file:///etc/passwd', 'not a url at all', '']) {
      await link.fill(bad);
      await page.click('.media-tool button:has-text("Attach link")');
    }
    ok('unsafe or malformed addresses are refused', (await page.locator('.media-list a').count()) === 0);
    await page.fill('.media-tool input[placeholder^="Title"]', 'A shiur');
    await link.fill('example.org/shiur.mp3');
    await page.click('.media-tool button:has-text("Attach link")');
    const a = page.locator('.media-list a');
    ok('a good address is attached as a safe link', (await a.count()) === 1 && /noopener/.test(await a.getAttribute('rel')) && (await a.getAttribute('href')) === 'https://example.org/shiur.mp3' && (await a.getAttribute('target')) === '_blank');
    ok('it says what kind of link it is', /Audio/.test(await page.locator('.media-list small').textContent()));
    await link.fill('https://example.org/shiur.mp3');
    await page.click('.media-tool button:has-text("Attach link")');
    ok('the same link is not added twice', (await page.locator('.media-list a').count()) === 1);
    await page.click('.media-list button:has-text("Remove")');
    ok('a link can be removed', (await page.locator('.media-list a').count()) === 0);
    await ctx.close();
  }

  console.log('Conversation');
  {
    const { ctx, page, errors } = await openDaf('markup');
    // The conversation module is deliberately loaded on demand.
    await page.evaluate(() => window.IYUN_LOAD_STUDY_MODULE('chipus'));
    await page.evaluate(() => {
      window.__calls = [];
      window.__fakeCloud = {
        askAI(question, passage, opts) {
          window.__calls.push({ question, passage });
          if (/slow/.test(question))
            return new Promise((_, reject) => opts.signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))));
          if (/fail/.test(question)) return Promise.reject(new Error('The AI service is unavailable.'));
          return Promise.resolve('Answer to: ' + question);
        },
      };
      const host = document.createElement('div');
      host.id = 'chipusHost';
      document.body.append(host);
      window.IYUN_CHIPUS.mount(host, { cloud: window.__fakeCloud, ref: 'daf:Berakhot:2a', label: 'Berakhot 2a', passage: () => 'מאימתי קורין את שמע בערבין' });
    });
    const ask = async (q) => {
      await page.fill('#chipusHost textarea', q);
      await page.click('#chipusHost button:has-text("Ask")');
    };
    await ask('Who is the first speaker?');
    await page.waitForSelector('#chipusHost .chipus-a');
    ok('an answer is shown and labelled as AI-assisted', /AI-assisted/.test(await page.locator('#chipusHost .chipus-a small').first().textContent()));
    await ask('And the second?');
    await page.waitForFunction(() => document.querySelectorAll('#chipusHost .chipus-turn').length === 2);
    const second = await page.evaluate(() => window.__calls[1].passage);
    ok('a follow-up carries the earlier turn with it', /Earlier question: Who is the first speaker\?/.test(second) && second.length <= 12000);
    await ask('slow one');
    await page.waitForSelector('#chipusHost button:has-text("Cancel"):not([hidden])');
    await page.click('#chipusHost button:has-text("Cancel")');
    await page.waitForFunction(() => /Cancelled/.test(document.querySelector('#chipusHost .ws-status').textContent));
    ok('a slow question can be cancelled, and is not saved', (await page.locator('#chipusHost .chipus-turn').count()) === 2);
    await ask('fail please');
    await page.waitForFunction(() => /unavailable/.test(document.querySelector('#chipusHost .ws-status').textContent));
    ok(
      'an error is shown in words',
      /unavailable/.test(await page.textContent('#chipusHost .ws-status'))
    );
    const stored = JSON.stringify(await saved(page, 'iyun.golem.v1'));
    ok('the conversation is saved on this device', stored.includes('Answer to: Who is the first speaker?'));
    await page.evaluate(() => {
      document.getElementById('chipusHost').remove();
      const host = document.createElement('div');
      host.id = 'chipusHost';
      document.body.append(host);
      window.IYUN_CHIPUS.mount(host, { cloud: window.__fakeCloud, ref: 'daf:Berakhot:2a', label: 'Berakhot 2a', passage: () => 'x' });
    });
    ok('it comes back when the tool is opened again', (await page.locator('#chipusHost .chipus-turn').count()) === 2);
    await page.click('#chipusHost button:has-text("Delete")');
    ok('a conversation can be deleted', (await page.locator('#chipusHost .chipus-turn').count()) === 0);
    ok('no script errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  console.log('Book reader');
  {
    const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 860 } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(BASE + '/book.html?name=Genesis&category=Tanach&ref=1');
    await page.waitForSelector('#appsToggle');
    const open = async (id) => {
      // the tool panel covers the apps button while it is open, so a person closes it first
      if (await page.locator('#toolPanel:not([hidden])').count()) await page.click('#toolClose');
      await page.click('#appsToggle');
      await page.locator('[data-workspace-tool=' + id + ']').click();
    };
    await open('flowcharts');
    await page.locator('.personal-flow button:has-text("Add this passage")').click();
    ok('the same flowchart editor works in the book reader', (await page.locator('.pflow-node').count()) === 1);
    await open('media');
    await page.fill('.media-tool input[aria-label="Link"]', 'https://example.org/shiur');
    await page.click('.media-tool button:has-text("Attach link")');
    ok('and the same media manager', (await page.locator('.media-list a').count()) === 1);
    await page.click('.media-list button:has-text("Remove")');
    ok('removing a link works there too', (await page.locator('.media-list a').count()) === 0);
    await open('sync');
    await page.click('.sync-by-hand > summary');
    await page.setInputFiles('.audio-sync input[type=file]', wav());
    await page.waitForFunction(() => document.querySelector('.audio-sync audio').duration > 1);
    await page.click('.audio-sync button:has-text("Link this passage here")');
    ok('and Audio Sync, with a cue', (await page.locator('.sync-cue').count()) === 1);
    await open('markup');
    ok('closing Audio Sync leaves no audio behind', (await page.locator('audio').count()) === 0);
    ok('no script errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  console.log('Reader workspace');
  {
    const { ctx, page, errors } = await openDaf('markup');
    await page.click('#toolClose');
    await page.click('#controlToggle');
    const section = '.reader-workspace-settings';
    await page.locator(section + ' .workspace-pin-options label:has-text("Markup") input').evaluate((e) => e.click());
    await page.locator(section + ' .workspace-pin-options label:has-text("Media") input').evaluate((e) => e.click());
    ok('pinned tools appear above the tool list', (await page.locator('.workspace-pinned button').count()) === 2);
    await page.fill(section + ' input[aria-label^="Shortcut key for Media"]', 'm');
    await page.locator(section + ' input[aria-label^="Shortcut key for Media"]').dispatchEvent('change');
    await page.fill(section + ' input[aria-label^="Shortcut key for Markup"]', 'm');
    await page.locator(section + ' input[aria-label^="Shortcut key for Markup"]').dispatchEvent('change');
    ok('one key cannot be given to two tools', /already used/.test(await page.locator(section + ' .ws-status').textContent()));
    await page.evaluate(() => document.activeElement.blur());
    await page.keyboard.press('Alt+m');
    await page.waitForSelector('#toolPanel:not([hidden])');
    ok('Alt plus the shortcut opens the tool', /Media/.test(await page.locator('#toolTitle').textContent()));
    await page.locator(section + ' button:has-text("↓")').first().evaluate((e) => e.click());
    ok('pins can be reordered', /Media/.test(await page.locator('.workspace-pinned button').first().textContent()));
    await page.locator(section + ' .ws-setting-row:has-text("Tool panel width") .ws-reset').evaluate((e) => e.click());
    ok('one setting can be reset on its own', (await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--workspace-tool-width').trim())) === '340px');
    const bad = path.join(data, 'layout.json');
    fs.writeFileSync(bad, JSON.stringify({ app: 'something-else' }));
    await page.setInputFiles(section + ' input[type=file]', bad);
    await page.waitForFunction(() => /not an Iyun layout/.test(document.querySelector('.reader-workspace-settings .ws-status').textContent));
    ok(
      'a file that is not a layout is refused',
      /not an Iyun layout/.test(await page.textContent('.reader-workspace-settings .ws-status'))
    );
    fs.writeFileSync(bad, JSON.stringify({ app: 'iyun-workspace', version: 1, settings: { width: 99999, side: 'left', pins: ['nope', 'markup'], shortcuts: { markup: '!!' } } }));
    await page.setInputFiles(section + ' input[type=file]', bad);
    await page.waitForFunction(() => /imported/.test(document.querySelector('.reader-workspace-settings .ws-status').textContent));
    const state = await saved(page, 'iyun.workspace.reader.v1');
    ok('an imported layout is held inside the limits', state.width === 560 && state.side === 'left' && state.pins.length === 1 && state.pins[0] === 'markup' && !state.shortcuts.markup);
    ok('no script errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  console.log('Cards from a passage');
  {
    const { ctx, page, errors } = await openDaf('touchquiz');
    await page.click('#toolContent button:has-text("Use this passage as the question")');
    const q = await page.inputValue('#toolContent input[placeholder="Question"]');
    ok('the Hebrew of the passage becomes the question', /[\u05d0-\u05ea]/.test(q), q);
    ok('the answer is left empty for the learner', (await page.inputValue('#toolContent textarea[placeholder="Answer"]')) === '');
    await page.fill('#toolContent textarea[placeholder="Answer"]', 'my own answer');
    await page.click('#toolContent button:has-text("Save card")');
    const store = await saved(page, 'iyun.chazarah.v1');
    const card = Object.values(store.cards)[0];
    ok('the saved card remembers its daf and passage', card && /passage \d+$/.test(card.source.label) && /^gemara\.html\?tractate=Berakhot&daf=2a$/.test(card.source.url), JSON.stringify(card && card.source));
    await page.goto(BASE + '/chazarah.html');
    await page.click('#chz-start');
    const link = page.locator('#chz-source a');
    ok('Chazarah offers a link back to the daf', (await link.count()) === 1 && /^gemara\.html\?tractate=Berakhot&daf=2a$/.test(await link.getAttribute('href')));
    ok('no script errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  console.log('Chaburahs remember the original daf');
  {
    const { ctx, page, errors } = await openDaf('networks');
    const key = 'iyun.daf.networks.v1';
    await page.evaluate(k => localStorage.setItem(k, JSON.stringify({ 'Test group': [0] })), key);
    await page.reload();
    await page.waitForSelector('#toolPanel:not([hidden])');
    const list = page.locator('#toolContent');
    ok('legacy passage has no invented daf or action',
      /Saved passage 1 \(original daf unknown; not linked\)/.test(await list.textContent()) &&
      await list.getByRole('button', { name: /Saved passage 1/ }).count() === 0);
    await list.getByRole('button', { name: 'Add current passage' }).click();
    await list.getByRole('button', { name: 'Add current passage' }).click();
    let records = (await saved(page, key))['Test group'];
    ok('saving preserves the legacy number and adds the current daf once',
      records.length === 2 && records[0] === 0 && records[1].amud === '2a' &&
      records[1].tractate === 'Berakhot' && records[1].segment === 0);
    await page.goto(BASE + '/gemara.html?tractate=Berakhot&daf=2b&tool=networks');
    await page.waitForSelector('#toolPanel:not([hidden])');
    const prior = list.getByRole('link', { name: 'Open Berakhot 2a, passage 1' });
    ok('on a different daf the saved passage opens its own daf rather than this one',
      await prior.count() === 1 &&
      /daf=2a/.test(await prior.getAttribute('href')) &&
      await list.getByRole('button', { name: /^Berakhot 2a, passage 1/ }).count() === 0);
    await list.getByRole('button', { name: 'Add current passage' }).click();
    records = (await saved(page, key))['Test group'];
    ok('the same phrase number on a second daf saves independently',
      records.length === 3 && records[1].amud === '2a' && records[2].amud === '2b' &&
      records[1].segment === records[2].segment);
    await prior.click();
    await page.waitForSelector('#toolPanel:not([hidden])');
    const here = list.getByRole('button', { name: /^Berakhot 2a, passage 1/ });
    await page.evaluate(() => window.IYUN_READER.goSegment(1));
    await here.click();
    ok('the original daf and exact saved phrase are restored',
      await page.evaluate(() => window.IYUN_READER.daf().dafEn === '2a' && window.IYUN_READER.segment() === 0));
    ok('no script errors in Chaburahs', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  console.log('Rashi and Tosafot side by side');
  {
    const { ctx, page, errors } = await openDaf('rashitos');
    await page.waitForSelector('#toolContent .rt-pair, #toolContent p:has-text("No Rashi and Tosafot")');
    const pairs = await page.locator('#toolContent .rt-pair').count();
    ok('pairs are listed with a Rashi and a Tosafot side', pairs > 0 && (await page.locator('#toolContent .rt-pair').first().locator('.rt-col').count()) >= 2, String(pairs));
    ok('the headword and texts are Hebrew right to left', (await page.locator('#toolContent .rt-pair p').first().getAttribute('dir')) === 'rtl');
    ok('the tool says it matches by opening words only', /opening words/.test(await page.textContent('#toolContent')));
    ok('no script errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  console.log('Ask a question (helper not connected)');
  {
    const { ctx, page, errors } = await openDaf('ask');
    await page.waitForSelector('#toolContent input[aria-label="Ask a question"]');
    ok('the helper is in the daf reader tools', (await page.locator('#toolContent input[aria-label="Ask a question"]').count()) === 1);
    ok('its box and button are switched off while it is not connected', (await page.locator('#toolContent input[aria-label="Ask a question"]').isDisabled()) && (await page.locator('#toolContent button:text-is("Ask")').isDisabled()));
    ok('it says plainly that it cannot answer yet', /not connected on this site yet/.test(await page.textContent('#toolContent')));
    ok('no answer is shown', (await page.locator('#toolContent .chipus-a, #toolContent .chipus-turn').count()) === 0);
    ok('no script errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
  {
    const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 860 } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(BASE + '/book.html?name=Genesis&category=Tanakh&ref=1');
    await page.click('#appsToggle');
    await page.click('#appsList button:has-text("Ask")');
    await page.waitForSelector('#toolBody input[aria-label="Ask a question"]');
    ok('the helper is in the book reader tools too, switched off and honest', (await page.locator('#toolBody input[aria-label="Ask a question"]').isDisabled()) && /not connected on this site yet/.test(await page.textContent('#toolBody')));
    ok('no script errors in the book reader', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
} finally {
  await browser.close();
  srv.kill();
}
console.log(`\n${total - failed}/${total} checks passed${failed ? ', ' + failed + ' FAILED' : ''}`);
process.exit(failed ? 1 : 0);
