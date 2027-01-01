// layout problems that only show at some screen sizes, found by looking at the pages the way a person does: nothing in a top bar sits on top of anything else or runs off the screen, the home page is centred, the reading-mode tabs stop at the control center, the control center can be closed, and the book reader's chapter list and floating button look like controls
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
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'ux-'));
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
const browser = await chromium.launch();
const DAF = '/gemara.html?tractate=Arakhin&daf=22a';
async function open(url, width, height = 760, seed = false) {
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width, height } });
  if (seed)
    await ctx.addInitScript(() => {
      try {
        localStorage.setItem(
          'iyun.progress.last',
          JSON.stringify({ title: 'Nazir', daf: '4a', at: Date.now() })
        );
        localStorage.setItem(
          'iyun.recent.v1',
          JSON.stringify([
            { title: 'Nazir', daf: '3b' },
            { title: 'Berakhot', daf: '11a' },
            { title: 'Shabbat', daf: '11a' },
            { title: 'Shabbat', daf: '10a' },
            { title: 'Arakhin', daf: '22b' },
          ])
        );
      } catch {}
    });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(BASE + url);
  if (url.startsWith('/gemara.html'))
    await page.waitForFunction(
      () => window.IYUN_DAFS && !/Loading the daf/.test(document.body.innerText),
      null,
      { timeout: 30000 }
    );
  else await page.waitForTimeout(1200);
  await page.waitForTimeout(500);
  return { page, ctx, errors };
}
try {
  console.log('Top bars: nothing overlaps and nothing runs off the screen');
  const pages = [
    ['home', '/'],
    ['daf reader', DAF],
    ['book reader', '/book.html?name=Genesis&category=Tanakh&ref=41'],
    ['Daily Learning', '/limud-yomi.html'],
    ['notes', '/notes.html'],
    ['about', '/about.html'],
    ['verb practice', '/verbs.html'],
    ['study sets', '/sets.html'],
  ];
  for (const [name, url] of pages) {
    const bad = [];
    for (const w of [360, 390, 600, 768, 900, 1000, 1100, 1280]) {
      const { page, ctx } = await open(url, w);
      const r = await page.evaluate(() => {
        const head = document.querySelector('header, .topbar, .page-head');
        if (!head) return { over: [], off: [] };
        const els = [
          ...head.querySelectorAll('a, button, select, input, .brand, .wordmark'),
        ].filter((e) => {
          const r = e.getBoundingClientRect();
          return r.width > 2 && r.height > 2 && e.offsetParent !== null;
        });
        const lab = (e) =>
          (e.id || e.className || e.tagName).toString().slice(0, 20) +
          ':' +
          (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 12);
        const over = [];
        for (let i = 0; i < els.length; i++)
          for (let j = i + 1; j < els.length; j++) {
            if (els[i].contains(els[j]) || els[j].contains(els[i])) continue;
            const A = els[i].getBoundingClientRect(),
              C = els[j].getBoundingClientRect();
            if (
              Math.min(A.right, C.right) - Math.max(A.left, C.left) > 3 &&
              Math.min(A.bottom, C.bottom) - Math.max(A.top, C.top) > 3
            )
              over.push(lab(els[i]) + ' x ' + lab(els[j]));
          }
        return {
          over,
          off: els.filter((e) => e.getBoundingClientRect().right > innerWidth + 1).map(lab),
        };
      });
      if (r.over.length || r.off.length) bad.push(w + ' px: ' + r.over.concat(r.off).join('; '));
      await ctx.close();
    }
    ok('the top bar of the ' + name + ' is clean at 8 widths', bad.length === 0, bad.join(' | '));
  }

  console.log('Home page');
  for (const [w, h] of [
    [1000, 710],
    [1280, 800],
    [390, 844],
  ]) {
    const { page, ctx } = await open('/', w, h, true);
    const r = await page.evaluate(() => {
      const c = document.querySelector('.resume-card').getBoundingClientRect();
      const row = document.querySelector('.recent-row').getBoundingClientRect();
      const search = document.querySelector('#heroSearch').getBoundingClientRect();
      const stack = document.querySelector('#bookStack').getBoundingClientRect();
      return {
        cardAlign: Math.abs(c.left-search.left),
        rowAlign: Math.abs(row.left-search.left),
        gap:c.top-search.bottom,
        fits: [c,row,stack].every(e=>e.left>=-1 && e.right<=innerWidth+1),
        stackClear:c.right<=stack.left+1 || c.bottom<=stack.top+1,
      };
    });
    ok('resume and recent align with search at '+w+' px', r.cardAlign<=2 && r.rowAlign<=2,JSON.stringify(r));
    ok('resume clears search and book stack at '+w+' px', r.gap>=8 && r.fits && r.stackClear,JSON.stringify(r));
    const initial=await page.locator('.stack-card[data-depth="0"]').innerText();
    await page.locator('.stack-card[data-depth="0"] .stack-hit').click();
    ok('book stack cycles at '+w+' px', initial !== await page.locator('.stack-card[data-depth="0"]').innerText());
    await page.evaluate(() => window.IYUN_SHELL.openSettings());
    await page.selectOption('#setTheme','night');
    ok('theme preference applies', await page.locator('body').getAttribute('data-theme')==='night');
    await page.keyboard.press('Escape');
    await ctx.close();
  }

  console.log('Sign in dialog: focus, show password, terms');
  {
    const { page, ctx } = await open('/', 1100, 800);
    await page.focus('#signIn');
    await page.keyboard.press('Enter');
    await page.waitForSelector('#accountDialog:not([hidden])');
    ok('opening the dialog puts the focus in Email', await page.evaluate(() => document.activeElement.id === 'accountEmail'));
    await page.fill('#accountPassword', 'a-long-enough-password');
    await page.check('#accountShowPw');
    ok('Show password reveals it', (await page.getAttribute('#accountPassword', 'type')) === 'text');
    await page.uncheck('#accountShowPw');
    ok('and hides it again', (await page.getAttribute('#accountPassword', 'type')) === 'password');
    ok(
      'the dialog links the terms and the privacy notice',
      await page.evaluate(() => {
        const a = [...document.querySelectorAll('#accountDialog a')].map((x) => x.getAttribute('href'));
        return a.includes('terms.html') && a.includes('privacy.html');
      })
    );
    await page.click('#accountSwitch');
    await page.keyboard.press('Escape');
    ok('closing the dialog returns the focus to the button that opened it', await page.evaluate(() => document.activeElement.id === 'signIn'));
    await ctx.close();
  }

  console.log('Recent row');
  {
    const { page, ctx } = await open('/', 1280, 800, true);
    ok('recent shows only the latest three', (await page.locator('.recent-row a').count()) === 3);
    ok('with a Clear button beside them', (await page.locator('.recent-row button.recent-clear').count()) === 1);
    ok('and the header has no customize button', (await page.locator('#iySettings').count()) === 0 && (await page.locator('#customizeLink').count()) === 0);
    await page.click('.recent-clear');
    ok('Clear removes the whole row: no Recent label, no links, no Clear button', (await page.locator('.recent-row').count()) === 0 && (await page.locator('.recent-clear').count()) === 0);
    await page.reload();
    await page.waitForTimeout(800);
    ok('it stays cleared after a reload', (await page.locator('.recent-row').count()) === 0);
    await ctx.close();
  }
  {
    const { page, ctx } = await open('/', 1280, 800);
    ok('with nothing recent there is no Recent label and no Clear button', (await page.locator('.recent-row').count()) === 0 && (await page.locator('.recent-clear').count()) === 0);
    await ctx.close();
  }

  {
    const { page, ctx } = await open('/', 390, 844);
    ok('Sign in is in the header of the home page on a phone', await page.isVisible('#signIn'));
    await page.click('#signIn');
    await page.waitForSelector('#accountDialog:not([hidden])');
    ok(
      'the sign in dialog offers the way to sign up',
      /Sign up/.test(await page.textContent('#accountSwitch'))
    );
    await page.click('#accountSwitch');
    ok(
      'which switches the form to Sign up',
      (await page.textContent('#accountTitle')) === 'Sign up'
    );
    await page.click('#accountSwitch');
    ok('and back to Sign in', (await page.textContent('#accountTitle')) === 'Sign in');
    await ctx.close();
  }

  {
    const {page,ctx}=await open('/about.html',390,844);
    await page.evaluate(() => window.IYUN_SHELL.openSettings());
    await page.selectOption('#setTheme','sepia');
    ok('shared appearance changes supporting page', await page.locator('html').getAttribute('data-appearance')==='sepia');
    await page.goto(BASE+'/notes.html');
    ok('shared appearance persists between pages', await page.locator('html').getAttribute('data-appearance')==='sepia');
    await ctx.close();
  }

  {
    const {page,ctx}=await open('/',1280,800);
    await page.evaluate(() => window.IYUN_SHELL.openSettings());
    await page.check('#setAccentOn');
    ok('custom accent is enabled',await page.locator('html').getAttribute('data-ui-custom-accent')!==null);
    await page.click('button[aria-label="Move Sefarim up"]');
    ok('the arrows reorder the homepage sections',await page.locator('#sections>section').first().getAttribute('data-section')==='library');
    await page.keyboard.press('Escape');
    await page.click('#heroSearch button');
    await page.selectOption('#homeSearchScope','books');
    await page.fill('#searchInput','Genesis');
    ok('books scope omits the Talmud results group',await page.locator('#searchResults [aria-label=Talmud]').count()===0);
    await ctx.close();
  }

  {
    const {page,ctx}=await open('/book.html?name=Bereishit&category=Tanach&ref=1',1280,800);
    await page.click('#appsToggle');
    await page.locator('[data-workspace-tool=flowcharts]').click();
    await page.locator('.personal-flow input').first().fill('Creation');
    await page.locator('.personal-flow button:text-is("Add this passage")').click();
    ok('personal flowchart can add a step',await page.locator('.pflow-node').count()===1);
    await page.reload();
    await page.click('#appsToggle');
    await page.locator('[data-workspace-tool=flowcharts]').click();
    ok('personal flowchart persists',(await page.locator('.pflow-node text').first().textContent()).trim()==='Creation');
    await ctx.close();
  }

  {
    const {page,ctx}=await open('/',1280,800);
    await page.evaluate(() => window.IYUN_SHELL.openSettings());
    await page.check('#setSurfaceOn');
    ok('custom palette applied',await page.locator('body').evaluate(b=>!!b.style.getPropertyValue('--bg')));
    await page.uncheck('#setStackMotion');
    ok('stack animation preference saved',await page.evaluate(()=>JSON.parse(localStorage.getItem('iyun.workspace.appearance.v1')).stackMotion===false));
    await ctx.close();
  }
  {
    const {page,ctx}=await open('/notes.html',1280,800);
    await page.click('#addText');
    await page.click('#addText');
    await page.locator('#blocks textarea').nth(0).fill('First');
    await page.locator('#blocks textarea').nth(1).fill('Second');
    await page.locator('#blocks .sheet-drag').nth(1).dragTo(page.locator('#blocks .card').nth(0));
    ok('sheet block drag reorders real draft',await page.locator('#blocks textarea').nth(0).inputValue()==='Second');
    await page.locator('.sheet-preview summary').click();
    await page.click('#refreshSheetPreview');
    ok('source sheet preview reflects draft',await page.locator('#sheetDraftPreview').innerText().then(t=>t.indexOf('Second')<t.indexOf('First')));
    await ctx.close();
  }

  console.log('Sign-up form, search card, Cite and Share');
  {
    const { page, ctx } = await open('/', 1280, 800);
    await page.click('#signIn');
    await page.click('#accountSwitch');
    await page.waitForSelector('#accountDialog:not([hidden])');
    ok(
      'the form turns the browser bubbles off',
      await page.$eval('#accountForm', (f) => f.noValidate)
    );
    await page.fill('#accountEmail', 'not-an-email');
    await page.click('#accountSubmit');
    const bad = await page.evaluate(() =>
      ['accountNameErr', 'accountEmailErr', 'accountPasswordErr', 'accountAgeErr'].map((id) => {
        const e = document.getElementById(id);
        return !e.hidden && e.textContent.length > 3;
      })
    );
    ok('every problem is written under its own field', bad.every(Boolean), JSON.stringify(bad));
    ok(
      'the first problem gets the focus and is marked invalid',
      await page.evaluate(
        () =>
          document.activeElement.id === 'accountName' &&
          document.activeElement.getAttribute('aria-invalid') === 'true'
      )
    );
    await page.fill('#accountName', 'Test Person');
    await page.fill('#accountEmail', 'test.person@example.test');
    await page.fill('#accountPassword', 'a-long-enough-password');
    await page.check('#accountAge');
    await page.evaluate(() => {
      window.IYUN_CLOUD = Object.assign(window.IYUN_CLOUD || {}, { available: false });
    });
    await page.click('#accountSubmit');
    ok(
      'once the form is filled in the messages are gone',
      await page.evaluate(() =>
        ['accountNameErr', 'accountEmailErr', 'accountPasswordErr', 'accountAgeErr'].every(
          (id) => document.getElementById(id).hidden
        )
      )
    );
    ok(
      'the switch to Sign in is readable on the dialog card',
      await page.evaluate(() => {
        const rgb = (c) => c.match(/\d+/g).slice(0, 3).map(Number);
        const lin = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
        const lum = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
        const fg = lum(rgb(getComputedStyle(document.getElementById('accountSwitch')).color));
        const bg = lum(rgb(getComputedStyle(document.querySelector('.account-card')).backgroundColor));
        const [hi, lo] = fg > bg ? [fg, bg] : [bg, fg];
        return (hi + 0.05) / (lo + 0.05) >= 4.5;
      })
    );
    await page.click('#accountClose');
    await page.click('#searchToggle');
    const card = await page.evaluate(() => {
      const wrap = document.getElementById('siteSearch'),
        c = wrap.querySelector('.search-card'),
        cs = getComputedStyle(wrap),
        r = c.getBoundingClientRect();
      return {
        bg: cs.backgroundColor,
        radius: parseFloat(getComputedStyle(c).borderTopLeftRadius),
        w: r.width,
        vw: innerWidth,
      };
    });
    ok(
      'search is a card over a dimmed page, not a blank white page',
      /rgba/.test(card.bg) && card.radius >= 8 && card.w < card.vw - 100,
      JSON.stringify(card)
    );
    await ctx.close();
  }
  {
    const { page, ctx } = await open('/book.html?name=Genesis&category=Tanakh&ref=1', 1280, 800);
    await page.waitForSelector('#citeBtn');
    await page.click('#citeBtn');
    ok(
      'Cite says "Copied" on the button itself for a moment',
      /Copied/.test(await page.textContent('#citeBtn'))
    );
    await page.waitForTimeout(2300);
    ok('and goes back to Cite', /^\s*.?\s*Cite\s*$/.test(await page.textContent('#citeBtn')));
    // with no share sheet (most desktops) Share copies the words, the link and the edition credit, not only the link
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
      navigator.clipboard.writeText = (t) => { window.__copied = t; return Promise.resolve(); };
    });
    await page.click('#shareBtn');
    const copied = await page.evaluate(() => window.__copied || '');
    ok(
      'Share without a share sheet copies the words, the link and the credit',
      /Genesis 1/.test(copied) && /https?:\/\/\S+seg=/.test(copied) && /(Hebrew|English): /.test(copied),
      copied.slice(0, 200)
    );
    await ctx.close();
  }

  console.log('Small text, Apps drawer, header icons, Daf Yomi on a phone');
  {
    const { page, ctx } = await open(DAF, 1280, 800);
    if (await page.evaluate(() => document.body.classList.contains('control-hidden')))
      await page.click('#controlToggle');
    await page.waitForTimeout(500);
    const tiny = await page.evaluate(() => {
      const out = [];
      document.querySelectorAll('#controlCenter *').forEach((e) => {
        if (e.children.length || !e.textContent.trim() || !e.offsetParent) return;
        const fs = parseFloat(getComputedStyle(e).fontSize);
        if (fs < 12) out.push(fs + ' ' + e.tagName + ' ' + e.textContent.trim().slice(0, 30));
      });
      return out;
    });
    ok(
      'no text in the Control Center is smaller than 12 px',
      tiny.length === 0,
      tiny.slice(0, 3).join(' | ')
    );
    const hintSize = await page.$eval('#controlCenter .hint', (e) =>
      parseFloat(getComputedStyle(e).fontSize)
    );
    ok('the helper lines are 13 px', hintSize >= 13, String(hintSize));
    await page.click('#appsToggle');
    await page.waitForTimeout(400);
    const descs = await page.$$eval('#appsList .app-copy small', (a) =>
      a.map((x) => x.textContent)
    );
    ok(
      'every app in the drawer says in a plain sentence what it does',
      descs.length >= 8 && descs.every((d) => d.split(' ').length >= 3),
      descs.join(' | ')
    );
    const icons = await page.evaluate(() => {
      const d = (id) => document.querySelector('#' + id + ' path').getAttribute('d');
      return d('compareBtn') !== d('readModeBtn');
    });
    ok('Compare and Reading mode no longer share the same kind of picture', icons);
    const cmp = await page.$eval('#compareBtn path', (e) => e.getAttribute('d'));
    ok('Compare is the swap arrows, not two page panels', /M4\.5 8h14M14\.5 4l4 4-4 4/.test(cmp), cmp);
    await ctx.close();
  }

  console.log('Share on the daf reader');
  {
    const shareStub = async (browser, stub) => {
      const c = await browser.newContext({
        viewport: { width: 1280, height: 800 },
        serviceWorkers: 'block',
      });
      await c.addInitScript(stub);
      const p = await c.newPage();
      await p.goto(BASE + DAF);
      await p.waitForFunction(() => window.IYUN_DAF_NOW && window.IYUN_DAF_NOW(), null, {
        timeout: 30000,
      });
      return { c, p };
    };
    let r = await shareStub(
      browser,
      'window.__shared=null;navigator.share=function(d){window.__shared=d;return Promise.resolve()};'
    );
    await r.p.click('#tbMore');
    await r.p.click('#shareDaf');
    await r.p.waitForTimeout(300);
    const got = await r.p.evaluate(() => window.__shared);
    ok(
      'where the browser has a share sheet the share button opens it with the daf link',
      !!got &&
        /tractate=Arakhin/.test(got.url) &&
        /daf=22a/.test(got.url) &&
        /Arakhin 22a/.test(got.title),
      JSON.stringify(got)
    );
    ok('and the button says it was shared', /Shared/.test(await r.p.textContent('#qsShare')));
    await r.c.close();
    r = await shareStub(
      browser,
      "navigator.share=function(){var e=new Error('closed');e.name='AbortError';return Promise.reject(e)};window.__copied=null;Object.defineProperty(navigator,'clipboard',{value:{writeText:function(t){window.__copied=t;return Promise.resolve()}}});"
    );
    await r.p.click('#tbMore');
    await r.p.click('#shareDaf');
    await r.p.waitForTimeout(300);
    ok(
      'closing the share sheet copies nothing and shows no message',
      (await r.p.evaluate(() => window.__copied)) === null &&
        !(await r.p.evaluate(() => document.getElementById('toast').classList.contains('show')))
    );
    await r.c.close();
    r = await shareStub(
      browser,
      "navigator.share=function(){return Promise.reject(new Error('not allowed'))};window.__copied=null;Object.defineProperty(navigator,'clipboard',{value:{writeText:function(t){window.__copied=t;return Promise.resolve()}}});"
    );
    await r.p.click('#tbMore');
    await r.p.click('#shareDaf');
    await r.p.waitForTimeout(300);
    ok(
      'a share sheet that fails falls back to copying the link',
      /tractate=Arakhin/.test((await r.p.evaluate(() => window.__copied)) || '')
    );
    await r.c.close();
    r = await shareStub(
      browser,
      "Object.defineProperty(navigator,'share',{value:undefined});window.__copied=null;Object.defineProperty(navigator,'clipboard',{value:{writeText:function(t){window.__copied=t;return Promise.resolve()}}});"
    );
    await r.p.click('#tbMore');
    await r.p.click('#shareDaf');
    await r.p.waitForTimeout(300);
    ok(
      'with no share sheet the link is copied and the button says so',
      /daf=22a/.test((await r.p.evaluate(() => window.__copied)) || '') &&
        /Link copied/.test(await r.p.textContent('#qsShare'))
    );
    await r.c.close();
  }

  console.log('Page stability while loading');
  {
    const ctx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      serviceWorkers: 'block',
    });
    const page = await ctx.newPage();
    await page.addInitScript(() => {
      window.__cls = 0;
      new PerformanceObserver((l) => {
        for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value;
      }).observe({ type: 'layout-shift', buffered: true });
    });
    await page.goto(BASE + '/limud-yomi.html');
    await page.waitForSelector('.ly-row');
    await page.waitForTimeout(1200);
    const cls = await page.evaluate(() => window.__cls);
    ok('the Daily Learning page does not jump while its calendar loads', cls < 0.1, cls.toFixed(3));
    await ctx.close();
    const g = await open(DAF, 390, 844);
    const pre = await g.page.$$eval('link[rel=preload][as=font]', (a) => a.length);
    ok('the daf reader asks for its Hebrew fonts up front', pre >= 4, String(pre));
    await g.ctx.close();
  }

  console.log('Section breaks and phrase buttons');
  {
    const b = await open('/book.html?name=Genesis&category=Tanakh&ref=1', 1280, 800);
    await b.page.waitForSelector('.word');
    const r = await b.page.evaluate(() => ({
      braces: /[{}]/.test(document.querySelector('.reading-area').innerText),
      marks: document.querySelectorAll('.section-mark').length,
    }));
    ok(
      'Genesis 1 shows its section breaks as small marks, not as {פ}',
      !r.braces && r.marks > 0,
      JSON.stringify(r)
    );
    await b.ctx.close();
    const g = await open(DAF, 1280, 800);
    await g.page.click('#appsToggle');
    await g.page.click('#appsList .app-item');
    const labels = await g.page.$$eval('#toolContent button', (a) =>
      a.slice(0, 2).map((x) => x.textContent.trim())
    );
    ok(
      'the phrase buttons in a tool panel read Previous on the left and Next on the right',
      labels[0] === '‹ Previous phrase' && labels[1] === 'Next phrase ›',
      JSON.stringify(labels)
    );
    await g.ctx.close();
  }

  console.log('Landmarks and heading order');
  {
    const g = await open(DAF, 390, 844);
    ok(
      'the floating amud buttons are a labelled navigation region',
      await g.page.$eval('#mobileAmud', (e) => e.getAttribute('role') === 'navigation')
    );
    ok(
      'and the translation strip is a labelled region',
      await g.page.$eval(
        '#xlation',
        (e) => e.getAttribute('role') === 'region' && !!e.getAttribute('aria-label')
      )
    );
    await g.ctx.close();
    const c = await open('/chavruta.html', 1280, 800);
    const levels = await c.page.$$eval('h1, h2, h3, h4', (a) =>
      a
        .filter((h) => h.offsetParent !== null || h.closest('[hidden]') === null)
        .map((h) => Number(h.tagName[1]))
    );
    const skipped = levels.some((l, i) => i > 0 && l - levels[i - 1] > 1);
    ok('the Chavruta page never skips a heading level', !skipped, levels.join(','));
    await c.ctx.close();
  }

  console.log('The daf as a printed page: commentary across the top, sides by amud');
  {
    const side = async (daf) => {
      const { page, ctx } = await open('/gemara.html?tractate=Berakhot&daf=' + daf, 1440, 1000);
      await page.waitForSelector('#colMain .w');
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(800);
      const r = await page.evaluate(() => {
        const x = (id) => document.getElementById(id).getBoundingClientRect();
        const top = document.getElementById('dafTop');
        return {
          topShown: !top.hidden && top.offsetHeight > 0,
          topRashiWords: document.querySelectorAll('#topRashi .cw').length,
          topTosafotWords: document.querySelectorAll('#topTosafot .cw').length,
          topBottom: x('dafTop').bottom,
          gemaraTop: x('colMain').top,
          rashiLeftOfTosafot: x('colRashi').left < x('colTosafot').left,
          topRashiLeftOfTosafot: x('topRashi').left < x('topTosafot').left,
        };
      });
      return { page, ctx, r };
    };
    const a = await side('3a'),
      b = await side('3b');
    ok(
      'the first lines of Rashi and Tosafot run across the top, above the Gemara',
      a.r.topShown &&
        a.r.topRashiWords > 10 &&
        a.r.topTosafotWords > 10 &&
        a.r.gemaraTop >= a.r.topBottom - 1,
      JSON.stringify(a.r)
    );
    ok(
      'amud a has Rashi on the right (toward the binding) and Tosafot on the left',
      !a.r.rashiLeftOfTosafot && !a.r.topRashiLeftOfTosafot,
      JSON.stringify(a.r)
    );
    ok(
      'amud b has Rashi on the left (toward the binding) and Tosafot on the right',
      b.r.rashiLeftOfTosafot && b.r.topRashiLeftOfTosafot,
      JSON.stringify(b.r)
    );
    await a.page.click('#topRashi .cw');
    ok(
      'a word in the top lines opens its commentary like one in the columns',
      (await a.page.$$eval('#topRashi .cw.xl-active', (w) => w.length)) > 0
    );
    await a.ctx.close();
    await b.ctx.close();
    const ph = await open('/gemara.html?tractate=Berakhot&daf=3a', 390, 844);
    await ph.page.waitForSelector('#colMain .w');
    ok(
      'on a phone there is no band across the top',
      await ph.page.$eval('#dafTop', (e) => e.hidden || e.offsetHeight === 0)
    );
    await ph.ctx.close();
  }

  console.log('Selecting text on the daf');
  {
    const c = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      serviceWorkers: 'block',
      permissions: browser.browserType().name() === 'chromium' ? ['clipboard-read', 'clipboard-write'] : [], // other engines reject clipboard-read as a permission name
    });
    await c.addInitScript(
      'window.__shared=null;navigator.share=function(d){window.__shared=d;return Promise.resolve()};'
    );
    // webkit has no permission that lets a page read the clipboard back, so outside chromium the test records what the page writes and reads that, the text the page puts on the clipboard is the same
    const realClipboard = browser.browserType().name() === 'chromium';
    if (!realClipboard)
      await c.addInitScript(
        'window.__clip=null;(function(){var w=navigator.clipboard&&navigator.clipboard.writeText;if(!w)return;var orig=w.bind(navigator.clipboard);navigator.clipboard.writeText=function(t){window.__clip=t;return orig(t).catch(function(){})}})();'
      );
    const readClip = (pg) => pg.evaluate((real) => (real ? navigator.clipboard.readText() : window.__clip), realClipboard);
    const page = await c.newPage();
    await page.goto(BASE + '/gemara.html?tractate=Berakhot&daf=2a');
    await page.waitForFunction(
      () => window.IYUN_DAFS && document.querySelectorAll('#colMain .w').length > 20,
      null,
      { timeout: 30000 }
    );
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(800);
    const select = async () =>
      page.evaluate(() => {
        const ws = [...document.querySelectorAll('#colMain .w')];
        const r = document.createRange();
        r.setStartBefore(ws[2]);
        r.setEndAfter(ws[7]);
        const s = getSelection();
        s.removeAllRanges();
        s.addRange(r);
        document
          .getElementById('colMain')
          .dispatchEvent(new MouseEvent('mouseup', { bubbles: true, button: 0 }));
      });
    await select();
    await page.waitForSelector('.sheet-menu');
    const labels = await page.$$eval('.sheet-menu button', (a) =>
      a.map((b) => (b.getAttribute('aria-label') || b.textContent).trim())
    );
    ok(
      'selecting words offers copy, share, sheet, note and highlight in one toolbar',
      JSON.stringify(labels) ===
        JSON.stringify([
          'Copy selection',
          'Copy translation',
          'Copy both',
          'Share',
          'Add to sheet',
          'Make a note',
          'Highlight yellow',
          'Highlight green',
          'Highlight blue',
          'Highlight pink',
          'Remove highlight',
        ]),
      JSON.stringify(labels)
    );
    ok(
      'it is a labelled toolbar',
      await page.$eval(
        '.sheet-menu',
        (e) => e.getAttribute('role') === 'toolbar' && !!e.getAttribute('aria-label')
      )
    );
    ok(
      'the first button has the focus and the arrow keys move along',
      await page.evaluate(() => document.activeElement.getAttribute('aria-label') === 'Copy selection')
    );
    await page.keyboard.press('ArrowRight');
    ok(
      'the right arrow moves to the next button',
      await page.evaluate(() => document.activeElement.getAttribute('aria-label') === 'Copy translation')
    );
    await page.click('.sheet-menu [aria-label="Copy both"]');
    const clip = await readClip(page);
    ok(
      'Copy both puts the Hebrew, the English and where they are from on the clipboard',
      /[\u05d0-\u05ea]/.test(clip) &&
        /[A-Za-z]{4}/.test(clip.split('— ')[0]) &&
        /— .*2a.*\/gemara\?tractate=Berakhot/.test(clip),
      clip.slice(0, 200)
    );
    await select();
    await page.waitForSelector('.sheet-menu');
    await page.click('.sheet-menu [aria-label="Copy selection"]');
    const heOnly = await readClip(page);
    ok(
      'Copy selection gives the Hebrew and its source only',
      !/[A-Za-z]{5}/.test(heOnly.split('— ')[0]) && /— /.test(heOnly),
      heOnly.slice(0, 120)
    );
    await select();
    await page.waitForSelector('.sheet-menu');
    await page.click('.sheet-menu [aria-label="Share"]');
    const shared = await page.evaluate(() => window.__shared);
    ok(
      'Share hands the text and a link to the share sheet',
      !!shared && /tractate=Berakhot/.test(shared.url) && /2a/.test(shared.title),
      JSON.stringify(shared)
    );
    await select();
    await page.waitForSelector('.sheet-menu');
    await page.click('.sheet-menu [aria-label="Make a note"]');
    await page.waitForSelector('.pn-card');
    ok(
      'Make a note opens the phrase note card with the selected words quoted',
      (await page.$eval('.pn-card .pn-quote', (n) => n.textContent.trim().length)) > 3
    );
    await page.keyboard.press('Escape');
    await page.evaluate(() => document.querySelectorAll('.pn-card').forEach((n) => n.remove()));
    await select();
    await page.waitForSelector('.sheet-menu');
    await page.click('.sheet-menu .sm-dot[data-hl=yellow]');
    ok(
      'Highlight colours the selected words',
      (await page.$$eval('#colMain .w[data-hl]', (a) => a.length)) >= 6
    );
    await select();
    await page.waitForSelector('.sheet-menu');
    await page.click('.sheet-menu .sm-dot-clear');
    ok(
      'and Remove on the same words takes it off',
      (await page.$$eval('#colMain .w[data-hl]', (a) => a.length)) === 0
    );
    await c.close();
  }

  console.log('The marker band');
  {
    const { page, ctx } = await open(DAF, 1280, 800);
    await page.waitForSelector('#colMain .w[data-cat]');
    const r = await page.evaluate(() => {
      const ws = [...document.querySelectorAll('#colMain .w[data-cat]')];
      const edges = ws.map((w) => w.dataset.edge);
      const mid = ws.find((w) => w.dataset.edge === 'mid');
      const start = ws.find((w) => w.dataset.edge === 'start' || w.dataset.edge === 'both');
      return {
        all: edges.every(Boolean),
        hasMid: !!mid,
        midSquare: mid ? getComputedStyle(mid).borderTopLeftRadius === '0px' && getComputedStyle(mid).borderTopRightRadius === '0px' : null,
        startRound: start ? parseFloat(getComputedStyle(start).borderTopRightRadius) > 0 : null,
      };
    });
    ok('every marked word knows its place in its range', r.all, JSON.stringify(r));
    ok('words inside a range have square edges so the band is continuous', r.hasMid && r.midSquare, JSON.stringify(r));
    ok('the real start of a range is rounded on the right', r.startRound, JSON.stringify(r));
    await ctx.close();
  }

  console.log('The language control in the reader');
  {
    const { page, ctx } = await open(DAF, 390, 800);
    await page.waitForSelector('#colMain .w');
    const lang = () => page.evaluate(() => window.IYUN_I18N.lang());
    const before = await lang();
    if (!(await page.isVisible('#tbMenu'))) await page.click('#tbMore'); // Escape closes the language list first and leaves the menu open
    await page.click('#langToggle');
    await page.waitForSelector('.lang-menu');
    ok(
      'the globe opens a labelled choice and changes nothing yet',
      (await lang()) === before &&
        (await page.getAttribute('.lang-menu', 'aria-label')) === 'Interface language'
    );
    await page.keyboard.press('Escape');
    ok('Escape closes it', (await page.$('.lang-menu')) === null);
    if (!(await page.isVisible('#tbMenu'))) await page.click('#tbMore'); // Escape closes the language list first and leaves the menu open
    await page.click('#langToggle');
    await page.click('.lang-menu button[lang="he"]');
    ok(
      'choosing a language switches it',
      (await lang()) === 'he' && (await page.$('.lang-menu')) === null
    );
    if (!(await page.isVisible('#tbMenu'))) await page.click('#tbMore'); // Escape closes the language list first and leaves the menu open
    await page.click('#langToggle');
    await page.click('.lang-menu button[lang="en"]');
    ok('and back again', (await lang()) === 'en');
    await ctx.close();
  }

  console.log('The dictionary card and the word it explains');
  {
    const { page, ctx } = await open(DAF, 1280, 800);
    await page.waitForSelector('#colMain .w');
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(800);
    const r = await page.evaluate(async () => {
      const ws = [...document.querySelectorAll('#colMain .w')];
      const w = ws.find(
        (x, i) => i > 60 && window.IYUN_GLOSSARY && window.IYUN_GLOSSARY.find(x.textContent)
      );
      if (!w) return { none: true };
      w.scrollIntoView({ block: 'end' });
      window.scrollBy(0, -20);
      await window.IYUN_LEX.show(w);
      await new Promise((res) => setTimeout(res, 500));
      const card = document.querySelector('.lex-card');
      return {
        cardShown: !card.hidden,
        wordBottom: w.getBoundingClientRect().bottom,
        cardTop: card.getBoundingClientRect().top,
      };
    });
    ok(
      'a word at the bottom of the window is scrolled clear of the dictionary card that explains it',
      r.none || (r.cardShown && r.wordBottom <= r.cardTop),
      JSON.stringify(r)
    );
    await ctx.close();
  }

  console.log('No address shows .html');
  {
    const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    for (const [from, to] of [['/index.html', '/'], ['/tools.html', '/tools'], ['/limud-yomi', '/limud-yomi'], ['/book.html?name=Genesis&category=Tanakh&ref=1', '/book?name=Genesis&category=Tanakh&ref=1'], ['/gemara.html?tractate=Shabbat&daf=21b', '/gemara?tractate=Shabbat&daf=21b'], ['/notes.html#sheet', '/notes#sheet']]) {
      await page.goto(BASE + from);
      await page.waitForTimeout(700);
      const at = page.url().slice(BASE.length);
      ok(from + ' is shown as ' + to, at === to || (at.startsWith(to) && !at.includes('.html')), at);
    }
    const scripts = new URL('../../src/js/', import.meta.url);
    const named = fs.readdirSync(scripts).filter((f) => /(replace|push)State\([^\n]*\.html'/.test(fs.readFileSync(new URL(f, scripts), 'utf8')));
    ok('no script puts a page file in the address bar', !named.length, named.join(' '));
    await page.goto(BASE + '/tools');
    ok('the page keeps its place in the menu', (await page.locator('.nav a[aria-current=page]').textContent()) === 'Study tools');
    await page.hover('a.tool');
    ok('a link under the pointer shows the short address', (await page.locator('a.tool').first().getAttribute('href')).startsWith('gemara?'));
    await page.click('main a[href*="plans"]');
    await page.waitForURL(BASE + '/plans');
    await page.click('.iy-head a[href*="#library"]');
    await page.waitForSelector('#library:not([hidden])');
    ok('the library opens at a short address', page.url() === BASE + '/#library', page.url());
    await page.goto(BASE + '/compare.html?a=' + encodeURIComponent('gemara.html?tractate=Shabbat&daf=21b'));
    await page.waitForFunction(() => document.getElementById('frameA').contentWindow.location.href.includes('daf=21b'));
    await page.waitForTimeout(1000);
    ok('an old compare link opens and is shown short', page.url().includes('/compare?a=gemara%3F') && !page.url().includes('.html'), page.url());
    ok('saved links keep the form the data has always had', await page.evaluate(() => window.IYUN_ADDRESS.file('/gemara') === 'gemara.html' && window.IYUN_ADDRESS.clean('https://example.test/a.html') === 'https://example.test/a.html'));
    await ctx.close();
  }

  console.log('A light theme is light on every page');
  {
    const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 } });
    await ctx.addInitScript(() => {
      localStorage.setItem('iyun.workspace.appearance.v1', JSON.stringify({ theme: 'light' }));
      // the colours the page passes through while it opens
      window.__seen = [];
      const look = () => {
        if (document.body?.dataset.theme === 'light') window.__seen.push(getComputedStyle(document.body).backgroundColor);
        if (performance.now() < 1200) requestAnimationFrame(look);
      };
      look();
    });
    const dark = () => {
      const sum = (c) => { const m = c.match(/[\d.]+/g).map(Number); return m.length > 3 && m[3] < 0.5 ? 765 : c.startsWith('color(') ? 765 : m[0] + m[1] + m[2]; };
      return [...document.querySelectorAll('body, body *')].filter((e) => {
        const r = e.getBoundingClientRect();
        return r.width >= 300 && r.height >= 40 && sum(getComputedStyle(e).backgroundColor) < 330;
      }).map((e) => e.tagName + '.' + e.className).concat(window.__seen.filter((c) => sum(c) < 600).slice(0, 1));
    };
    await Promise.all(['/', '/tools.html', '/limud-yomi.html', '/notes.html', '/about.html', '/markup.html', '/compare.html', '/book.html?name=Genesis&category=Tanakh&ref=1', DAF].map(async (url) => {
      const page = await ctx.newPage();
      await page.goto(BASE + url);
      await page.waitForTimeout(1500);
      const found = await page.evaluate(dark);
      ok(url.split('?')[0] + ': no dark band, and it does not open dark', found.length === 0, found.join(' ; '));
    }));
    // a colour of one's own must stay readable in the band, a dark one and a light one
    const page = await ctx.newPage();
    for (const color of ['#1c2a1c', '#f0e0e8']) {
      await page.goto(BASE + '/tools.html');
      await page.evaluate((c) => window.IYUN_SHELL.set({ theme: 'light', customSurface: c }), color);
      await page.waitForTimeout(400);
      const ratio = await page.evaluate(() => {
        const lum = (c) => c.match(/[\d.]+/g).slice(0, 3).map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
        const a = lum(getComputedStyle(document.querySelector('.tools-hero h1')).color), b = lum(getComputedStyle(document.querySelector('.tools-hero')).backgroundColor);
        return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      });
      ok('the title of the band reads on a surface of ' + color, ratio >= 4.5, ratio.toFixed(2));
    }
    await ctx.close();
  }

  console.log('The library button');
  {
    {
      // the name stands alone in the header, the library link is a word beside it
      const { page, ctx } = await open('/', 1280, 800);
      ok('/: the name stands in the header without a mark', (await page.locator('.iy-head .brand').count()) === 1 && (await page.locator('.iy-head .brand svg').count()) === 0);
      await ctx.close();
    }
    {
      const { page, ctx } = await open(DAF, 1280, 800);
      const r = await page.evaluate(() => { const b = document.getElementById('readerMenuToggle'); return { href: b.getAttribute('href'), text: b.innerText.trim(), marks: b.querySelectorAll('.logo-mark').length }; });
      ok('the daf reader opens the library from the name of the daf, with no mark', /#library=/.test(r.href) && /\d/.test(r.text) && !r.marks, JSON.stringify(r));
      await ctx.close();
    }
    for (const [url, sel] of [
      ['/book.html?name=Genesis&category=Tanakh&ref=1', '#readerMenuToggle'],
    ]) {
      const { page, ctx } = await open(url, 1280, 800);
      const r = await page.evaluate((s) => {
        const b = document.querySelector(s);
        return b
          ? {
              svg: !!b.querySelector('svg.logo-mark line'),
              img: !!b.querySelector('img'),
              lines: b.querySelectorAll('svg.logo-mark line').length,
            }
          : null;
      }, sel);
      ok(
        url.split('?')[0] +
          ': the library button shows the books mark (three spines and a leaning book), not the logo picture',
        !!r && r.svg && !r.img && r.lines === 4,
        JSON.stringify(r)
      );
      await ctx.close();
    }
  }

  console.log('The Torah as a Mikraot Gedolot page');
  {
    const { page, ctx } = await open('/book.html?name=Genesis&category=Tanakh&ref=1', 1440, 1000);
    await page.waitForSelector('.mg-block .bk-comm.tg');
    await page.waitForSelector('.mg-rashi .bk-comm');
    await page.waitForTimeout(600);
    const r = await page.evaluate(() => {
      const b = document.querySelector('.mg-block'),
        he = b.querySelector('.bk-he').getBoundingClientRect(),
        tg = b.querySelector('.bk-comm.tg').getBoundingClientRect(),
        rashi = b.querySelector('.mg-rashi').getBoundingClientRect();
      return {
        verseRightOfTargum: he.left > tg.left,
        rashiUnder: rashi.top >= Math.max(he.bottom, tg.bottom) - 2,
        rashiCols: getComputedStyle(b.querySelector('.mg-rashi')).columnCount,
        rashiFont: getComputedStyle(b.querySelector('.mg-rashi')).fontFamily,
        letters: b.querySelectorAll('.verse-num').length,
        caption: (b.querySelector('.mg-cap') || {}).textContent,
        bold: b.querySelectorAll('.mg-rashi b').length,
        verses: document.querySelectorAll('.mg-block .verse').length,
        enBeside:
          !!document.querySelector('.bk-row .bk-en') &&
          getComputedStyle(document.querySelector('.bk-en')).display !== 'none',
      };
    });
    ok(
      'the verses are on the right with the Targum beside them and Rashi underneath',
      r.verseRightOfTargum && r.rashiUnder,
      JSON.stringify(r)
    );
    ok(
      'Rashi is in two columns, in Rashi script, with the opening words in bold',
      r.rashiCols === '2' && /Rashi/.test(r.rashiFont) && r.bold > 0,
      JSON.stringify(r)
    );
    ok(
      'the Targum has its caption (Onkelos) and the verses have their Hebrew letters',
      r.caption === 'אונקלוס' && r.letters >= 5,
      JSON.stringify(r)
    );
    ok(
      'all 31 verses of Genesis 1 are on the page in blocks, not one row each',
      r.verses === 31 && (await page.$$eval('.mg-block', (a) => a.length)) >= 3,
      JSON.stringify(r)
    );
    ok(
      'the English is not set beside the Hebrew any more (it is in the bar at the bottom)',
      !r.enBeside && (await page.isVisible('.translation-strip'))
    );
    await page.click('.mg-block .bk-he .word >> nth=3');
    ok(
      'tapping a word marks its verse and puts its English in the bar',
      (await page.$$eval('.word.selected', (a) => a.length)) > 0 &&
        /[A-Za-z]{4}/.test(await page.textContent('#phraseText'))
    );
    await ctx.close();
    const ph = await open('/book.html?name=Genesis&category=Tanakh&ref=1', 390, 844);
    await ph.page.waitForSelector('.mg-block .bk-comm.tg');
    ok(
      'on a phone the Targum comes under the verses and Rashi under the Targum, in one column',
      await ph.page.evaluate(() => {
        const b = document.querySelector('.mg-block'),
          he = b.querySelector('.bk-he').getBoundingClientRect(),
          tg = b.querySelector('.bk-comm.tg').getBoundingClientRect(),
          ra = b.querySelector('.mg-rashi').getBoundingClientRect();
        return (
          Math.abs(he.left - tg.left) < 20 &&
          tg.top >= he.bottom - 2 &&
          ra.top >= tg.bottom - 2 &&
          document.documentElement.scrollWidth <= innerWidth + 1
        );
      })
    );
    await ph.ctx.close();
  }

  console.log('Daf reader with the Control Center open (a window about 1000 px wide)');
  {
    const { page, ctx, errors } = await open(DAF, 1000, 710);
    await page.click('#tbMore');
    await page.click('#readModeBtn');
    if (await page.evaluate(() => document.body.classList.contains('control-hidden')))
      await page.click('#controlToggle');
    await page.waitForTimeout(600);
    const r = await page.evaluate(() => {
      const panel = document.getElementById('controlCenter').getBoundingClientRect();
      const tabs = document.querySelector('.pane-tabs').getBoundingClientRect();
      const next = document.getElementById('navNext').getBoundingClientRect();
      const apps = document.getElementById('appsToggle').getBoundingClientRect();
      return {
        panelLeft: panel.left,
        panelRight: panel.right,
        tabsRight: tabs.right,
        nextRight: next.right,
        appsBottom: apps.bottom,
        panelTop: panel.top,
      };
    });
    ok(
      'the settings card lies over the page, which keeps its width, and stays on the screen',
      r.tabsRight >= 990 && r.panelRight <= 1000 && r.panelLeft >= 0,
      JSON.stringify(r)
    );
    ok(
      'the Next button of the daf picker stays inside the panel',
      r.nextRight <= r.panelRight - 4,
      JSON.stringify(r)
    );
    ok(
      'the Study tools button stays clear above the card',
      r.appsBottom <= r.panelTop,
      JSON.stringify(r)
    );
    ok(
      'the Control Center has a visible Close button on a wide screen',
      await page.isVisible('#controlClose')
    );
    await page.click('#controlClose');
    await page.waitForTimeout(300);
    ok(
      'Close shuts the panel',
      await page.evaluate(() => document.body.classList.contains('control-hidden'))
    );
    await page.click('#controlToggle');
    await page.waitForTimeout(300);
    await page.focus('#dafJump');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    ok(
      'Escape shuts the panel when focus is inside it',
      await page.evaluate(() => document.body.classList.contains('control-hidden'))
    );
    ok('no script errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
  {
    const { page, ctx } = await open(DAF, 1280, 800);
    const hit = await page.evaluate(() => {
      const w = document.querySelector('.wordmark').getBoundingClientRect();
      const e = document.elementFromPoint(w.x + w.width / 2, w.y + w.height / 2);
      return e && e.closest('a') ? e.closest('a').getAttribute('href') : null;
    });
    ok(
      'the Iyun wordmark of the daf reader is a working link home',
      hit === 'index.html',
      String(hit)
    );
    await ctx.close();
  }

  console.log('Daf reader: study tools are in the top bar');
  for (const w of [1280, 1180, 1101, 390, 320]) {
    const { page, ctx } = await open(DAF, w, 800);
    const r = await page.evaluate(() => {
      const box = (e) => e.getBoundingClientRect(), b = box([...document.querySelectorAll('#appsToggle, #tbMore')].find((e) => e.getClientRects().length)), bar = box(document.querySelector('.topbar'));
      const shown = [...document.querySelectorAll('.topbar :is(a, button)')].filter((e) => e.getClientRects().length).map(box);
      return { inBar: b.top >= bar.top && b.bottom <= bar.bottom, label: document.getElementById('appsToggle').getAttribute('aria-label') || document.getElementById('appsToggle').title,
        fits: shown.every((x) => x.left >= 0 && x.right <= innerWidth), apart: shown.every((x, i) => shown.every((y, k) => i === k || x.right <= y.left + 1 || y.right <= x.left + 1)) };
    });
    ok('the button is in the bar, and nothing in the bar overlaps, at ' + w + ' px', r.inBar && r.fits && r.apart && /Study tools/.test(r.label), JSON.stringify(r));
    const direct = await page.isVisible('#appsToggle');
    if (direct) await page.click('#appsToggle');
    else { await page.click('#tbMore'); await page.click('#tbAppsItem'); }
    await page.click('#appsList button:has-text("Search this daf")');
    ok('the daf search opens from it at ' + w + ' px', (await page.textContent('#toolTitle')) === 'Search' && (await page.isVisible('#toolPanel')));
    await page.click('#toolClose');
    ok('closing the tool gives the focus back to the button at ' + w + ' px', await page.evaluate((id) => document.activeElement.id === id, direct ? 'appsToggle' : 'tbMore'));
    await ctx.close();
  }

  console.log('Book reader on a phone: one row of tools, the rest behind More');
  {
    const { page, ctx } = await open('/book.html?name=Genesis&category=Tanakh&ref=1', 390, 844);
    await page.waitForSelector('#commentToggle:visible');
    const rows = () => page.evaluate(() => new Set([...document.querySelectorAll('.reader-tools > *')].filter((e) => e.getClientRects().length).map((e) => Math.round(e.getBoundingClientRect().top))).size);
    ok('the tools take one row', (await rows()) === 1 && (await page.isHidden('#citeBtn')), String(await rows()));
    await page.click('#moreTools');
    ok('More shows the others', (await page.isVisible('#citeBtn')) && (await page.isVisible('#printBtn')) && (await page.getAttribute('#moreTools', 'aria-expanded')) === 'true');
    await page.click('#moreTools');
    ok('and puts them away again', await page.isHidden('#citeBtn'));
    await page.waitForSelector('.bk-comm.tg', { state: 'attached' });
    ok('the text shows once the targum is in place', !(await page.locator('#bookText.settling').count()) && (await page.isVisible('.bk-row')));
    await page.setViewportSize({ width: 1280, height: 800 });
    ok('a wide window shows them all without More', (await page.isVisible('#citeBtn')) && (await page.isHidden('#moreTools')));
    await ctx.close();
  }

  console.log('Daf reader on a phone: nothing floats over the caption');
  for (const w of [390, 600]) {
    const { page, ctx } = await open(DAF, w, 844);
    const r = await page.evaluate(() => {
      const fab = document.getElementById('appsToggle').getBoundingClientRect();
      const t = document.querySelector('.xl-text');
      const range = document.createRange();
      range.selectNodeContents(t);
      // lines past the three-line cap are clipped by the strip and not on screen, so only the visible part of each line counts
      const box = t.getBoundingClientRect();
      const hit = [...range.getClientRects()]
        .map((x) => ({ left: Math.max(x.left, box.left), right: Math.min(x.right, box.right), top: Math.max(x.top, box.top), bottom: Math.min(x.bottom, box.bottom) }))
        .map((x) => ({ ...x, width: x.right - x.left, height: x.bottom - x.top }))
        .filter((x) => x.height > 1)
        .filter(
        (x) =>
          x.width > 2 &&
          Math.min(x.right, fab.right) - Math.max(x.left, fab.left) > 1 &&
          Math.min(x.bottom, fab.bottom) - Math.max(x.top, fab.top) > 1
      ).length;
      return { hit, fab: [fab.left, fab.top, fab.right, fab.bottom].map(Math.round) };
    });
    ok(
      'the Chipus button does not cover the caption text at ' + w + ' px',
      r.hit === 0,
      JSON.stringify(r)
    );
    await ctx.close();
  }

  console.log('Book reader: a toolbar over selected text');
  {
    const { page, ctx } = await open('/book.html?name=Genesis&category=Tanakh&ref=1', 1100, 800);
    await page.waitForSelector('#bookText .word');
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(800);
    await page.evaluate(() => {
      const ws = [...document.querySelectorAll('#bookText .word')];
      const r = document.createRange();
      r.setStartBefore(ws[0]);
      r.setEndAfter(ws[3]);
      const sel = getSelection();
      sel.removeAllRanges();
      sel.addRange(r);
      document.getElementById('bookText').dispatchEvent(new MouseEvent('mouseup', { bubbles: true, button: 0 }));
    });
    await page.waitForSelector('.quote-bar', { timeout: 5000 }).catch(() => {});
    const labels = await page.$$eval('.quote-bar button', (a) => a.map((b) => b.textContent));
    ok(
      'selecting words in the book reader opens Copy selection, Share and Add to sheet',
      labels.includes('Copy selection') && labels.includes('Share') && labels.includes('Add to sheet'),
      labels.join(' | ')
    );
    await page.evaluate(() => {
      window.__copied = '';
      navigator.clipboard.writeText = (t) => ((window.__copied = t), Promise.resolve());
    });
    await page.click('.quote-bar >> text=Copy selection');
    const copied = await page.evaluate(() => window.__copied);
    ok(
      'the copied Hebrew carries its source and a link',
      /Genesis|Bereishit/.test(copied) && /\/book\?/.test(copied) && /1:1/.test(copied),
      copied.slice(-160)
    );
    await page.evaluate(() => {
      const ws = [...document.querySelectorAll('#bookText .word')];
      const r = document.createRange();
      r.setStartBefore(ws[0]);
      r.setEndAfter(ws[3]);
      const sel = getSelection();
      sel.removeAllRanges();
      sel.addRange(r);
      document.getElementById('bookText').dispatchEvent(new MouseEvent('mouseup', { bubbles: true, button: 0 }));
    });
    await page.waitForSelector('.quote-bar');
    await page.click('.quote-bar >> text=Add to sheet');
    const draft = await page.evaluate(() => JSON.parse(localStorage.getItem('iyun.sheet.draft') || '[]'));
    ok(
      'Add to sheet puts the selected words in the sheet draft',
      draft.length === 1 && draft[0].type === 'passage' && /1:1/.test(draft[0].ref) && draft[0].he.length > 3,
      JSON.stringify(draft).slice(0, 160)
    );
    await ctx.close();
  }

  console.log('Book reader: the Translation box and texts with no English');
  {
    const { page, ctx } = await open('/book.html?name=Rashba%20on%20Bava%20Batra&category=Talmud&ref=2a', 1100, 800);
    await page.waitForSelector('#bookText .word');
    await page.waitForTimeout(500);
    const off = await page.evaluate(() => {
      const t = document.getElementById('translation');
      return { checked: t.checked, disabled: t.disabled, title: t.title };
    });
    ok('a text with no English has its Translation box off and disabled, with the reason', !off.checked && off.disabled && /no English/i.test(off.title), JSON.stringify(off));
    await page.goto(page.url().replace(/name=[^&]*&category=Talmud/, 'name=Bereishit&category=Tanach').replace('ref=2a', 'ref=1'));
    await page.waitForSelector('#bookText .word');
    await page.waitForTimeout(500);
    const on = await page.evaluate(() => {
      const t = document.getElementById('translation');
      return { checked: t.checked, disabled: t.disabled };
    });
    ok('a text with English has it on and usable', on.checked && !on.disabled, JSON.stringify(on));
    await ctx.close();
  }

  console.log('Book reader');
  {
    const { page, ctx } = await open('/book.html?name=Genesis&category=Tanakh&ref=41', 1000, 710);
    const r = await page.evaluate(() => {
      const list = document.getElementById('sectionsList');
      const links = [...list.querySelectorAll('a')];
      const tops = new Set(links.map((a) => Math.round(a.getBoundingClientRect().top)));
      const cur = list.querySelector('.current').getBoundingClientRect();
      const fab = getComputedStyle(document.getElementById('appsToggle'));
      return {
        compact: list.classList.contains('compact'),
        perRow: Math.round(links.length / tops.size),
        currentVisible: cur.top > 0 && cur.bottom < innerHeight,
        fabBg: fab.backgroundColor,
        fabBorder: fab.borderTopWidth,
      };
    });
    ok('chapters are a grid with several to a row', r.compact && r.perRow >= 3, JSON.stringify(r));
    ok(
      'the chapter you are in shows without scrolling the list',
      r.currentVisible,
      JSON.stringify(r)
    );
    ok(
      'study tools is a labelled toolbar control with no floating grid',
      r.fabBg !== 'rgba(0, 0, 0, 0)' && r.fabBorder !== '0px' && await page.isVisible('.reader-tools #appsToggle') && !(await page.locator('.apps-fab').count()),
      JSON.stringify(r)
    );
    await ctx.close();
  }
  console.log('Daf reader: wordmark, reading mode, jump box');
  for (const w of [840, 1000, 1100]) {
    const { page, ctx } = await open(DAF, w, 760);
    const r = await page.evaluate(() => {
      const m = document.querySelector('.wordmark').getBoundingClientRect();
      return { off: Math.abs(m.x + m.width / 2 - innerWidth / 2) };
    });
    ok(
      'the Iyun wordmark of the daf reader is centred at ' + w + ' px',
      r.off <= 3,
      JSON.stringify(r)
    );
    await ctx.close();
  }
  {
    const { page, ctx } = await open(DAF, 1000, 710);
    await page.click('#tbMore');
    await page.click('#readModeBtn');
    await page.waitForTimeout(500);
    ok('reading mode has a visible way out', await page.isVisible('#paneExit'));
    await page.click('#paneExit');
    await page.waitForTimeout(500);
    ok(
      'which leaves reading mode',
      await page.evaluate(() => !document.body.classList.contains('reading-mode'))
    );
    if (await page.evaluate(() => document.body.classList.contains('control-hidden')))
      await page.click('#controlToggle');
    await page.waitForTimeout(400);
    await page.evaluate(() => { for (let d = document.getElementById('dafJump').closest('details'); d; d = d.parentElement.closest('details')) d.open = true; });
    ok('the box to go to a daf has a visible label', await page.isVisible('label[for=dafJump]'));
    await ctx.close();
  }

  console.log('Book reader: Control Center, size, tools');
  {
    const { page, ctx } = await open('/book.html?name=Genesis&category=Tanakh&ref=41', 1440, 800);
    ok('the book opens with the Control Center closed', !(await page.isVisible('#controls')));
    await page.click('#settingsToggle');
    ok('the Control Center has a Close button', await page.isVisible('#controlsClose'));
    const v = await page.evaluate(() => {
      const s = document.getElementById('size');
      s.value = '40';
      s.dispatchEvent(new Event('input', { bubbles: true }));
      return document.getElementById('sizeValue').textContent;
    });
    ok('the Hebrew size slider shows its number', v === '40', v);
    const cur = await page.evaluate(() => {
      const c = getComputedStyle(document.querySelector('#sectionsList a.current'));
      return { bg: c.backgroundColor, color: c.color };
    });
    ok(
      'the chapter you are in is a solid mark',
      cur.bg !== 'rgba(0, 0, 0, 0)' && cur.color === 'rgb(255, 255, 255)',
      JSON.stringify(cur)
    );
    const mids = await page.evaluate(() =>
      [...document.querySelectorAll('.reader-tools button')]
        .filter((b) => b.offsetParent)
        .map((b) => {
          const r = document.createRange();
          r.selectNodeContents(b);
          const t = r.getBoundingClientRect();
          const bb = b.getBoundingClientRect();
          return Math.round(t.top + t.height / 2 - (bb.top + bb.height / 2));
        })
    );
    ok(
      'the label of every tool button is centred in its button',
      mids.every((d) => Math.abs(d) <= 2),
      mids.join()
    );
    const overlap = await page.evaluate(() => {
      const f = document.getElementById('appsToggle').getBoundingClientRect();
      const c = document.getElementById('controls').getBoundingClientRect();
      return Math.min(f.right, c.right) - Math.max(f.left, c.left);
    });
    ok(
      'study tools stays clear of the open Control Center',
      overlap <= 0,
      String(overlap)
    );
    await page.click('#controlsClose');
    await page.waitForTimeout(300);
    ok(
      'Close shuts the Control Center',
      await page.evaluate(() => document.getElementById('controls').hidden)
    );
    await ctx.close();
  }

  console.log('The markup toolbar starts folded away and can be opened');
  for (const [w, h] of [
    [1280, 720],
    [390, 844],
  ]) {
    const { page, ctx } = await open(DAF, w, h);
    ok(
      'the markup toolbar starts folded away at ' + w + ' px',
      !(await page.isVisible('#markbar'))
    );
    ok('while the phrase translation strip stays', await page.isVisible('#xlation'));
    await page.evaluate(() => {
      const c = document.getElementById('showMarkbar');
      c.checked = true;
      c.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await page.waitForTimeout(300);
    ok('the Control Center switch opens it at ' + w + ' px', await page.isVisible('#markbar'));
    await page.click('#mbClose');
    await page.waitForTimeout(300);
    ok(
      'its own close button folds it and the switch follows',
      !(await page.isVisible('#markbar')) &&
        !(await page.evaluate(() => document.getElementById('showMarkbar').checked))
    );
    await ctx.close();
  }

  console.log('Compare on a phone');
  {
    const { page, ctx } = await open(
      '/compare.html?a=gemara.html%3Ftractate%3DBerakhot%26daf%3D2a&b=book.html%3Fname%3DGenesis%26category%3DTanakh%26ref%3D1',
      390,
      844
    );
    await page.waitForTimeout(5000);
    const frame = page
      .frames()
      .find((f) => /\/gemara(\.html)?\?/.test(f.url()) && !/compare/.test(f.url()));
    const hit = await frame.evaluate(() => {
      const tab = document.querySelector('.pane-tab');
      if (!tab) return 'no tabs';
      const r = tab.getBoundingClientRect();
      const e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return e && e.closest('.pane-tab') ? 'tab' : (e && (e.className || e.tagName)).toString();
    });
    ok(
      'the Gemara / Rashi / Tosafot tabs of the first pane are not covered by another bar',
      hit === 'tab',
      hit
    );
    await ctx.close();
  }

  console.log('Commentary panel on a wide screen');
  {
    const { page, ctx } = await open('/book.html?name=Genesis&category=Tanakh&ref=41', 1440, 800);
    await page.click('#commentToggle');
    await page.waitForTimeout(600);
    const r = await page.evaluate(() => {
      const panel = document.getElementById('commentPanel').getBoundingClientRect();
      let right = 0;
      for (const w of document.querySelectorAll('.bk-he .word, .bk-en'))
        right = Math.max(right, w.getBoundingClientRect().right);
      const f = document.getElementById('appsToggle').getBoundingClientRect();
      return {
        panelLeft: Math.round(panel.left),
        textRight: Math.round(right),
        fabRight: Math.round(f.right),
      };
    });
    ok(
      'the text is not under the open Commentary panel',
      r.textRight <= r.panelLeft + 1,
      JSON.stringify(r)
    );
    ok('study tools also stays clear of the commentary panel', r.fabRight <= r.panelLeft, JSON.stringify(r));
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    ok(
      'closing the panel gives the text its room back',
      await page.evaluate(() => !document.body.classList.contains('comment-open'))
    );
    await ctx.close();
  }

  console.log('Book reader remembers its choices');
  {
    const { page, ctx } = await open('/book.html?name=Genesis&category=Tanakh&ref=41', 1200, 800);
    await page.click('#settingsToggle');
    await page.selectOption('#theme', 'night');
    await page.$eval('#size', (e) => {
      e.value = '40';
      e.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await page.reload();
    await page.waitForSelector('.bk-he .word');
    await page.waitForTimeout(400);
    const r = await page.evaluate(() => ({
      theme: document.getElementById('theme').value,
      body: document.body.dataset.theme,
      size: document.getElementById('size').value,
      shown: document.getElementById('sizeValue').textContent,
    }));
    ok(
      'the theme chosen is still there after a reload',
      r.theme === 'night' && r.body === 'night',
      JSON.stringify(r)
    );
    ok('and so is the Hebrew size', r.size === '40' && r.shown === '40', JSON.stringify(r));
    await ctx.close();
  }

  console.log('Printing');
  {
    const { page, ctx } = await open('/glossary.html', 900, 700);
    await page.emulateMedia({ media: 'print' });
    const c = await page.evaluate(() => ({
      he: getComputedStyle(document.querySelector('.gloss-he')).color,
      td: getComputedStyle(document.querySelector('.gloss-table td')).color,
    }));
    ok(
      'the Hebrew headwords of the glossary print dark, not white on white',
      c.he === 'rgb(0, 0, 0)' && c.td === 'rgb(0, 0, 0)',
      JSON.stringify(c)
    );
    await ctx.close();
  }

  console.log('Book reader on a phone');
  {
    const { page, ctx } = await open(
      '/book.html?name=Rashi%20on%20Genesis&category=Commentaries&ref=1',
      390,
      844
    );
    const r = await page.evaluate(() => {
      const row = document.querySelector('.bk-row.active') || document.querySelector('.bk-row');
      const rb = row.getBoundingClientRect();
      let right = 0;
      const w = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
      for (let n = w.nextNode(); n; n = w.nextNode()) {
        if (!n.textContent.trim()) continue;
        const rg = document.createRange();
        rg.selectNodeContents(n);
        for (const x of rg.getClientRects()) if (x.width > 1) right = Math.max(right, x.right);
      }
      return { gap: Math.round(rb.right - right) };
    });
    ok(
      'text keeps clear of the gold bar on the edge of the active section',
      r.gap >= 8,
      JSON.stringify(r)
    );
    await ctx.close();
  }
  {
    const { page, ctx } = await open(
      '/book.html?name=Mishneh%20Torah&category=Halakhah',
      1000,
      700
    );
    await page.waitForTimeout(800);
    const dir = await page.evaluate(() => {
      const p = [...document.querySelectorAll('#bookText p')].find((e) =>
        /Choose a volume/.test(e.textContent)
      );
      return p ? getComputedStyle(p).direction : 'no heading';
    });
    ok(
      'the heading of a page that lists volumes reads left to right (its colon was at the wrong end)',
      dir === 'ltr',
      dir
    );
    await ctx.close();
  }

  console.log('Class page: one text, a hidden option');
  {
    const { page, ctx } = await open('/chavruta.html', 1000, 700);
    ok(
      'the Lead the group option has a handle for hiding it from students',
      await page.evaluate(() => !!document.getElementById('leadOpt'))
    );
    await ctx.close();
  }

  console.log('Pages that sent you nowhere');
  {
    const { page, ctx } = await open('/gemara.html?tractate=Arakhin&daf=22a', 1200, 760);
    ok(
      'the daf reader header marks its Sign up link as for signed-out visitors only',
      await page.evaluate(() => document.querySelectorAll('[data-signed-out-only]').length >= 2)
    );
    await ctx.close();
  }
  {
    const { page, ctx } = await open('/chavruta.html', 1000, 700);
    ok(
      'the Chavruta page has a place for who is signed in',
      await page.evaluate(() => !!document.getElementById('whoLine'))
    );
    await ctx.close();
  }

  console.log('Pages with a dead end or a table');
  {
    const { page, ctx } = await open('/sheet.html?id=zzzz', 1000, 700);
    await page.waitForTimeout(500);
    const links = await page.$$eval('#status a', (a) => a.map((x) => x.getAttribute('href')));
    ok(
      'a sheet that cannot be opened offers the way home and to writing a sheet',
      links.includes('index.html') && links.includes('write.html'),
      links.join()
    );
    await ctx.close();
  }
  {
    const { page, ctx } = await open('/glossary.html', 390, 844);
    const broken = await page.evaluate(() => {
      let n = 0;
      for (const td of document.querySelectorAll('.gloss-table td:nth-child(2)')) {
        const text = td.textContent;
        let i = 0;
        for (const w of text.split(/(\s+)/)) {
          if (w.trim()) {
            const r = document.createRange();
            r.setStart(td.firstChild, i);
            r.setEnd(td.firstChild, i + w.length);
            if (new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size > 1) n++;
          }
          i += w.length;
        }
      }
      return n;
    });
    ok(
      'no word of the "how it is said" column is split in the middle on a phone',
      broken === 0,
      String(broken)
    );
    await ctx.close();
  }
  {
    const { page, ctx } = await open('/glossary.html', 1440, 900);
    const widths = await page.$$eval('.gloss-table', (t) =>
      t.map((x) => Math.round(x.getBoundingClientRect().width))
    );
    ok('the glossary tables are the same width', new Set(widths).size === 1, widths.join());
    await ctx.close();
  }
  {
    const { page, ctx } = await open('/review.html?mode=daf', 1000, 700);
    await page.waitForTimeout(1500);
    const bg = await page.evaluate(() => {
      const d = document.querySelector('.review-bar .d');
      return d ? getComputedStyle(d).backgroundImage : 'none yet';
    });
    ok(
      'the draft part of the review bar is hatched, not a solid fill',
      /repeating-linear-gradient/.test(bg) || bg === 'none yet',
      bg.slice(0, 60)
    );
    await ctx.close();
  }
} catch (e) {
  ok('the browser checks ran to the end', false, String(e.message || e).split('\n')[0]);
} finally {
  await browser.close();
  srv.kill();
}
console.log(failed ? `\n${failed} of ${total} checks failed` : `\nAll ${total} checks passed`);
process.exit(failed ? 1 : 0);
