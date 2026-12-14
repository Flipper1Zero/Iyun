// fnd-02, ai admission control in the worker (worker/limits.js) tested against a real sqlite table standing in for d1; run: node tests/integration/ai-budget-test.mjs
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { limited, reserveAi, aiEnabled } from '../../worker/limits.js';
import budget from '../../worker/ai-budget.js';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
let failed = 0,
  total = 0;
const ok = (n, c, d = '') => {
  total++;
  if (!c) failed++;
  console.log((c ? '  ✓ ' : '  ✗ ') + n + (!c && d ? ' → ' + d : ''));
};
function fakeD1(broken = false) {
  const db = new DatabaseSync(':memory:');
  db.exec(
    fs
      .readFileSync(path.join(root, 'migrations/0001_init.sql'), 'utf8')
      .split('\n')
      .filter((l) => /attempts/.test(l))
      .join('\n')
  );
  db.exec(fs.readFileSync(path.join(root, 'migrations/0011_ai_spend.sql'), 'utf8'));
  return {
    db,
    prepare(sql) {
      let args = [];
      const st = {
        bind(...a) {
          args = a;
          return st;
        },
        async run() {
          if (broken) throw new Error('D1 down');
          await new Promise((r) => setImmediate(r)); // let other requests interleave
          const r = db.prepare(sql).run(...args);
          return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } };
        },
        async first() {
          await new Promise((r) => setImmediate(r));
          return db.prepare(sql).get(...args);
        },
      };
      return st;
    },
  };
}
const req = (ip = '1.1.1.1') => ({
  headers: { get: (h) => (h === 'cf-connecting-ip' ? ip : null) },
});
// case 1, a burst of simultaneous requests cannot exceed the limit
let env = { DB: fakeD1() };
let res = await Promise.all(
  Array.from({ length: 40 }, () => limited(env, req(), 'ai', 5, 60000, 'u1'))
);
ok(
  '40 simultaneous requests, limit 5: exactly 5 admitted',
  res.filter((x) => !x).length === 5,
  String(res.filter((x) => !x).length)
);
// case 2, the limit is per user
ok('another user is not affected', (await limited(env, req(), 'ai', 5, 60000, 'u2')) === false);
// case 3, the window expires
env.DB.db.exec('UPDATE attempts SET ts = ts - 120000');
ok(
  'after the window the user may ask again',
  (await limited(env, req(), 'ai', 5, 60000, 'u1')) === false
);
// case 4, per-user and site request limits together, counting calls that would reach the provider
env = { DB: fakeD1(), AI_USER_PER_HOUR: '3', AI_SITE_PER_DAY: '10' };
let upstream = 0;
const ask = async (u, e = env, chars = 1000) => {
  const g = await reserveAi(e, req(), u, chars);
  if (!g.refused) upstream++;
  return g;
};
const r1 = await Promise.all(Array.from({ length: 20 }, () => ask('a')));
ok('user hourly limit holds under concurrency (3)', upstream === 3, String(upstream));
ok(
  'rejected hourly requests are 429',
  r1.filter((g) => g.refused).every((g) => g.refused.status === 429)
);
await Promise.all(
  ['b', 'c', 'd', 'e', 'f'].flatMap((u) => Array.from({ length: 3 }, () => ask(u)))
);
ok('site daily budget caps provider calls at 10', upstream === 10, String(upstream));
const over = await ask('z');
ok(
  'after the limit is spent: 503 with a plain message, no provider call',
  over.refused?.status === 503 && /limit for today/.test(over.refused.message) && upstream === 10
);
const mine = env.DB.db.prepare("SELECT COUNT(*) n FROM attempts WHERE key='ai:z'").get().n;
ok("a refused person's slot is given back", mine === 0, String(mine));
// case 4b, settings: defaults, zero means off, junk falls back
const get = (o) => (k) => o[k];
ok(
  'defaults are 10 per user per hour and 200 per site per day',
  budget.limits(get({})).perUser === 10 && budget.limits(get({})).perDay === 200
);
ok(
  'zero is honoured, not replaced by the default',
  budget.limits(get({ AI_USER_PER_HOUR: '0' })).perUser === 0 &&
    budget.limits(get({ AI_SITE_PER_DAY: '0' })).perDay === 0
);
ok(
  'junk, negative and empty fall back to the default',
  budget.limits(get({ AI_USER_PER_HOUR: 'abc' })).perUser === 10 &&
    budget.limits(get({ AI_USER_PER_HOUR: '-5' })).perUser === 10 &&
    budget.limits(get({ AI_SITE_PER_DAY: '' })).perDay === 200
);
ok(
  'a money cap that is set but not a plain number turns the helper off',
  ['5usd', '$5', 'Infinity', '-1', '1e3'].every(
    (v) =>
      budget.limits(get({ AI_MONTHLY_USD_CAP: v })).capMicro === 0 &&
      !budget.enabled(budget.limits(get({ AI_MONTHLY_USD_CAP: v })))
  )
);
ok(
  'a plain number is a cap, an unset or empty one is no cap',
  budget.limits(get({ AI_MONTHLY_USD_CAP: '25' })).capMicro === 25e6 &&
    budget.limits(get({})).capMicro === null &&
    budget.limits(get({ AI_MONTHLY_USD_CAP: ' ' })).capMicro === null
);
ok(
  'a monthly cap outside the safe integer range turns the helper off',
  ['9'.repeat(400), '9007199255'].every((v) => {
    const l = budget.limits(get({ AI_MONTHLY_USD_CAP: v }));
    return l.capMicro === 0 && !budget.enabled(l);
  })
);
{
  const l = budget.limits(get({}));
  const invalid = [
    null,
    {},
    { input_tokens: -500, output_tokens: 0 },
    { input_tokens: 0, output_tokens: -1 },
    { input_tokens: null, output_tokens: 0 },
    { input_tokens: '500', output_tokens: 0 },
    { input_tokens: 1.5, output_tokens: 1 },
    { input_tokens: 0, output_tokens: NaN },
    { input_tokens: Infinity, output_tokens: 0 },
    { input_tokens: Number.MAX_SAFE_INTEGER + 1, output_tokens: 0 },
    { input_tokens: 0, output_tokens: true },
  ];
  ok('invalid provider usage keeps the reservation', invalid.every((u) => budget.actualMicro(l, u) === null));
  ok(
    'valid whole token counts, including zero, settle normally',
    budget.actualMicro(l, { input_tokens: 0, output_tokens: 0 }) === 0 &&
      budget.actualMicro(l, { input_tokens: 500, output_tokens: 100 }) === 360
  );
  ok(
    'an out of range computed cost keeps the reservation',
    budget.actualMicro({ ...l, priceIn: Number.MAX_SAFE_INTEGER }, { input_tokens: 2, output_tokens: 0 }) === null
  );
  const e = { DB: fakeD1(), AI_MONTHLY_USD_CAP: '1' };
  const g = await reserveAi(e, req(), 'usage-test', 1000);
  await g.settle(budget.actualMicro(l, { input_tokens: -500, output_tokens: 0 }));
  ok(
    'invalid usage does not lower the recorded monthly spend',
    e.DB.db.prepare('SELECT micro FROM ai_spend').get().micro === g.est
  );
}
ok(
  'a price of zero cannot switch the cap off',
  budget.limits(get({ AI_PRICE_IN_USD_PER_MTOK: '0', AI_PRICE_OUT_USD_PER_MTOK: '0' })).priceIn >
    0 && budget.limits(get({ AI_PRICE_OUT_USD_PER_MTOK: '-1' })).priceOut > 0
);
for (const [name, e] of [
  ['per-user 0', { AI_USER_PER_HOUR: '0' }],
  ['site 0', { AI_SITE_PER_DAY: '0' }],
  ['money cap 0', { AI_MONTHLY_USD_CAP: '0' }],
]) {
  const e2 = { DB: fakeD1(), OPENAI_API_KEY: 'k', ...e },
    before = upstream;
  const g = await ask('u', e2);
  ok(
    name + ': turns AI off (503, no call, status flag false)',
    g.refused?.status === 503 && upstream === before && aiEnabled(e2) === false
  );
}
// case 4c, the money budget is separate from request counts
{
  const l = budget.limits(get({}));
  const worst = budget.estimateMicro(l, 13000);
  ok(
    'worst-case estimate for a maximal request is under one US cent',
    worst < 10000 && worst > 1000,
    String(worst)
  );
  const cap = (worst * 3.5) / 1e6; // room for 3 worst-case requests
  const e3 = {
    DB: fakeD1(),
    AI_USER_PER_HOUR: '100',
    AI_SITE_PER_DAY: '100',
    AI_MONTHLY_USD_CAP: String(cap),
  };
  let reached = 0;
  const rs = await Promise.all(
    Array.from({ length: 12 }, (_, i) => reserveAi(e3, req(), 'u' + i, 13000))
  );
  reached = rs.filter((g) => !g.refused).length;
  ok(
    'money cap admits only what fits, under concurrency (3 of 12)',
    reached === 3,
    String(reached)
  );
  ok(
    'a money refusal says so and returns the request slots',
    rs.filter((g) => g.refused).every((g) => /budget for this month/.test(g.refused.message)) &&
      e3.DB.db.prepare('SELECT COUNT(*) n FROM attempts').get().n === 6
  );
  // settling with real, smaller usage frees budget for another call
  const first = rs.find((g) => !g.refused);
  await first.settle(budget.actualMicro(l, { input_tokens: 500, output_tokens: 100 }));
  const spent = e3.DB.db.prepare('SELECT micro FROM ai_spend').get().micro;
  ok(
    'settling with actual usage corrects the month total downward',
    spent < worst * 3,
    String(spent)
  );
  const again = await reserveAi(e3, req(), 'late', 13000);
  ok('and the freed budget admits one more call', !again.refused);
  // a provider error gives all the money back
  const e4 = { DB: fakeD1(), AI_MONTHLY_USD_CAP: '1' };
  const g4 = await reserveAi(e4, req(), 'x', 5000);
  await g4.settle(0);
  ok(
    'settle(0) after a provider error returns the whole reservation',
    e4.DB.db.prepare('SELECT micro FROM ai_spend').get().micro === 0
  );
  ok(
    'no money cap configured: nothing is written to the money table',
    (await reserveAi({ DB: e4.DB }, req(), 'y', 5000)).est === 0 &&
      e4.DB.db.prepare('SELECT micro FROM ai_spend').get().micro === 0
  );
}
// case 5, the sweep must never erase the daily budget
env = { DB: fakeD1(), AI_SITE_PER_DAY: '2' };
const realRandom = Math.random;
Math.random = () => 0; // force the cleanup sweep on every call
await ask('a', env);
await ask('b', env);
const third = await ask('c', env);
Math.random = realRandom;
ok('cleanup sweep does not forget the daily budget', third.refused?.status === 503);
// case 6, fail closed
env = { DB: fakeD1(true) };
const down = await reserveAi(env, req(), 'u');
ok('database unavailable: no call is admitted', down.refused?.status === 503);
// case 7, both servers use the same gate and a timeout
const w = fs.readFileSync(path.join(root, 'worker/index.js'), 'utf8'),
  s = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
ok(
  'worker /api/ai reserves before fetching and has a timeout',
  w.indexOf('reserveAi(env') > 0 &&
    w.indexOf('reserveAi(env') < w.indexOf('AI_BASE_URL') &&
    /AbortSignal\.timeout/.test(w)
);
ok(
  'node /api/ai has the site budget, money cap and a timeout',
  /ai-site/.test(s) && /ai_spend/.test(s) && /AbortSignal\.timeout/.test(s)
);
console.log(failed ? `\n${failed} of ${total} failed` : `\nall ${total} passed`);
process.exit(failed ? 1 : 0);
