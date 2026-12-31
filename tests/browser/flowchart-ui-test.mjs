// flowchart page in a browser: saved list, open, outline, delete, phone width, run: node tests/browser/flowchart-ui-test.mjs
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import clientPaths from '../../scripts/lib/client-paths.cjs';
const { clientPath } = clientPaths;
import { createRequire } from 'node:module';
let chromium;
try {
  ({ chromium } = createRequire(import.meta.url)('playwright'));
} catch {
  ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright'));
}
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
};
const srv = http.createServer((q, r) => {
  const f = clientPath(root, decodeURIComponent(q.url.split('?')[0]));
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
    r.writeHead(404);
    return r.end();
  }
  r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(r);
});
await new Promise((r) => srv.listen(0, r));
const base = 'http://127.0.0.1:' + srv.address().port;
let fail = 0;
const ok = (n, c, d) => {
  console.log((c ? 'ok   ' : 'FAIL ') + n + (c ? '' : ' ' + (d || '')));
  if (!c) fail++;
};
const b = await chromium.launch();
const ctx = await b.newContext({
  serviceWorkers: 'block',
  reducedMotion: 'reduce',
  viewport: { width: 375, height: 800 },
});
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
page.on(
  'response',
  (r) => r.status() >= 400 && !/\/api\//.test(r.url()) && errs.push(r.status() + ' ' + r.url())
);
const chart = {
  'daf:Berakhot:2a': [
    { id: 'a', segment: -1, label: 'Opening question', parent: null, x: 20, y: 20 },
    { id: 'b', segment: -1, label: 'First answer', parent: 'a', x: 20, y: 120 },
    { id: 'c', segment: -1, label: 'Objection', parent: 'b', x: 20, y: 220 },
  ],
};
await page.addInitScript((c) => {
  if (!localStorage.getItem('iyun.workspace.flow.v1'))
    localStorage.setItem('iyun.workspace.flow.v1', JSON.stringify(c));
}, chart);
await page.goto(base + '/flowchart.html');
ok(
  'saved chart is listed with its step count',
  /Berakhot.*2a.*3 steps/.test(await page.textContent('#fc-list')),
  await page.textContent('#fc-list')
);
ok('summary counts one chart', /1 chart saved/.test(await page.textContent('#fc-summary')));
ok('work area starts hidden', await page.locator('#fc-work').isHidden());
await page.click('#fc-list button');
ok('editor mounts', (await page.locator('#fc-editor .pflow-canvas').count()) === 1);
// the canvas must fill its box, an icon rule once shrank it to 20px so only a sliver of a step showed
const boxes = await page.evaluate(() => {
  const c = document.querySelector('#fc-editor .pflow-canvas').getBoundingClientRect();
  const f = document.querySelector('#fc-editor .pflow-frame').getBoundingClientRect();
  return { cw: Math.round(c.width), fw: Math.round(f.width), ch: Math.round(c.height) };
});
ok('chart canvas fills its frame', boxes.cw >= boxes.fw - 2 && boxes.cw > 300 && boxes.ch > 300, JSON.stringify(boxes));
// IF-048: the full page has no reader to pick a passage from, so its button must not say "Add this passage"
ok(
  'the full page offers "Add a step", not "Add this passage"',
  (await page.locator('#fc-editor button:text-is("Add a step")').count()) === 1 &&
    (await page.locator('#fc-editor button:text-is("Add this passage")').count()) === 0
);
const outline = await page.textContent('#fc-outline');
ok(
  'outline lists every step in order',
  /Opening question.*First answer.*Objection/.test(outline),
  outline
);
ok(
  'open link goes to the daf',
  /gemara\.html\?tractate=Berakhot&daf=2a/.test(await page.getAttribute('#fc-open', 'href'))
);
ok('address keeps the chart', /ref=daf%3ABerakhot%3A2a/.test(page.url()));
const role = page.getByLabel('Role in the argument');
await page.locator('.pflow-node').nth(1).focus();
await role.selectOption('Answer');
ok('roles appear in both the outline and the keyboard-accessible step',
  /\[Answer\] First answer/.test(await page.textContent('#fc-outline')) &&
  /Answer/.test(await page.locator('.pflow-node').nth(1).getAttribute('aria-label')));
await page.getByRole('button', { name: 'Undo', exact: true }).click();
ok('undo restores an unclassified legacy step', (await role.inputValue()) === '');
await page.getByRole('button', { name: 'Redo', exact: true }).click();
await page.reload();
ok('roles survive reload', /\[Answer\]/.test(await page.textContent('#fc-outline')));
const second = await ctx.newPage();
await second.goto(page.url());
await page.locator('.pflow-node').nth(2).focus();
await role.selectOption('Rejected view');
await second.locator('.pflow-node').nth(2).focus();
await second.getByLabel('Role in the argument').selectOption('Support');
ok('a stale tab reports unsaved changes and keeps its draft available',
  /unsaved/.test(await second.textContent('.personal-flow [role=alert]')) &&
  (await second.getByLabel('Role in the argument').inputValue()) === 'Support');
second.once('dialog', (d) => d.accept());
await second.click('#fc-delete');
ok('a stale tab cannot delete or overwrite the newer chart',
  /Could not delete/.test(await second.textContent('#fc-msg')) &&
  await page.evaluate(() => JSON.parse(localStorage.getItem('iyun.workspace.flow.v1'))['daf:Berakhot:2a'][2].role === 'Rejected view'));
await second.close();
await page.fill('#fc-ref', 'nonsense words');
await page.click('#fc-new button[type=submit]');
ok('unclear daf gets a plain note', /Choose one daf/.test(await page.textContent('#fc-ref-note')));
await page.fill('#fc-ref', 'Berakhot 3b');
await page.click('#fc-new button[type=submit]');
ok('exact daf opens an empty chart', /Berakhot.*3b/.test(await page.textContent('#fc-work-h')));
ok('empty outline says so', /no steps yet/.test(await page.textContent('#fc-outline')));
await page.fill('#fc-editor input[aria-label="Name for the next step"]', 'The question');
await page.keyboard.press('Enter');
ok('Enter adds the named step', /The question/.test(await page.textContent('#fc-outline')) && (await page.inputValue('#fc-editor input[aria-label="Name for the next step"]')) === '');
page.once('dialog', (d) => d.accept());
await page.click('#fc-delete');
ok('work area hides after delete', await page.locator('#fc-work').isHidden());
await page.click('#fc-list button');
page.once('dialog', (d) => d.dismiss());
await page.click('#fc-delete');
ok('cancel keeps the chart', await page.locator('#fc-work').isVisible());
page.once('dialog', (d) => d.accept());
await page.click('#fc-delete');
ok(
  'delete removes it from the list',
  /no saved charts/.test(await page.textContent('#fc-summary'))
);
ok(
  'storage holds no chart',
  (await page.evaluate(() => localStorage.getItem('iyun.workspace.flow.v1'))).indexOf('Opening') < 0
);
// a wide chart on a phone: Fit once stopped at 30% and left half the steps outside the frame (IY-T060)
await page.evaluate(() => {
  const steps = Array.from({ length: 20 }, (_, i) => ({ id: 'n' + i, segment: -1, label: 'Step ' + i, parent: i ? 'n' + Math.floor((i - 1) / 3) : null }));
  localStorage.setItem('iyun.workspace.flow.v1', JSON.stringify({ 'daf:Berakhot:2b': steps }));
});
// steps that are not wholly inside the frame, and how wide a step is drawn
const cut = () =>
  page.evaluate(() => {
    const c = document.querySelector('.pflow-canvas').getBoundingClientRect(),
      n = [...document.querySelectorAll('.pflow-node rect')].map((r) => r.getBoundingClientRect());
    return { cut: n.filter((r) => r.left < c.left - 1 || r.right > c.right + 1 || r.top < c.top - 1 || r.bottom > c.bottom + 1).length, n: n.length, w: n[0].width };
  });
await page.goto(base + '/flowchart.html?ref=daf%3ABerakhot%3A2b');
await page.waitForSelector('.pflow-node');
await page.waitForTimeout(300);
const wide = await cut();
ok('a wide chart opens with every step in the frame', wide.n === 20 && wide.cut === 0, JSON.stringify(wide));
await page.click('.pflow-canvas', { position: { x: 5, y: 5 } });
await page.click('[aria-label="Zoom out"], [title="Zoom out"]');
ok('zooming out from there never makes it bigger', (await cut()).w <= wide.w + 0.1);
await page.click('[aria-label="Fit the chart in view"], [title="Fit the chart in view"]');
ok('Fit brings every step back', (await cut()).cut === 0);
await page.evaluate(() => {
  localStorage.setItem('iyun.workspace.flow.v1', JSON.stringify({
    'daf:Shabbat:shabbat-abcdef:10b': [{ id: 'old', label: 'Saved in reader', segment: 2 }],
  }));
});
await page.goto(base + '/flowchart.html?ref=daf%3AShabbat%3A10b');
ok('the short reference opens the old reader chart and its passage',
  /Saved in reader.*reader passage 3/.test(await page.textContent('#fc-outline')));
await page.locator('.pflow-node').first().focus();
await role.selectOption('Objection');
ok('editing retains the original storage key without a duplicate',
  await page.evaluate(() => {
    const all = JSON.parse(localStorage.getItem('iyun.workspace.flow.v1'));
    return Object.keys(all).length === 1 && all['daf:Shabbat:shabbat-abcdef:10b'][0].role === 'Objection';
  }));
await page.evaluate(() => localStorage.setItem('iyun.workspace.flow.v1', '{broken'));
await role.selectOption('Answer');
ok('damaged storage cannot be replaced by an edit',
  await page.evaluate(() => localStorage.getItem('iyun.workspace.flow.v1') === '{broken') &&
  await page.isVisible('.personal-flow [role=alert]'));
const over = await page.evaluate(
  () => document.documentElement.scrollWidth - document.documentElement.clientWidth
);
ok('no sideways scroll at 375px', over <= 0, over + 'px');
ok('no script errors or failed files', errs.length === 0, errs.join(' | '));
await b.close();
srv.close();
console.log(fail ? fail + ' failed' : 'all passed');
process.exit(fail ? 1 : 0);
