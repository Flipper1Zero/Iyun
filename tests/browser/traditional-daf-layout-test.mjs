// the opt-in traditional daf (?traditional=1) on very different dapim: every word of the usual reader is there, in order and with its key, no two texts are drawn over each other, every word can be reached with the pointer, no large part of the page is left empty, a chapter that opens in the middle of the amud is announced there, a tablet gets the whole page and a phone one column, and it prints on one Letter or A4 page. needs the built library (texts/daf) for all but Berakhot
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
  env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', IYUN_DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'traddaf-')) },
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
// [tractate, daf, the word the chapter frame must hold when the chapter opens inside the amud]
const cases = [['Berakhot', '2a'], ['Berakhot', '2b'], ['Berakhot', '13a', 'היה'], ['Berakhot', '46b']];
if (fs.existsSync(path.join(root, 'texts/daf')))
  cases.push(
    ['Yevamot', '2a'], // a few lines of gemara under a very long Tosafos
    ['Yevamot', '97a', 'נושאין על האנוסה'], // an opening of three words
    ['Keritot', '2a'], // very long Rashi, two lines of Tosafos
    ['Bava Batra', '104b'], // Rashbam in place of Rashi, no Tosafos
    ['Megillah', '4b'], // more gemara than commentary, Tosafos starts in the middle of a comment
    ['Sanhedrin', '90a', 'כל'], // a new chapter in the middle of the amud
    ['Bava Kamma', '77a'], // nine words of gemara
    ['Shabbat', '3b'],
    ['Tamid', '28b'] // neither Rashi nor Tosafos
  );
const read = () => {
  const zoom = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--daf-scale')) || 1;
  // the middle of the letters, so the ordinary overlap of line boxes does not count
  const rects = (sel) =>
    [...document.querySelectorAll(sel)].flatMap((e) =>
      [...e.getClientRects()].filter((r) => r.width > 2).map((r) => {
        const q = r.height * 0.3;
        return { e, l: r.left + 1, r: r.right - 1, t: r.top + q, b: r.bottom - q };
      })
    );
  const gem = rects('#colMain .w'),
    com = rects('.cw');
  const hits = (a, b) => a.filter((x) => b.some((y) => x.l < y.r && x.r > y.l && x.t < y.b && x.b > y.t)).length;
  const margins = [...document.querySelectorAll('.tw-margin')].map((e) => e.getBoundingClientRect());
  const all = gem.concat(com);
  const daf = document.getElementById('daf').getBoundingClientRect();
  // empty share of the text block: rows of 1/60 of its height by 12 columns, a cell is used when a word touches it
  const top = Math.min(...all.map((x) => x.t)),
    bottom = Math.max(...all.map((x) => x.b));
  let left = daf.left,
    right = daf.right;
  margins.forEach((m) => {
    if (m.left - daf.left < 3) left = m.right;
    else right = m.left;
  });
  let used = 0;
  const rows = Math.max(1, Math.round((bottom - top) / (34 * zoom)));
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < 12; j++) {
      const c = { l: left + ((right - left) * j) / 12, r: left + ((right - left) * (j + 1)) / 12, t: top + ((bottom - top) * i) / rows, b: top + ((bottom - top) * (i + 1)) / rows };
      if (all.some((x) => x.l < c.r && x.r > c.l && x.t < c.b && x.b > c.t)) used++;
    }
  const text = (sel, id) => [...document.querySelectorAll(sel)].map((e) => id(e) + ':' + e.textContent.trim()).join(' ');
  return {
    tw: document.getElementById('dafGrid').classList.contains('tw'),
    gemara: text('#colMain .w', (e) => e.dataset.key),
    rashi: text('.cw[data-src="rashi"]', (e) => e.dataset.ci),
    tosafot: text('.cw[data-src="tosafot"]', (e) => e.dataset.ci),
    n: all.length,
    overlap: hits(com, gem),
    outside: all.filter((x) => x.l < daf.left - 3 || x.r > daf.right + 3).length,
    inMargin: all.filter((x) => margins.some((m) => x.l < m.right && x.r > m.left && x.t < m.bottom && x.b > m.top)).length,
    empty: 1 - used / (rows * 12),
    side: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    aspect: daf.height / daf.width,
    order: [...document.querySelectorAll('#colMain, #colRashi, #colTosafot')].map((e) => e.id).join(),
  };
};
const b = await chromium.launch();
const engine = b.browserType().name();
const wait = async (p) => {
  await p.waitForFunction(() => document.querySelectorAll('#colMain .w').length > 3, null, { timeout: 30000 });
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(1200); // the margin notes arrive after the page and draw it again
};
try {
  for (const [tr, daf, opener] of cases) {
    const name = tr + ' ' + daf;
    const url = BASE + '/gemara.html?tractate=' + encodeURIComponent(tr) + '&daf=' + daf;
    const ctx = await b.newContext({ viewport: { width: 1280, height: 1000 }, serviceWorkers: 'block' });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(url);
    await wait(page);
    const usual = await page.evaluate(read);
    await page.goto(url + '&traditional=1');
    await wait(page);
    const t = await page.evaluate(read);
    ok(name + ': the traditional page is drawn, and only when asked for', t.tw && !usual.tw);
    ok(name + ': every gemara word is there, in order, with its key', t.gemara === usual.gemara && t.gemara.length > 0);
    ok(name + ': every Rashi word is there, in order', t.rashi === usual.rashi);
    ok(name + ': every Tosafos word is there, in order', t.tosafot === usual.tosafot);
    ok(name + ': no commentary word lies over the gemara', t.overlap === 0, t.overlap + ' words');
    ok(name + ': no word leaves the page or runs into a margin column', t.outside === 0 && t.inMargin === 0, JSON.stringify([t.outside, t.inMargin]));
    ok(name + ': no large part of the page is empty', t.empty < (tr === 'Tamid' ? 0.45 : 0.17), (t.empty * 100).toFixed(1) + '% empty');
    ok(name + ': the page has the shape of a page, not of a strip', t.aspect < 1.75, t.aspect.toFixed(2));
    const cut = await page.evaluate(() => [...document.querySelectorAll('.tw-margin')].filter((m) => m.scrollWidth > m.clientWidth + 1).length);
    ok(name + ': no margin word is wider than its column', cut === 0, cut + ' columns');
    ok(name + ': the gemara is read before the commentaries', t.order.startsWith('colMain'), t.order);
    if (opener) {
      const o = await page.evaluate(() => {
        const f = [...document.querySelectorAll('#colMain .pk-frame')];
        const line = document.querySelector('.tw-hadran');
        return { frames: f.length, word: f[0] ? [...f[0].querySelectorAll('.w')].map((e) => e.textContent.trim()).join(' ') : '', line: line ? line.textContent.trim().split(/\s+/)[0] : '', after: f[0] && line ? f[0].getBoundingClientRect().top >= line.getBoundingClientRect().top : false };
      });
      ok(name + ': one frame, holding the opening word where the chapter opens', o.frames === 1 && o.word.replace(/[\u0591-\u05c7]/g, '') === opener, JSON.stringify(o));
      ok(name + ': the closing line of the chapter before stands above it', o.line === 'הדרן' && o.after, JSON.stringify(o));
    }
    // nothing invisible lies over the words: the pointer reaches a sample of them from top to bottom
    const missed = await page.evaluate(async () => {
      const out = [];
      for (const sel of ['#colMain .w', '.cw']) {
        const list = [...document.querySelectorAll(sel)];
        for (let i = 0; i < list.length; i += Math.max(1, Math.floor(list.length / 40))) {
          const e = list[i];
          e.scrollIntoView({ block: 'center' });
          const r = e.getClientRects()[0];
          const at = document.elementsFromPoint(r.left + r.width / 2, r.top + r.height / 2).filter((x) => x.closest('#daf'))[0];
          if (!at || !e.contains(at)) out.push(e.textContent.trim() + '<' + (at ? at.className : 'none'));
        }
      }
      return out;
    });
    ok(name + ': every sampled word takes the pointer', missed.length === 0, missed.slice(0, 5).join(' '));
    ok(name + ': no script error', errors.length === 0, errors.join(' | '));
    const margin = await page.evaluate(() => {
      const m = document.querySelector('.tw-margin-ein'),
        foot = document.querySelector('.tw-foot');
      if (!foot) return null;
      const words = (s) => s.split(/\s+/).filter(Boolean).join(' ');
      const all = (e) => [...e.children].map((c) => c.textContent).join(' ');
      const kept = m.cloneNode(true);
      kept.querySelectorAll('.tw-over').forEach((x) => x.remove());
      return { screen: words(all(m)), print: words(all(kept) + ' ' + all(foot)), hidden: getComputedStyle(foot).display };
    });
    if (margin) ok(name + ': the long margin text is whole on screen, and whole on paper between the margin and the foot', margin.print === margin.screen && margin.hidden === 'none', margin.print.length + ' vs ' + margin.screen.length);
    await page.emulateMedia({ media: 'print' });
    await page.evaluate(() => window.IYUN_PRINT.prepare());
    const paper = await page.evaluate(read);
    ok(name + ': at the size it is printed no text lies over another and no word is lost', paper.overlap === 0 && paper.inMargin === 0 && paper.n >= t.n - 5, JSON.stringify([paper.overlap, paper.inMargin, paper.n, t.n]));
    await page.emulateMedia({ media: null });
    if (engine === 'chromium')
      for (const format of ['Letter', 'A4']) {
        const pdf = (await page.pdf({ format, printBackground: true })).toString('latin1');
        const m = pdf.match(/\/Type\s*\/Pages[^>]*?\/Count\s+(\d+)/);
        // a Rishonim text too long for the margin may need a second page, the daf itself is always on one
        const foot = await page.evaluate(() => !!document.querySelector('.tw-foot'));
        ok(name + ': one ' + format + ' page' + (foot ? ', or two with the long margin text' : ''), m && Number(m[1]) <= (foot ? 2 : 1), m && m[1]);
      }
    await ctx.close();
  }
  // clicking: a gemara word moves the strip, a commentary word opens its comment, also where the gemara has widened under Rashi
  {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 1000 }, serviceWorkers: 'block' });
    const p = await ctx.newPage();
    await p.goto(BASE + '/gemara.html?tractate=Berakhot&daf=2a&traditional=1');
    await wait(p);
    const last = p.locator('#colMain .w').nth(-6);
    await last.scrollIntoViewIfNeeded();
    const before = await p.locator('#xlText').textContent();
    await last.click();
    ok('a click on a late gemara word lights its phrase', await last.evaluate((e) => e.classList.contains('xl-active')));
    ok('and the translation strip moves with it', (await p.locator('#xlText').textContent()) !== before);
    const other = p.locator('.cw[data-src="rashi"]').nth(60);
    await other.click();
    ok('a click on a Rashi word opens the Rashi strip', /rashi/i.test(await p.locator('#xlation').textContent()), await p.locator('#xlation').textContent());
    await p.locator('#colMain').focus();
    ok('the gemara can be reached with the keyboard', await p.evaluate(() => document.activeElement.id === 'colMain'));
    const sel = await p.evaluate(() => {
      const w = [...document.querySelectorAll('#colMain .w')];
      const r = document.createRange();
      r.setStartBefore(w[3]);
      r.setEndAfter(w[w.length - 1]);
      const s = getSelection();
      s.removeAllRanges();
      s.addRange(r);
      return { got: s.toString().replace(/\s+/g, ' ').trim(), want: w.slice(3).map((e) => e.textContent.trim()).join(' ') };
    });
    ok('a selection across the gemara copies the gemara and no commentary', sel.got.replace(/גְּמָ׳ ?/, '') === sel.want, sel.got.slice(0, 80));
    await ctx.close();
  }
  for (const [w, h, daf, whole] of [[820, 1180, '2a', true], [768, 1024, '2b', true], [844, 390, '2a', false], [390, 844, '2a', false]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, screen: { width: w, height: h }, serviceWorkers: 'block' });
    const p = await ctx.newPage();
    await p.goto(BASE + '/gemara.html?tractate=Berakhot&daf=' + daf);
    await wait(p);
    const usual = await p.evaluate(() => [document.getElementById('dafGrid').classList.contains('tw'), document.body.classList.contains('reading-mode')].join());
    ok(w + 'x' + h + ': the usual reader is unchanged', usual === 'false,true', usual);
    await p.goto(BASE + '/gemara.html?tractate=Berakhot&daf=' + daf + '&traditional=1');
    await wait(p);
    const t = await p.evaluate(read);
    ok(w + 'x' + h + (whole ? ': a tablet shows the whole page' : ': a phone keeps one readable column'), t.tw === whole);
    ok(w + 'x' + h + ': no sideways scrolling and nothing overlaps', t.side <= 0 && t.overlap === 0, JSON.stringify([t.side, t.overlap]));
    if (whole) {
      const px = await p.evaluate(() => parseFloat(getComputedStyle(document.getElementById('colRashi')).fontSize) * parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--daf-scale')));
      ok(w + 'x' + h + ': the commentary is drawn at 13px or more', px >= 13, px.toFixed(1));
    }
    await ctx.close();
  }
} finally {
  await b.close();
  srv.kill();
}
console.log(fail ? fail + ' failed' : 'all passed');
process.exit(fail ? 1 : 0);
