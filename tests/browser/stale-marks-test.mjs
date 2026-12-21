// x09/cx-01, x10/cx-03, cx-04, cx-07 and x11/cx-06: an amud with no reviewed argument map drops marks an older build seeded, keeps every mark the learner changed or added, says it has no map in place of mode buttons, and the perek opener has no gray box, no assumed role and only a one-line gap, with a map loaded the modes are one radio group, the test library ships draft maps so the no-map case blocks the annotation files the way the public build leaves them out, screenshots go to .smoke/, run: node tests/browser/stale-marks-test.mjs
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
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'stalemarks-'));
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
const KEY = 'iyun.daf.marks.v4';
const URL = BASE + '/gemara.html?tractate=Berakhot&daf=2a';
const ready = (page) => page.waitForSelector('#colMain .w[data-key="g0"]', { timeout: 40000 });
const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1440, height: 900 } });
  // the public build ships no draft maps, so the annotation files are left out here too
  await ctx.route('**/annotations/berakhot.json', (route) => route.fulfill({ status: 404, body: '' }));
  fs.mkdirSync(path.join(root, '.smoke'), { recursive: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(URL);
  await ready(page);
  // the light theme has no grey around the daf, the page behind it is the same white
  const light = await page.evaluate(() => document.documentElement.dataset.theme === 'light' && [getComputedStyle(document.body).backgroundColor, getComputedStyle(document.querySelector('.daf')).backgroundColor]);
  ok('light theme: the page behind the daf is the same white as the daf', !!light && light[0] === light[1] && light[0] === 'rgb(255, 255, 255)');
  const reviewed = await page.evaluate(() => !!(window.IYUN_DEFAULT_MARKS || {})['2a']);
  ok('with the annotation files left out 2a has no argument map', !reviewed);
  // an older build seeded g3 and g5, the learner then changed g5 and marked g7 by hand
  await page.evaluate(
    ([key]) =>
      localStorage.setItem(
        key,
        JSON.stringify({
          '2a': { g3: 'proof', g5: 'attack', g7: 'question', __seeded: { g3: 'proof', g5: 'question' }, __seedVersion: 3 },
          '2b': { g1: 'answer' },
        })
      ),
    [KEY]
  );
  await page.reload();
  await ready(page);
  const stored = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), KEY);
  const m = stored['2a'] || {};
  if (reviewed) {
    console.log('  - 2a has a reviewed map in this build, the cleanup without one is not exercised here');
  } else {
    ok('an unchanged seeded mark is removed', !('g3' in m), JSON.stringify(m));
    ok('a seeded mark the learner changed stays', m.g5 === 'attack', JSON.stringify(m));
    ok('a mark the learner added stays', m.g7 === 'question', JSON.stringify(m));
    ok('the seed bookkeeping is gone', !('__seeded' in m) && !('__seedVersion' in m), JSON.stringify(m));
    ok('marks on another amud are untouched', stored['2b']?.g1 === 'answer', JSON.stringify(stored['2b']));
    const cats = await page.evaluate(() =>
      Object.fromEntries(['g3', 'g5', 'g7'].map((k) => [k, document.querySelector('#colMain .w[data-key="' + k + '"]')?.dataset.cat || null]))
    );
    ok('the page draws only the learner marks', !cats.g3 && cats.g5 === 'attack' && cats.g7 === 'question', JSON.stringify(cats));
    await page.reload();
    await ready(page);
    const again = await page.evaluate((key) => JSON.parse(localStorage.getItem(key))['2a'], KEY);
    ok('a second reload changes nothing', JSON.stringify(again) === JSON.stringify(m), JSON.stringify(again));
  }

  // the band is rounded like a marker pen at its ends and trimmed top and bottom so wrapped lines show a gap, none of it moves the text
  const band = await page.evaluate(() => {
    // the bands only paint in the all-marks mode, so show them for the check and put the page back
    const was = document.body.className;
    document.body.classList.remove('svt-off', 'mode-single', 'mode-multiple');
    const w = [...document.querySelectorAll('#colMain .w[data-cat][data-edge]')].find((x) => getComputedStyle(x).backgroundColor !== 'rgba(0, 0, 0, 0)');
    if (!w) { document.body.className = was; return null; }
    const cs = getComputedStyle(w);
    const out = {
      clip: cs.backgroundClip,
      trim: parseFloat(cs.borderTopWidth) > 0 && cs.borderTopColor === 'rgba(0, 0, 0, 0)',
      round: Math.max(...['borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomLeftRadius', 'borderBottomRightRadius'].map((k) => parseFloat(cs[k]))),
      font: parseFloat(cs.fontSize),
    };
    document.body.className = was;
    return out;
  });
  ok('a marked range is rounded at its end, more than the old 7px', !!band && band.round >= Math.max(8, band.font * 0.5), JSON.stringify(band));
  ok('and trimmed top and bottom with a see-through border', !!band && band.clip === 'padding-box' && band.trim, JSON.stringify(band));

  const opener = await page.evaluate(() => {
    const o = document.querySelector('#colMain .pk-opener');
    const perek = document.querySelector('#colMain .perek');
    if (!o || !perek) return null;
    const cs = getComputedStyle(o);
    return {
      bg: cs.backgroundColor,
      active: o.classList.contains('xl-active'),
      deco: cs.textDecorationLine,
      decoColor: cs.textDecorationColor,
      accent: getComputedStyle(document.body).getPropertyValue('--accent').trim(),
      range: o.dataset.range ?? null,
      title: o.title,
      gap: parseFloat(getComputedStyle(perek).marginTop),
      line: parseFloat(getComputedStyle(perek).fontSize) * 1.6,
    };
  });
  ok('2a opens with the perek ornament', !!opener);
  if (opener) {
    ok('the opening word has no box behind it', /rgba\(0, 0, 0, 0\)|transparent/.test(opener.bg), opener.bg);
    ok('the gap above the ornament is about a line, not 139 px', opener.gap > 0 && opener.gap <= Math.max(opener.line, 40), opener.gap + 'px');
    if (!reviewed) ok('with no reviewed map the opener carries no role or range', !opener.title && opener.range === null, JSON.stringify(opener));
    if (opener.active)
      ok('the reading position on the opener is an underline in the interface blue', opener.deco.includes('underline') && opener.decoColor !== 'rgb(63, 171, 255)', JSON.stringify(opener));
  }
  // cx-07: the strip carries no edition pill (the credit is on the about page), english reads from the left, three lines until More
  const strip = await page.evaluate(() => {
    const t = document.getElementById('xlText');
    const en = t.querySelector('.xl-en');
    const src = [...t.querySelectorAll('.xl-source')];
    const edition = [...t.querySelectorAll('.xl-meta *')].filter((x) => /^English ·/.test(x.textContent.trim())).length;
    const line = en ? parseFloat(getComputedStyle(en).lineHeight) || 22 : 22;
    return {
      sources: src.length,
      edition,
      pills: t.querySelectorAll('.xl-prov').length,
      href: src[0]?.getAttribute('href') || null,
      text: src[0]?.textContent || '',
      full: src[0]?.title || '',
      align: getComputedStyle(t).textAlign,
      lines: t.clientHeight / line,
      more: !document.getElementById('xlExpand').hidden,
      over: t.scrollHeight > t.clientHeight + 2,
      hasEn: !!en && !en.classList.contains('xl-note'),
    };
  });
  if (!strip.hasEn) console.log('  - the first phrase has no english here, the credit line is not exercised');
  else {
    ok('the strip has no edition pill', strip.sources === 0 && strip.edition === 0, JSON.stringify(strip));
    ok('the english is left aligned', strip.align === 'start' || strip.align === 'left', strip.align);
    ok('the strip shows at most three lines', strip.lines <= 3.6, JSON.stringify(strip));
    ok('More shows exactly when there is more to read', strip.more === strip.over, JSON.stringify(strip));
  }
  // cx-03: no map means one line and no mode buttons
  if ((await page.getAttribute('#fabAnnotate', 'aria-pressed')) !== 'true') await page.click('#fabAnnotate');
  await page.waitForTimeout(300);
  const empty = await page.evaluate(() => ({
    modes: document.getElementById('mbModes').hidden,
    clear: document.getElementById('mbClear').hidden,
    shown: !document.getElementById('mbEmpty').hidden && document.getElementById('mbEmpty').getBoundingClientRect().width > 0,
    text: document.getElementById('mbEmpty').textContent,
    cats: document.querySelectorAll('#mbCats .mb-cat').length,
  }));
  ok('with no map the mode buttons are hidden', empty.modes && empty.clear, JSON.stringify(empty));
  ok('and the bar says there is no reviewed map', empty.shown && /No reviewed argument map/.test(empty.text), JSON.stringify(empty));
  ok('manual marking stays available', empty.cats === 6, JSON.stringify(empty));
  for (const [w, h] of [[1440, 900], [820, 1180], [500, 900]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(root, '.smoke', 'markbar-nomap-' + w + '.png') });
  }
  // cx-05: on a phone the Highlight button opens the legend with all six roles, each label whole and inside the screen
  await page.setViewportSize({ width: 500, height: 900 });
  await page.waitForTimeout(250);
  if (!(await page.$eval('body', (b) => b.classList.contains('mb-expanded')))) await page.click('#mbMore');
  await page.waitForTimeout(300);
  const legend = await page.evaluate(() => {
    const bar = document.querySelector('.markbar').getBoundingClientRect();
    return [...document.querySelectorAll('#mbCats .mb-cat')].map((c) => {
      const r = c.getBoundingClientRect();
      const st = getComputedStyle(c);
      return {
        text: c.textContent.trim(),
        shown: st.display !== 'none' && st.visibility !== 'hidden' && r.width > 0 && r.height > 0,
        inside: r.left >= -1 && r.right <= window.innerWidth + 1 && r.top >= bar.top - 1 && r.bottom <= bar.bottom + 1,
        whole: c.scrollWidth <= c.clientWidth + 1,
      };
    });
  });
  ok('on a phone the opened legend shows all six roles', legend.length === 6 && legend.every((c) => c.shown), JSON.stringify(legend));
  ok('every role sits inside the screen and the bar', legend.every((c) => c.inside), JSON.stringify(legend));
  ok('no role label is cut off', legend.every((c) => c.whole), JSON.stringify(legend));
  const fit = await page.evaluate(() => ({
    bar: Math.round(document.querySelector('.markbar').getBoundingClientRect().height),
    room: Math.round(parseFloat(getComputedStyle(document.body).getPropertyValue('--mb-h'))),
  }));
  ok('the page keeps room for the taller bar', Math.abs(fit.bar - fit.room) <= 2, JSON.stringify(fit));
  await page.screenshot({ path: path.join(root, '.smoke', 'markbar-phone-legend.png') });
  await page.click('#mbMore');
  await page.waitForTimeout(200);
  ok('no script errors', errors.length === 0, errors.join(' | '));
  await ctx.close();

  // the english strip carries no edition pill on a daf with no map (the public build), the credit lives on the about page, the old pill read "English · William Davidson Edition"
  {
    const ctx3 = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1440, height: 900 } });
    await ctx3.route('**/annotations/kiddushin*.json', (route) => route.abort());
    const p3 = await ctx3.newPage();
    await p3.goto(BASE + '/gemara.html?tractate=Kiddushin&daf=9b');
    await p3.waitForSelector('#colMain .w', { timeout: 40000 });
    await p3.click('#colMain .w >> nth=3');
    await p3.waitForTimeout(500);
    const meta = await p3.evaluate(() => [...document.querySelectorAll('#xlText .xl-meta > *')].map((x) => x.className + ':' + x.textContent.trim()));
    ok('the strip shows its english', meta.some((x) => /^xl-label:GEMARA/.test(x)) && !!(await p3.$('#xlText .xl-en')), meta.join('|'));
    ok('and carries no edition pill', !meta.some((x) => /English ·/.test(x)), meta.join('|'));
    await ctx3.close();
  }

  // with a map loaded (the test library has drafts) the modes are one radio group with one checked choice
  const ctx2 = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1440, height: 900 } });
  const p2 = await ctx2.newPage();
  const errors2 = [];
  p2.on('pageerror', (e) => errors2.push(String(e)));
  await p2.goto(URL);
  await ready(p2);
  const hasMap = await p2.evaluate(() => !!((window.IYUN_DEFAULT_MARKS || {})['2a'] || {}).ranges?.length);
  if (!hasMap) console.log('  - this library has no map for 2a, the mode group is not exercised here');
  else {
    // cx-04: the map switch is a named toggle, off by default for a new reader, and off leaves no role colour on the daf
    const filled = () =>
      // the phrase being read is a stronger shade of its role colour and is the whole coloured range in a one-phrase mode, so it counts too
      p2.$$eval('#colMain .w[data-cat]', (ws) =>
        ws.filter((w) => (w.classList.contains('xl-active') ? !document.body.classList.contains('svt-off') && w.hasAttribute('data-cat-active') : !/rgba\(0, 0, 0, 0\)|transparent/.test(getComputedStyle(w).backgroundColor)) || getComputedStyle(w).textDecorationLine !== 'none').length
      );
    const toggle = await p2.evaluate(() => {
      const b = document.getElementById('fabAnnotate');
      return { name: b.getAttribute('aria-label'), pressed: b.getAttribute('aria-pressed'), label: b.querySelector('.fab-label')?.textContent, keys: b.getAttribute('aria-keyshortcuts') };
    });
    ok('the map switch has a name, a visible label and a shortcut', toggle.name === 'Argument map' && toggle.label === 'Map' && toggle.keys === 'S', JSON.stringify(toggle));
    ok('a new reader starts with the map off', toggle.pressed === 'false', JSON.stringify(toggle));
    ok('off leaves no role colour on the daf', (await filled()) === 0, String(await filled()));
    await p2.click('#fabAnnotate');
    await p2.waitForTimeout(300);
    ok('pressing it turns the map on', (await p2.getAttribute('#fabAnnotate', 'aria-pressed')) === 'true');
    ok('on shows the role colours', (await filled()) > 0, String(await filled()));
    await p2.click('#mbClose');
    await p2.waitForTimeout(200);
    ok('the bar close button turns the map off', (await p2.getAttribute('#fabAnnotate', 'aria-pressed')) === 'false' && (await filled()) === 0, String(await filled()));
    await p2.evaluate(() => document.activeElement && document.activeElement.blur());
    await p2.keyboard.press('s');
    await p2.waitForTimeout(200);
    ok('the S key turns it back on and says so', (await p2.getAttribute('#fabAnnotate', 'aria-pressed')) === 'true' && /Argument map on/.test(await p2.textContent('#toast')), await p2.textContent('#toast'));
    await p2.reload();
    await ready(p2);
    ok('the choice is kept across a reload', (await p2.getAttribute('#fabAnnotate', 'aria-pressed')) === 'true' && (await filled()) > 0);
    await p2.waitForTimeout(300);
    const checked = () => p2.$$eval('#mbModes [role=radio]', (bs) => bs.filter((b) => b.getAttribute('aria-checked') === 'true').map((b) => b.dataset.mode));
    ok('the empty-state line is hidden when there is a map', await p2.$eval('#mbEmpty', (e) => e.hidden));
    const first = await checked();
    ok('exactly one mode is checked', first.length === 1, JSON.stringify(first));
    await p2.click('#mbModes [data-mode=single]');
    ok('clicking a mode checks only it', JSON.stringify(await checked()) === '["single"]', JSON.stringify(await checked()));
    await p2.focus('#mbModes [data-mode=single]');
    await p2.keyboard.press('ArrowRight');
    ok('the arrow key moves the choice', JSON.stringify(await checked()) === '["multiple"]', JSON.stringify(await checked()));
    ok('Clear shows only in Multiple', !(await p2.$eval('#mbClear', (e) => e.hidden)));
    await p2.keyboard.press('ArrowRight');
    ok('and wraps around', JSON.stringify(await checked()) === '["all"]', JSON.stringify(await checked()));
    ok('one tab stop in the group', (await p2.$$eval('#mbModes [role=radio]', (bs) => bs.filter((b) => b.tabIndex === 0).length)) === 1);
    for (const [w, h] of [[1440, 900], [820, 1180], [500, 900]]) {
      await p2.setViewportSize({ width: w, height: h });
      await p2.waitForTimeout(250);
      await p2.screenshot({ path: path.join(root, '.smoke', 'markbar-map-' + w + '.png') });
    }
  }
  ok('no script errors with a map', errors2.length === 0, errors2.join(' | '));
  await ctx2.close();
} finally {
  await browser.close();
  srv.kill();
  fs.rmSync(data, { recursive: true, force: true });
}
console.log((failed ? '✗ ' : '✓ ') + (total - failed) + '/' + total + ' passed');
process.exit(failed ? 1 : 0);
