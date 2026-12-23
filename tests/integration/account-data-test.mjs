// the account download holds something from every table that names the user, on both servers, and an account cannot keep more sheets than its list shows, run: node tests/integration/account-data-test.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { freePort } from '../../scripts/lib/free-port.mjs';
const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { MAX_SHEETS } = createRequire(import.meta.url)('../../worker/state-keys.js');
let failed = 0;
const ok = (n, c, d = '') => {
  if (!c) failed++;
  console.log((c ? '  ✓ ' : '  ✗ ') + n + (!c && d ? ' → ' + d : ''));
};
// every table with a column that holds an account id
const schema = fs.readdirSync(path.join(root, 'migrations')).filter((f) => f.endsWith('.sql')).map((f) => fs.readFileSync(path.join(root, 'migrations', f), 'utf8')).join('\n');
const tables = [...schema.matchAll(/CREATE TABLE IF NOT EXISTS (\w+)\s*\(([^;]*)\)/g)].filter((m) => /\b(user_id|owner_id|reporter)\b/.test(m[2])).map((m) => m[1]);
ok('the schema was read', tables.length >= 13, tables.join());
const part = (file, from, to) => {
  const s = fs.readFileSync(path.join(root, file), 'utf8'),
    i = s.indexOf(from);
  return s.slice(i, s.indexOf(to, i));
};
const exports = { 'server.js': part('server.js', 'function exportAccount', 'content-disposition'), 'worker/index.js': part('worker/index.js', "'/api/account/export'", 'content-disposition') };
for (const [file, code] of Object.entries(exports)) {
  const missing = tables.filter((t) => !new RegExp('(FROM|JOIN) ' + t + '\\b').test(code));
  ok(file + ' exports every one of them', !missing.length, missing.join());
}
const port = await freePort(),
  base = 'http://127.0.0.1:' + port + '/api/',
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'acct-'));
const srv = spawn(process.execPath, ['server.js'], { cwd: root, env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', IYUN_DATA_DIR: dir }, stdio: 'ignore' });
try {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(base + 'status')).ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  const user = async (tag) => {
    const r = await fetch(base + 'auth/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: tag, email: tag + '@example.test', password: 'long-enough-password-1', ageConfirmed: true }) });
    const cookie = (r.headers.get('set-cookie') || '').split(';')[0],
      id = (await r.json()).user.id;
    return { id, call: async (method, route, body) => {
      const x = await fetch(base + route, { method, headers: { 'content-type': 'application/json', cookie }, body: body && JSON.stringify(body) });
      return { status: x.status, json: await x.json().catch(() => ({})) };
    } };
  };
  const A = await user('first'), B = await user('second');
  const db = new DatabaseSync(path.join(dir, 'iyun.sqlite')), now = new Date().toISOString();
  db.exec('PRAGMA busy_timeout=3000');
  const room = (await A.call('POST', 'rooms', { name: 'Class' })).json.room;
  db.prepare('INSERT INTO assignments(id,room_id,owner_id,ref,created_at) VALUES(?,?,?,?,?)').run('as1', room.id, A.id, 'Berakhot 2a', now);
  const blocks = [{ type: 'note', text: 'x' }];
  const theirs = (await B.call('POST', 'sheets', { title: 'theirs', blocks })).json.id;
  await A.call('POST', 'sheets/' + theirs + '/report', { reason: 'a reason to look at it' });
  const mine = (await A.call('GET', 'account/export')).json, other = (await B.call('GET', 'account/export')).json;
  ok('assignments a teacher set are in the download', mine.assignmentsSet?.[0]?.ref === 'Berakhot 2a');
  ok('so are the reports they made', mine.sheetReports?.[0]?.sheet_id === theirs, JSON.stringify(mine.sheetReports));
  ok('and when their sessions end', mine.sessions?.length === 1);
  ok('nobody else gets them', other.assignmentsSet?.length === 0 && other.sheetReports?.length === 0);
  ok('no secret is in the download', !/token_hash|"salt"|"hash"|password/.test(JSON.stringify(mine)));
  const add = db.prepare('INSERT INTO sheets(id,user_id,title,body,created_at) VALUES(?,?,?,?,?)');
  for (let i = 0; i < MAX_SHEETS; i++) add.run('cap' + i, A.id, 't', '[]', now);
  const full = await A.call('POST', 'sheets', { title: 'one more', blocks });
  ok('a sheet past the limit is refused, with the reason', full.status === 413 && /Delete one/.test(full.json.error), JSON.stringify(full));
  db.prepare("DELETE FROM sheets WHERE id='cap0'").run();
  ok('after deleting one it is published', (await A.call('POST', 'sheets', { title: 'one more', blocks })).status === 201);
  db.close();
} finally {
  srv.kill();
}
console.log(failed ? failed + ' failed' : 'all passed');
process.exit(failed ? 1 : 0);
