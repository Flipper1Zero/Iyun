// FND-02: AI admission control in the Worker (worker/limits.js) against a real SQLite table standing in for D1. run: node scripts/ai-budget-test.mjs
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { limited, reserveAi } from '../worker/limits.js';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let failed = 0,
  total = 0;
const ok = (n, c, d = '') => {
  total++;
  if (!c) failed++;
  console.log((c ? '  ✓ ' : '  ✗ ') + n + (!c && d ? ' → ' + d : ''));
};
function fakeD1(broken = false) {
  const db = new DatabaseSync(':memory:');
  db.exec(fs.readFileSync(path.join(root, 'migrations/0001_init.sql'), 'utf8').split('\n').filter((l) => /attempts/.test(l)).join('\n'));
  return {
    db,
    prepare(sql) {
      let args = [];
      const st = {
        bind(...a) { args = a; return st; },
        async run() {
          if (broken) throw new Error('D1 down');
          await new Promise((r) => setImmediate(r)); // let other requests interleave
          const r = db.prepare(sql).run(...args);
          return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } };
        },
        async first() { await new Promise((r) => setImmediate(r)); return db.prepare(sql).get(...args); },
      };
      return st;
    },
  };
}
const req = (ip = '1.1.1.1') => ({ headers: { get: (h) => (h === 'cf-connecting-ip' ? ip : null) } });
// 1. a burst of simultaneous requests cannot exceed the limit
let env = { DB: fakeD1() };
let res = await Promise.all(Array.from({ length: 40 }, () => limited(env, req(), 'ai', 5, 60000, 'u1')));
ok('40 simultaneous requests, limit 5: exactly 5 admitted', res.filter((x) => !x).length === 5, String(res.filter((x) => !x).length));
// 2. the limit is per user
ok('another user is not affected', (await limited(env, req(), 'ai', 5, 60000, 'u2')) === false);
// 3. the window expires
env.DB.db.exec('UPDATE attempts SET ts = ts - 120000');
ok('after the window the user may ask again', (await limited(env, req(), 'ai', 5, 60000, 'u1')) === false);
// 4. per-user and site budgets together, counting calls that would reach the provider
env = { DB: fakeD1(), AI_USER_PER_HOUR: '3', AI_SITE_PER_DAY: '10' };
let upstream = 0;
const ask = async (u) => { const h = await reserveAi(env, req(), u); if (!h) upstream++; return h; };
const r1 = await Promise.all(Array.from({ length: 20 }, () => ask('a')));
ok('user hourly limit holds under concurrency (3)', upstream === 3, String(upstream));
ok('rejected hourly requests are 429', r1.filter(Boolean).every((h) => h.status === 429));
await Promise.all(['b', 'c', 'd', 'e', 'f'].flatMap((u) => Array.from({ length: 3 }, () => ask(u))));
ok('site daily budget caps provider calls at 10', upstream === 10, String(upstream));
const over = await ask('z');
ok('after the budget is spent: 503 with a plain message, no provider call', over?.status === 503 && /limit for today/.test(over.message) && upstream === 10);
const mine = env.DB.db.prepare("SELECT COUNT(*) n FROM attempts WHERE key='ai:z'").get().n;
ok("a refused person's slot is given back", mine === 0, String(mine));
// 5. the sweep must never erase the daily budget
env = { DB: fakeD1(), AI_SITE_PER_DAY: '2' };
const realRandom = Math.random;
Math.random = () => 0; // force the cleanup sweep on every call
await ask('a'); await ask('b');
const third = await ask('c');
Math.random = realRandom;
ok('cleanup sweep does not forget the daily budget', third?.status === 503);
// 6. fail closed
env = { DB: fakeD1(true) };
const down = await reserveAi(env, req(), 'u');
ok('database unavailable: no call is admitted', down?.status === 503);
// 7. both servers use the same gate and a timeout
const w = fs.readFileSync(path.join(root, 'worker/index.js'), 'utf8'),
  s = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
ok('worker /api/ai reserves before fetching and has a timeout', w.indexOf('reserveAi(env') > 0 && w.indexOf('reserveAi(env') < w.indexOf('api.openai.com') && /AbortSignal\.timeout/.test(w));
ok('node /api/ai has the site budget and a timeout', /ai-site/.test(s) && /AbortSignal\.timeout/.test(s));
console.log(failed ? `\n${failed} of ${total} failed` : `\nall ${total} passed`);
process.exit(failed ? 1 : 0);
