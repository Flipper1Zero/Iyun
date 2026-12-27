// per-note sync on the real worker: wrangler dev --local with a local d1 built from the repo's migrations (so migration 0013 is exercised too), the same rules as the node server, run: node tests/integration/worker-notes-test.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { freePort } from '../../scripts/lib/free-port.mjs';
import { spawnTree } from '../../scripts/lib/spawn-tree.mjs';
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
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'worker-notes-'));
const mig = spawnSync(wrangler, ['d1', 'migrations', 'apply', 'DB', '--local', '--persist-to', dir], { cwd: root, encoding: 'utf8' });
ok('migrations apply, 0013 included', mig.status === 0 && /0013_user_notes/.test(mig.stdout + mig.stderr), (mig.stdout + mig.stderr).slice(-300));
const again = spawnSync(wrangler, ['d1', 'migrations', 'apply', 'DB', '--local', '--persist-to', dir], { cwd: root, encoding: 'utf8' });
ok('applying them again is harmless', again.status === 0);
const port = await freePort(),
  insp = await freePort(),
  base = 'http://127.0.0.1:' + port;
const w = spawnTree(wrangler, ['dev', '--local', '--port', String(port), '--inspector-port', String(insp), '--persist-to', dir], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
let log = '';
w.stdout.on('data', (d) => (log += d));
w.stderr.on('data', (d) => (log += d));
try {
  let up = false;
  for (let i = 0; i < 120 && !up; i++) {
    try {
      up = (await fetch(base + '/api/status')).ok;
    } catch {}
    if (!up) await wait(500);
  }
  ok('worker starts', up, log.slice(-400));
  if (!up) throw 0;
  const user = async (n) => {
    const r = await fetch(base + '/api/auth/signup', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'u' + n, email: 'u' + n + Date.now() + '@example.com', password: 'password-' + n, ageConfirmed: true }),
    });
    const m = /iyun_session=([^;]*)/.exec(r.headers.get('set-cookie') || '');
    const u = { cookie: 'iyun_session=' + (m ? m[1] : ''), id: (await r.json()).user?.id };
    u.call = async (method, route, body, hdr = {}) => {
      const x = await fetch(base + '/api/' + route, { method, headers: { 'content-type': 'application/json', cookie: u.cookie, ...hdr }, body: body === undefined ? undefined : JSON.stringify(body) });
      return { status: x.status, json: await x.json().catch(() => ({})) };
    };
    u.post = (ops, hdr) => u.call('POST', 'notes', { ops }, hdr);
    u.list = async () => (await u.call('GET', 'notes')).json.items;
    return u;
  };
  const a = await user('a'),
    b = await user('b');
  const ID = 'daf:2a';
  ok('notes need a sign-in', (await fetch(base + '/api/notes')).status === 401);
  ok('a new account has none', (await a.list()).length === 0);
  const r1 = await a.post([{ id: ID, base: 0, value: 'first', writer: 'd1' }]);
  ok('created at revision 1', r1.json.results[0].status === 'ok' && r1.json.results[0].item.rev === 1, JSON.stringify(r1));
  await a.post([{ id: ID, base: 1, value: 'second', writer: 'd1' }]);
  const st = await a.post([{ id: ID, base: 1, value: 'other', writer: 'd2' }]);
  ok('a stale edit is kept beside the saved note', st.json.results[0].status === 'conflict' && st.json.results[0].item.value === 'second' && st.json.results[0].item.alts[0].value === 'other');
  ok('replaying it adds nothing', (await a.post([{ id: ID, base: 1, value: 'other', writer: 'd2' }])).json.results[0].status === 'noop');
  ok('a resolution on an old revision is refused', (await a.post([{ id: ID, base: 2, value: 'x', resolve: true }])).json.results[0].status === 'stale');
  const cur = (await a.list())[0];
  ok('a resolution on the current revision settles it', (await a.post([{ id: ID, base: cur.rev, value: 'settled', resolve: true }])).json.results[0].status === 'ok' && (await a.list())[0].alts.length === 0);
  await a.post([{ id: ID, base: (await a.list())[0].rev, deleted: true }]);
  ok('a deletion leaves a marker', (await a.list())[0].deleted === true);
  ok('a device that never saw it cannot bring the note back', (await a.post([{ id: ID, base: 1, value: 'zombie', writer: 'd3' }])).json.results[0].status === 'conflict' && (await a.list())[0].deleted === true);
  ok('another account sees nothing', (await b.list()).length === 0);
  ok('a tab for a different account is refused', (await a.call('GET', 'notes', undefined, { 'x-iyun-owner': 'someone-else' })).status === 409);
  await a.call('PUT', 'state', { key: 'iyun.daf.pnotes.v1', value: { '2a': [{ id: 'old1', dafId: '2a', text: 'old page', created: 1, updated: 1 }] } });
  ok('a note saved through the old route appears as a note', (await a.list()).some((i) => i.id === 'pn:old1'));
  await a.post([{ id: 'bk:iyun.book.Genesis.1.notes', base: 0, value: 'book' }]);
  ok('and notes saved the new way show in the old route', (await a.call('GET', 'state')).json.items.some((i) => i.key === 'iyun.book.Genesis.1.notes' && i.value === 'book'));
  await a.post([{ id: 'daf:race', base: 0, value: 'seed', writer: 's' }]);
  await Promise.all(Array.from({ length: 6 }, (_, i) => a.post([{ id: 'daf:race', base: 1, value: 'racer ' + i, writer: 'r' + i }])));
  const race = (await a.list()).filter((i) => i.id === 'daf:race');
  ok('simultaneous saves keep every different version', race.length === 1 && [race[0].value, ...race[0].alts.map((x) => x.value)].filter((v) => /^racer/.test(v)).sort().join() === [0, 1, 2, 3, 4, 5].map((i) => 'racer ' + i).join(), JSON.stringify(race[0]).slice(0, 200));
  ok('the account export has the notes', ((await a.call('GET', 'account/export')).json.notes || []).some((n) => n.id === 'pn:old1'));
} catch (e) {
  if (e) ok('test ran to the end', false, String(e));
} finally {
  w.kill('SIGKILL');
  await wait(300);
}
console.log(failed ? `\n${failed} of ${total} failed` : `\nall ${total} passed`);
process.exit(failed ? 1 : 0);
