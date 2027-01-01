// checks which print layout (family) each kind of book gets, and the things in them that were checked against the real data (rema glosses in shulchan arukh, responsa title, tosefta labels), run: node tests/browser/layout-test.mjs (needs the built library and playwright, like the smoke test)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

import { freePort } from '../../scripts/lib/free-port.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  console.error('Playwright is not installed. Run: npm install && npx playwright install chromium');
  process.exit(1);
}
if (!fs.existsSync(path.join(root, 'texts/names.json'))) {
  console.error('The library is missing. Run: npm run build');
  process.exit(1);
}
let failed = 0,
  total = 0;
function ok(name, condition, detail = '') {
  total++;
  if (!condition) failed++;
  console.log((condition ? '  ✓ ' : '  ✗ ') + name + (!condition && detail ? '  → ' + detail : ''));
}
const PORT = await freePort(),
  BASE = 'http://127.0.0.1:' + PORT,
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'layout-'));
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
const browser = await chromium.launch();
const names = JSON.parse(fs.readFileSync(path.join(root, 'texts/names.json'), 'utf8')).books;
async function open(name, category) {
  const ctx = await browser.newContext({ serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(BASE + '/book.html?name=' + encodeURIComponent(name) + '&category=' + category);
  await page.waitForSelector('.bk-row', { timeout: 15000 });
  return { page, ctx, errors };
}
try {
  // which family each kind of book gets, commentaries stay plain b/c their rows are comments, not verses
  const families = [
    ['Genesis', 'Tanakh', 'tanakh'],
    ['Rashi on Genesis', 'Tanakh', 'plain'],
    ['Mishnah Arakhin', 'Mishnah', 'mishnah'],
    ['Bartenura on Mishnah Arakhin', 'Mishnah', 'plain'],
    ['Shulchan Arukh, Orach Chayim', 'Halakhah', 'halakhah'],
    ['Mishnah Berurah', 'Halakhah', 'plain'],
    ['Bamidbar Rabbah', 'Midrash', 'midrash'],
    ['Akdamut Milin', 'Liturgy', 'liturgy'],
    ['Teshuvot HaRivash', 'Responsa', 'responsa'],
    ['Jerusalem Talmud Berakhot', 'Talmud', 'plain'],
    ['Asarah Perakim LeRamchal', 'Kabbalah', 'thought'],
  ];
  for (const [name, cat, want] of families) {
    if (!names[name]) {
      ok(name + ' is in the library', false);
      continue;
    }
    const { page, ctx, errors } = await open(name, cat);
    const got = await page.evaluate(() => document.body.dataset.family);
    ok(name + ' gets the ' + want + ' layout', got === want, 'got ' + got);
    ok(name + ' loads with no script errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // rema: marked by הגה inside the seif, so those words get the label style + new line, and a lone gloss is set smaller
  {
    const { page, ctx } = await open('Shulchan Arukh, Orach Chayim', 'Halakhah');
    const r = await page.evaluate(() => {
      const labels = [...document.querySelectorAll('.rema-label')];
      return {
        labels: labels.length,
        allAreHagah: labels.every((w) => w.textContent.replace(/[^א-ת]/g, '') === 'הגה'),
        bold: labels.length ? getComputedStyle(labels[0]).fontWeight : '',
        gloss: document.querySelectorAll('.rema-gloss').length,
        loneRows: document.querySelectorAll('.bk-row.rema').length,
        // a gloss run only exists in rows with exactly one label
        glossOnlyInLoneRows: [...document.querySelectorAll('.rema-gloss')].every((w) =>
          w.closest('.bk-row').classList.contains('rema')
        ),
      };
    });
    ok('simanim 1 has הגה labels', r.labels >= 2, JSON.stringify(r));
    ok('only the word הגה gets the label', r.allAreHagah);
    ok('the label is bold', Number(r.bold) >= 600, r.bold);
    ok(
      'a gloss run is only styled in a seif with a single הגה',
      r.glossOnlyInLoneRows && r.gloss > 0 && r.loneRows > 0,
      JSON.stringify(r)
    );
    await ctx.close();
  }
  // the hebrew text itself must be the same with or without the layout, b/c only classes change, not the words
  {
    const { page, ctx } = await open('Shulchan Arukh, Orach Chayim', 'Halakhah');
    const shown = await page.evaluate(() =>
      [...document.querySelectorAll('.bk-he .word')].map((w) => w.textContent).join(' ')
    );
    const rec = JSON.parse(
      fs.readFileSync(
        path.join(root, 'texts/b/' + names['Shulchan Arukh, Orach Chayim'] + '.json'),
        'utf8'
      )
    );
    const first = (function f(v) {
      return typeof v === 'string' ? v : f(Array.isArray(v) ? v[0] : Object.values(v)[0]);
    })(rec.he);
    const norm = (s) => s.replace(/\s+/g, ' ').trim();
    ok(
      'the layout does not change the words of the text',
      norm(shown).startsWith(norm(first).slice(0, 80)),
      norm(shown).slice(0, 80)
    );
    await ctx.close();
  }
  // responsa: the section is the siman, so the title says סימן and the rows (paragraphs) have no number each
  {
    const { page, ctx } = await open('Teshuvot HaRivash', 'Responsa');
    const r = await page.evaluate(() => ({
      title: document.querySelector('.bk-title-he').textContent,
      visibleNums: [...document.querySelectorAll('.bk-row .verse-num')].filter(
        (n) => getComputedStyle(n).display !== 'none'
      ).length,
    }));
    ok(
      'a responsa section is titled סימן, not פרק',
      /סימן/.test(r.title) && !/פרק/.test(r.title),
      r.title
    );
    ok(
      'responsa paragraphs are not numbered as simanim',
      r.visibleNums === 0,
      String(r.visibleNums)
    );
    await ctx.close();
  }
  // the shulchan arukh is numbered by siman too (ml-63), while a chumash commentary keeps פרק
  {
    const { page, ctx } = await open('Shulchan Arukh, Orach Chayim', 'Halakhah');
    const title = await page.evaluate(() => document.querySelector('.bk-title-he').textContent);
    ok('a Shulchan Arukh section is titled סימן, not פרק', /סימן/.test(title) && !/פרק/.test(title), title);
    await ctx.close();
  }
  // on a phone the phrase bar never hides the last lines and can be folded down (ml-61)
  {
    const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 500, height: 800 } });
    const page = await ctx.newPage();
    await page.goto(BASE + '/book.html?name=Genesis&category=Tanakh&ref=44');
    await page.waitForSelector('.bk-row', { timeout: 15000 });
    await page.waitForTimeout(300);
    const room = await page.evaluate(() => {
      const strip = document.querySelector('.translation-strip').getBoundingClientRect();
      const pad = parseFloat(getComputedStyle(document.querySelector('.book-shell')).paddingBottom);
      return { covered: Math.ceil(window.innerHeight - strip.top), pad, h: Math.round(strip.height) };
    });
    ok('the page keeps room under the last line for the phrase bar', room.pad >= room.covered, JSON.stringify(room));
    ok('a long verse takes at most about two lines of the phrase bar', room.h <= 70, JSON.stringify(room));
    await page.click('#phraseFold');
    const folded = await page.evaluate(() => ({ w: Math.round(document.querySelector('.translation-strip').getBoundingClientRect().width), text: getComputedStyle(document.getElementById('phraseText')).display, label: document.getElementById('phraseFold').getAttribute('aria-expanded') }));
    ok('the phrase bar folds down to one small button', folded.w <= 70 && folded.text === 'none' && folded.label === 'false', JSON.stringify(folded));
    await page.reload();
    await page.waitForSelector('.bk-row', { timeout: 15000 });
    ok('the fold is remembered', await page.evaluate(() => document.querySelector('.translation-strip').classList.contains('folded')));
    await ctx.close();
  }
  // nothing looks picked until the reader picks a line, and a tap on the english side picks that line for + Sheet (ml-64)
  {
    const { page, ctx } = await open('Mesilat Yesharim', 'Musar');
    ok('no line is highlighted before the reader picks one', (await page.locator('.bk-row.active').count()) === 0);
    await page.click('#sheetBtn');
    ok('+ Sheet with nothing picked asks for a line', /Select a line first/.test(await page.textContent('#toast')));
    const rows = page.locator('.bk-row');
    const target = (await rows.count()) > 1 ? rows.nth(1) : rows.first();
    const seg = await target.getAttribute('data-segment');
    const enCell = target.locator('.bk-en');
    await ((await enCell.count()) ? enCell.first() : target).click({ position: { x: 4, y: 4 } });
    ok('a tap on a line marks that line', (await page.locator('.bk-row.active').getAttribute('data-segment')) === seg);
    await page.click('#sheetBtn');
    await page.waitForTimeout(200);
    ok('+ Sheet then adds the line that is marked', /Added to your sheet draft/.test(await page.textContent('#toast')), await page.textContent('#toast'));
    await ctx.close();
  }
  // tosefta rows are halachot (mishnah rows are mishnayot)
  {
    const toseftaName = Object.keys(names).find((n) => /^Tosefta /.test(n));
    if (toseftaName) {
      const { page, ctx } = await open(toseftaName, 'Tosefta');
      const fam = await page.evaluate(() => document.body.dataset.family);
      ok(toseftaName + ' gets the tosefta layout', fam === 'tosefta', fam);
      await ctx.close();
    }
  }
  // reduced motion: scripted scrolls must not glide
  for (const [reduce, want] of [
    ['reduce', 'auto'],
    ['no-preference', 'smooth'],
  ]) {
    const ctx = await browser.newContext({ serviceWorkers: 'block', reducedMotion: reduce });
    await ctx.addInitScript(() => {
      window.__sb = [];
      const o = Element.prototype.scrollIntoView;
      Element.prototype.scrollIntoView = function (a) {
        window.__sb.push(a && a.behavior);
        return o.call(this, a);
      };
    });
    const page = await ctx.newPage();
    await page.goto(BASE + '/book.html?name=Genesis&category=Tanach&ref=1&seg=2');
    await page.waitForSelector('.bk-row', { timeout: 15000 });
    await page.waitForTimeout(800);
    // 'instant' is the jump that holds a linked line in place while the page is laid out: it never glides, whatever the setting
    const sb = (await page.evaluate(() => window.__sb)).filter((x) => x !== 'instant');
    ok(
      'scripted scroll uses ' + want + ' with motion ' + reduce,
      sb.length > 0 && sb.every((b) => b === want),
      sb.join()
    );
    await ctx.close();
  }
  // touch screens: primary controls are not tiny (the small ones were fixed in the touch-target pass)
  {
    const ctx = await browser.newContext({
      serviceWorkers: 'block',
      viewport: { width: 390, height: 800 },
      isMobile: true,
      hasTouch: true,
    });
    const page = await ctx.newPage();
    for (const url of ['index.html', 'about.html', 'limud-yomi.html', 'compare.html']) {
      await page.goto(BASE + '/' + url);
      await page.waitForTimeout(500);
      const small = await page.evaluate(() =>
        [
          ...document.querySelectorAll(
            '.apps a, .page-head nav a, .lang-toggle, .footer-links a, .page-foot a'
          ),
        ]
          .filter((e) => e.getBoundingClientRect().width && e.getBoundingClientRect().height < 30)
          .map(
            (e) =>
              (e.id || e.className || e.tagName) +
              ' ' +
              Math.round(e.getBoundingClientRect().height)
          )
      );
      ok(
        'no tiny header or footer controls on ' + url + ' with touch',
        small.length === 0,
        small.join(', ')
      );
    }
    await ctx.close();
  }
  // inputs that hide their own outline show a focus ring on the box around them
  {
    const ctx = await browser.newContext({ serviceWorkers: 'block' });
    const page = await ctx.newPage();
    await page.goto(BASE + '/gemara.html?tractate=Berakhot&daf=2a');
    await page.waitForSelector('#searchInput', { state: 'attached', timeout: 15000 });
    await page.waitForTimeout(1500);
    await page.keyboard.press('/');
    await page.waitForTimeout(400);
    const ring = await page.evaluate(() => {
      const w = document.activeElement?.closest('.search-top');
      return w ? getComputedStyle(w).outlineStyle + ' ' + getComputedStyle(w).outlineWidth : 'none';
    });
    ok('the daf search box shows a focus ring', /solid [1-9]/.test(ring), ring);
    await ctx.close();
  }
  // small accessibility items: a skip link on home, an h1 on the sheet writer, a name on the daf notes box, no real headings in decorative previews
  {
    const ctx = await browser.newContext({ serviceWorkers: 'block' });
    const page = await ctx.newPage();
    await page.goto(BASE + '/index.html');
    ok('home has a skip link to its main content', (await page.locator('a.skip-link[href="#homePage"]').count()) === 1);
    ok('the decorative Hebrew previews on home are not headings', (await page.locator('.mini-preview h3').count()) === 0);
    await page.goto(BASE + '/write.html');
    ok('the sheet writer has a page heading', (await page.locator('h1').count()) === 1);
    await page.goto(BASE + '/gemara.html?tractate=Berakhot&daf=2a');
    await page.waitForSelector('#notes', { state: 'attached', timeout: 15000 });
    ok('the daf notes box has a name', await page.$eval('#notes', (e) => !!e.getAttribute('aria-labelledby') && !!document.getElementById(e.getAttribute('aria-labelledby'))?.textContent.trim()));
    await ctx.close();
  }
  // the home search box shows a ring when the keyboard reaches it
  {
    const ctx = await browser.newContext({ serviceWorkers: 'block' });
    const page = await ctx.newPage();
    await page.goto(BASE + '/index.html');
    await page.waitForSelector('#heroSearch input');
    await page.focus('#heroSearch input');
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    const ring = await page.evaluate(() => {
      const w = document.getElementById('heroSearch');
      return document.activeElement?.closest('#heroSearch') ? getComputedStyle(w).outlineStyle + ' ' + getComputedStyle(w).outlineWidth : 'not focused';
    });
    ok('the home search box shows a focus ring', /solid [1-9]/.test(ring), ring);
    await ctx.close();
  }
  // the privacy page sends people to the one contact form, which opens with the kind they picked
  {
    const ctx = await browser.newContext({ serviceWorkers: 'block' });
    const page = await ctx.newPage();
    await page.goto(BASE + '/privacy.html');
    ok('the privacy page has no second contact form', (await page.locator('#contactForm').count()) === 0);
    await page.click('a[href="contact.html?kind=parent-school"]');
    await page.waitForSelector('#contactForm');
    ok('the contact page opens on a parent or school request', (await page.inputValue('#contactKind')) === 'parent-school', await page.inputValue('#contactKind'));
    await page.fill('#contactMsg', 'Please tell me what is stored about my child.');
    await page.click('#contactSend');
    await page
      .waitForFunction(
        () => /Sent/.test(document.getElementById('contactStatus').textContent),
        null,
        { timeout: 8000 }
      )
      .catch(() => {});
    ok(
      'the contact form confirms it was sent',
      /Sent/.test(await page.textContent('#contactStatus')),
      await page.textContent('#contactStatus')
    );
    ok('and clears the message', (await page.inputValue('#contactMsg')) === '');
    await ctx.close();
  }
  // hebrew interface, the header of the info pages reads right to left and nothing overflows
  {
    const ctx = await browser.newContext({
      serviceWorkers: 'block',
      viewport: { width: 320, height: 800 },
      isMobile: true,
      hasTouch: true,
    });
    await ctx.addInitScript(() => {
      try {
        localStorage.setItem('iyun.ui.lang', 'he');
      } catch (e) {}
    });
    const page = await ctx.newPage();
    for (const url of ['index.html', 'about.html', 'limud-yomi.html', 'privacy.html']) {
      await page.goto(BASE + '/' + url);
      await page.waitForTimeout(500);
      const r = await page.evaluate(() => ({
        ow: document.documentElement.scrollWidth - innerWidth,
        dir: getComputedStyle(document.querySelector('.iy-head, .page-head, .site-header')).direction,
      }));
      ok(
        'Hebrew header is right to left with no overflow at 320 px on ' + url,
        r.ow <= 0 && r.dir === 'rtl',
        JSON.stringify(r)
      );
    }
    await ctx.close();
  }
  // the two readers read right to left in the hebrew interface (top bar, quick settings, control center) with no overflow, at phone and desktop width
  {
    for (const [vw, vh] of [
      [390, 800],
      [1280, 800],
    ]) {
      const ctx = await browser.newContext({
        viewport: { width: vw, height: vh },
        serviceWorkers: 'block',
      });
      await ctx.addInitScript(() => {
        try {
          localStorage.setItem('iyun.ui.lang', 'he');
        } catch (e) {}
      });
      const page = await ctx.newPage();
      for (const url of [
        'gemara.html?tractate=Berakhot&daf=2a',
        'book.html?name=Bereishit&category=Tanach&ref=1',
      ]) {
        await page.goto(BASE + '/' + url);
        await page.waitForTimeout(900);
        const r = await page.evaluate(() => ({
          ow: document.documentElement.scrollWidth - innerWidth,
          dir: getComputedStyle(document.querySelector('.topbar')).direction,
          textDir: getComputedStyle(document.querySelector('.he-text, [lang=he]') || document.body)
            .direction,
        }));
        ok(
          'Hebrew reader top bar is right to left with no overflow at ' +
            vw +
            ' px on ' +
            url.split('?')[0],
          r.ow <= 0 && r.dir === 'rtl',
          JSON.stringify(r)
        );
      }
      await ctx.close();
    }
  }
  // turning the phone sideways and back keeps the words being read on screen (the layout reflows, the page used to stay at the same offset)
  {
    for (const [name, url, sel] of [
      ['daf reader', '/gemara.html?tractate=Berakhot&daf=3a', '.col-main .w'],
      ['book reader', '/book.html?name=Bereishit&category=Tanach&ref=2', '.bk-he .word'],
    ]) {
      const ctx = await browser.newContext({
        viewport: { width: 390, height: 800 },
        isMobile: true,
        hasTouch: true,
        serviceWorkers: 'block',
      });
      const page = await ctx.newPage();
      await page.goto(BASE + url);
      await page.waitForTimeout(1800);
      await page.evaluate((sel) => {
        // the torah is set as pages of verses with rashi under each block, so scroll to some verses rather than to a place that may be inside rashi
        const ws = [...document.querySelectorAll(sel)];
        if (sel.includes('bk-he') && ws.length)
          ws[Math.floor(ws.length * 0.3)].scrollIntoView({ block: 'center' });
        else window.scrollTo(0, Math.round(document.documentElement.scrollHeight * 0.3));
      }, sel);
      await page.waitForTimeout(600);
      const probe = await page.evaluate((sel) => {
        const w = [...document.querySelectorAll(sel)].find((x) => {
          const r = x.getBoundingClientRect();
          return r.width && r.top > 70 && r.top < 780;
        });
        if (!w) return null;
        window.__probe = w.textContent;
        window.__probeSel = sel;
        return w.textContent;
      }, sel);
      const visible = () =>
        page.evaluate(() =>
          [...document.querySelectorAll(window.__probeSel)]
            .filter((x) => x.textContent === window.__probe)
            .some((x) => {
              const r = x.getBoundingClientRect();
              return r.height && r.top >= 0 && r.bottom <= innerHeight;
            })
        );
      await page.setViewportSize({ width: 800, height: 390 });
      await page.waitForTimeout(900);
      const sideways = await visible();
      await page.setViewportSize({ width: 390, height: 800 });
      await page.waitForTimeout(900);
      const upright = await visible();
      ok(
        name +
          ' keeps the words you were reading on screen when the phone is turned sideways and back',
        !!probe && sideways && upright,
        JSON.stringify({ probe, sideways, upright })
      );
      await ctx.close();
    }
  }
  // the rashi script page, 27 letters (22 and 5 final forms) in print and in rashi script, each in its own font, and a line to practice on
  {
    const ctx = await browser.newContext({
      viewport: { width: 390, height: 800 },
      serviceWorkers: 'block',
    });
    const page = await ctx.newPage();
    await page.goto(BASE + '/letters.html');
    await page.waitForTimeout(1200);
    const r = await page.evaluate(async () => {
      await document.fonts.ready;
      const rows = [...document.querySelectorAll('.letter-table tbody tr')];
      const print = document.querySelector('.heb-print'),
        rashi = document.querySelector('.letter-table .heb-rashi');
      return {
        rows: rows.length,
        sameLetters: rows.every(
          (t) =>
            t.querySelector('.heb-print').textContent === t.querySelector('.heb-rashi').textContent
        ),
        printFont: getComputedStyle(print).fontFamily,
        rashiFont: getComputedStyle(rashi).fontFamily,
        rashiLoaded: document.fonts.check('30px "Noto Rashi Hebrew"', 'א'),
        printLoaded: document.fonts.check('30px "Frank Ruhl Libre"', 'א'),
        sideways: document.documentElement.scrollWidth - innerWidth,
      };
    });
    ok(
      'the Rashi script page lists 27 letters, the same letter in print and in Rashi script, in two different open fonts that load',
      r.rows === 27 &&
        r.sameLetters &&
        /Frank Ruhl Libre/.test(r.printFont) &&
        /Noto Rashi Hebrew/.test(r.rashiFont) &&
        r.rashiLoaded &&
        r.printLoaded,
      JSON.stringify(r)
    );
    ok('and does not scroll sideways on a phone', r.sideways <= 0, String(r.sideways));
    const hiddenBefore = !(await page.isVisible('details p.heb-print'));
    await page.click('details summary');
    ok(
      'the practice line can be checked in print',
      hiddenBefore && (await page.isVisible('details p.heb-print'))
    );
    await ctx.close();
  }
  // my words on the notes page, the saved words are listed, can be removed one by one and downloaded as a csv, and stay on this device
  {
    const ctx = await browser.newContext({
      viewport: { width: 390, height: 800 },
      serviceWorkers: 'block',
      acceptDownloads: true,
    });
    await ctx.addInitScript(() => {
      try {
        if (!localStorage.getItem('iyun.words.v1'))
          localStorage.setItem(
            'iyun.words.v1',
            JSON.stringify([
              { id: 'a1', form: 'ויאמרו', head: 'אמר', def: 'to say', at: Date.UTC(2026, 11, 1) },
              { id: 'b2', form: '=1+1', head: 'בית', def: 'house', at: Date.UTC(2026, 11, 2) },
            ])
          );
      } catch (e) {}
    });
    const page = await ctx.newPage();
    await page.goto(BASE + '/notes.html');
    await page.waitForTimeout(800);
    const rows = await page.$$eval('#wordList .card', (c) =>
      c.map((x) => x.textContent.replace(/\s+/g, ' ').trim())
    );
    ok(
      'My words lists the saved words, newest first, with how they were seen and their meaning',
      rows.length === 2 &&
        /בית/.test(rows[0]) &&
        /house/.test(rows[0]) &&
        /ויאמרו/.test(rows[1]) &&
        /seen as/.test(rows[1]) &&
        (await page.textContent('#wordCount')).trim() === '2 words',
      JSON.stringify(rows)
    );
    ok(
      'and says they stay in this browser and are not synced',
      /not synced to your account/.test((await page.textContent('#words + p')).replace(/\s+/g, ' '))
    );
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#wordsCsv')]);
    const csv = fs.readFileSync(await dl.path(), 'utf8');
    ok(
      'the CSV download has the header and a formula-safe cell',
      dl.suggestedFilename() === 'my-words.csv' &&
        csv.startsWith('\ufeff"Word as seen","Headword","Dictionary meaning","My meaning","Note","Where I met it","Exact entry","Saved"') &&
        csv.includes('"\'=1+1"'),
      csv.slice(0, 120)
    );
    await page.click('#wordList .card:first-child button');
    ok(
      'removing a word takes it off the list and out of storage',
      (await page.$$eval('#wordList .card', (c) => c.length)) === 1 &&
        (await page.evaluate(() => JSON.parse(localStorage.getItem('iyun.words.v1')).length)) === 1
    );
    await page.click('#wordList .card button');
    ok(
      'an empty list says how to save a word and hides the download',
      !(await page.$eval('#wordEmpty', (e) => e.hidden)) &&
        (await page.$eval('#wordsCsv', (e) => e.hidden))
    );
    await ctx.close();
  }
  // sheet templates: a chavruta worksheet and a shiur outline add their prompts as text blocks, fill an empty title, and never overflow the sheet
  {
    const ctx = await browser.newContext({
      viewport: { width: 390, height: 800 },
      serviceWorkers: 'block',
    });
    const page = await ctx.newPage();
    await page.goto(BASE + '/notes.html');
    await page.waitForTimeout(800);
    await page.click('#addTemplate');
    ok(
      'adding without choosing a template says to choose one and adds nothing',
      (await page.$$eval('#blocks textarea', (t) => t.length)) === 0 &&
        /Choose a template first/.test(await page.textContent('#toast'))
    );
    await page.selectOption('#sheetTemplate', 'hevruta');
    await page.click('#addTemplate');
    const area = await page.$$eval('#blocks textarea', (t) => t.map((x) => x.value));
    ok(
      'the chavruta worksheet adds eight prompts as text blocks, from the first read to a question for next time',
      area.length === 8 &&
        /^Before you read:/.test(area[0]) &&
        /^The question:/.test(area[3]) &&
        /^For next time:/.test(area[7]),
      JSON.stringify(area.map((a) => a.slice(0, 20)))
    );
    ok(
      'and sets the title when it was empty',
      (await page.inputValue('#sheetTitle')) === 'Chavruta worksheet'
    );
    await page.fill('#sheetTitle', 'My own title');
    await page.selectOption('#sheetTemplate', 'shiur');
    await page.click('#addTemplate');
    ok(
      'a second template is added after the first and keeps an existing title',
      (await page.$$eval('#blocks textarea', (t) => t.length)) === 14 &&
        (await page.inputValue('#sheetTitle')) === 'My own title'
    );
    ok(
      'the prompts are saved in the draft so they survive a reload',
      (await page.evaluate(() => JSON.parse(localStorage.getItem('iyun.sheet.draft')).length)) ===
        14
    );
    await ctx.close();
  }
  // more commentaries on the amud being read: links into the book reader, only to commentaries that have comments on that amud
  {
    const ctx = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      serviceWorkers: 'block',
    });
    const page = await ctx.newPage();
    await page.goto(BASE + '/gemara.html?tractate=Berakhot&daf=3a');
    await page
      .waitForFunction(() => document.querySelectorAll('#moreCommList a').length > 0, null, {
        timeout: 15000,
      })
      .catch(() => {});
    const r = await page.evaluate(async () => {
      const ix = await (await fetch('texts/commentary-index.json')).json();
      const want = ix.Berakhot.filter((c) => (',' + c.a + ',').includes(',3a,')).map((c) => c.t);
      const got = [...document.querySelectorAll('#moreCommList a')].map((a) =>
        decodeURIComponent(new URL(a.href).searchParams.get('name'))
      );
      return {
        want,
        got,
        hrefs: [...document.querySelectorAll('#moreCommList a')].map((a) => a.getAttribute('href')),
        hidden: document.getElementById('moreComm').hidden,
      };
    });
    ok(
      'the daf reader lists exactly the commentaries that have comments on this amud, none of them Rashi or Tosafot',
      r.want.length > 0 &&
        JSON.stringify(r.want) === JSON.stringify(r.got) &&
        !r.got.some((t) => /^(Rashi|Tosafot) on /.test(t)) &&
        !r.hidden,
      JSON.stringify(r)
    );
    ok(
      'each link opens the book reader at this amud',
      r.hrefs.every((h) => /^book\.html\?name=.+&category=Talmud&ref=3a$/.test(h)),
      JSON.stringify(r.hrefs)
    );
    if (!(await page.isVisible('#controlCenter'))) await page.click('#controlToggle');
    const rows = await page.$$eval('#moreCommList li', (list) => list.map((li) => {
      const he = li.querySelector('[lang=he]'), link = li.querySelector('a').getBoundingClientRect();
      return { h: link.height, dot: !he || (li.childNodes[1].data === ' · ' && !he.textContent.includes('·')) };
    }));
    ok('each commentary has a dot between its two names and a link tall enough to tap',
      rows.length > 0 && rows.every((x) => x.dot && x.h >= 24), JSON.stringify(rows));
    // the list follows the amud: go to another amud and it changes to match
    await page.evaluate(() => window.IYUN_READER.openDaf('5b'));
    const moved = await page.evaluate(() => window.IYUN_READER.daf().dafEn);
    if (moved !== '3a') {
      await page.waitForTimeout(800);
      const r2 = await page.evaluate(async () => {
        const ix = await (await fetch('texts/commentary-index.json')).json(),
          amud = window.IYUN_READER.daf().dafEn;
        return {
          amud,
          want: ix.Berakhot.filter((c) => (',' + c.a + ',').includes(',' + amud + ',')).length,
          got: document.querySelectorAll('#moreCommList a').length,
        };
      });
      ok('and the list follows the amud when it changes', r2.want === r2.got, JSON.stringify(r2));
    }
    await page.evaluate(() => {
      if (document.body.classList.contains('control-hidden'))
        document.getElementById('controlToggle').click();
    });
    await page.click('#ccMore > summary');
    await page.click('#moreComm > summary');
    await page.click('#moreCommList a');
    await page.waitForSelector('.bk-he .word', { timeout: 15000 });
    ok(
      'a link opens that commentary in the book reader',
      /Berakhot/.test(await page.textContent('h1')) &&
        (await page.$$eval('.bk-he .word', (w) => w.length)) > 0
    );
    await ctx.close();
  }
  // the list is for the tractate being read, it used to take berakhot from the first page moment for every tractate
  {
    const ctx = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      serviceWorkers: 'block',
    });
    const page = await ctx.newPage();
    await page.goto(BASE + '/gemara.html?tractate=Arakhin&daf=2a');
    await page
      .waitForFunction(() => document.querySelectorAll('#moreCommList a').length > 0, null, {
        timeout: 15000,
      })
      .catch(() => {});
    const names = await page.evaluate(() =>
      [...document.querySelectorAll('#moreCommList a')].map((a) =>
        decodeURIComponent(new URL(a.href).searchParams.get('name'))
      )
    );
    ok(
      'on Arakhin the other commentaries are Arakhin\u2019s, none of them Berakhot\u2019s',
      names.length > 0 &&
        names.every((n) => /on Arakhin$/.test(n)) &&
        !names.some((n) => /Berakhot/.test(n)),
      JSON.stringify(names)
    );
    await ctx.close();
  }
  // the glossary page, four groups, every entry in a table with its hebrew, how it is said and its meaning
  {
    const ctx = await browser.newContext({
      viewport: { width: 390, height: 800 },
      serviceWorkers: 'block',
    });
    const page = await ctx.newPage();
    await page.goto(BASE + '/glossary.html');
    await page.waitForTimeout(1000);
    const r = await page.evaluate(() => ({
      groups: document.querySelectorAll('#glossary h2').length,
      rows: document.querySelectorAll('#glossary tbody tr').length,
      expected: window.IYUN_GLOSSARY.ENTRIES.length,
      rowHeaders: [...document.querySelectorAll('#glossary tbody th[scope=row]')].every(
        (t) => t.lang === 'he' && t.dir === 'rtl'
      ),
      sideways: document.documentElement.scrollWidth - innerWidth,
    }));
    ok(
      'the glossary page shows four groups and every entry, each Hebrew cell marked as Hebrew, and does not scroll sideways on a phone',
      r.groups === 4 && r.rows === r.expected && r.rows >= 30 && r.rowHeaders && r.sideways <= 0,
      JSON.stringify(r)
    );
    // the table sits in a box that clips what does not fit, so the page itself never scrolls: look at every cell instead (the meaning column was cut off on a phone)
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 800 });
      const cut = await page.evaluate(() => {
        let n = 0;
        for (const wrap of document.querySelectorAll('.table-wrap')) {
          const box = wrap.getBoundingClientRect();
          for (const c of wrap.querySelectorAll('th,td'))
            if (c.getBoundingClientRect().right > box.right + 1) n++;
        }
        return n;
      });
      ok('no cell of the glossary is cut off at ' + width + ' px', cut === 0, String(cut));
    }
    await ctx.close();
  }
  // the hebrew size slider of the book reader must change the hebrew, it once did nothing b/c the family styles size the hebrew in rem
  {
    const ctx = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      serviceWorkers: 'block',
    });
    const page = await ctx.newPage();
    await page.goto(BASE + '/book.html?name=Genesis&category=Tanakh&ref=1');
    await page.waitForSelector('.bk-he .word');
    const size = () => page.$eval('.bk-he .word', (e) => parseFloat(getComputedStyle(e).fontSize));
    const normal = await size();
    const set = (v) =>
      page.$eval(
        '#size',
        (e, v) => {
          e.value = v;
          e.dispatchEvent(new Event('input', { bubbles: true }));
        },
        v
      );
    await set(48);
    const big = await size();
    await set(22);
    const small = await size();
    ok(
      'the Hebrew size slider makes the Hebrew bigger and smaller, and the default looks as before',
      Math.abs(normal - 20) < 1 && big > normal * 1.5 && small < normal * 0.9,
      JSON.stringify({ normal, big, small })
    );
    await ctx.close();
  }
  // the jump box names the tractate being read, and a search box shows one close button, not two
  {
    const ctx = await browser.newContext({ serviceWorkers: 'block' });
    const page = await ctx.newPage();
    await page.goto(BASE + '/gemara.html?tractate=Berakhot&daf=2a');
    await page
      .waitForFunction(
        () => /Berakhot/.test(document.getElementById('dafJump').placeholder),
        null,
        { timeout: 15000 }
      )
      .catch(() => {});
    ok(
      'the jump box suggests a daf of this tractate',
      /^Berakhot 10a/.test(await page.getAttribute('#dafJump', 'placeholder')),
      await page.getAttribute('#dafJump', 'placeholder')
    );
    await page.goto(BASE + '/index.html');
    const hidden = await page.evaluate(() =>
      [...document.styleSheets].some((sh) => {
        try {
          return [...sh.cssRules].some(
            (r) => /search-cancel-button/.test(r.selectorText || '') && r.style.display === 'none'
          );
        } catch (e) {
          return false;
        }
      })
    );
    ok('the browser clear button inside search boxes is hidden by a rule', hidden);
    await ctx.close();
  }
  // the control center (theme, text size, offline save) must be reachable from the header on a phone
  for (const w of [320, 390]) {
    const ctx = await browser.newContext({
      serviceWorkers: 'block',
      viewport: { width: w, height: 800 },
      isMobile: true,
      hasTouch: true,
    });
    const page = await ctx.newPage();
    await page.goto(BASE + '/gemara.html?tractate=Berakhot&daf=46a');
    await page.waitForSelector('#controlToggle', { timeout: 15000 });
    await page.waitForTimeout(800);
    const r = await page.evaluate(() => {
      const t = document.getElementById('controlToggle').getBoundingClientRect();
      return {
        right: Math.round(t.right),
        width: Math.round(t.width),
        over: document.documentElement.scrollWidth - innerWidth,
      };
    });
    ok(
      'the gear is visible inside the header at ' + w + ' px',
      r.width > 0 && r.right <= w && r.over <= 0,
      JSON.stringify(r)
    );
    await page.click('#controlToggle');
    await page.waitForTimeout(400);
    ok(
      'it opens the Control Center with the theme and offline controls at ' + w + ' px',
      await page.evaluate(
        () =>
          !!document.getElementById('theme').offsetWidth &&
          !!document.getElementById('packSlot').offsetWidth
      )
    );
    await ctx.close();
  }
  // sign-up asks for the age statement on both forms, and not when signing in
  {
    const ctx = await browser.newContext({ serviceWorkers: 'block' });
    const page = await ctx.newPage();
    await page.goto(BASE + '/index.html');
    await page.click('#signIn');
    await page.click('#accountSwitch');
    ok(
      'the home sign-up form shows a required age statement',
      await page.evaluate(
        () =>
          !document.getElementById('accountAgeRow').hidden &&
          document.getElementById('accountAge').required
      )
    );
    await page.goto(BASE + '/chavruta.html');
    await page.waitForSelector('#chavSignUp', { timeout: 15000 });
    ok('the chavruta page has no sign-in form of its own', (await page.locator('input[type=password]').count()) === 0);
    await page.click('#chavSignUp');
    await page.waitForSelector('#accountAgeRow:visible');
    ok('its sign-up link opens the form on the home page', /\/(index\.html)?$/.test(new URL(page.url()).pathname));
    await ctx.close();
  }
  // study cards, the reader card tab saves into chazarah and brings the old reader cards in
  {
    const ctx = await browser.newContext({ serviceWorkers: 'block' });
    await ctx.addInitScript(() => {
      try {
        if (!localStorage.getItem('iyun.daf.quiz.v1'))
          localStorage.setItem(
            'iyun.daf.quiz.v1',
            JSON.stringify({
              'berakhot-2a': [{ segment: 0, question: 'Q one', answer: 'A one' }],
              'shabbat-10a': [
                { segment: 0, question: 'Q two', answer: 'A two' },
                { segment: 1, question: 'Q three', answer: 'A three', due: '2999-01-01' },
              ],
            })
          );
      } catch (e) {}
    });
    const page = await ctx.newPage();
    await page.goto(BASE + '/gemara.html?tractate=Berakhot&daf=2a&tool=touchquiz');
    await page.waitForSelector('text=Review in Chazarah', { timeout: 15000 });
    ok(
      'the old reader cards were brought into Chazarah and are counted there',
      /3 in all/.test(await page.textContent('body')),
      (await page.textContent('body')).match(/Review in Chazarah[^)]*\)/)?.[0]
    );
    await page.fill('input[placeholder="Question"]', 'Q new');
    await page.fill('textarea[placeholder="Answer"]', 'A new');
    await page.click('text="Save card"');
    await page.waitForSelector('text=Saved.');
    const after = await page.evaluate(() => ({
      chz: Object.values(JSON.parse(localStorage.getItem('iyun.chazarah.v1')).cards).map((c) => c.front),
      quiz: JSON.parse(localStorage.getItem('iyun.daf.quiz.v1')),
    }));
    ok('a new card goes to Chazarah', after.chz.includes('Q new') && after.chz.length === 4, JSON.stringify(after.chz));
    ok(
      'the old store is no longer written to',
      Object.values(after.quiz).reduce((n, l) => n + l.length, 0) === 3 && !JSON.stringify(after.quiz).includes('Q new')
    );
    await page.click('text=Review in Chazarah');
    await page.waitForSelector('#chz-start');
    ok('the link opens Chazarah with the card in it', /4 /.test(await page.textContent('#chz-summary')) || /new/.test(await page.textContent('#chz-summary')));
    await ctx.close();
  }
  // the book page while its text is still on the way: on a phone the Control Center once covered it until the scripts ran, and the credit and the buttons jumped when the text came (IY-T120)
  for (const width of [390, 1280]) {
    const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width, height: 844 } });
    const page = await ctx.newPage();
    const held = [];
    let hold = true;
    await page.route(/\/(book\.js|texts\/b\/)/, (r) => (hold ? held.push(r) : r.continue()));
    await page.addInitScript(() => {
      window.__shift = 0;
      if (PerformanceObserver.supportedEntryTypes.includes('layout-shift'))
        new PerformanceObserver((l) => l.getEntries().forEach((e) => (window.__shift += e.hadRecentInput ? 0 : e.value))).observe({ type: 'layout-shift', buffered: true });
    });
    await page.goto(BASE + '/book.html?name=Bereishit&category=Tanach', { waitUntil: 'commit' });
    await page.waitForSelector('#bookTitle');
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.reader-tools')).display === 'flex');
    await page.waitForTimeout(400);
    const spots = () => page.evaluate(() => ['appsToggle', 'findToggle', 'moreTools', 'citeBtn', 'shareBtn', 'sheetBtn'].map((id) => { const r = document.getElementById(id).getBoundingClientRect(); return Math.round(r.x) + ',' + Math.round(r.y); }).join(' '));
    ok(width + 'px: the Control Center does not cover the page while it loads', await page.locator('#controls').isHidden());
    ok(width + 'px: the credit waits for the text', !(await page.locator('.attribution').isVisible()));
    ok(width + 'px: a button that is not ready is not offered', !(await page.locator('#commentToggle').isVisible()));
    const before = await spots();
    hold = false;
    for (const r of held) await r.continue();
    await page.waitForSelector('.bk-row');
    await page.waitForSelector('#commentToggle:visible');
    await page.waitForTimeout(500);
    const after = await spots();
    ok(width + 'px: the buttons stay where they were when the text comes', before === after, before + ' / ' + after);
    ok(width + 'px: the credit is there with the text', await page.locator('.attribution').isVisible());
    // on a wide page Onkelos and Rashi open the verses up as each arrives, so only the phone is held to the figure
    const shift = await page.evaluate(() => window.__shift);
    if (width === 390) ok(width + 'px: the page hardly moves while loading', shift < 0.1, shift.toFixed(3));
    await ctx.close();
  }
} catch (e) {
  ok('the browser checks ran to the end', false, String(e.message || e).split('\n')[0]);
} finally {
  await browser.close();
  srv.kill();
  fs.rmSync(data, { recursive: true, force: true });
}
console.log(failed ? `\n${failed} of ${total} checks failed` : `\nAll ${total} checks passed`);
process.exit(failed ? 1 : 0);
