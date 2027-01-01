// the daf reader's own controls: the settings card, the More menu, the two switches beside the page, the role chips, the select-words menu, search of one daf and the go-to box, on a desktop and on a phone; the look is the approved design, so what that leaves off the screen has to stay off it and keep working underneath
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
  // choices saved before their controls left the screen
  const hidden = ['punct', 'partCommas', 'showMargins', 'abbrevHelp', 'autoLearn'];
  const flip = () => page.evaluate((ids) => ids.map((id) => document.getElementById(id)).filter((c) => c.checked !== c.defaultChecked).map((c) => c.id).join(), hidden);
  await page.evaluate((ids) => ids.forEach((id) => { const c = document.getElementById(id); c.checked = !c.defaultChecked; c.dispatchEvent(new Event('change', { bubbles: true })); }), hidden);
  const flipped = await flip();
  await page.click('#ccReset');
  ok('reset also puts back the choices that have no control on the screen', flipped === hidden.join() && !(await flip()), flipped + ' then ' + (await flip()));
  ok('reset puts all of it back', (await size()) === before && !(await page.isChecked('#ccLines')) && (await page.isVisible('#xlation')));

  if (await closed(page)) await page.click('#controlToggle'); // the reset presses buttons outside the card, which closes it
  await page.click('#ccMore > summary');
  const on = (sels) => page.evaluate((l) => l.filter((s) => document.querySelector(s)?.getClientRects().length), sels);
  const card = ['#theme', '#ccMainLarger', '#ccCommLarger', '#ccXl', '#ccLines', '#showRashi', '#showTosafot', '#printAmud', '#printBoth', '#ccRashiFont', '#ccLayout', '#ccReset'];
  ok('the card has its own rows', (await on(card)).length === card.length, (await on(card)).join());
  const off = ['#tractatePicker', '#dafPicker', '#dafJump', '#notes', '#bmList', '#punct', '#abbrevHelp', '#exportMarkup', '#dafLiveChip', '#packSlot', '.reader-workspace-settings', '.workspace-pinned', '#quickToggle', '#pnBar', '#markingPill'];
  ok('the settings the design leaves out are off the screen', !(await on(off)).length, (await on(off)).join());
  await page.evaluate(() => { const n = document.getElementById('notes'); n.value = 'a note on this daf'; n.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.waitForTimeout(600);
  await page.evaluate(() => window.ccGoIdx(window.ccDafList().indexOf('49a')));
  await page.waitForTimeout(600);
  await page.evaluate(() => window.ccGoIdx(window.ccDafList().indexOf('48b')));
  await page.waitForTimeout(600);
  ok('a note written on the daf in an earlier release is still kept with it', (await page.inputValue('#notes')) === 'a note on this daf');
  if (!(await closed(page))) await page.keyboard.press('Escape');

  console.log('labels');
  // the owner asked for no draft or review sign anywhere in the reader (jan 1)
  ok('the translation carries no draft label', (await page.$$('.xl-prov-draft')).length === 0 && !/not reviewed/i.test(await page.textContent('#xlation')));
  await page.keyboard.press('s');
  await page.waitForTimeout(400);
  ok('the map bar carries no draft label', (await page.$$('#markbar .review-chip')).length === 0 && !/not reviewed|draft/i.test(await page.textContent('#markbar')));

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
  ok('the rows of More are all there and tall enough for a finger', rows.length === 9 && rows.every((r) => r[1] >= 36), JSON.stringify(rows));
  await m.tap('[data-proxy=learnedBtn]');
  ok('an amud is marked learned from it', (await m.getAttribute('#learnedBtn', 'aria-pressed')) === 'true');
  await m.tap('#tbMore');
  await m.tap('#tbAppsItem');
  ok('Study tools open from it', await m.isVisible('#appsDrawer'));
  await m.tap('#appsClose');
  await m.tap('#controlToggle');
  await m.tap('#controlClose');
  await m.keyboard.press('s');
  await m.waitForTimeout(500);
  const bars = await m.evaluate(() => ['mobileAmud', 'xlation', 'markbar'].map((i) => { const r = document.getElementById(i).getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom)]; }));
  ok('the arrows, the strip and the map bar stand over each other', bars[0][1] <= bars[1][0] && bars[1][1] <= bars[2][0] && bars[2][1] <= 844, JSON.stringify(bars));
  ok('no draft label on a phone either', (await m.$$('.xl-prov-draft, .review-chip-amud')).length === 0);
  const moving = await m.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && a.effect.getTiming().duration > 20).length);
  ok('nothing moves for someone who asked for less motion', moving === 0, String(moving));
  await ph.ctx.close();

  // these do not touch each other, so they run side by side
  await Promise.all([
    (async () => {
      const { ctx, page } = await open({ width: 1280, height: 800 });
      await page.click('#controlToggle');
      ok('the card says nothing about a draft', !/draft|review/i.test(await page.innerText('#controlCenter')));
      await page.keyboard.press('Escape');
      await page.evaluate(() => document.getElementById('showMarkbar').click());
      await page.click('.mb-cat:not([disabled])');
      await page.keyboard.press('Escape');
      ok('Escape clears the role', await page.evaluate(() => !document.body.dataset.roleFocus));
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
  {
    console.log('the two side buttons');
    const { ctx, page } = await open({ width: 1440, height: 900 });
    // the place of a bar in every frame after the press, and whether the other button's icon moved
    const press = (id, bar, other) => page.evaluate(([id, bar, other]) => new Promise((done) => {
      const at = [], o = document.getElementById(other), from = performance.now();
      let moved = false;
      document.getElementById(id).click();
      const look = () => {
        const r = document.getElementById(bar).getBoundingClientRect();
        if (r.width) at.push(Math.round(r.left + r.width / 2));
        moved = moved || o.classList.contains('an-flip') || o.getAnimations({ subtree: true }).some((a) => a.animationName);
        if (performance.now() - from < 600) requestAnimationFrame(look);
        else done({ frames: at.length, off: Math.max(...at) - Math.min(...at), moved });
      };
      requestAnimationFrame(look);
    }), [id, bar, other]);
    const map = await press('fabAnnotate', 'markbar', 'xlToggle');
    ok('the map bar comes out in the middle and stays there', map.frames > 3 && map.off <= 1, JSON.stringify(map));
    ok('the Translation button keeps still when the other is pressed', !map.moved);
    await page.click('#xlToggle');
    await page.waitForTimeout(500);
    const xl = await press('xlToggle', 'xlation', 'fabAnnotate');
    ok('the translation comes out in the middle and stays there', xl.frames > 3 && xl.off <= 1, JSON.stringify(xl));
    ok('the Shakla v\'tarya button keeps still too', !xl.moved);
    await ctx.close();
  }

  {
    console.log('Hebrew names and the focus');
    const { ctx, page } = await open({ width: 1440, height: 900 }, { locale: 'he-IL' });
    await page.evaluate(() => window.IYUN_I18N && window.IYUN_I18N.set && window.IYUN_I18N.set('he'));
    await page.evaluate(() => localStorage.setItem('iyun.ui.lang', 'he'));
    await page.reload();
    await page.waitForSelector('#colMain .w[data-key="g0"]');
    const he = await page.evaluate(() => [document.getElementById('tbApps').title, document.querySelector('#tbAppsItem span').textContent, document.querySelector('#appsDrawer h2 span').textContent]);
    ok('the study tools have their Hebrew name in the bar, the menu and the drawer', he.every((x) => x === 'כלי לימוד'), he.join());
    await page.click('#tbMore');
    await page.click('#tbNotes');
    await page.waitForSelector('.pn-listcard');
    await page.focus('.pn-listcard .pn-x');
    await page.keyboard.press('Enter');
    ok('closing the notes gives the focus back to the More button', (await page.evaluate(() => document.activeElement.id)) === 'tbMore', await page.evaluate(() => document.activeElement.id));
    await ctx.close();
  }

} finally {
  await browser.close();
  srv.kill();
  fs.rmSync(data, { recursive: true, force: true });
}
console.log(failed ? failed + ' of ' + total + ' failed' : 'all ' + total + ' passed');
process.exit(failed ? 1 : 0);
