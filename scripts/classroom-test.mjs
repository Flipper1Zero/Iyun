// browser test for closed classrooms (the rules themselves are in api-test.mjs): the create option only shows when the
// site enables classrooms, a student sees a read-only class with no composer, the teacher keeps controls
// run: node scripts/classroom-test.mjs   (needs the built library + playwright)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let failed = 0,
  total = 0;
function ok(name, condition, detail = '') {
  total++;
  if (!condition) failed++;
  console.log((condition ? '  ✓ ' : '  ✗ ') + name + (!condition && detail ? '  → ' + detail : ''));
}
async function start(flag) {
  const port = 8600 + Math.floor(Math.random() * 80),
    data = fs.mkdtempSync(path.join(os.tmpdir(), 'class-')),
    env = { ...process.env, PORT: String(port), HOST: '127.0.0.1', IYUN_DATA_DIR: data };
  delete env.CLASSROOMS_ENABLED;
  delete env.CO_TEACHERS_ENABLED;
  if (flag) {
    env.CLASSROOMS_ENABLED = '1';
    env.CO_TEACHERS_ENABLED = '1';
  }
  const srv = spawn(process.execPath, ['server.js'], { cwd: root, env, stdio: 'ignore' });
  const base = 'http://127.0.0.1:' + port;
  for (let i = 0; i < 50; i++) {
    try {
      if ((await fetch(base + '/api/status')).ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  return { srv, base, data };
}
const browser = await chromium.launch();
async function user(base, name) {
  const ctx = await browser.newContext({ serviceWorkers: 'block' });
  const r = await ctx.request.post(base + '/api/auth/signup', {
    data: {
      name,
      email: name + Date.now() + '@example.com',
      password: 'password-' + name,
      ageConfirmed: true,
    },
  });
  if (!r.ok()) throw new Error('signup failed for ' + name);
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  page.on('dialog', (d) => d.accept());
  return { ctx, page, api: ctx.request };
}
const servers = [];
try {
  console.log('Classrooms off (the default)');
  const off = await start(false);
  servers.push(off);
  const T0 = await user(off.base, 'teachoff');
  await T0.page.goto(off.base + '/chavruta.html');
  await T0.page.waitForSelector('#newName', { timeout: 15000 });
  ok('no closed-classroom option is offered', await T0.page.$eval('#classOpt', (e) => e.hidden));
  ok('and no collection notice', await T0.page.$eval('#classCollectNote', (e) => e.hidden));

  console.log('Classrooms on');
  const on = await start(true);
  servers.push(on);
  const T = await user(on.base, 'teacher'),
    S = await user(on.base, 'student');
  await T.page.goto(on.base + '/chavruta.html');
  await T.page.waitForSelector('#newName', { timeout: 15000 });
  // the option appears once the server's capability answer arrives, so wait for it instead of reading it the moment the form shows
  await T.page.waitForSelector('#classOpt:not([hidden])', { timeout: 20000 }).catch(() => {});
  ok('the option is offered', !(await T.page.$eval('#classOpt', (e) => e.hidden)));
  ok(
    'the join screen says what a classroom collects and links to the privacy page',
    await T.page.$eval(
      '#classCollectNote',
      (e) =>
        !e.hidden &&
        /collect/.test(e.textContent) &&
        !!e.querySelector('a[href="privacy.html#groups"]')
    )
  );
  await T.page.fill('#newName', 'Gemara 11A');
  await T.page.check('#classMode');
  await T.page.click('#createBtn');
  await T.page.waitForSelector('#room:not([hidden])', { timeout: 20000 });
  ok(
    'the room is marked as a classroom in the list',
    /classroom/.test(await T.page.textContent('#rooms'))
  );
  ok(
    'the teacher sees what students will and will not see',
    /Students see only you/.test(await T.page.textContent('#classNote'))
  );
  ok(
    'the teacher can rotate the invite code',
    !(await T.page.$eval('#rotateBtn', (e) => e.hidden))
  );
  const code = (await T.page.textContent('#inviteCode')).replace('Invite code: ', '').trim();
  await T.page.click('#rotateBtn');
  await T.page.waitForFunction(
    (old) => !document.querySelector('#inviteCode').textContent.includes(old),
    code
  );
  const code2 = (await T.page.textContent('#inviteCode')).replace('Invite code: ', '').trim();
  ok('rotating shows a new code', code2 && code2 !== code);
  await S.page.goto(on.base + '/chavruta.html');
  await S.page.waitForSelector('#joinCode', { timeout: 15000 });
  await S.page.fill('#joinCode', code2);
  await S.page.click('#joinBtn');
  await S.page.waitForSelector('#room:not([hidden])', { timeout: 20000 });
  ok(
    'a student is told it is a closed classroom',
    /Only the teacher posts here/.test(await S.page.textContent('#classNote'))
  );
  ok(
    'a student has no message composer',
    await S.page.$eval('#composer', (e) => e.hidden || getComputedStyle(e).display === 'none')
  );
  ok('and no rename or invite-code controls', await S.page.$eval('#rotateBtn', (e) => e.hidden));
  await S.page.waitForSelector('#members span', { timeout: 5000 });
  const names = await S.page.$$eval('#members > span', (els) => els.map((e) => e.textContent));
  ok(
    'the student sees the teacher, themself and how many are in the class',
    names.some((n) => /teacher/.test(n)) &&
      names.some((n) => /you/.test(n)) &&
      names.some((n) => /2 people in this class/.test(n)),
    names.join(' | ')
  );
  // the owner makes the student a co-teacher on the group page, and the student then gets the teacher's view
  await T.page
    .waitForFunction(
      () =>
        [...document.querySelectorAll('#members > span')].some((s) =>
          /student/.test(s.textContent)
        ),
      null,
      { timeout: 15000 }
    )
    .catch(() => {});
  ok(
    'the owner is offered Make co-teacher beside a student',
    (await T.page.$$eval('#members .role-btn', (b) => b.map((x) => x.textContent))).includes(
      'Make co-teacher'
    )
  );
  await T.page.click('#members .role-btn');
  await T.page.waitForFunction(
    () =>
      [...document.querySelectorAll('#members > span')].some((s) =>
        /co-teacher\)/.test(s.textContent)
      ),
    null,
    { timeout: 15000 }
  );
  ok('the member list now says co-teacher', true);
  await S.page.reload();
  await S.page.waitForSelector('#room:not([hidden])', { timeout: 20000 });
  ok(
    'the co-teacher has a message composer and the teacher’s note, and no rename or invite-code controls',
    (await S.page.$eval('#composer', (e) => !e.hidden && getComputedStyle(e).display !== 'none')) &&
      /Students see only you/.test(await S.page.textContent('#classNote')) &&
      (await S.page.$eval('#rotateBtn', (e) => e.hidden)) &&
      (await S.page.$eval('#renameBtn', (e) => e.hidden))
  );
  ok(
    'no script errors',
    [T, S, T0].every((u) => u.page.errors.length === 0),
    [T, S, T0].map((u) => u.page.errors.join(',')).join(' | ')
  );
} catch (e) {
  ok('the browser checks ran to the end', false, String(e.message || e).split('\n')[0]);
} finally {
  await browser.close();
  for (const s of servers) {
    s.srv.kill();
    try {
      fs.rmSync(s.data, { recursive: true, force: true });
    } catch {}
  }
}
console.log(
  '\n' +
    (total - failed) +
    '/' +
    total +
    ' classroom checks passed' +
    (failed ? ', ' + failed + ' FAILED' : '')
);
process.exit(failed ? 1 : 0);
