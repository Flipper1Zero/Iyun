// marks, collections and the sheet draft saved from two devices, on server.js and on the real worker (wrangler dev --local), the same requests must give the same answers, run: node tests/integration/state-merge-test.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { freePort } from '../../scripts/lib/free-port.mjs';
import { spawnTree } from '../../scripts/lib/spawn-tree.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const wrangler = path.join(root, 'node_modules/.bin/wrangler');
let failed = 0,
  total = 0;
const ok = (n, c, d = '') => {
  total++;
  if (!c) failed++;
  console.log((c ? '  ✓ ' : '  ✗ ') + n + (!c && d ? ' → ' + d : ''));
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const HL = 'iyun.daf.highlights.v1',
  COL = 'iyun.daf.collections.v1';
async function check(base, label) {
  for (let i = 0; i < 120; i++) {
    try {
      if ((await fetch(base + '/api/status')).ok) break;
    } catch {}
    await wait(500);
  }
  const r = await fetch(base + '/api/auth/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'u', email: 'merge' + Date.now() + '@example.test', password: 'password-merge', ageConfirmed: true }) });
  const cookie = 'iyun_session=' + (/iyun_session=([^;]*)/.exec(r.headers.get('set-cookie') || '') || [])[1];
  const call = async (method, body) => {
    const x = await fetch(base + '/api/state', { method, headers: { 'content-type': 'application/json', cookie }, body: body && JSON.stringify(body) });
    return { status: x.status, json: await x.json().catch(() => ({})) };
  };
  const put = (key, value, delta) => call('PUT', { key, value, delta });
  const get = async (key) => (await call('GET')).json.items.find((i) => i.key === key)?.value;
  const out = [];
  const rec = (x) => (out.push([x.status, x.json.value, x.json.clashes, x.json.merged]), x);
  rec(await put(HL, { '2a': { g1: 'yellow' } }, { all: 1 }));
  rec(await put(HL, { '2a': { g1: 'yellow', g2: 'blue' } }, { c: { '2a\ng2': null }, o: 0 }));
  let x = rec(await put(HL, { '2a': { g1: 'yellow', g3: 'pink' } }, { c: { '2a\ng3': null }, o: 0 }));
  ok(label + ': a device that was behind adds to the saved copy', JSON.stringify(await get(HL)) === '{"2a":{"g1":"yellow","g2":"blue","g3":"pink"}}', JSON.stringify(x));
  x = rec(await put(HL, { '2a': { g1: 'yellow', g2: 'green', g3: 'pink' } }, { c: { '2a\ng2': null }, o: 0 }));
  ok(label + ': one word, two colours: the saved one stays and the other comes back as a clash', x.json.value['2a'].g2 === 'blue' && x.json.clashes.length === 1 && x.json.clashes[0].other === 'green', JSON.stringify(x));
  x = rec(await put(HL, { '2a': { g2: 'blue', g3: 'pink' } }, { c: { '2a\ng1': '="yellow"' }, o: 0 }));
  ok(label + ': a removal applies', !('g1' in x.json.value['2a']));
  x = rec(await put(HL, { '3b': { g1: 'pink' } }));
  ok(label + ': an old page without a delta still replaces, as before', JSON.stringify(await get(HL)) === '{"3b":{"g1":"pink"}}' && !x.json.merged);
  x = rec(await put(HL, { '3b': { g1: 'pink' } }, 'nonsense'));
  ok(label + ': a delta of the wrong shape is ignored', x.status === 200);
  x = rec(await put(HL, 'nonsense', { all: 1 }));
  ok(label + ': a value of the wrong shape is not merged', x.status === 200 && !x.json.merged);
  x = rec(await put(HL, { a: { b: 'x'.repeat(150001) } }, { all: 1 }));
  ok(label + ': the size limit still holds', x.status === 400);
  rec(await put(COL, [], { all: 1 }));
  const many = await Promise.all(Array.from({ length: 8 }, (_, i) => put(COL, ['item ' + i], { all: 1 })));
  ok(label + ': eight saves at once all land', many.every((m) => m.status === 200) && (await get(COL)).slice().sort().join() === Array.from({ length: 8 }, (_, i) => 'item ' + i).join(), JSON.stringify(await get(COL)));
  return JSON.stringify(out);
}
const results = [];
for (const kind of ['server.js', 'worker']) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'state-merge-')),
    port = await freePort();
  let p;
  if (kind === 'server.js') p = spawn(process.execPath, ['server.js'], { cwd: root, env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', IYUN_DATA_DIR: dir }, stdio: 'ignore' });
  else {
    if (!fs.existsSync(wrangler)) {
      console.error('wrangler is not installed: run npm ci');
      process.exit(1);
    }
    spawnSync(wrangler, ['d1', 'migrations', 'apply', 'DB', '--local', '--persist-to', dir], { cwd: root });
    p = spawnTree(wrangler, ['dev', '--local', '--port', String(port), '--inspector-port', String(await freePort()), '--persist-to', dir], { cwd: root, stdio: 'ignore' });
  }
  try {
    results.push(await check('http://127.0.0.1:' + port, kind));
  } catch (e) {
    ok(kind + ' ran to the end', false, String(e && e.stack));
  }
  p.kill(kind === 'worker' ? 'SIGKILL' : 'SIGTERM');
}
ok('both servers gave the same answers', results.length === 2 && results[0] === results[1], results.join('\n'));
console.log(failed ? `\n${failed} of ${total} failed` : `\nall ${total} passed`);
process.exit(failed ? 1 : 0);
