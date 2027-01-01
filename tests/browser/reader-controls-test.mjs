// the daf reader's own controls: the settings card, the More menu, the two switches beside the page, the role chips, the select-words menu, search of one daf and the go-to box, on a desktop and on a phone; every setting the old side panel had has to be reachable, and the draft labels have to be on the screen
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
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'readercontrols-'));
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
const URL = BASE + '/gemara.html?tractate=Berakhot&daf=48b';
const browser = await chromium.launch();
const errors = [];
async function open(size, opts = {}) {
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: size, ...opts });
  await ctx.addInitScript(() => localStorage.setItem('iyun-tour-seen-v1', '1'));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(URL);
  await page.waitForSelector('#colMain .w[data-key="g0"]', { timeout: 40000 });
  await page.waitForTimeout(700);
  return { ctx, page };
}
const closed = (page) => page.evaluate(() => document.body.classList.contains('control-hidden'));
// selects words of the gemara by their places and lets the reader open its menu
const select = (page, from, to) =>
  page.evaluate(([a, b]) => {
    const ws = document.querySelectorAll('#colMain .w'), r = document.createRange(), s = getSelection();
    r.setStartBefore(ws[a]);
    r.setEndAfter(ws[b]);
    s.removeAllRanges();
    s.addRange(r);
    document.getElementById('colMain').dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
  }, [from, to]);
try {
  const { ctx, page } = await open({ width: 1440, height: 900 });

  console.log('settings card');
  await page.click('#controlToggle');
  ok('the gear opens the card', !(await closed(page)) && (await page.isVisible('#controlCenter')));
  await page.keyboard.press('Escape');
  ok('escape closes it and the focus is on the gear', (await closed(page)) && (await page.evaluate(() => document.activeElement.id)) === 'controlToggle');
  await page.click('#controlToggle');
  await page.mouse.click(300, 400);
  ok('a click on the page closes it', await closed(page));
  await page.click('#controlToggle');
  const size = () => page.evaluate(() => parseFloat(getComputedStyle(document.getElementById('colMain')).fontSize));
  const before = await size();
  await page.click('#ccMainLarger');
  ok('the Gemara gets larger', (await size()) > before, before + ' to ' + (await size()));
  await page.check('#ccLines');
  await page.waitForTimeout(400);
  const nums = await page.$$eval('.cc-ln', (n) => n.map((x) => +x.dataset.n));
  ok('every fifth line has its number', nums.length > 2 && nums.every((n, i) => n === 5 * (i + 1)), nums.join());
  await page.selectOption('#ccXl', 'off');
  ok('the translation can be turned off', !(await page.isVisible('#xlation')) && (await page.getAttribute('#xlToggle', 'aria-pressed')) === 'false');
  await page.click('#ccReset');
  ok('reset puts all of it back', (await size()) === before && !(await page.isChecked('#ccLines')) && (await page.isVisible('#xlation')));

  await page.click('#ccMore > summary');
  const folded = ['dafBlock', 'progressBlock', 'notesBlock', 'bookmarksBlock', 'textBlock', 'ccWorkspace', 'keysBlock'];
  for (const id of folded) await page.click('#' + id + ' > summary');
  const hidden = [];
  for (const sel of ['#tractatePicker', '#dafPicker', '#dafJump', '#learnedToggle', '#autoLearn', '#notes', '#bmList', '#punct', '#abbrevHelp', '#ccWorkspace select', '#ccRashiFont', '#ccLayout'])
    if (!(await page.locator(sel).first().isVisible())) hidden.push(sel);
  ok('every setting of the old panel is there', hidden.length === 0, hidden.join(', '));
  await page.click('#offlineBlock > summary');
  ok('a tractate can be saved for offline from the card', await page.locator('#packSlot').count() === 1);
  await page.fill('#notes', 'a note on this daf');
  await page.waitForTimeout(600);
  await page.fill('#dafJump', 'Berakhot 49a');
  await page.press('#dafJump', 'Enter');
  await page.waitForTimeout(900);
  ok('a typed daf opens from the card', (await page.textContent('#railDaf')).trim() === '49a', await page.textContent('#railDaf'));
  await page.evaluate(() => window.IYUN_UI.goTo(window.IYUN_UI.dafList().indexOf('48b')));
  await page.waitForTimeout(600);
  ok('the note is kept with its daf', (await page.inputValue('#notes')) === 'a note on this daf');
  if (!(await closed(page))) await page.keyboard.press('Escape');

  console.log('labels');
  ok('the translation says it is a draft', (await page.textContent('.xl-prov-draft')) === 'Draft translation · not reviewed' && (await page.isVisible('.xl-prov-draft')));
  await page.keyboard.press('s');
  await page.waitForTimeout(400);
  ok('the map bar says the markup is a draft', await page.isVisible('#markbar .review-chip') && /not reviewed/.test(await page.textContent('#markbar .review-chip')));

  console.log('roles');
  const marks = () => page.evaluate(() => JSON.stringify(localStorage.getItem('iyun.daf.marks.v4')));
  const kept = await marks();
  const chip = page.locator('.mb-cat:not([disabled])').first();
  await chip.click();
  const role = await chip.getAttribute('data-cat');
  const shown = await page.evaluate((r) => {
    const fill = (w) => getComputedStyle(w).backgroundImage !== 'none';
    const ws = [...document.querySelectorAll('#colMain .w[data-cat]')];
    return [ws.filter((w) => w.dataset.cat === r).every(fill), ws.filter((w) => w.dataset.cat !== r).some(fill)];
  }, role);
  ok('a role chip shows every passage of its role and no other', shown[0] && !shown[1], JSON.stringify(shown));
  await page.evaluate(() => document.querySelectorAll('#colMain .w')[30].click());
  ok('it marks no word', (await marks()) === kept);
  await page.keyboard.press('Escape');
  ok('escape shows all roles again', !(await page.evaluate(() => document.body.dataset.roleFocus)));
  await page.click('#appsToggle');
  await page.click('[data-workspace-tool=markup]');
  await page.click('[data-mark-role=question]');
  ok('words can still be marked by hand from the Markup tool', (await page.isVisible('#markingPill')) && /Question/.test(await page.textContent('#markingPill')));
  await page.evaluate(() => document.querySelectorAll('#colMain .w')[30].click());
  ok('a tapped word takes the role', (await page.evaluate(() => document.querySelectorAll('#colMain .w')[30].dataset.cat)) === 'question');
  await page.evaluate(() => document.querySelectorAll('#colMain .w')[30].click());
  await page.click('#markingStop');
  ok('Stop ends it', !(await page.isVisible('#markingPill')));
  await page.keyboard.press('s');

  console.log('select words');
  await select(page, 20, 24);
  await page.waitForSelector('.sheet-menu');
  ok('the menu has four colours and a remove', (await page.locator('.sheet-menu .sm-dot').count()) === 4 && (await page.isVisible('.sheet-menu .sm-dot-clear')));
  await page.click('.sheet-menu .sm-dot[data-hl=green]');
  const lit = () => page.$$eval('#colMain .w[data-hl=green]', (n) => n.length);
  ok('a colour highlights those words', (await lit()) === 5, String(await lit()));
  await page.locator('#colMain .w[data-hl=green]').nth(2).click();
  await page.waitForSelector('.sheet-menu');
  await page.keyboard.press('Delete');
  ok('a click on a highlight selects all of it and Delete takes it off', (await lit()) === 0, String(await lit()));
  await select(page, 20, 24);
  await page.click('.sheet-menu button[aria-label="Make a note"]');
  await page.waitForSelector('.pn-card');
  const box = await page.evaluate(() => {
    const c = document.querySelector('.pn-card').getBoundingClientRect(), w = document.querySelectorAll('#colMain .w')[20].getBoundingClientRect();
    return [c.top, c.bottom, w.top, w.bottom];
  });
  ok('the note box does not cover its words', box[1] <= box[2] || box[0] >= box[3], box.join());
  await page.keyboard.press('Escape');
  await page.evaluate(() => document.querySelector('.pn-card .pn-cancel')?.click());

  console.log('search and go to');
  await page.click('#searchBtn');
  await page.click('#scopeDaf');
  await page.fill('#searchInput', 'ברכה');
  await page.waitForTimeout(900);
  const dafs = await page.$$eval('#searchList .sr-daf', (n) => [...new Set(n.map((x) => x.textContent.trim()))]);
  ok('This daf finds only what is on this amud', dafs.length === 1 && /48b/.test(dafs[0]), dafs.join());
  await page.keyboard.press('Escape');
  await page.click('#railDaf');
  await page.fill('.rail-go', '99');
  await page.keyboard.press('Enter');
  ok('a daf that is not there says what is', /from 2a to 64a/.test(await page.textContent('.rail-go-tip')), await page.textContent('.rail-go-tip'));
  await page.fill('.rail-go', 'מ״ט:');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(700);
  ok('a daf typed in Hebrew opens', (await page.textContent('#railDaf')).trim() === '49b', await page.textContent('#railDaf'));

  console.log('More menu');
  await page.focus('#tbMore');
  await page.keyboard.press('ArrowDown');
  const first = await page.evaluate(() => document.activeElement.textContent.trim());
  await page.keyboard.press('ArrowDown');
  ok('the arrow keys move in it', first === 'Notes on this daf' && (await page.evaluate(() => document.activeElement.id)) === 'tbClearHl', first);
  await page.keyboard.press('Escape');
  ok('escape closes it and the focus is back', (await page.isHidden('#tbMenu')) && (await page.evaluate(() => document.activeElement.id)) === 'tbMore');
  await page.click('#xlToggle');
  await page.reload();
  await page.waitForSelector('#colMain .w[data-key="g0"]', { timeout: 40000 });
  await page.waitForTimeout(500);
  ok('the translation stays off after a reload', !(await page.isVisible('#xlation')));
  await ctx.close();

  console.log('phone');
  const ph = await open({ width: 390, height: 844 }, { hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
  const m = ph.page;
  ok('the page is not wider than the screen', await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await m.tap('#tbMore');
  const rows = await m.$$eval('#tbMenu .tb-item', (n) => n.filter((x) => x.offsetParent).map((x) => [x.querySelector('svg').getBoundingClientRect().left, x.getBoundingClientRect().height]));
  ok('the rows of More stand in one line and are tall enough for a finger', rows.length === 9 && rows.every((r) => Math.abs(r[0] - rows[0][0]) < 1 && r[1] >= 42), JSON.stringify(rows));
  await m.tap('[data-proxy=learnedBtn]');
  ok('an amud is marked learned from it', (await m.getAttribute('#learnedBtn', 'aria-pressed')) === 'true');
  await m.tap('#tbMore');
  await m.tap('#tbAppsItem');
  ok('Study tools open from it', await m.isVisible('#appsDrawer'));
  await m.tap('#appsClose');
  await m.tap('#controlToggle');
  await m.tap('#ccMapRow');
  await m.tap('#controlClose');
  await m.waitForTimeout(500);
  const bars = await m.evaluate(() => ['mobileAmud', 'xlation', 'markbar'].map((i) => { const r = document.getElementById(i).getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom)]; }));
  ok('the arrows, the strip and the map bar stand over each other', bars[0][1] <= bars[1][0] && bars[1][1] <= bars[2][0] && bars[2][1] <= 844, JSON.stringify(bars));
  ok('the roles are on a phone too', await m.isVisible('.mb-cat[data-cat=statement]'));
  ok('the draft labels are on a phone too', (await m.isVisible('.xl-prov-draft')) && (await m.isVisible('.review-chip-amud')));
  const moving = await m.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && a.effect.getTiming().duration > 20).length);
  ok('nothing moves for someone who asked for less motion', moving === 0, String(moving));
  await ph.ctx.close();

  // these do not touch each other, so they run side by side
  await Promise.all([
    (async () => {
      const { ctx, page } = await open({ width: 1280, height: 800 });
      await page.click('#controlToggle');
      ok('the card says what the markup of the daf is, with nothing unfolded', (await page.isVisible('#annotationHint')) && /review/.test(await page.textContent('#annotationHint')), await page.textContent('#annotationHint'));
      await page.click('#ccMapRow');
      await page.evaluate(() => document.getElementById('punct').click());
      await page.evaluate(() => document.getElementById('ccReset').click());
      await page.waitForTimeout(300);
      ok('reset puts back the map and the punctuation too', await page.evaluate(() => !document.getElementById('showMarkbar').checked && document.getElementById('punct').checked && document.body.classList.contains('svt-off')));
      await page.keyboard.press('Escape');
      for (const [name, id] of [['Copy link', 'shareDaf'], ['Notes on this daf', 'tbNotes']]) {
        await page.focus('#tbMore');
        await page.keyboard.press('Enter');
        await page.focus('#' + id);
        await page.keyboard.press('Enter');
        await page.waitForTimeout(900);
        if (id === 'tbNotes') await page.keyboard.press('Escape');
        const at = await page.evaluate(() => document.activeElement.id);
        ok('the focus is back on More after ' + name, at === 'tbMore', at);
      }
      await page.evaluate(() => document.getElementById('showMarkbar').click());
      await page.click('.mb-cat:not([disabled])');
      await page.click('#controlToggle');
      await page.keyboard.press('Escape');
      ok('one Escape closes the card and leaves the role', (await closed(page)) && (await page.evaluate(() => !!document.body.dataset.roleFocus)));
      await page.keyboard.press('Escape');
      ok('the next one clears the role', await page.evaluate(() => !document.body.dataset.roleFocus));
      await ctx.close();
    })(),
    ...[1280, 390, 320].map(async (width) => {
      const { ctx, page } = await open({ width, height: 800 });
      await page.evaluate(() => window.IYUN_I18N.set('he'));
      await page.waitForTimeout(300);
      await page.click('#tbMore');
      await page.waitForTimeout(400);
      const r = await page.evaluate(() => { const b = document.getElementById('tbMenu').getBoundingClientRect(); return [b.left, b.right, innerWidth]; });
      ok('the More menu is on the screen in Hebrew at ' + width, r[0] >= 0 && r[1] <= r[2], r.join());
      await ctx.close();
    }),
    ...[640, 800].map(async (width) => {
      const { ctx, page } = await open({ width, height: 800 });
      const on = await page.evaluate(() => {
        const out = [];
        for (let y = 150; y < innerHeight - 260; y += 40) if (document.elementFromPoint(35, y)?.closest('.fab-annotate')) out.push(y);
        return out;
      });
      ok('no button lies over the text at ' + width, !on.length, on.join());
      await ctx.close();
    }),
    (async () => {
      for (const bad of ['5', '"x"', '[]', 'true', '{bad']) {
        const { ctx, page } = await open({ width: 1280, height: 800 });
        await page.evaluate((v) => localStorage.setItem('iyun.daf.view.v1', v), bad);
        await page.reload();
        await page.waitForSelector('#colMain .w');
        await page.evaluate(() => document.getElementById('ccLines').click());
        ok('a damaged setting ' + bad + ' is replaced', (await page.evaluate(() => JSON.parse(localStorage.getItem('iyun.daf.view.v1')).lines)) === true);
        await ctx.close();
      }
    })(),
    (async () => {
      const { ctx, page } = await open({ width: 390, height: 800 });
      await page.evaluate(() => document.getElementById('pnStart').click());
      ok('a way to stop is there while a phrase is picked', await page.isVisible('#pnStop'));
      await page.click('#pnStop');
      ok('and it stops', !(await page.isVisible('#pnStop')) && (await page.getAttribute('#pnStart', 'aria-pressed')) === 'false');
      await page.evaluate(() => document.getElementById('pnStart').click());
      await page.keyboard.press('Escape');
      ok('Escape stops it too', (await page.getAttribute('#pnStart', 'aria-pressed')) === 'false');
      await ctx.close();
    })(),
    (async () => {
      const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1400, height: 900 } });
      const page = await ctx.newPage();
      await page.goto(BASE + '/compare.html?a=' + encodeURIComponent('gemara?tractate=Berakhot&daf=48b'));
      let half;
      for (let i = 0; i < 60 && !half; i++) { half = page.frames().find((f) => f !== page.mainFrame() && /gemara/.test(f.url())); await page.waitForTimeout(200); }
      await half.waitForSelector('#colMain .w', { timeout: 30000 });
      await half.click('#controlToggle');
      await half.click('#ccMainLarger');
      ok('the settings card works inside a half of the compare page', await half.isVisible('#ccXl'));
      ok('and learned is there', await half.isVisible('#learnedBtn'));
      await ctx.close();
    })(),
  ]);
  ok('no page errors', errors.length === 0, errors.join(' | '));
} finally {
  await browser.close();
  srv.kill();
  fs.rmSync(data, { recursive: true, force: true });
}
console.log(failed ? failed + ' of ' + total + ' failed' : 'all ' + total + ' passed');
process.exit(failed ? 1 : 0);
