// runs axe-core against the main pages in headless chromium and exits 1 if any serious or critical wcag a/aa problem turns up, run: node tests/browser/a11y.mjs [--all] (--all also lists the moderate and minor ones)
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { freePort } from '../../scripts/lib/free-port.mjs';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const require = createRequire(import.meta.url);
// playwright is not a regular dependency, so fall back to the shared tools folder
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright'));
}
const axeSrc = fs.readFileSync(path.join(root, 'node_modules', 'axe-core', 'axe.min.js'), 'utf8');
const PORT = await freePort(),
  BASE = 'http://127.0.0.1:' + PORT,
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'a11y-'));
// throwaway local server with an empty data dir, so we never touch real data
const srv = spawn(process.execPath, ['server.js'], {
  cwd: root,
  env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', IYUN_DATA_DIR: data },
  stdio: 'ignore',
});
// the server starts async, so poll for it instead of racing the first page load
for (let i = 0; i < 50; i++) {
  try {
    if ((await fetch(BASE + '/api/status')).ok) break;
  } catch {}
  await new Promise((r) => setTimeout(r, 200));
}
const pages = [
  '/',
  '/book.html?name=Bereishit&category=Tanach&ref=1',
  '/gemara.html?tractate=Shabbat&daf=10a',
  '/about.html',
  '/contact.html',
  '/letters.html',
  '/glossary.html',
  '/verbs.html',
  '/sets.html',
  '/chazarah.html',
  '/wordlab.html',
  '/plans.html',
  '/chiddush.html',
  '/board.html',
  '/bechina.html',
  '/tehillim.html',
  '/flowchart.html',
  '/tools.html',
  '/journal.html',
  '/selftest.html',
  '/worksheet.html',
  '/lesson.html',
  '/present.html',
  '/refcheck.html',
  '/compare.html?a=book.html%3Fname%3DBereishit%26category%3DTanach&b=gemara.html%3Ftractate%3DBerakhot%26daf%3D2a',
  '/review.html',
  '/review.html?tractate=Berakhot&daf=2a',
  '/privacy.html',
  '/terms.html',
  '/notes.html',
  '/write.html',
  '/limud-yomi.html',
  '/chavruta.html',
  '/sheet.html',
  '/markup.html',
  '/reference.html',
  '/account.html',
  '/changelog.html',
];
// the main reading pages at phone width too (they reflow, so contrast + target size can differ)
const phonePages = [
  '/book.html?name=Bereishit&category=Tanach&ref=1',
  '/gemara.html?tractate=Shabbat&daf=10a',
  '/compare.html?a=book.html%3Fname%3DBereishit%26category%3DTanach&b=gemara.html%3Ftractate%3DBerakhot%26daf%3D2a',
  '/review.html',
  '/',
  '/notes.html',
  '/write.html',
  '/reference.html',
];
// same pages with search results open, at phone + desktop width, b/c a long result list scrolls and has to work from the keyboard too
const homeSearch = async (p) => {
  await p.keyboard.press('Control+k');
  await p.keyboard.type('רבי עקיבא');
  await p.waitForSelector('#searchResults a.talmud-hit', { timeout: 15000 });
  // the card fades and rises when it opens, so axe must not sample colours halfway through that
  await p.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
};
// the library on a folder of long volume names (ml-62), grouped and with hebrew titles
const mishnehTorah = async (p) => {
  await p.waitForSelector('.book-button');
  await p.evaluate(() => [...document.querySelectorAll('.book-button')].find((b) => b.textContent.trim().startsWith('Mishneh Torah')).click());
  await p.waitForSelector('.detail-grid.volumes a');
  await p.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
};
// the panels a page opens, which the plain page views never see, in the themes where a colour can fail on its own (IY-T111)
const settle = (p) => p.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
const pressed = (...ids) => async (p) => {
  for (const id of ids) await p.click('#' + id);
  await settle(p);
};
const panels = ['night', 'sepia', 'light'].flatMap((theme) => [
  { u: '/book.html?name=Bereishit&category=Tanach&ref=1', width: 1280, theme, setup: pressed('settingsToggle'), label: 'book, Control Center open' },
  { u: '/book.html?name=Bereishit&category=Tanach&ref=1', width: 390, theme, setup: pressed('commentToggle'), label: 'book, Mefarshim open' },
  { u: '/book.html?name=Bereishit&category=Tanach&ref=1', width: 1280, theme, setup: pressed('commentToggle'), label: 'book, Mefarshim open' },
  { u: '/gemara.html?tractate=Shabbat&daf=10a', width: 1280, theme, setup: pressed('controlToggle'), label: 'daf, Control Center open' },
  { u: '/limud-yomi.html', width: 390, theme, label: 'Limud Yomi' },
  {
    u: '/book.html?name=Genesis&category=Tanach&ref=1',
    width: 1280,
    theme,
    setup: async (p) => {
      await p.waitForSelector('.bk-row');
      await p.evaluate(() => document.querySelector('[data-workspace-tool=media]').click());
      await p.locator('.ws-btn.primary:visible').first().hover();
      await p.waitForTimeout(300); // the ground fades to its hover colour
      await settle(p);
    },
    label: 'book, a tool panel with the mouse on its main button',
  },
  { u: '/review.html', width: 390, theme, setup: async (p) => { await p.click('#lib-tractates button:nth-child(2)'); await p.waitForSelector('#lib-dafList a'); }, label: 'review, one collection open' },
  { u: '/review.html?mode=daf', width: 390, theme, setup: async (p) => { await p.click('#tractates button:nth-child(2)'); await p.waitForSelector('#dafList a'); }, label: 'review, one tractate open' },
]);
const views = [
  ...panels,
  // a chart with a step in it: the steps are buttons inside the drawing
  {
    u: '/flowchart.html?ref=daf%3ABerakhot%3A2a',
    width: 1280,
    setup: async (p) => {
      await p.click('#fc-editor button:text-is("Add a step")');
      await p.waitForSelector('.pflow-node');
    },
    label: 'flowchart with a step',
  },
  ...pages.map((u) => ({ u, width: 1280 })),
  ...phonePages.map((u) => ({ u, width: 390 })),
  ...[390, 1440].flatMap((width) => [
    {
      u:
        '/gemara.html?tractate=Shabbat&daf=10a&search=' + encodeURIComponent('שבת') + '&scope=here',
      width,
      wait: '#searchList .sr-item',
    },
    {
      u:
        '/gemara.html?tractate=Shabbat&daf=10a&search=' +
        encodeURIComponent('רבי עקיבא') +
        '&scope=all',
      width,
      wait: '#searchList .sr-item',
    },
    { u: '/', width, setup: homeSearch, label: '/ with the search open' },
    { u: '/#library=Halacha', width, setup: mishnehTorah, label: '/ with the Mishneh Torah folder open' },
  ]),
];
const all = process.argv.includes('--all'),
  browser = await chromium.launch();
let bad = 0;
for (const view of views) {
  // the test injects axe as an inline script, so it needs the page's content-security-policy out of the way (the app itself is checked by every other test)
  const ctx = await browser.newContext({
    bypassCSP: true,
    viewport: { width: view.width, height: 900 },
    serviceWorkers: 'block',
  });
  if (view.theme) await ctx.addInitScript((t) => localStorage.setItem('iyun.workspace.appearance.v1', JSON.stringify({ theme: t, themePicked: true })), view.theme);
  const p = await ctx.newPage();
  const u = view.u;
  await p.goto(BASE + u);
  // give the page time to render its text before axe looks at it
  await p.waitForTimeout(1800);
  if (view.wait) await p.waitForSelector(view.wait, { timeout: 15000 });
  if (view.setup) await view.setup(p);
  await p.addScriptTag({ content: axeSrc });
  const res = await p.evaluate(async () => {
    const r = await window.axe.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa'] },
    });
    return r.violations.map((v) => ({
      id: v.id,
      impact: v.impact,
      help: v.help,
      nodes: v.nodes.length,
      sample: v.nodes[0] && v.nodes[0].target.join(' '),
    }));
  });
  const serious = res.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  bad += serious.length;
  console.log(
    (serious.length ? '✗ ' : '✓ ') +
      (view.label || u) + (view.theme ? ' (' + view.theme + ')' : '') +
      ' at ' +
      view.width +
      'px  serious/critical: ' +
      serious.length +
      (all ? '  other: ' + (res.length - serious.length) : '')
  );
  for (const v of all ? res : serious)
    console.log(
      '    - [' + v.impact + '] ' + v.id + ' ×' + v.nodes + ' — ' + v.help + '  e.g. ' + v.sample
    );
  await ctx.close();
}
await browser.close();
srv.kill();
fs.rmSync(data, { recursive: true, force: true });
console.log(
  bad
    ? '\n' + bad + ' serious/critical accessibility issue(s)'
    : '\nNo serious or critical axe violations'
);
process.exit(bad ? 1 : 0);
