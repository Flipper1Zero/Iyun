// the daily cards open the text, every icon is its own, the featured pages look like a daf, a chumash page and a rambam page, and the library has no filter box and fits the screen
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
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'home-'));
const srv = spawn(process.execPath, ['server.js'], { cwd: root, env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', IYUN_DATA_DIR: data }, stdio: 'ignore' });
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
// WebKit reports a request cancelled by navigation as a page error, which says nothing about the page
const webkitCancelled = /(due to access control checks\.?|^Context is stopped)$/;
const keepError = (m) => !(process.env.IYUN_BROWSER === 'webkit' && webkitCancelled.test(m));
const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => keepError(e.message) && errors.push(e.message));
  await page.goto(BASE + '/');
  await page.waitForFunction(() => document.querySelector('.stack-card [data-preview].is-ready'));
  ok('the tab title is just Iyun', (await page.title()) === 'Iyun', await page.title());
  ok('the skip link is off the page until a key reaches it', await page.locator('.skip-link').evaluate((a) => a.getBoundingClientRect().bottom <= 0));
  await page.keyboard.press('Tab');
  ok('and it shows when keyboard focus lands on it', await page.locator('.skip-link').evaluate((a) => document.activeElement === a && a.getBoundingClientRect().top >= 0));
  ok('first visit shows no tour card and no Take a tour button while the tour is unfinished', await page.locator('#tourWelcome').count() === 0 && !(await page.locator('#startTour').isVisible()));
  await page.goto(BASE + '/index.html?tour=1');
  await page.locator('input[name="tour-role"][value="rebbe"]').check();
  ok('tour opens with role choice', await page.locator('#iyunTour').isVisible());
  await page.locator('#iyunTour .tour-next').click();
  ok('tour highlights search', await page.locator('#heroSearch.tour-highlight').count() === 1);
  await page.locator('#iyunTour').getByRole('button', {name:'Back',exact:true}).click();
  ok('tour back retains role', await page.locator('input[name="tour-role"][value="rebbe"]').isChecked());
  ok('one way out of the tour on a step', await page.locator('#iyunTour button').filter({hasText:/skip|end|close/i}).count() === 1);
  await page.locator('#iyunTour').getByRole('button',{name:'Skip tour'}).click();
  ok('tour skip restores home', await page.locator('#iyunTour').count() === 0 && await page.locator('#homePage').evaluate(n=>!n.inert));
  await page.goto(BASE + '/');
  ok('the tour card stays off after the tour was skipped', await page.locator('#tourWelcome').count() === 0);
  const desktop = await ctx.newPage();
  await desktop.goto(BASE + '/index.html?tour=1&role=student');
  await desktop.locator('#iyunTour .tour-next').click();
  await desktop.getByRole('button',{name:'Try search',exact:true}).click();
  ok('desktop tour opens real search results', await desktop.locator('#siteSearch').isVisible() && await desktop.locator('#searchResults').textContent().then(s=>/Berakhot/i.test(s)));
  await desktop.locator('#iyunTour .tour-next').click();
  await desktop.locator('#iyunTour .tour-next').click();
  const preview = await desktop.locator('#stackStatus').textContent();
  await desktop.getByRole('button',{name:'Next sefer preview',exact:true}).click();
  ok('desktop tour changes the real sefer preview', preview !== await desktop.locator('#stackStatus').textContent());
  await desktop.locator('#iyunTour .tour-next').click();
  await desktop.locator('#iyunTour').getByRole('button',{name:'Talmud',exact:true}).click();
  ok('desktop tour browses the actual library', await desktop.locator('#libraryTabs button.active').textContent() === 'Talmud');
  await desktop.locator('#iyunTour .tour-next').click();
  await desktop.locator('#iyunTour .tour-next').click();
  await desktop.waitForURL(/gemara\.html/);
  await desktop.waitForFunction(() => !document.querySelector('#iyunTour .tour-next')?.disabled);
  for(let i=0;i<6;i++) await desktop.locator('#iyunTour .tour-next').click();
  ok('desktop student completes reader tour', /Ready to learn/.test(await desktop.locator('#tourTitle').textContent()));
  await desktop.locator('#iyunTour .tour-next').click();
  await desktop.waitForURL(/index\.html$/);
  await desktop.close();
  const demo = await ctx.newPage();
  await demo.setViewportSize({width:390,height:844});
  const demoErrors = [];
  demo.on('pageerror', e=>keepError(e.message) && demoErrors.push(e.message));
  const snapshot = () => demo.evaluate(() => Object.entries(localStorage).filter(([k])=>/^iyun\.(progress\.|recent|history|reader\.pos|reader\.pane|daf\.(prefs|notes|highlights|marks)|workspace\.flow|chazarah)/.test(k)).sort());
  await demo.goto(BASE + '/index.html?tour=1&step=5&role=rebbe');
  const before = await snapshot();
  await demo.locator('#iyunTour .tour-next').click();
  await demo.waitForURL(/gemara\.html/);
  await demo.waitForSelector('#colMain .w');
  await demo.waitForFunction(() => !document.querySelector('#iyunTour .tour-next')?.disabled);
  ok('tour opens actual Gemara in phone view', await demo.locator('#iyunTour').isVisible());
  await demo.locator('#iyunTour .tour-next').click();
  await demo.getByRole('button',{name:'Try Rashi',exact:true}).click();
  ok('Rashi demo gives feedback', /Rashi/.test(await demo.locator('.tour-practice-status').textContent()));
  await demo.getByRole('button',{name:'Try Tosafot',exact:true}).click();
  await demo.locator('#iyunTour .tour-next').click();
  await demo.getByRole('button',{name:'Next phrase',exact:true}).click();
  ok('phrase exercise runs', /Moved/.test(await demo.locator('.tour-practice-status').textContent()));
  await demo.getByRole('button',{name:'Look up a word',exact:true}).click();
  await demo.waitForFunction(() => document.querySelector('.tour-practice-status')?.textContent.includes('Dictionary lookup:'));
  ok('dictionary demo shows a real glossary definition for a word on this daf', await demo.evaluate(() => {
    const result = document.querySelector('.tour-practice-status').textContent;
    return [...document.querySelectorAll('#colMain .w')].some(w => {
      const entry = window.IYUN_GLOSSARY.find(w.textContent);
      return entry && result.includes(w.textContent.trim() + ' — ' + entry.en);
    });
  }));
  await demo.waitForFunction(() => ![...document.querySelectorAll('#iyunTour button')].find(b => b.textContent === 'Look up a word')?.disabled);
  await demo.locator('#iyunTour .tour-next').click();
  await demo.getByRole('button',{name:'Highlight a word',exact:true}).click();
  ok('actual daf has a temporary highlight', await demo.locator('#colMain .w[data-hl="yellow"]').count() > 0);
  await demo.locator('#iyunTour .tour-next').click();
  await demo.getByRole('button',{name:'Plan a shiur question'}).click();
  ok('rebbe exercise supplies teaching prompt', /question/.test(await demo.locator('#iyunTour textarea').inputValue()));
  await demo.locator('#iyunTour textarea').fill('My practice note');
  ok('practice note reaches the actual reader editor', await demo.locator('#notes').inputValue() === 'My practice note');
  await demo.getByRole('button',{name:'Save practice note',exact:true}).click();
  await demo.getByRole('button',{name:'Try a flowchart',exact:true}).click();
  await demo.locator('#iyunTour').getByRole('button',{name:'Add this passage',exact:true}).click();
  await demo.getByRole('button',{name:'Make a practice Chazarah card',exact:true}).click();
  await demo.getByRole('button',{name:'Reveal practice answer',exact:true}).click();
  ok('Chazarah exercise reveals the answer', /evening Shema/.test(await demo.locator('.tour-practice-status').textContent()));
  await demo.locator('#iyunTour .tour-next').click();
  await demo.locator('#iyunTour .tour-next').click();
  ok('teacher tour ending', await demo.locator('#tourTitle').textContent() === 'Ready to teach');
  ok('demo leaves real study storage unchanged', JSON.stringify(before) === JSON.stringify(await snapshot()));
  await demo.locator('#iyunTour .tour-next').click();
  await demo.waitForURL(/index\.html$/);
  ok('finish returns to normal home without reopening tour', await demo.locator('#iyunTour').count() === 0);
  ok('no errors during demo', demoErrors.length === 0, demoErrors.join(' | '));
  await demo.close();
  // A direct tool link must not start ordinary study tools in the demo or migrate real cards.
  const isolated = await browser.newContext({ serviceWorkers:'block', viewport:{width:390,height:844} });
  const direct = await isolated.newPage();
  await direct.goto(BASE + '/index.html');
  await direct.evaluate(() => {
    localStorage.setItem('iyun.workspace.reader.v1', JSON.stringify({width:500, layouts:[{name:'My layout',settings:{width:500}}]}));
    localStorage.setItem('iyun.daf.quiz.v1','{}');
  });
  const isolatedBefore = await direct.evaluate(() => Object.entries(localStorage).filter(([k])=>/^(iyun\.workspace\.reader|iyun\.daf\.quiz|iyun\.chazarah)/.test(k)).sort());
  await direct.goto(BASE + '/gemara.html?tractate=Berakhot&daf=2a&tour=1&role=student&tool=touchquiz');
  await direct.waitForFunction(() => !document.querySelector('#iyunTour .tour-next')?.disabled);
  ok('direct tool query does not open normal TouchQuiz in demo', await direct.locator('#toolPanel').evaluate(n=>n.hidden));
  ok('direct demo leaves real workspace and card storage unchanged', JSON.stringify(isolatedBefore) === JSON.stringify(await direct.evaluate(() => Object.entries(localStorage).filter(([k])=>/^(iyun\.workspace\.reader|iyun\.daf\.quiz|iyun\.chazarah)/.test(k)).sort())));
  await direct.locator('#iyunTour .tour-next').click();
  await direct.locator('#iyunTour .tour-next').click();
  // Simulate an outstanding dictionary request; a previous step cannot close a new one.
  await direct.evaluate(() => {
    const close = window.IYUN_LEX.close;
    window.demoCloseCount = 0;
    window.IYUN_LEX.close = () => { window.demoCloseCount++; close(); };
    window.IYUN_LEX.show = () => new Promise(resolve => { window.finishDemoLookup = resolve; });
  });
  await direct.getByRole('button',{name:'Look up a word',exact:true}).click();
  await direct.waitForFunction(() => !!window.finishDemoLookup);
  await direct.locator('#iyunTour .tour-next').click();
  const closes = await direct.evaluate(() => window.demoCloseCount);
  await direct.evaluate(() => window.finishDemoLookup());
  await direct.waitForTimeout(100);
  ok('late dictionary lookup does not close the next step overlay', closes === await direct.evaluate(() => window.demoCloseCount));
  await isolated.close();
  const daily = await page.$$eval('.daily-item', (l) => l.map((a) => ({ href: a.getAttribute('href'), icon: a.querySelector('.meta use')?.getAttribute('href') || 'file:' + a.querySelector('.meta .meta-icon')?.dataset.icon })));
  ok('the daily cards go straight to the text', daily.length === 3 && daily.every((d) => /^(book|gemara)\.html\?/.test(d.href)), JSON.stringify(daily));
  ok('each daily card has its own icon', new Set(daily.map((d) => d.icon)).size === 3, JSON.stringify(daily.map((d) => d.icon)));
  const spines = await page.$$eval('.category .book-spine', (l) => l.map((s) => s.style.getPropertyValue('--book-color').trim()));
  const hue = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    if (!d) return 0;
    const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return (h * 60 + 360) % 360;
  };
  const hues = spines.map(hue);
  let closest = 360;
  for (let i = 0; i < hues.length; i++) for (let j = i + 1; j < hues.length; j++) closest = Math.min(closest, Math.abs(hues[i] - hues[j]) > 180 ? 360 - Math.abs(hues[i] - hues[j]) : Math.abs(hues[i] - hues[j]));
  ok('the eight sefarim spines are different colours, no two within 20 degrees of hue', spines.length === 8 && new Set(spines).size === 8 && closest >= 20, spines.join() + ' closest ' + Math.round(closest));
  const maskLoaded = await page.evaluate(async () => {
    const names = [...document.querySelectorAll('.meta-icon')].map((n) => getComputedStyle(n).getPropertyValue('--icon').trim());
    const sizes = await Promise.all(names.map((u) => new Promise((r) => { const i = new Image(); i.onload = () => r(i.naturalWidth); i.onerror = () => r(0); i.src = u.replace(/^url\(["']?|["']?\)$/g, ''); })));
    return { names, sizes };
  });
  ok('the Mishnah, Gemara and Torah cards use the three drawn icons, and all files load', maskLoaded.names.length === 3 && maskLoaded.sizes.every((w) => w > 0), JSON.stringify(maskLoaded));
  const tools = await page.$$eval('.tool use', (l) => l.map((u) => u.getAttribute('href')));
  ok('every study tool has its own icon', tools.length === 6 && new Set(tools).size === 6, tools.join());
  ok('the gemara card has the three columns of a daf and Rashi script', (await page.locator('.daf-page .daf-tos, .daf-page .daf-gem, .daf-page .daf-ras').count()) >= 3);
  ok('the daf runs its commentary under the Gemara', (await page.locator('.daf-low').count()) === 2);
  await page.waitForFunction(() => document.querySelector('.daf-gem p').textContent.length > 120);
  // Only the visible preview should request its books on an idle homepage.
  const idle = await ctx.newPage();
  await idle.goto(BASE + '/index.html');
  await idle.waitForFunction(() => document.querySelector('.daf-gem p').textContent.length > 120);
  await idle.waitForTimeout(4200);
  const hidden = await idle.evaluate(() => {const b=window.IYUN_LIB;return ['Genesis','Rashi on Genesis','Mishneh Torah, Foundations of the Torah'].filter(t=>b.books.has(t));});
  ok('idle home does not fetch books for hidden previews', hidden.length===0,hidden.join());
  await idle.click('.stack-card[data-depth="0"] .stack-hit');
  await idle.waitForFunction(() => window.IYUN_LIB.books.has('Genesis'));
  await idle.waitForFunction(() => document.querySelectorAll('.chumash-he .vnum').length >= 3);
  ok('selected preview still loads real Chumash text',true);
  await idle.close();
  ok('the daf shows real text from the library', true);
  await page.click('.stack-card[data-depth="0"] .stack-hit');
  await page.waitForTimeout(700);
  ok('the Chumash card shows Hebrew with verse numbers beside the translation', (await page.locator('.chumash-he .vnum').count()) >= 3 && (await page.locator('.chumash-en p').count()) >= 3);
  await page.click('.stack-card[data-depth="0"] .stack-hit');
  await page.waitForTimeout(700);
  ok('the Rambam card shows the book, chapter and lettered halachot', (await page.locator('.rambam-head .mini-title').count()) === 1 && (await page.locator('.rambam-list li').count()) >= 2);
  // clicking through the deck used to move the page: the text of the next card arrived after it came forward and made the deck taller
  {
    const jump = await ctx.newPage();
    await jump.goto(BASE + '/index.html');
    await jump.waitForFunction(() => document.querySelector('.daf-gem p').textContent.length > 120);
    await jump.waitForTimeout(800);
    const tops = [];
    for (let i = 0; i < 4; i++) {
      tops.push(await jump.evaluate(() => Math.round(document.getElementById('daily').getBoundingClientRect().top + scrollY)));
      await jump.click('.stack-card[data-depth="0"] .stack-hit');
      await jump.waitForTimeout(900);
    }
    ok('clicking through the featured cards does not move the page below them', tops.every((t) => Math.abs(t - tops[0]) <= 1), tops.join());
    await jump.close();
  }
  ok('the search box has no explanation text under it', (await page.evaluate(() => { document.getElementById('heroInput').value = ''; window.IYUN_OPEN_SEARCH(''); return document.getElementById('searchHint').textContent; })) === '');
  await page.keyboard.press('Escape');
  await page.fill('#heroInput', 'Berakhot');
  await page.press('#heroInput', 'Enter');
  await page.waitForTimeout(400);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  ok('closing the search leaves the home box empty', (await page.inputValue('#heroInput')) === '', await page.inputValue('#heroInput'));
  ok('closing the search puts focus back in the home box', (await page.evaluate(() => document.activeElement?.id)) === 'heroInput', await page.evaluate(() => document.activeElement?.id || document.activeElement?.tagName));
  await page.click('#browseAll');
  await page.waitForSelector('#library:not([hidden])');
  const wasSize = page.viewportSize();
  await page.setViewportSize({ width: 2000, height: 900 });
  await page.waitForTimeout(200);
  const strip = await page.evaluate(() => { const t = document.getElementById('libraryTabs'); return { scroll: t.scrollWidth, client: t.clientWidth }; });
  ok('library tabs are not cut off when the screen is wide', strip.scroll <= strip.client, JSON.stringify(strip));
  await page.setViewportSize(wasSize);
  await page.click('#libraryTabs button:has-text("Tanach")');
  await page.waitForTimeout(300);
  const groupNames = await page.$$eval('#library .book-group h2', (e) => e.map((x) => x.textContent));
  ok('the first group of Tanach is called Chumash', groupNames[0] === 'Chumash' && !groupNames.includes('Torah'), groupNames.join(','));
  for (const tab of ['Tanach', 'Talmud', 'Halacha']) {
    await page.click('#libraryTabs button:has-text("' + tab + '")');
    await page.waitForTimeout(300);
    const m = await page.evaluate(() => {
      const lib = document.getElementById('library');
      return { filter: !!lib.querySelector('input[type=search]'), over: lib.scrollWidth > lib.clientWidth, tall: lib.scrollHeight - lib.clientHeight, lone: [...lib.querySelectorAll('.book-col')].filter((c) => !c.children.length).length };
    });
    ok(tab + ': no filter box, nothing runs sideways, no empty column', !m.filter && !m.over && m.lone === 0, JSON.stringify(m));
    ok(tab + ': the whole list fits within 160 px of the screen', m.tall <= 160, String(m.tall));
  }
  await page.click('#libraryTabs button:has-text("Talmud")');
  const bar = await page.evaluate(() => { const s = document.querySelector('.library-subtabs'); return s ? s.getBoundingClientRect().height : 0; });
  ok('the Bavli / Yerushalmi switch is slim', bar > 0 && bar < 40, String(bar));
  // the appearance panel slides in and slides out, with the x leaving by the same road as escape
  await page.goto(BASE + '/');
  await page.waitForSelector('.foot [data-iy-appearance]');
  await page.click('.foot [data-iy-appearance]');
  await page.waitForSelector('#settingsDialog[open]');
  ok('Appearance slides in when it opens', await page.evaluate(() => document.getElementById('settingsDialog').getAnimations().length > 0));
  await page.waitForTimeout(600);
  await page.click('#settingsDialog .modal-head .iconbutton');
  const leaving = await page.evaluate(() => { const d = document.getElementById('settingsDialog'); return d.open && d.classList.contains('closing') && d.getAnimations().length > 0; });
  ok('pressing X slides it out first, it is still on screen for a moment', leaving);
  await page.waitForFunction(() => !document.getElementById('settingsDialog').open, null, { timeout: 3000 });
  ok('and then it is closed', true);
  await page.click('.foot [data-iy-appearance]');
  await page.waitForSelector('#settingsDialog[open]');
  await page.waitForTimeout(600);
  await page.keyboard.press('Escape');
  ok('Escape also slides it out', await page.evaluate(() => { const d = document.getElementById('settingsDialog'); return d.open && d.classList.contains('closing'); }));
  await page.waitForFunction(() => !document.getElementById('settingsDialog').open, null, { timeout: 3000 });
  // with motion switched off it closes at once
  const reduced = await browser.newContext({ serviceWorkers: 'block', reducedMotion: 'reduce' });
  const rp = await reduced.newPage();
  await rp.goto(BASE + '/');
  await rp.click('.foot [data-iy-appearance]');
  await rp.waitForSelector('#settingsDialog[open]');
  await rp.click('#settingsDialog .modal-head .iconbutton');
  ok('with reduced motion asked for it closes at once', await rp.evaluate(() => !document.getElementById('settingsDialog').open));
  await reduced.close();
  // the library starts at the first section on every plain press, and only a tile picks another one
  await page.goto(BASE + '/');
  await page.click('#browseAll');
  await page.waitForSelector('#library:not([hidden])');
  const activeTab = () => page.evaluate(() => document.querySelector('#libraryTabs button.active')?.textContent.trim());
  await page.click('#libraryTabs button:has-text("Talmud")');
  ok('the Talmud tab can be opened', (await activeTab()) === 'Talmud');
  await page.click('#menuClose');
  ok('closing the library puts focus back on the button that opened it', (await page.evaluate(() => document.activeElement?.id)) === 'browseAll', await page.evaluate(() => document.activeElement?.id || document.activeElement?.tagName));
  await page.click('.iy-head a[href="index.html#library"]');
  await page.waitForSelector('#library:not([hidden])');
  ok('pressing Library in the header starts at the first section, not the last one', (await activeTab()) === 'Tanach', await activeTab());
  await page.click('#libraryTabs button:has-text("Halacha")');
  await page.click('#menuClose');
  await page.click('#browseAll');
  ok('Browse library starts at the first section too', (await activeTab()) === 'Tanach', await activeTab());
  await page.click('#menuClose');
  await page.locator('.category', { hasText: 'Chassidus' }).click();
  ok('a category tile opens the section with the same name', (await activeTab()) === 'Chassidus', await activeTab());
  const tabNames = await page.$$eval('#libraryTabs button', (bs) => bs.map((b) => b.textContent.trim()));
  await page.click('#menuClose');
  const tileNames = await page.$$eval('.category strong', (ss) => ss.map((s) => s.textContent.trim()));
  ok('every shelf on the home page has a library tab spelled the same', tileNames.every((n) => tabNames.includes(n)), tileNames.join() + ' | ' + tabNames.join());
  // a language change exchanges the primary and secondary labels, without exchanging the destinations
  await page.evaluate(() => window.IYUN_I18N.set('he'));
  ok('all eight shelves switch languages', await page.$$eval('.category', nodes => nodes.length === 8 && nodes.every(n => n.querySelector('strong').lang === 'he' && n.querySelector('small').lang === 'en')));
  await page.evaluate(() => window.IYUN_I18N.set('en'));
  await page.goto(BASE + '/book.html?name=Baal%20Shem%20Tov%20Al%20Hatorah&category=Chasidut');
  await page.waitForSelector('#readerMenuToggle');
  const beforePicker = page.url();
  await page.click('#readerMenuToggle');
  await page.waitForSelector('#library:not([hidden])');
  await page.waitForSelector('#libraryTabs .active');
  ok('the Chassidus shelf opens over this book', page.url() === beforePicker && (await activeTab()) === 'Chassidus', await activeTab());
  await page.fill('.library-picker input', 'Likutei Amarim');
  await page.locator('.picker-body button').filter({hasText:/Likutei Amarim|Tanya/}).first().click();
  const section = page.locator('.picker-body a[aria-label*="Part I;"][aria-label$=", 46"]').first();
  await section.waitFor();
  ok('only the section number repeats and its full reference still opens', await section.innerText() === '46' && new URL(await section.getAttribute('href'), BASE).searchParams.get('ref').endsWith(', 46'));
  await page.goto(BASE + '/gemara.html?tractate=Berakhot&daf=2a');
  await page.waitForSelector('#readerMenuToggle');
  await page.click('#readerMenuToggle');
  await page.waitForSelector('#library:not([hidden])');
  await page.waitForSelector('#libraryTabs .active');
  ok('the Talmud shelf opens over the daf', page.url().includes('gemara.html') && (await activeTab()) === 'Talmud', await activeTab());
  // ml-62: the mishneh torah folder lists its volumes under the fourteen books, by their own names with the hebrew beside them, and none spills out of its tile on a phone
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(BASE + '/index.html#library=Halacha');
  await page.waitForSelector('.book-button');
  const tabSeen = await page.evaluate(() => { const s = document.getElementById('libraryTabs'), a = s.querySelector('.active').getBoundingClientRect(), r = s.getBoundingClientRect(); return a.left >= r.left - 1 && a.right <= r.right + 1; });
  ok('on a phone the chosen library tab is in view in the tab strip', tabSeen);
  await page.evaluate(() => [...document.querySelectorAll('.book-button')].find((b) => b.textContent.trim().startsWith('Mishneh Torah')).click());
  await page.waitForSelector('.detail-grid.volumes a');
  const mt = await page.evaluate(() => ({
    heads: [...document.querySelectorAll('.detail-section h3')].map((h) => h.textContent),
    first: document.querySelector('.detail-grid.volumes a span')?.textContent,
    teshuvah: [...document.querySelectorAll('.detail-grid.volumes a')].some((a) => a.firstChild.textContent === 'Repentance'),
    he: !!document.querySelector('.detail-grid.volumes .volume-he[lang="he"]'),
    spill: [...document.querySelectorAll('.detail-grid.volumes a')].filter((a) => a.scrollWidth > a.clientWidth + 1).length,
  }));
  ok('the Mishneh Torah folder is split into its books', mt.heads.length >= 14 && mt.heads.includes('Sefer Madda') && mt.heads.includes('Sefer Shoftim'), mt.heads.join());
  ok('its volumes drop the repeated "Mishneh Torah," in front', !!mt.teshuvah && !/^Mishneh Torah/.test(mt.first || ''), mt.first);
  ok('its volumes show their Hebrew titles', mt.he);
  ok('no volume name spills out of its tile on a phone', mt.spill === 0, String(mt.spill));
  ok('no script errors', errors.length === 0, errors.join(' | '));
  // if-035: a book whose chapters are named "Text, 1" in the data shows "Chapter 1", not the raw label
  const chap = await ctx.newPage();
  await chap.goto(BASE + '/book.html?name=Mesillat%20Yesharim&category=Musar&ref=3');
  await chap.waitForSelector('#sectionsList a');
  await chap.waitForFunction(() => /Chapter 3/.test(document.title));
  ok('Mesillat Yesharim chapters carry their titles', (await chap.$$eval('#sectionsList a', (a) => a.map((x) => x.textContent.trim()))).includes("Chapter 1: Man's Duty in the World") && /Chapter 3: The Divisions of Watchfulness/.test(await chap.title()), await chap.title());
  const chapNames = await chap.$$eval('#sectionsList a', (a) => a.map((x) => x.textContent));
  ok('chapters are listed as Chapter 1, Chapter 2 and so on', chapNames.some((n) => /^Chapter 1\b/.test(n)) && !chapNames.some((n) => /^Text, /.test(n)), chapNames.slice(0, 4).join('|'));
  ok('the title over the text names the chapter in Hebrew and never says Text (V4-105)', await chap.$eval('#bookTitle', (e) => /פרק ג׳/.test(e.textContent) && !/Text/.test(e.textContent)), await chap.$eval('#bookTitle', (e) => e.textContent));
  ok('the reference line and the tab title use the same name', /Chapter 3/.test(await chap.$eval('#reference', (e) => e.textContent)) && /Chapter 3/.test(await chap.title()) && !/Text, 3/.test(await chap.title()), await chap.title());
  // if-036: the book reader's language button says עב like the home page, not the globe glyph the chaburahs icon also used, and the size slider's markup default matches what it shows
  const langText = (await chap.$eval('#langToggle', (e) => e.textContent)).trim();
  ok('the book reader language button reads עב or EN, like the home page', langText === 'עב' || langText === 'EN', langText);
  ok('the Hebrew size slider and its number agree', (await chap.$eval('#size', (e) => e.value)) === (await chap.$eval('#sizeValue', (e) => e.textContent.trim())));
  await chap.close();
  await ctx.close();
  // capture only the throwaway anonymous browser, never the submitted screenshots or a real profile
  const shots = path.join(root, '.smoke');
  fs.mkdirSync(shots, { recursive: true });
  for (const width of [390, 1440]) for (const lang of ['en', 'he']) {
    const check = await browser.newContext({
      viewport: { width, height: 850 }, hasTouch: width === 390,
      serviceWorkers: 'block', reducedMotion: 'reduce', locale: lang === 'he' ? 'he-IL' : 'en-US',
    });
    const tab = await check.newPage();
    const issues = [];
    tab.on('pageerror', e => issues.push(e.message));
    await tab.clock.install({ time: new Date('2026-12-21T12:00:00') });
    const shot = async name => {
      const file = 'study-' + name + '-' + width + '-' + lang;
      await tab.evaluate(() => document.fonts.ready);
      const box = await tab.evaluate(() => ({
        dir: getComputedStyle(document.querySelector('.book-display, #controlCenter .daf-nav') || document.documentElement).direction,
        spill: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      }));
      ok(file + ' fits and follows the chosen language', box.dir === (lang === 'he' ? 'rtl' : 'ltr') && box.spill <= 1, JSON.stringify(box));
      await tab.screenshot({ path: path.join(shots, file + '.png'), animations: 'disabled' });
    };
    await tab.goto(BASE + '/index.html');
    await tab.evaluate(language => window.IYUN_I18N.set(language), lang);
    await tab.waitForFunction(() => document.querySelectorAll('.daily-pair bdi').length === 3);
    await tab.locator('#daily').evaluate(el => el.scrollIntoView({ block: 'start' }));
    await shot('shelves');
    await tab.goto(BASE + '/changelog.html');
    await shot('changelog');
    // an English line on a right to left page keeps its full stop at the end and stays on the right
    ok('an untranslated line reads in its own direction', await tab.evaluate(() => {
      const li = document.querySelector('.changelog li'), text = li.lastChild, range = document.createRange();
      range.setStart(text, 0); range.setEnd(text, 1);
      const first = range.getBoundingClientRect();
      range.setStart(text, text.length - 1); range.setEnd(text, text.length);
      const stop = range.getBoundingClientRect();
      return text.data.endsWith('.') && (stop.top > first.top + 5 || stop.left > first.left) &&
        (document.documentElement.dir !== 'rtl' || getComputedStyle(li).textAlign === 'right');
    }));
    await tab.goto(BASE + '/tools.html');
    await shot('tools');
    const before = tab.url();
    await tab.locator('a[href="index.html#library"]:visible').first().click();
    await tab.waitForSelector('.library-picker #libraryTabs .active');
    await shot('library');
    ok('shelf headings stand clear of the titles', await tab.$eval('.library-picker h3', h =>
      h.nextElementSibling.getBoundingClientRect().top - h.getBoundingClientRect().bottom >= 8));
    const shelves = tab.locator('.library-picker #libraryTabs');
    if (width === 1440) ok('desktop shelves fit without scrolling sideways',
      await shelves.evaluate(n => n.scrollWidth <= n.clientWidth + 1));
    const firstShelf = shelves.locator('button').first();
    await firstShelf.press('End');
    ok('End reaches the last shelf without selecting it',
      await shelves.evaluate(n => n.lastElementChild === document.activeElement && n.firstElementChild.getAttribute('aria-pressed') === 'true'));
    await tab.keyboard.press('Home');
    await tab.keyboard.press(lang === 'he' ? 'ArrowLeft' : 'ArrowRight');
    ok('arrow keys follow the direction of the shelf list',
      await shelves.evaluate(n => n.children[1] === document.activeElement));
    await tab.click('#libraryTabs [data-key=Chasidut]');
    await tab.fill('.library-picker input', 'Tanya');
    await tab.locator('.picker-body button').filter({ hasText: 'Likutei Amarim' }).click();
    const partOne = tab.locator('.picker-body a[aria-label*="Part I;"][aria-label$=", 46"]').first();
    await partOne.scrollIntoViewIfNeeded();
    ok('section links hide the shelf filter', await tab.locator('.library-picker input').isHidden());
    await shot('sections');
    await tab.locator('.picker-body button').first().click();
    const filter = tab.locator('.library-picker input');
    ok('back restores the filtered shelf and title focus',
      await filter.isVisible() && await filter.inputValue() === 'Tanya' &&
      await tab.evaluate(() => document.activeElement.matches('.picker-body button') && document.activeElement.textContent.includes('Likutei Amarim')));
    await tab.locator('#menuClose').click();
    await tab.waitForSelector('#library', { state: 'detached' });
    ok('closing the catalog preserves the tools page', tab.url() === before);
    await tab.evaluate(() => window.IYUN_SHELL.openSettings());
    await tab.selectOption('#setTheme', 'light');
    ok('preference selects have one small arrow', await tab.$$eval('#setTheme,#setDensity', list =>
      list.length === 2 && list.every(s => getComputedStyle(s).backgroundRepeat === 'no-repeat' && getComputedStyle(s).backgroundSize === '11px 7px')));
    await shot('preferences');
    await tab.goto(BASE + '/limud-yomi.html');
    await tab.waitForFunction(() => document.querySelectorAll('.ly-row bdi:not([hidden])').length === 14);
    await shot('daily');
    await tab.click('#ldNext');
    ok('the second language follows the selected date', await tab.evaluate(() => {
      const row = document.querySelector('.ly-row');
      return row.querySelector('bdi').textContent === window.IYUN_BOOK_CITE.dailyHebrew(row.querySelector('.ly-ref').textContent);
    }));
    await tab.goto(BASE + '/book.html?name=Ketubot&category=Mishnah&ref=1');
    await tab.waitForSelector('.bk-row .bk-en');
    await tab.waitForSelector('#inlineComments:enabled');
    await shot('display');
    await tab.click('#inlineComments');
    ok('inline commentary can be hidden without removing it', await tab.isHidden('.bk-extra .bk-comm') && (await tab.locator('.bk-extra .bk-comm').count()) > 0);
    await tab.click('#inlineComments');
    await tab.selectOption('#bookView', 'en');
    ok('English view keeps the paired row', await tab.isHidden('.bk-he') && await tab.isVisible('.bk-en'));
    await tab.selectOption('#bookView', 'he');
    ok('Hebrew view keeps the paired row', await tab.isVisible('.bk-he') && await tab.isHidden('.bk-en'));
    await tab.selectOption('#bookView', 'line');
    const row = tab.locator('.bk-row:not(.no-en)').nth(1);
    const translation = await row.locator('.bk-en').textContent();
    await row.locator('.word').first().click();
    ok('the strip shows exactly this row’s existing translation', await tab.isVisible('.translation-strip') && await tab.textContent('#phraseText') === translation);
    await shot('reader');
    await tab.click('#appsToggle');
    await shot('study-actions');
    ok('no empty pinned bar is shown', await tab.isHidden('#appsDrawer .workspace-pinned'));
    await tab.keyboard.press('Escape');
    await tab.waitForSelector('#appsDrawer', { state: 'hidden' });
    await tab.goto(BASE + '/gemara.html?tractate=Berakhot&daf=2a');
    await tab.waitForSelector('#colMain .w');
    if (!await tab.isVisible('#controlCenter')) await tab.click('#controlToggle');
    await tab.waitForSelector('#dafPicker');
    await shot('daf-controls');
    ok('no errors across study views', !issues.length, issues.join(' | '));
    await check.close();
  }
} finally {
  await browser.close();
  srv.kill();
}
console.log(`\n${total - failed}/${total} checks passed${failed ? ', ' + failed + ' FAILED' : ''}`);
process.exit(failed ? 1 : 0);
