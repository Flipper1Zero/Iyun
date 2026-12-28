// Run with node tests/browser/library-review-test.mjs after installing Playwright.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH || undefined});
try {
  const page = await browser.newPage({viewport: {width: 375, height: 812}});
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const books = { Genesis: 'gen', 'Rashi on Genesis': 'rashi', Other: 'other', Hidden: 'hidden', Slow: 'slow' };
  const sample = {
    outline: [{id: '1', i: 0}, {id: '2', i: 1}],
    he: [['א','ב','ג'],['ד']], en: [['One','','Three'],['Four']],
    heV: {title: 'Source'}, enV: {title: 'Translation'},
  };
  const files = {
    'texts/names.json': {books, names: {Bereishit: {title: 'Genesis'}}, commentaries: {Genesis: ['Rashi on Genesis']}},
    'texts/rights-manifest.json': {books: {
      gen: {action:'ship', en:{edition:'Translation'}}, rashi: {action:'strip-en'},
      other: {action:'ship'}, hidden: {action:'withhold'},
    }},
    'annotations/index.json': {total:{draft:5349,reviewed:0,missing:0}, tractates:[], queue:[]},
    'annotations/review-state.json': {},
    'texts/b/gen.json': sample,
    'texts/b/slow.json': sample,
    'texts/b/rashi.json': {outline:[{id:'Part',pk:['Part']}],parts:{Part:'sub'},enWithheld:true},
    'texts/b/sub.json': {he:{Part:['א']}},
    'texts/b/other.json': {outline:[{id:'1',all:1}],he:Array(60).fill('א')},
  };
  let resume;
  const blocked = new Promise(resolve => { resume = resolve; });
  await page.route('**/*', async route => {
    const name = new URL(route.request().url()).pathname.slice(1);
    if (name === 'texts/b/slow.json') await blocked;
    if (Object.hasOwn(files,name)) return route.fulfill({json:files[name]});
    if (['review.html','review.css','review.js','catalog.js','catalog-directories.js','library.js'].includes(name)) {
      const dir = name.endsWith('js') ? 'js' : name.endsWith('css') ? 'styles' : 'pages';
      return route.fulfill({path:new URL('../../src/' + dir + '/' + name, import.meta.url).pathname});
    }
    return route.fulfill({status:404});
  });
  const el = id => page.locator('#lib' + id);
  const visit = async () => {
    await page.goto('http://localhost/review.html');
    await el('Tools').locator('summary').click();
    await el('Book').locator('option').nth(4).waitFor({state:'attached'});
  };
  await visit();
  assert.match(await page.locator('#overallText').innerText(), /0 reviewed by a person .*5349/);
  assert.match(await el('Totals').innerText(), /4 titles.*1 English listed.*1 No English listed.*1 English withheld.*1 Availability unknown/);
  await el('Query').fill('bereishit');
  assert.equal(await el('Book').locator('option').count(),2);
  await el('Book').selectOption('Genesis');
  await page.getByText('Three',{exact:true}).waitFor();
  assert.match(await el('Counts').innerText(), /2 with both texts.*1 without English/);
  await el('Gaps').check();
  assert.equal(await el('Pairs').locator('article').count(),1);
  await el('Pairs').locator('summary').click();
  await page.locator('textarea').fill('Check the second line');
  await el('Gaps').uncheck();
  const download = page.waitForEvent('download');
  await page.getByText('Download issue report').click();
  const report = JSON.parse(fs.readFileSync(await (await download).path(),'utf8'));
  assert.equal(report.line,2);
  assert.equal(report.title,'Genesis');
  assert.equal(report.pairSha256,createHash('sha256').update(JSON.stringify(['ב',''])).digest('hex'));
  assert.equal(report.note,'Check the second line');
  assert.ok(!JSON.stringify(report).includes('ב'));
  await el('Next').click();
  await page.getByText('Four',{exact:true}).waitFor();
  await el('Query').fill('');
  const started = page.waitForRequest('**/slow.json');
  await el('Book').selectOption('Slow');
  await started;
  await el('Group').selectOption('Commentaries');
  await el('Book').selectOption('Rashi on Genesis');
  await el('Pairs').getByText('English withheld').waitFor();
  const finished = page.waitForResponse('**/slow.json');
  resume();
  await finished;
  assert.match(await el('Status').innerText(), /Rashi on Genesis/);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await el('Group').selectOption('');
  await el('Filter').selectOption('missing');
  await el('Book').selectOption('Other');
  await el('More').click();
  assert.equal(await el('Pairs').locator('article').count(),50);
  delete files['texts/rights-manifest.json'];
  delete files['texts/names.json'].books.Hidden;
  await visit();
  assert.match(await el('Totals').innerText(), /4 Availability unknown/);
  assert.deepEqual(errors,[]);
  console.log('Library review browser checks passed');
} finally {
  await browser.close();
}
