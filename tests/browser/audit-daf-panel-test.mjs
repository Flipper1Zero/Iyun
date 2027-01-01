// audit faults on the daf page: the tool panel over the translation strip, role colours left on the phrase being read, the workspace part of the gear panel, an amud without Tosafos, and the space a short commentary leaves
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { freePort } from '../../scripts/lib/free-port.mjs';
const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright'));
}
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const PORT = await freePort(),
  BASE = 'http://127.0.0.1:' + PORT;
const srv = spawn(process.execPath, ['server.js'], {
  cwd: root,
  env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', IYUN_DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'audit-daf-')) },
  stdio: 'ignore',
});
for (let i = 0; i < 50; i++) {
  try {
    if ((await fetch(BASE + '/api/status')).ok) break;
  } catch {}
  await new Promise((r) => setTimeout(r, 200));
}
let fail = 0;
const ok = (n, c, d) => {
  console.log((c ? 'ok   ' : 'FAIL ') + n + (c ? '' : ' ' + (d || '')));
  if (!c) fail++;
};
const b = await chromium.launch();
const errors = [];
const open = async (width, tractate, daf, set = {}, extra = '') => {
  const ctx = await b.newContext({ viewport: { width, height: 900 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
  await ctx.addInitScript((s) => { for (const k in s) if (localStorage.getItem(k) === null) localStorage.setItem(k, s[k]); }, set);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(BASE + '/gemara.html?tractate=' + tractate + '&daf=' + daf + extra);
  await page.waitForFunction((d) => window.IYUN_READER && window.IYUN_READER.daf().dafEn === d && document.querySelectorAll('#colMain .w').length > 20, daf);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  return page;
};
const done = (page) => page.context().close();
try {
  // the translation strip beside an open tool (V4-015)
  const strip = (page) => page.evaluate(() => {
    const on = (e) => {
      const r = e.getBoundingClientRect();
      return r.width > 0 && [[0.1, 0.5], [0.5, 0.5], [0.9, 0.5]].every(([x, y]) => e.contains(document.elementFromPoint(r.x + r.width * x, r.y + r.height * y)));
    };
    const text = document.getElementById('xlText'),
      panel = document.getElementById('toolPanel').getBoundingClientRect(),
      s = document.getElementById('xlation').getBoundingClientRect();
    // every line of the english is on top at its two ends
    const range = document.createRange();
    range.selectNodeContents(text.querySelector('.xl-en'));
    const lines = [...range.getClientRects()].filter((r) => r.width > 4);
    return {
      prev: on(document.getElementById('xlPrev')),
      next: on(document.getElementById('xlNext')),
      whole: text.scrollHeight <= text.clientHeight + 2 && lines.length > 0 && lines.every((r) => [r.left + 2, r.right - 2].every((x) => text.contains(document.elementFromPoint(x, r.top + r.height / 2)))),
      apart: panel.left >= s.right || panel.right <= s.left,
      box: [s.left, s.right, panel.left].map(Math.round).join(),
    };
  });
  // a wider panel can wrap the markup bar onto a second row, and the page lifts the strip clear of it before it draws, so measure what was drawn
  const drawn = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
  for (const width of [1024, 1280, 1440, 1920]) {
    const page = await open(width, 'Berakhot', '2a');
    const tools = await page.$$eval('#appsList .app-item', (bs) => bs.map((x) => x.dataset.workspaceTool));
    const bad = [];
    for (const id of tools) {
      await page.evaluate((t) => document.querySelector('[data-workspace-tool="' + t + '"]').click(), id);
      if (!(await page.isVisible('#toolPanel'))) continue;
      const r = await strip(page);
      if (!(r.prev && r.next && r.whole && r.apart)) bad.push(id + JSON.stringify(r));
    }
    ok(width + ': the strip is whole and both arrows are in reach beside each of the ' + tools.length + ' tools', tools.length > 5 && !bad.length, bad.slice(0, 2).join(' '));
    await page.evaluate(() => document.querySelector('[data-workspace-tool="markup"]').click());
    const at = () => page.textContent('#xlText');
    const from = await at();
    await page.click('#xlNext', { timeout: 3000 }).catch(() => {});
    const mid = await at();
    await page.click('#xlPrev', { timeout: 3000 }).catch(() => {});
    ok(width + ': pressing them steps on and back', mid !== from && (await at()) === from, mid);
    // the markup bar beside the same panel: every button in reach, and the strip standing on it
    const bar = () => page.evaluate(() => {
      const box = document.querySelector('.markbar').getBoundingClientRect(),
        panel = document.getElementById('toolPanel').getBoundingClientRect(),
        s = document.getElementById('xlation').getBoundingClientRect(),
        under = [...document.querySelectorAll('.markbar button, .markbar a')].filter((b) => {
          const r = b.getBoundingClientRect(), h = r.width && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return r.width && !(h && (b.contains(h) || h.contains(b)));
        }).map((b) => b.id || b.textContent.trim());
      return { shown: box.height > 0, count: document.querySelectorAll('.markbar button').length, under, apart: box.right <= panel.left || box.left >= panel.right, clear: s.bottom <= box.top, top: s.top };
    });
    await page.evaluate(() => { document.body.classList.remove('svt-off', 'mb-collapsed'); });
    await page.waitForTimeout(150);
    const m = await bar();
    ok(width + ': the markup bar is whole beside the tool and clear of the strip', m.shown && m.count > 4 && !m.under.length && m.apart && m.clear && m.top > 60, JSON.stringify(m));
    if (width === 1280) {
      // the widest panel, the panel on the left, and the gear panel open as well
      for (const [name, prefs] of [['the widest panel', { width: 560 }], ['a panel on the left', { side: 'left' }]]) {
        await page.evaluate((p) => {
          document.documentElement.style.setProperty('--workspace-tool-width', (p.width || 340) + 'px');
          document.documentElement.dataset.workspaceSide = p.side || 'right';
        }, prefs);
        await drawn(page);
        const r = await strip(page);
        ok('and with ' + name, r.prev && r.next && r.whole && r.apart, JSON.stringify(r));
      }
      await page.evaluate(() => { document.documentElement.dataset.workspaceSide = 'right'; document.body.classList.remove('control-hidden'); });
      await drawn(page);
      const r = await strip(page);
      ok('and with the gear panel open', r.prev && r.next && r.whole && r.apart, JSON.stringify(r));
      await page.evaluate(() => document.body.classList.add('control-hidden'));
      await page.click('#toolClose');
      const wide = await page.locator('#xlation').boundingBox();
      ok('closing the tool gives the strip its width back', Math.round(wide.width) === 1080, String(wide.width));
    }
    await done(page);
  }

  // the map switched off: one plain highlight on the phrase being read (V4-080, V4-114)
  for (const theme of ['light', 'sepia', 'night']) {
    const page = await open(1280, 'Berakhot', '2a');
    const r = await page.evaluate((t) => {
      document.documentElement.dataset.theme = t;
      const ws = [...document.querySelectorAll('#colMain .w')].slice(12, 24);
      document.querySelectorAll('#colMain .w').forEach((w) => { w.classList.remove('xl-active', 'xl-arg'); for (const k of ['cat', 'edge', 'cue', 'hl', 'catActive']) delete w.dataset[k]; });
      const plain = ws[0];
      ws.slice(0, 10).forEach((w) => w.classList.add('xl-active'));
      // two roles and an unmarked word inside one phrase, and marked words after it
      const mark = (w, cat, edge) => { w.dataset.cat = cat; w.dataset.edge = edge; w.style.setProperty('--c', '#1668b8'); w.style.setProperty('--fill', '#7cc4ff'); };
      mark(ws[3], 'statement', 'start'); mark(ws[4], 'statement', 'end'); mark(ws[5], 'attack', 'both'); mark(ws[6], 'answer', 'both'); mark(ws[10], 'proof', 'both');
      mark(ws[11], 'statement', 'both'); ws[11].dataset.hl = 'green';
      ws[7].dataset.cue = 'question';
      const look = (w) => { const c = getComputedStyle(w); return [c.backgroundColor, c.backgroundClip, c.textDecorationLine, c.borderTopWidth].join(' '); };
      const round = (w) => ['borderTopRightRadius', 'borderTopLeftRadius'].map((k) => parseFloat(getComputedStyle(w)[k]) > 0);
      document.body.classList.add('svt-off');
      const modes = ['mode-all', 'mode-single', 'mode-multiple'].map((m) => { document.body.classList.remove('mode-all', 'mode-single', 'mode-multiple'); document.body.classList.add(m); return [...new Set(ws.slice(0, 10).map(look))]; });
      document.body.classList.remove('mode-single', 'mode-multiple');
      const off = { looks: modes, plain: look(plain), inner: ws.slice(1, 9).some((w) => round(w).includes(true)), ends: [round(ws[0]), round(ws[9])], other: look(ws[10]), own: getComputedStyle(ws[11]).backgroundColor, green: (() => { const p = document.createElement('i'); p.style.color = 'var(--hl-green)'; ws[11].append(p); const c = getComputedStyle(p).color; p.remove(); return c; })() };
      document.body.classList.remove('svt-off');
      const on = { role: getComputedStyle(ws[3]).backgroundColor, line: getComputedStyle(ws[5]).textDecorationLine, plain: getComputedStyle(plain).backgroundColor };
      return { off, on };
    }, theme);
    ok(theme + ': map off, the phrase has one look in every range mode', r.off.looks.every((l) => l.length === 1 && l[0] === r.off.plain) && / none /.test(r.off.plain) && !/rgba\(0, 0, 0, 0\)/.test(r.off.plain), JSON.stringify(r.off.looks));
    ok(theme + ': it is rounded at its two ends only', !r.off.inner && r.off.ends[0][0] && r.off.ends[1][1], JSON.stringify(r.off.ends) + r.off.inner);
    ok(theme + ': a marked word elsewhere has no role colour, a personal highlight keeps its own', /^rgba\(0, 0, 0, 0\).* none /.test(r.off.other) && r.off.own === r.off.green && r.off.own !== 'rgba(0, 0, 0, 0)', r.off.other + ' | ' + r.off.own);
    const paper = async () => { await page.emulateMedia({ media: 'print' }); const x = await page.evaluate(() => { document.body.classList.add('svt-off'); return [...document.querySelectorAll('#colMain .w[data-cat]')].map((w) => getComputedStyle(w).backgroundColor).filter((c) => c !== 'rgba(0, 0, 0, 0)'); }); await page.emulateMedia({ media: 'screen' }); return x; };
    const ink = await paper();
    ok(theme + ': on paper there is no highlight at all', !ink.length, ink.join());
    ok(theme + ': map on, the roles still show inside it', r.on.role !== r.on.plain && r.on.line === 'underline', JSON.stringify(r.on));
    await done(page);
  }

  // the workspace part of the gear panel (V4-062, V4-063)
  {
    const page = await open(1440, 'Berakhot', '10b');
    if (!(await page.isVisible('#controlCenter'))) await page.click('#controlToggle');
    await page.click('#ccMore > summary');
    await page.click('#ccWorkspace > summary');
    await page.locator('.workspace-pin-options input').first().check();
    const r = await page.evaluate(() => {
      const c = document.getElementById('controlCenter'),
        ws = c.querySelector('.reader-workspace-settings');
      const css = (e, ks) => { const s = getComputedStyle(e); return ks.map((k) => s[k]).join(' | '); };
      const type = ['fontSize', 'fontWeight', 'fontFamily', 'color', 'textTransform'],
        box = ['fontSize', 'fontWeight', 'fontFamily', 'borderTopWidth', 'borderTopLeftRadius', 'paddingTop', 'paddingLeft', 'textDecorationLine', 'backgroundColor'];
      const field = ['fontSize', 'paddingTop', 'paddingLeft', 'borderTopLeftRadius', 'backgroundColor'];
      const mine = (sel) => [...ws.querySelectorAll(sel)];
      const shown = (e) => e.offsetWidth > 4;
      return {
        heads: [...new Set([...c.querySelectorAll('h2, .reader-workspace-settings h3')].map((e) => e.tagName + css(e, type)))],
        buttons: [...new Set([c.querySelector('#exportMarkup'), ...mine('button:not(.ws-reset), .ws-import')].map((e) => css(e, box)))],
        selects: [...new Set([c.querySelector('#theme'), ...mine('select')].map((e) => css(e, field)))],
        reset: css(ws.querySelector('.ws-reset'), ['borderTopWidth', 'textDecorationLine']),
        raw: mine('input[type=file]').filter(shown).length,
        wide: c.scrollWidth - c.clientWidth,
      };
    });
    ok('every heading of the gear panel has one size and style', r.heads.length === 1, r.heads.join('\n'));
    ok('and its buttons one style', r.buttons.length === 1, r.buttons.join('\n'));
    ok('and its selects', r.selects.length === 1, r.selects.join('\n'));
    ok('Reset is a plain link-like button', r.reset === '0px | none', r.reset);
    ok('the raw file box is not shown', r.raw === 0);
    ok('nothing makes the panel scroll sideways at 1440', r.wide <= 0, String(r.wide));
    // import with the keyboard only
    await page.getByRole('button', { name: 'Export layout' }).focus();
    await page.keyboard.press('Tab');
    const f = await page.evaluate(() => ({ type: document.activeElement.type, name: document.activeElement.getAttribute('aria-label'), ring: getComputedStyle(document.activeElement.parentNode).outlineStyle }));
    ok('Tab reaches Import layout and shows it', f.type === 'file' && /Import/.test(f.name) && f.ring === 'solid', JSON.stringify(f));
    const [chooser] = await Promise.all([page.waitForEvent('filechooser', { timeout: 4000 }).catch(() => null), page.keyboard.press('Space')]);
    ok('Space opens the file window', !!chooser);
    if (chooser) await chooser.setFiles({ name: 'l.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ app: 'iyun-workspace', version: 1, settings: { width: 400 } })) });
    await page.waitForFunction(() => document.querySelector('.reader-workspace-settings [role=status]').textContent === 'Layout imported.', null, { timeout: 4000 }).then(() => ok('and the file is read', true), () => ok('and the file is read', false));

    const status = () => page.textContent('.reader-workspace-settings [role=status]');
    const kept = () => page.evaluate(() => (JSON.parse(localStorage.getItem('iyun.workspace.reader.v1')).layouts || []).map((x) => x.name).join());
    const name = page.getByLabel('Layout name');
    for (const n of ['One', 'Two']) {
      await name.fill(n);
      await page.getByRole('button', { name: 'Save layout' }).click();
    }
    let asked = '',
      yes = false;
    page.on('dialog', (d) => { asked = d.message(); return yes ? d.accept() : d.dismiss(); });
    await page.getByRole('button', { name: 'Delete layout' }).click();
    ok('deleting a layout asks first and names it', /Two/.test(asked), asked);
    ok('Cancel keeps it', (await kept()) === 'One,Two' && (await name.inputValue()) === 'Two', await kept());
    yes = true;
    await page.getByRole('button', { name: 'Delete layout' }).click();
    ok('OK deletes only that one', (await kept()) === 'One', await kept());
    ok('the status says deleted and the name box is empty', (await status()) === 'Layout deleted.' && (await name.inputValue()) === '', (await status()) + (await name.inputValue()));
    asked = '';
    await page.getByRole('button', { name: 'Delete layout' }).click();
    ok('with none chosen nothing is asked or deleted', !asked && (await kept()) === 'One' && /Choose a layout/.test(await status()));
    await done(page);
  }

  // an amud with no Tosafos says so, outside the text (V4-096)
  const NOTE = 'This text has no Tosafos on this amud.';
  const note = (page) => page.evaluate(() => {
    const n = document.querySelector('.comm-absent');
    if (!n) return null;
    const s = getComputedStyle(n, '::before'),
      r = n.getBoundingClientRect(),
      col = document.querySelector('#topRashi').getBoundingClientRect();
    return { label: n.getAttribute('aria-label'), role: n.getAttribute('role'), drawn: s.content, font: s.fontFamily, seen: r.width > 100 && r.height > 10 && (!col.width || r.left >= col.right || r.right <= col.left), text: document.getElementById('daf').textContent, count: document.querySelectorAll('.comm-absent').length };
  });
  {
    const page = await open(1280, 'Sanhedrin', '95a');
    const n = await note(page);
    ok('Sanhedrin 95a: a note stands in the Tosafos column', !!n && n.label === NOTE && n.role === 'note' && n.drawn.includes(NOTE) && n.seen && n.count === 1, JSON.stringify(n && { ...n, text: '' }));
    ok('in the interface type, not the commentary type', !!n && /^"?Open Sans/.test(n.font), n && n.font);
    ok('it is not in the text of the page', !!n && !n.text.includes('Tosafos on this'));
    const copied = await page.evaluate(() => { const s = getSelection(); s.selectAllChildren(document.getElementById('daf')); const t = s.toString(); s.removeAllRanges(); return t; });
    ok('nor in what is copied', copied.length > 1000 && !copied.includes('This text has no'));
    ok('nor found by a search of the page', await page.evaluate(() => !window.find('This text has no')));
    await page.evaluate(() => window.IYUN_I18N.set('he'));
    ok('it follows the interface language', /אין תוספות/.test((await note(page))?.label));
    await page.evaluate(() => { window.IYUN_I18N.set('en'); window.IYUN_READER.refresh(); });
    ok('and back', (await note(page))?.label === NOTE);
    await page.emulateMedia({ media: 'print' });
    ok('it is not printed', await page.evaluate(() => { const e = document.querySelector('.comm-absent'); return !!e && !e.checkVisibility(); }));
    await page.emulateMedia({ media: 'screen' });
    await page.evaluate(() => { if (document.getElementById('showTosafot').checked) document.getElementById('showTosafot').click(); });
    ok('with Tosafos switched off there is no note', (await note(page)) === null);
    await done(page);
    const has = await open(1280, 'Berakhot', '10b');
    ok('an amud with a short Tosafos has no note', (await note(has)) === null);
    await done(has);
    const phone = await open(390, 'Sanhedrin', '95a');
    await phone.click('#paneTab-all');
    const p = await note(phone);
    ok('in reading mode the note stands under the text', !!p && p.label === NOTE && p.seen);
    ok('and no empty Tosafos tab appears', !(await phone.isVisible('#paneTab-tosafot')));
    await done(phone);
  }

  // where a commentary ends early the gemara takes its place (V4-056)
  const shape = (page) => page.evaluate(() => {
    const D = window.IYUN_READER.daf(),
      z = document.getElementById('daf').getBoundingClientRect();
    const rects = (sel) => [...document.querySelectorAll(sel)].flatMap((w) => [...w.getClientRects()].map((r) => [r.left, r.top, r.right, r.bottom])).filter((r) => r[2] - r[0] > 1);
    const main = rects('#colMain .w'),
      left = rects('#colRashi .cw').concat(rects('#colTosafot .cw'));
    // how much of the height has a blank strip a column wide at either edge (the short last line of a commentary counts as one line)
    const top = Math.min(...main.map((r) => r[1])),
      bottom = Math.max(...main.map((r) => r[3]));
    let blank = 0;
    const line = parseFloat(getComputedStyle(document.querySelector('#colMain .w')).lineHeight) * (document.getElementById('daf').currentCSSZoom || 1);
    for (let y = top + 20; y < bottom - 60; y += 15) {
      const row = main.concat(left).filter((r) => r[1] <= y + 14 && r[3] >= y - 14);
      if (row.length) blank += Math.max(Math.min(...row.map((r) => r[0])) - z.left, z.right - Math.max(...row.map((r) => r[2]))) > z.width * 0.2 ? 15 : 0;
    }
    // no word of the gemara lies on a word of a commentary
    const hit = main.filter((m) => left.some((c) => m[0] < c[2] - 3 && m[2] > c[0] + 3 && m[1] < c[3] - 6 && m[3] > c[1] + 6)).length;
    const said = (src) => [...document.querySelectorAll('#daf .cw[data-src="' + src + '"]')].sort((a, c) => (a.compareDocumentPosition(c) & 4 ? -1 : 1)).map((e) => e.textContent.trim()).join(' ');
    const want = (items) => (items || []).map((i) => (i.dh + ' ' + (i.text || '')).trim().split(/\s+/).join(' ')).join(' ').trim();
    const ws = [...document.querySelectorAll('#colMain .w')];
    const keys = ws.map((w) => w.dataset.key),
      order = window.IYUN_READER.tokens().map((t) => t.key).filter((k) => keys.includes(k));
    return {
      blank: Math.round(blank), line, hit, tall: document.getElementById('colMain').offsetHeight,
      words: ws.map((w) => w.dataset.key + '=' + w.textContent.trim()).join(' '),
      order: keys.join() === order.join() && new Set(keys).size === keys.length,
      rashi: said('rashi') === want(D.rashi), tosafot: said('tosafot') === want(D.tosafot),
      inside: main.every((r) => r[0] >= z.left - 2 && r[2] <= z.right + 2),
      lit: document.querySelectorAll('#colMain .xl-active').length,
    };
  });
  const bare = (s) => s.replace(/[\u0591-\u05c7]/g, '');
  for (const [t, d] of [['Berakhot', '2a'], ['Berakhot', '10b'], ['Shabbat', '31a'], ['Sanhedrin', '95a'], ['Nazir', '34a']]) {
    // reading mode never lays the columns side by side, so its words are the ones to keep
    const plain = await open(390, t, d);
    const base = await shape(plain);
    await done(plain);
    for (const width of [1024, 1280, 1440]) {
      const page = await open(width, t, d);
      const r = await shape(page);
      const at = t + ' ' + d + ' at ' + width;
      ok(at + ': no column-wide blank beside the gemara', r.blank <= Math.max(30, Math.ceil(r.line / 15) * 15), r.blank + ' of ' + r.tall + ', a line is ' + r.line);
      ok(at + ': no word lost, moved or covered', bare(r.words) === bare(base.words) && r.order && r.rashi && r.tosafot && r.inside && r.hit === 0 && r.lit > 0, JSON.stringify({ ...r, words: r.words === base.words }));
      await done(page);
    }
  }
  {
    const page = await open(1280, 'Berakhot', '10b');
    const before = await shape(page);
    // the words beside and under the short commentary still take the pointer, and so does the commentary under the gemara's box
    const hits = await page.evaluate(() => {
      const bad = [];
      for (const w of [...document.querySelectorAll('#colMain .w, #colRashi .cw')].filter((_, i) => i % 23 === 0)) {
        w.scrollIntoView({ block: 'center' });
        const r = w.getClientRects()[0];
        const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        if (!w.contains(e)) bad.push(w.textContent.trim());
      }
      return bad;
    });
    ok('every word can be pressed', !hits.length, hits.join(' '));
    // the gemara column is drawn again on its own when punctuation arrives from another tab
    await page.evaluate(() => window.IYUN_READER.redraw());
    const redrawn = await shape(page);
    ok('the page keeps its shape when only the gemara is drawn again', redrawn.blank <= 30 && redrawn.tall === before.tall && redrawn.words === before.words, redrawn.tall + ' ' + before.tall);
    for (const id of ['showTosafot', 'showRashi']) await page.evaluate((i) => document.getElementById(i).click(), id);
    const alone = await shape(page);
    ok('with both commentaries off the gemara takes the page', alone.blank <= 30 && alone.inside && alone.words === before.words, String(alone.blank));
    for (const id of ['showTosafot', 'showRashi']) await page.evaluate((i) => document.getElementById(i).click(), id);
    ok('and gives it back', (await shape(page)).tall === before.tall);
    await page.evaluate(() => document.getElementById('readModeBtn').click());
    ok('nothing of it is left in reading mode', await page.evaluate(() => !document.querySelector('.tw-ext, .tw-wide') && !document.getElementById('colMain').style.gridArea));
    await done(page);
    const small = await open(800, 'Berakhot', '10b');
    // the commentary type is only fetched now, and the page is laid out again when it has come
    await small.evaluate(() => document.getElementById('readModeBtn').click());
    await small.waitForTimeout(600);
    const s = await shape(small);
    ok('page view on a narrow screen has the same shape', s.blank <= 30 && s.hit === 0 && s.inside && s.words === before.words, JSON.stringify({ ...s, words: '' }));
    await done(small);
  }
  // the pill that says what is being marked keeps off the heading, the tabs and the bars (V4-083)
  for (const width of [390, 820, 1024, 1440]) {
    const page = await open(width, 'Berakhot', '3a');
    if (await page.evaluate(() => document.body.classList.contains('mb-collapsed'))) await page.evaluate(() => document.getElementById('fabAnnotate').click());
    await page.waitForTimeout(250);
    // a chip of the bar shows its role, marking by hand starts from Mark by hand in the study tools, which calls this
    await page.evaluate(() => window.IYUN_UI.markAs('statement'));
    await page.waitForTimeout(250);
    const r = await page.evaluate(() => {
      const box = (e) => e.getBoundingClientRect(),
        shown = (e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden',
        pill = document.getElementById('markingPill'),
        p = box(pill);
      const under = [...document.querySelectorAll('.topbar, #headRunning, .pane-tabs, #xlation, #markbar, #mobileAmud, .quick-toggle')].filter(shown).filter((e) => {
        const q = box(e);
        return q.left < p.right && q.right > p.left && q.top < p.bottom && q.bottom > p.top;
      }).map((e) => e.id || e.className);
      const stop = box(document.getElementById('markingStop'));
      const reach = pill.contains(document.elementFromPoint(stop.x + stop.width / 2, stop.y + stop.height / 2));
      window.scrollTo(0, 1e6);
      const words = [...document.querySelectorAll('#colMain .w')].filter(shown);
      return { under, reach, inside: p.top >= 0 && p.bottom <= innerHeight, clear: box(words[words.length - 1]).bottom <= box(pill).top + 1, top: Math.round(p.top) };
    });
    ok('the marking pill covers no heading, tab or bar at ' + width, !r.under.length && r.reach && r.inside, JSON.stringify(r));
    ok('and the last line scrolls clear of it at ' + width, r.clear, JSON.stringify(r));
    await page.evaluate(() => document.getElementById('markingStop').click());
    ok('Stop puts it away at ' + width, await page.evaluate(() => !document.getElementById('markingPill').getClientRects().length && !document.body.classList.contains('is-marking')));
    await done(page);
  }
  ok('no page errors', !errors.length, errors.slice(0, 3).join(' | '));
} finally {
  await b.close();
  srv.kill();
}
console.log(fail ? fail + ' failed' : 'all passed');
process.exitCode = fail ? 1 : 0;
