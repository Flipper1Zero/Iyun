// Synthetic fixture only. Real Node server, throwaway DB, no production data or services.
// Run: node tests/integration/shiur-v1-preview-test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import { freePort } from '../../scripts/lib/free-port.mjs';
import preview from '../../worker/shiur-v1-preview.js';
import worker from '../../worker/index.js';
import { pageFiles, jsFiles, styleFiles } from '../../scripts/lib/client-paths.cjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const prefix = '/api/shiur-v1/sample/';
const routes = ['status', 'player', 'player.js', 'player.css', 'iyun-shiur.js', 'shiur.json', 'clean.wav'];
const direct = [
  '/shiur-v1.html', '/shiur-v1-player.js', '/shiur-v1.css', '/iyun-shiur.js',
  '/src/private/shiur-v1/player.html', '/src/private/shiur-v1/player.js', '/src/private/shiur-v1/player.css',
  '/player.html', '/player.js', '/player.css',
  '/tests/fixtures/shiur-v1/sample/manifest.json',
  '/tests/fixtures/shiur-v1/sample/shiur.json',
  '/tests/fixtures/shiur-v1/sample/clean.wav',
  '/tests/fixtures/shiur-v1/iyun-shiur.js',
  '/vendor/shiur-v1/sample/shiur.json',
];
let count = 0;
function ok(msg, value) {
  assert.ok(value, msg);
  console.log('  ✓ ' + msg);
  count++;
}
const digest = (b) => createHash('sha256').update(b).digest('hex');
const noCache = (r) => /\bno-store\b/.test(r.headers.get('cache-control') || '');
const shaAudio = 'db9f893de9947e487773b8c5412320de0057192cbde6c9e3def9fe6c693d2458';
const shaShiur = 'abe00b483270489a7758ba00d8cfa6736ffd73dd4c30e2154b19a5a76739d6ed';
const shaHelper = 'e0921210b331f6e4a218746c9cac27ecfa59479c350d1f56878e3715c197836e';

const uuid = '01234567-89ab-cdef-0123-456789abcdef';
const env = { IYUN_SHIUR_V1_PREVIEW: '1', IYUN_SHIUR_V1_TESTER_ID: uuid, IYUN_SHIUR_V1_CONSENT_UNTIL: '2027-01-01T00:00:00Z' };
const cfg = { env, host: '127.0.0.1', peer: '127.0.0.1', publicOnly: false, now: Date.parse('2026-12-31T23:59:59Z') };
ok('Explicit finite consent permits only the configured signed-in tester', preview.authorized(cfg, { id: uuid }));
ok('No session denies', !preview.authorized(cfg, null));
ok('Site administrator or claimed owner with another ID denies', !preview.authorized(cfg, { id: 'another', admin: true, role: 'owner' }));
ok('Public server denies even with matching tester', !preview.authorized({ ...cfg, publicOnly: true }, { id: uuid }));
ok('Production environment denies', !preview.authorized({ ...cfg, env: { ...env, NODE_ENV: 'production' } }, { id: uuid }));
ok('Dist-only host denies', !preview.authorized({ ...cfg, env: { ...env, IYUN_SERVE_DIST: '1' } }, { id: uuid }));
ok('Binding to public interface denies', !preview.authorized({ ...cfg, host: '0.0.0.0' }, { id: uuid }));
ok('Non-loopback network denies', !preview.authorized({ ...cfg, peer: '192.0.2.3' }, { id: uuid }));
ok('Expired at exact UTC boundary denies', !preview.authorized({ ...cfg, now: Date.parse(env.IYUN_SHIUR_V1_CONSENT_UNTIL) }, { id: uuid }));
ok('Revoked consent denies matching tester', !preview.authorized({ ...cfg, env: { ...env, IYUN_SHIUR_V1_CONSENT_REVOKED: '1' } }, { id: uuid }));
ok('Missing explicit consent denies', !preview.authorized({ ...cfg, env: { ...env, IYUN_SHIUR_V1_CONSENT_UNTIL: '' } }, { id: uuid }));
ok('Invalid calendar date denies (not normalized)', Number.isNaN(preview.utcMillis('2027-02-30T00:00:00Z')));
ok('No browser-asset allowlist registration', !pageFiles.includes('shiur-v1.html') && !jsFiles.includes('shiur-v1-player.js') && !styleFiles.includes('shiur-v1.css'));

const data = fs.mkdtempSync(path.join(os.tmpdir(), 'iyun-shiur-v1-test-'));
let proc, base;
async function start(options = {}) {
  const port = await freePort();
  base = 'http://127.0.0.1:' + port;
  proc = spawn(process.execPath, ['server.js'], {
    cwd: root,
    // Deliberately do not inherit the production environment or API keys.
    env: { PATH: process.env.PATH, HOME: process.env.HOME, HOST: '127.0.0.1', PORT: String(port),
      IYUN_DATA_DIR: data, ADMIN_KEY: 'synthetic-admin-test', ...options },
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  let output = '';
  proc.stderr.on('data', (d) => { output += d; });
  for (let n = 0; n < 100; n++) {
    try { if ((await fetch(base + '/api/status')).ok) return; } catch {}
    if (proc.exitCode !== null) break;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw Error('Local synthetic test server failed to start: ' + output);
}
async function stop() {
  if (!proc || proc.exitCode !== null || proc.signalCode !== null) return;
  const exited = once(proc, 'exit');
  proc.kill();
  await exited;
}
async function request(route, { cookie = '', method = 'GET', headers = {}, body } = {}) {
  return fetch(base + route, {
    method, headers: { ...(cookie ? { cookie } : {}), ...headers }, ...(body ? { body } : {}),
  });
}
async function signup(label) {
  const r = await request('/api/auth/signup', { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: label, email: label + '@example.test', password: 'SyntheticPassword2027', ageConfirmed: true }) });
  assert.equal(r.status, 200);
  const j = await r.json();
  return { id: j.user.id, cookie: r.headers.get('set-cookie').split(';')[0] };
}
async function denyAll(options, label) {
  for (const name of routes) {
    const r = await request(prefix + name, options);
    ok(label + ' ' + name, r.status === 404 && noCache(r));
  }
}
try {
  await start();
  const a = await signup('SyntheticTesterA');
  const b = await signup('SyntheticTesterB');
  await denyAll({ cookie: a.cookie }, 'Disabled by default even signed in:');
  for (const p of direct) {
    const r = await request(p, { cookie: a.cookie });
    ok('No direct static path: ' + p, r.status === 404);
  }
  await stop();
  const live = {
    IYUN_SHIUR_V1_PREVIEW: '1', IYUN_SHIUR_V1_TESTER_ID: a.id,
    IYUN_SHIUR_V1_CONSENT_UNTIL: new Date(Date.now() + 600000).toISOString(),
  };
  await start(live);
  await denyAll({}, 'Anonymous denied:');
  await denyAll({ cookie: b.cookie, headers: { 'authorization': 'Bearer synthetic-admin-test', 'x-iyun-owner': a.id } },
    'Other account/admin header denied:');
  const status = await request(prefix + 'status', { cookie: a.cookie });
  ok('Tester sees explicit synthetic preview status', status.ok && noCache(status) &&
    JSON.stringify(await status.json()) === JSON.stringify({ enabled: true, preview: true, synthetic: true, originalAvailable: false }));
  for (const name of ['player', 'player.js', 'player.css']) {
    const r = await request(prefix + name, { cookie: a.cookie });
    ok('Authorized gated player asset ' + name, r.ok && noCache(r) && (await r.text()).length > 0);
  }
  for (const [name, hash] of [['iyun-shiur.js', shaHelper], ['shiur.json', shaShiur], ['clean.wav', shaAudio]]) {
    const r = await request(prefix + name, { cookie: a.cookie });
    ok('Frozen exact bytes: ' + name, r.ok && noCache(r) && digest(Buffer.from(await r.arrayBuffer())) === hash);
  }
  for (const p of direct) {
    const r = await request(p, { cookie: a.cookie });
    ok('Even enabled preview has no direct static path: ' + p, r.status === 404);
  }
  for (const name of ['original', 'manifest.json', 'job.json', 'sample/shiur.json', 'not-a-file', '__proto__']) {
    const r = await request(prefix + name, { cookie: a.cookie });
    ok('Non-allowlisted artifact refused: ' + name, r.status === 404);
  }
  const post = await request(prefix + 'status', { cookie: a.cookie, method: 'POST' });
  ok('No write method', post.status === 404);
  const head = await request(prefix + 'clean.wav', { cookie: a.cookie, method: 'HEAD' });
  ok('HEAD is checked and returns length without bytes', head.status === 200 && noCache(head) &&
    head.headers.get('content-length') === '200044' && (await head.arrayBuffer()).byteLength === 0);
  const getRange = async (range, cookie = a.cookie) => request(prefix + 'clean.wav', { cookie, headers: { range } });
  const part = await getRange('bytes=0-43');
  ok('Authorized single audio byte range', part.status === 206 && noCache(part) &&
    part.headers.get('content-range') === 'bytes 0-43/200044' && (await part.arrayBuffer()).byteLength === 44);
  const suffix = await getRange('bytes=-4');
  ok('Authorized suffix range', suffix.status === 206 && suffix.headers.get('content-range') === 'bytes 200040-200043/200044' &&
    (await suffix.arrayBuffer()).byteLength === 4);
  const open = await getRange('bytes=200040-');
  ok('Authorized open-ended range', open.status === 206 && (await open.arrayBuffer()).byteLength === 4);
  for (const range of ['bytes=200044-', 'bytes=5-4', 'bytes=0-5,10-12', 'bytes=-0', 'garbage']) {
    const r = await getRange(range);
    ok('Invalid/multipart range rejected: ' + range, r.status === 416 && noCache(r) &&
      r.headers.get('content-range') === 'bytes */200044');
  }
  const other = await getRange('bytes=0-9', b.cookie);
  ok('Unauthorized byte range denied, not a length leak', other.status === 404 && !other.headers.has('content-range'));
  await stop();
  await start({ ...live, IYUN_SHIUR_V1_CONSENT_UNTIL: '2000-01-01T00:00:00Z' });
  await denyAll({ cookie: a.cookie }, 'Expired consent denied:');
  const expiredRange = await request(prefix + 'clean.wav', { cookie: a.cookie, headers: { range: 'bytes=0-9' } });
  ok('Expired tester range denied', expiredRange.status === 404 && !expiredRange.headers.has('content-range'));
  await stop();
  await start({ ...live, IYUN_SHIUR_V1_CONSENT_REVOKED: '1' });
  await denyAll({ cookie: a.cookie }, 'Revoked consent denied:');

  // The production Worker must not touch DB, SITE or any environment binding for these routes.
  const forbiddenEnv = new Proxy({}, { get() { throw Error('Worker accessed a binding'); } });
  for (const name of routes) {
    for (const method of ['GET', 'HEAD']) {
      const r = await worker.fetch(new Request('https://example.test' + prefix + name, { method, headers: { range: 'bytes=0-9', authorization: 'Bearer synthetic' } }), forbiddenEnv);
      ok('Production Worker hard-denies ' + method + ' ' + name, r.status === 404 && noCache(r));
    }
  }
} finally {
  await stop();
  fs.rmSync(data, { recursive: true, force: true });
}
console.log('\n' + count + ' synthetic V1 permission checks passed.');
