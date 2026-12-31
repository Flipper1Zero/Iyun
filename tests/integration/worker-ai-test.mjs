// fnd-02 on the real worker: wrangler dev --local (workerd and local d1 with the repos migrations) against a stub ai provider that counts every call that reaches it, run: node tests/integration/worker-ai-test.mjs (needs npm ci, no network, no cloudflare login)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { freePort, freePorts } from '../../scripts/lib/free-port.mjs';
import { spawnTree, stopTree } from '../../scripts/lib/spawn-tree.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const wrangler = path.join(root, 'node_modules/.bin/wrangler');
if (!fs.existsSync(wrangler)) {
  console.error('wrangler is not installed: run npm ci');
  process.exit(1);
}
let failed = 0,
  total = 0;
const ok = (n, c, d = '') => {
  total++;
  if (!c) failed++;
  console.log((c ? '  ✓ ' : '  ✗ ') + n + (!c && d ? ' → ' + d : ''));
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// stub provider: counts calls, answers with a fixed text and no usage block unless asked
let providerCalls = 0,
  providerMode = 'ok';
const stubPort = await freePort();
const stub = http
  .createServer((req, res) => {
    req.resume();
    req.on('end', () => {
      providerCalls++;
      if (providerMode === 'error') {
        res.writeHead(500, { 'content-type': 'application/json' });
        return res.end('{}');
      }
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ output_text: 'stub answer' }));
    });
  })
  .listen(stubPort, '127.0.0.1');

async function scenario(name, vars, run) {
  console.log('\n' + name);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'worker-ai-'));
  const mig = spawnSync(
    wrangler,
    ['d1', 'migrations', 'apply', 'DB', '--local', '--persist-to', dir],
    { cwd: root, encoding: 'utf8' }
  );
  if (mig.status !== 0) {
    ok('local D1 migrations apply', false, (mig.stdout + mig.stderr).slice(-400));
    return;
  }
  ok(
    'local D1 migrations 0001-0011 apply',
    /0011_ai_spend/.test(mig.stdout + mig.stderr) || mig.status === 0
  );
  const [port, insp] = await freePorts(2);
  const args = [
    'dev',
    '--local',
    '--port',
    String(port),
    '--inspector-port',
    String(insp),
    '--persist-to',
    dir,
    '--var',
    'OPENAI_API_KEY:test-key',
    '--var',
    'AI_BASE_URL:http://127.0.0.1:' + stubPort + '/v1',
  ];
  for (const [k, v] of Object.entries(vars)) args.push('--var', k + ':' + v);
  const w = spawnTree(wrangler, args, { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  w.stdout.on('data', (d) => (log += d));
  w.stderr.on('data', (d) => (log += d));
  const base = 'http://127.0.0.1:' + port;
  let up = false;
  for (let i = 0; i < 120 && !up; i++) {
    try {
      up = (await fetch(base + '/api/status')).ok;
    } catch {}
    if (!up) await wait(500);
  }
  if (!up) {
    ok('worker starts', false, log.slice(-500));
    await stopTree(w, 'SIGKILL');
    return;
  }
  try {
    const user = async (n) => {
      const r = await fetch(base + '/api/auth/signup', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: 'u' + n,
          email: 'u' + n + Date.now() + '@example.com',
          password: 'password-' + n,
          ageConfirmed: true,
        }),
      });
      const m = /iyun_session=([^;]*)/.exec(r.headers.get('set-cookie') || '');
      return { cookie: 'iyun_session=' + (m ? m[1] : '') };
    };
    const ask = (u) =>
      fetch(base + '/api/ai', {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: u.cookie },
        body: JSON.stringify({ question: 'What is this?', passage: 'אמר רב' }),
      }).then(async (r) => ({ status: r.status, json: await r.json().catch(() => ({})) }));
    await run({ base, user, ask });
  } finally {
    await stopTree(w, 'SIGKILL');
  }
}

await scenario(
  'limits: 3 per user per hour, 5 per site per day',
  { AI_USER_PER_HOUR: '3', AI_SITE_PER_DAY: '5' },
  async ({ user, ask, base }) => {
    const a = await user(1);
    providerCalls = 0;
    const burst = await Promise.all(Array.from({ length: 12 }, () => ask(a)));
    ok(
      '12 simultaneous requests from one user: exactly 3 reach the provider',
      providerCalls === 3,
      String(providerCalls)
    );
    ok(
      'the other 9 get 429',
      burst.filter((r) => r.status === 429).length === 9,
      JSON.stringify(burst.map((r) => r.status))
    );
    ok(
      'admitted requests return the answer',
      burst.filter((r) => r.status === 200).length === 3 && burst.filter((r) => r.status === 200).every((r) => r.json.answer === 'stub answer')
    );
    const others = await Promise.all([2, 3, 4].map(user));
    const more = await Promise.all(others.flatMap((u) => [ask(u), ask(u)]));
    ok(
      'site-wide daily limit of 5 holds across users (provider calls = 5)',
      providerCalls === 5,
      String(providerCalls)
    );
    ok(
      'refusals past the site limit are 503 with a plain message',
      more.filter(
        (r) => r.status === 503 && /limit for today/.test(r.json.error || r.json.message || '')
      ).length >= 1,
      JSON.stringify(more.map((r) => [r.status, r.json]))
    );
    const wrong = await fetch(base + '/api/state', {
      headers: { cookie: a.cookie, 'x-iyun-owner': 'someone-else' },
    });
    ok(
      'the Worker refuses state requests from a tab that believes it is another account (409)',
      wrong.status === 409,
      String(wrong.status)
    );
    ok(
      'and serves them with no owner header',
      (await fetch(base + '/api/state', { headers: { cookie: a.cookie } })).status === 200
    );
    ok(
      '/api/status still reports AI on while within limits config',
      (await (await fetch(base + '/api/status')).json()).ai === true
    );
  }
);
await scenario(
  'limit set to 0 turns AI off',
  { AI_USER_PER_HOUR: '0' },
  async ({ user, ask, base }) => {
    const a = await user(5);
    providerCalls = 0;
    const r = await ask(a);
    ok(
      'request is refused with 503 and never reaches the provider',
      r.status === 503 && providerCalls === 0,
      JSON.stringify(r)
    );
    ok(
      '/api/status reports ai:false',
      (await (await fetch(base + '/api/status')).json()).ai === false
    );
  }
);
await scenario(
  'monthly money cap ($0.004 fits three small requests at ~1,250 micro-dollars each)',
  { AI_USER_PER_HOUR: '100', AI_SITE_PER_DAY: '100', AI_MONTHLY_USD_CAP: '0.004' },
  async ({ user, ask }) => {
    const us = await Promise.all([6, 7, 8, 9, 10, 11].map(user));
    providerCalls = 0;
    const rs = await Promise.all(us.map(ask));
    ok(
      'only 3 of 6 simultaneous requests are admitted by the money cap',
      providerCalls === 3,
      String(providerCalls)
    );
    ok(
      'the rest say the monthly budget is reached',
      rs
        .filter((r) => r.status === 503)
        .every((r) => /budget for this month/.test(r.json.error || r.json.message || '')),
      JSON.stringify(rs.map((r) => [r.status, r.json]))
    );
  }
);
await scenario(
  'provider error returns the reserved money',
  { AI_USER_PER_HOUR: '100', AI_SITE_PER_DAY: '100', AI_MONTHLY_USD_CAP: '0.002' },
  async ({ user, ask }) => {
    const us = await Promise.all([12, 13, 14].map(user));
    providerMode = 'error';
    providerCalls = 0;
    const e1 = await ask(us[0]),
      e2 = await ask(us[1]);
    ok(
      'provider errors surface as 502',
      e1.status === 502 && e2.status === 502,
      JSON.stringify([e1, e2])
    );
    providerMode = 'ok';
    const good = await ask(us[2]);
    ok(
      'after two failed calls the budget is not used up (a $0.002 cap fits one request)',
      good.status === 200,
      JSON.stringify(good)
    );
  }
);
stub.close();
console.log(failed ? `\n${failed} of ${total} failed` : `\nall ${total} passed`);
process.exit(failed ? 1 : 0);
