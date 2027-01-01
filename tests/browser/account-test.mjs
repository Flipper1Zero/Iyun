// the account dialog and page: each form shows only its own fields, sign up asks for a role, the dialog closes after signing up and stays closed on reload, the name shows at once, and the account page changes the name and password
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
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'account-'));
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
const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1100, height: 800 } });
  const page = await ctx.newPage();
  const errors = [];
  // WebKit lists a fetch the page cancelled itself (the tab is hidden or closing while a save is in flight, the code catches it) as a page error, so its two wordings for that are ignored in WebKit only, any other page error still fails
  const webkitCancelled = /(due to access control checks\.?|^Context is stopped)$/;
  page.on('pageerror', (e) => { if (browser.browserType().name() === 'webkit' && webkitCancelled.test(e.message)) return; errors.push(e.message); console.log('    [pageerror at step ' + total + '] ' + e.message); });
  const shown = (sel) => page.evaluate((s) => { const e = document.querySelector(s); return !!e && e.offsetParent !== null && !e.closest('[hidden]'); }, sel);
  await page.goto(BASE + '/#signin');
  await page.waitForSelector('#accountDialog:not([hidden])');
  ok('#signin opens the dialog', true);
  ok('sign in shows email and password only', !(await shown('#accountName')) && (await shown('#accountEmail')) && (await shown('#accountPassword')) && !(await shown('#accountAge')) && !(await shown('#accountRoleRow')));
  ok('the address bar no longer holds #signin', (await page.evaluate(() => location.hash)) === '');
  const text = await page.innerText('#accountDialog');
  ok('no talk of running a server', !/node server|self-host|run this site/i.test(text));
  ok('terms and privacy are linked', (await page.locator('#accountDialog a[href^="terms.html"]').count()) > 0 && (await page.locator('#accountDialog a[href^="privacy.html"]').count()) > 0);
  ok('Forgot password? is offered', await shown('#accountForgot'));
  ok('its note is hidden until asked', !(await shown('#accountForgotNote')));
  await page.click('#accountForgot');
  ok('asking shows the note with a contact link', (await shown('#accountForgotNote')) && (await page.locator('#accountForgotNote a[href="contact.html"]').count()) === 1);
  await page.click('#accountSwitch');
  ok('sign up shows name, role and the age statement', (await shown('#accountName')) && (await shown('#accountRoleRow')) && (await shown('#accountAge')));
  ok('sign up has no Forgot password?', !(await shown('#accountForgot')));
  const roles = await page.locator('input[name=accountRole]').evaluateAll((l) => l.map((i) => i.value + (i.checked ? '*' : '')));
  ok('role choices: student, rebbe, learner (default)', roles.join() === 'student,rebbe,learner*', roles.join());
  await page.evaluate(() => { document.getElementById('accountClose').click(); });
  await page.evaluate(() => { location.hash = '#signup'; });
  await page.waitForSelector('#accountDialog:not([hidden])');
  ok('a #signup link opens the sign up form on a page that is already open', await shown('#accountName'));
  await page.fill('#accountName', 'Test Person');
  await page.fill('#accountEmail', 'tester@example.com');
  await page.fill('#accountPassword', 'correct horse battery');
  await page.check('input[name=accountRole][value=rebbe]');
  await page.check('#accountAge');
  await page.click('#accountSubmit');
  await page.waitForFunction(() => localStorage.getItem('iyun-ui-user'), null, { timeout: 8000 });
  await page.waitForTimeout(800);
  ok('the dialog closes after signing up', !(await shown('#accountDialog')));
  ok('the role is remembered', (await page.evaluate(() => JSON.parse(localStorage.getItem('iyun.profile.role')))) === 'rebbe');
  await page.reload({ waitUntil: 'domcontentloaded' });
  const first = await page.evaluate(() => document.querySelector('#signIn')?.textContent);
  ok('after a reload the header shows the name at once', first === 'Test Person', String(first));
  await page.waitForTimeout(1500);
  ok('and the dialog stays closed', !(await shown('#accountDialog')));
  ok('the name is still there once the account answers', (await page.textContent('#signIn')) === 'Test Person');
  // the menu under the name sits on screen, under the button, with the account page first
  await page.click('#signIn');
  await page.waitForTimeout(500);
  const menu = await page.evaluate(() => {
    const m = document.getElementById('iyAccountMenu'), b = document.getElementById('signIn');
    if (!m) return null;
    const r = m.getBoundingClientRect(), a = b.getBoundingClientRect();
    return { inside: r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, under: r.top >= a.bottom, links: [...m.querySelectorAll('[role=menuitem]')].map((x) => x.textContent), email: m.textContent.includes('tester@example.com') };
  });
  ok('the account menu opens under the button and stays on screen', !!menu && menu.inside && menu.under, JSON.stringify(menu));
  ok('it lists Account and settings, My notes, Chaburahs, Appearance, Sign out', menu && menu.links.join('|') === 'Account and settings|My notes|Chaburahs|Appearance|Sign out', JSON.stringify(menu));
  ok('it shows who is signed in', menu && menu.email);
  await page.click('#iyAccountMenu a[href="account.html"]');
  await page.waitForSelector('#acctSignedIn:not([hidden])');
  ok('the account page shows the email and the chosen role', (await page.textContent('#acctEmail')) === 'tester@example.com' && (await page.isChecked('input[name=acctRole][value=rebbe]')));
  const gap = await page.evaluate(() => {
    const field = document.getElementById('deletePw').getBoundingClientRect(),
      button = document.getElementById('deleteBtn').getBoundingClientRect();
    return Math.round(button.top - field.bottom);
  });
  ok('the delete button has clear space under the password field', gap >= 8, gap + ' px');
  await page.fill('#acctName', 'Tester Two');
  await page.click('#acctNameForm button');
  await page.waitForFunction(() => document.getElementById('acctNameMsg').textContent === 'Saved.');
  ok('a new name is saved and shown in the header', (await page.textContent('#signIn')) === 'Tester Two');
  await page.fill('#acctPwOld', 'not the password');
  await page.fill('#acctPwNew', 'another long one');
  await page.click('#acctPwForm button');
  await page.waitForFunction(() => /incorrect/.test(document.getElementById('acctPwMsg').textContent));
  ok('a wrong current password is refused', true);
  await page.fill('#acctPwOld', 'correct horse battery');
  await page.click('#acctPwForm button');
  await page.waitForFunction(() => document.getElementById('acctPwMsg').textContent === 'Password changed.');
  ok('the password changes with the right one', true);
  // a very long name on a phone is cut short in the header, and the menu opens and stays open there
  await page.goto(BASE + '/account.html');
  await page.waitForSelector('#acctSignedIn:not([hidden])');
  await page.fill('#acctName', 'Rabbi Yehoshua ben Chananya of Peki’in the Teacher');
  await page.click('#acctNameForm button');
  await page.waitForFunction(() => document.getElementById('acctNameMsg').textContent === 'Saved.');
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(BASE + '/');
  await page.waitForTimeout(1200);
  ok(
    'a long name does not push the page wider than a phone',
    await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)
  );
  await page.click('#signIn');
  await page.waitForTimeout(500);
  ok('the account menu stays open after a tap on a phone', (await page.locator('#iyAccountMenu').count()) === 1);
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto(BASE + '/');
  await page.waitForTimeout(1200);
  const narrow = await page.evaluate(() => {
    const a = document.querySelector('[data-iy-mobile-signin]');
    return { text: a.textContent, href: a.getAttribute('href'), shown: a.offsetParent !== null };
  });
  ok('on the narrowest phones the link row offers the Account page', narrow.text === 'Account' && narrow.href === 'account.html' && narrow.shown, JSON.stringify(narrow));
  await page.setViewportSize({ width: 1100, height: 800 });
  // pages that never load the account script (About, Contact, Terms, the practice pages) still open the name menu, the first tap loads it
  for (const staticPage of ['contact.html', 'about.html', 'glossary.html']) {
    await page.goto(BASE + '/' + staticPage);
    await page.waitForTimeout(500);
    await page.click('#signIn');
    await page.waitForSelector('#iyAccountMenu', { timeout: 5000 }).catch(() => {});
    ok('the name menu opens on ' + staticPage, (await page.locator('#iyAccountMenu').count()) === 1);
  }
  await page.evaluate(() => localStorage.setItem('iyun-ui-user', 'Someone Else'));
  const ctx2 = await browser.newContext({ serviceWorkers: 'block' });
  const p2 = await ctx2.newPage();
  await p2.goto(BASE + '/');
  await p2.evaluate(() => localStorage.setItem('iyun-ui-user', 'Ghost'));
  await p2.reload();
  await p2.waitForTimeout(1500);
  ok('a remembered name with no real session goes back to Sign in', (await p2.textContent('#signIn')) === 'Sign in', await p2.textContent('#signIn'));
  await ctx2.close();
  // the contact page sends a message with its kind and refuses one that is too short
  await page.goto(BASE + '/contact.html');
  await page.waitForSelector('#contactForm');
  const kinds = await page.$$eval('#contactKind option', (o) => o.map((x) => x.value));
  ok('the contact page offers the kinds of message', kinds.join() === 'question,bug,suggestion,account,safety,parent-school,other', kinds.join());
  await page.fill('#contactMsg', 'short');
  await page.click('#contactSend');
  ok('a message that is too short is refused in words', /few words/.test(await page.textContent('#contactStatus')));
  await page.selectOption('#contactKind', 'bug');
  await page.fill('#contactMsg', 'The audio waveform does not show on one file.');
  const sent = page.waitForResponse((r) => r.url().endsWith('/api/contact') && r.request().method() === 'POST');
  await page.click('#contactSend');
  const answered = (await sent).ok();
  // the page writes its thanks after the answer arrives, so wait for the words rather than read them at once
  const thanked = await page.waitForFunction(() => /Sent/.test(document.getElementById('contactStatus').textContent), null, { timeout: 5000 }).then(() => true, () => false);
  ok('a message is sent and thanked', answered && thanked);
  ok('the footer links to the contact page on every page', (await page.locator('.foot a[href="contact.html"]').count()) === 1);
  // the chavruta page sends people to this form and an invite is not lost on the way
  {
    const guest = await browser.newContext({ serviceWorkers: 'block' }), g = await guest.newPage();
    await g.goto(BASE + '/chavruta.html?join=abc-123');
    await g.click('#chavSignUp');
    await g.waitForSelector('#accountDialog:not([hidden])');
    ok('signing up from the chavruta page opens the sign-up form', await g.isVisible('#accountName'));
    await g.fill('#accountName', 'Invited Person');
    await g.fill('#accountEmail', 'invited@example.test');
    await g.fill('#accountPassword', 'correct horse battery');
    await g.check('#accountAge');
    const joined = g.waitForRequest((r) => /\/api\/rooms\/join/.test(r.url()), { timeout: 15000 }).then((r) => r.postData() || '', () => '');
    await g.click('#accountSubmit');
    await g.waitForSelector('#app:not([hidden])', { timeout: 15000 });
    ok('and comes back to it, signed in', new URL(g.url()).pathname === '/chavruta.html');
    ok('with the invite still used', (await joined).includes('abc-123'), await joined);
    await guest.close();
    const other = await browser.newContext({ serviceWorkers: 'block' }), o = await other.newPage();
    await o.goto(BASE + '/chavruta.html?join=abc-123');
    await o.waitForSelector('#chavSignIn');
    ok('the sign-in link of the header keeps the invite too', (await o.locator('a[href*="join%3Dabc-123"][href$="#signin"]').count()) > 1);
    await o.click('#chavSignIn');
    await o.click('#accountClose');
    ok('closing the form forgets the invite', !o.url().includes('next='));
    await o.goto(BASE + '/index.html?next=' + encodeURIComponent('https://example.test/chavruta.html') + '#signin');
    await o.fill('#accountEmail', 'invited@example.test');
    await o.fill('#accountPassword', 'correct horse battery');
    await o.click('#accountSubmit');
    await o.waitForFunction(() => localStorage.getItem('iyun-ui-user'), null, { timeout: 8000 });
    await o.waitForTimeout(1000);
    ok('an address of another site is not followed after signing in', o.url().startsWith(BASE));
    await other.close();
  }
  ok('no script errors', errors.length === 0, errors.join(' | '));
  await ctx.close();
} finally {
  await browser.close();
  srv.kill();
}
console.log(`\n${total - failed}/${total} checks passed${failed ? ', ' + failed + ' FAILED' : ''}`);
process.exit(failed ? 1 : 0);
