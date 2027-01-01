// real multi-tab and session-transition checks in a real browser against the node server, b/c two tabs share one cookie jar and one localStorage here as they do in a normal browser; run: node tests/browser/multitab-test.mjs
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
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'multitab-'));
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
const ok = (n, c, d = '') => {
  total++;
  if (!c) failed++;
  console.log((c ? '  ✓ ' : '  ✗ ') + n + (!c && d ? ' :: ' + d : ''));
};
const browser = await chromium.launch();
const errors = [];
try {
  const ctx = await browser.newContext({ serviceWorkers: 'block' });
  await ctx.addInitScript(() => {
    window.confirm = () => true;
  });
  const open = async () => {
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(BASE + '/notes.html');
    await p.waitForFunction(() => window.IYUN_CLOUD && window.IYUN_CLOUD.ready);
    await p.evaluate(() => window.IYUN_CLOUD.ready);
    return p;
  };
  const t1 = await open();
  await t1.evaluate(() =>
    window.IYUN_CLOUD.signUp('Tab A', 'a@example.com', 'correct horse battery', true)
  );
  const t2 = await open();
  ok(
    'a second tab opened after sign-in is signed in as the same account',
    (await t2.evaluate(() => window.IYUN_CLOUD.user && window.IYUN_CLOUD.user.name)) === 'Tab A'
  );
  await t1.evaluate(async () => {
    localStorage.setItem('iyun.daf.notes', JSON.stringify({ secret: 'A-private-note' }));
    await window.IYUN_CLOUD.sync(true);
  });
  const t3 = await open();
  ok(
    'work saved in one tab reaches another tab of the same account',
    (await t3.evaluate(() => localStorage.getItem('iyun.daf.notes') || '')).includes(
      'A-private-note'
    )
  );
  await t3.close();
  // tab 1 signs out and b signs up in the same browser, b/c tab 2 is still signed in as a and that stale state is what the checks below test
  await t1.evaluate(() => { sessionStorage.setItem('iyun.draft.probe', '{}'); return window.IYUN_CLOUD.signOut(); }).catch(() => {});
  await t1.waitForLoadState();
  t1.on('pageerror', () => {});
  ok('signing out clears the half-typed cards of the tab', await t1.waitForFunction(() => sessionStorage.getItem('iyun.draft.probe') === null, null, { timeout: 10000 }).then(() => true, () => false));
  const t1b = await open();
  await t1b.evaluate(() =>
    window.IYUN_CLOUD.signUp('Tab B', 'b@example.com', 'another long password', true)
  );
  ok(
    "B does not see A's notes after signing in on the same browser",
    !(await t1b.evaluate(() => localStorage.getItem('iyun.daf.notes') || '')).includes(
      'A-private-note'
    )
  );
  // tab 2 still holds a's session, so its late write must not land in b's account
  const refused = await t2.evaluate(async () => {
    try {
      localStorage.setItem('iyun.daf.notes', JSON.stringify({ secret: 'A-late-write' }));
      await window.IYUN_CLOUD.sync(true);
      return !window.IYUN_CLOUD.user;
    } catch {
      return true;
    }
  });
  ok("the stale tab's save is refused or the tab has already dropped the old account", refused);
  const serverB = await t1b.evaluate(
    async () => await (await fetch('/api/state', { credentials: 'same-origin' })).text()
  );
  ok(
    "nothing from the stale tab reached B's account on the server",
    !serverB.includes('A-late-write') && !serverB.includes('A-private-note')
  );
  await t2.waitForTimeout(600);
  ok(
    'the stale tab drops the old account (reloads as B or signed out), never keeps acting as A',
    await t2.evaluate(
      () => !window.IYUN_CLOUD || !window.IYUN_CLOUD.user || window.IYUN_CLOUD.user.name !== 'Tab A'
    )
  );
  // an explicit sign-out must stop if the browser refuses the private copy
  const blocked = await t1b.evaluate(async () => {
    const owner = localStorage.getItem('iyun.cloud.owner');
    localStorage.setItem('iyun.words.v1', '[{"id":"b1"}]');
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith('iyun.stash.')) throw new DOMException('full', 'QuotaExceededError');
      return set.call(this, key, value);
    };
    let refused = false;
    try {
      await window.IYUN_CLOUD.signOut();
    } catch {
      refused = true;
    } finally {
      Storage.prototype.setItem = set;
    }
    return refused && window.IYUN_CLOUD.user?.id === owner &&
      localStorage.getItem('iyun.cloud.owner') === owner &&
      localStorage.getItem('iyun.words.v1') === '[{"id":"b1"}]';
  });
  ok('a failed private stash does not end the account session', blocked);
  // storage quota in a real browser, b/c sign-out must work once space is freed
  const quotaOk = await t1b.evaluate(async () => {
    const fill = [];
    try {
      for (let i = 0; i < 400; i++) {
        const k = 'iyun.fill.' + i;
        localStorage.setItem(k, 'x'.repeat(100000));
        fill.push(k);
      }
    } catch {}
    let threw = false;
    try {
      localStorage.setItem('iyun.words.v1', '[{"id":"b1"}]');
    } catch {
      threw = true;
    }
    fill.forEach((k) => localStorage.removeItem(k));
    return { filled: fill.length, threw };
  });
  ok(
    'real quota exhaustion was reached in the browser (' + quotaOk.filled + ' chunks)',
    quotaOk.filled > 0 && quotaOk.filled < 400
  );
  await t1b.waitForLoadState();
  await t1b
    .evaluate(() => {
      localStorage.setItem('iyun.words.v1', '[{"id":"b1"}]');
    })
    .catch(() => {});
  await t1b.waitForLoadState();
  await t1b.evaluate(() => window.IYUN_CLOUD.signOut()).catch(() => {});
  await t1b.waitForLoadState();
  let after;
  for (let i = 0; i < 20 && !after; i++) {
    await t1b.waitForTimeout(250);
    after = await t1b
      .evaluate(() =>
        window.IYUN_CLOUD && window.IYUN_CLOUD.ready
          ? window.IYUN_CLOUD.ready.then(() => ({
              user: window.IYUN_CLOUD.user,
              owner: localStorage.getItem('iyun.cloud.owner'),
              words: localStorage.getItem('iyun.words.v1'),
            }))
          : null
      )
      .catch(() => null);
  }
  ok(
    'sign-out completes after storage pressure and leaves no owner or private words behind',
    !after.owner && !after.words,
    JSON.stringify(after)
  );
  ok('no script errors', errors.length === 0, errors.join(' | '));
} finally {
  await browser.close();
  srv.kill();
}
console.log(failed ? `\n${failed} of ${total} failed` : `\nall ${total} passed`);
process.exit(failed ? 1 : 0);
