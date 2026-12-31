// sheet questions on the real worker (wrangler local D1): the person who wrote a class sheet sees a classmate's name only if they teach the class, run: node tests/integration/worker-sheet-questions-test.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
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
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'worker-sq-'));
ok('migrations apply', spawnSync(wrangler, ['d1', 'migrations', 'apply', 'DB', '--local', '--persist-to', dir], { cwd: root }).status === 0);
const port = await freePort(),
  base = 'http://127.0.0.1:' + port;
const w = spawnTree(wrangler, ['dev', '--local', '--port', String(port), '--inspector-port', String(await freePort()), '--persist-to', dir, '--var', 'CLASSROOMS_ENABLED:1', '--var', 'SHEET_QUESTIONS_ENABLED:1'], { cwd: root, stdio: 'ignore' });
try {
  for (let i = 0; i < 120; i++) {
    try {
      if ((await fetch(base + '/api/status')).ok) break;
    } catch {}
    await wait(500);
  }
  const user = async (tag) => {
    const r = await fetch(base + '/api/auth/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Name' + tag, email: tag + Date.now() + '@example.test', password: 'password-' + tag, ageConfirmed: true }) });
    const m = /iyun_session=([^;]*)/.exec(r.headers.get('set-cookie') || '');
    const u = { cookie: 'iyun_session=' + m[1], name: 'Name' + tag };
    u.call = async (method, route, body) => {
      const x = await fetch(base + '/api/' + route, { method, headers: { 'content-type': 'application/json', cookie: u.cookie }, body: body === undefined ? undefined : JSON.stringify(body) });
      return { status: x.status, json: await x.json().catch(() => ({})) };
    };
    return u;
  };
  const T = await user('teach'),
    S1 = await user('stuone'),
    S2 = await user('stutwo');
  const room = (await T.call('POST', 'rooms', { name: 'Class', mode: 'class' })).json.room;
  await S1.call('POST', 'rooms/join', { code: room.code });
  await S2.call('POST', 'rooms/join', { code: room.code });
  const blocks = [{ type: 'note', text: 'x' }];
  const mine = (await S1.call('POST', 'sheets', { title: 's', blocks, roomId: room.id, allowQuestions: true })).json.id;
  const theirs = (await T.call('POST', 'sheets', { title: 't', blocks, roomId: room.id, allowQuestions: true })).json.id;
  await S2.call('POST', 'sheets/' + mine + '/questions', { body: 'why?' });
  await S1.call('POST', 'sheets/' + theirs + '/questions', { body: 'and this?' });
  const seen = (await S1.call('GET', 'sheets/' + mine + '/questions')).json.questions;
  ok('the student author sees the question but not the classmate name', seen.length === 1 && seen[0].name === undefined && !JSON.stringify(seen).includes('stutwo'), JSON.stringify(seen));
  // the same rule on the class sheet itself and on the member list (IY-T012)
  const byClassmate = (await S2.call('GET', 'sheets/' + mine)).json;
  ok('a classmate opens a student class sheet with no author name', byClassmate.sheet?.author === '' && !JSON.stringify(byClassmate).includes(S1.name), JSON.stringify(byClassmate));
  ok('the teacher still sees who wrote it', (await T.call('GET', 'sheets/' + mine)).json.sheet.author === S1.name);
  const roster = (await S1.call('GET', 'rooms/' + room.id + '/members')).json;
  ok('a student member list holds no classmate name', roster.count === 3 && roster.members.length === 2 && !JSON.stringify(roster).includes(S2.name), JSON.stringify(roster));
  const tv = (await T.call('GET', 'sheets/' + theirs + '/questions')).json.questions;
  ok('the teacher author still sees who asked', tv.length === 1 && tv[0].name === S1.name, JSON.stringify(tv));
  const open = (await S1.call('POST', 'sheets', { title: 'o', blocks, allowQuestions: true })).json.id;
  await S2.call('POST', 'sheets/' + open + '/questions', { body: 'open?' });
  ok('a sheet outside a class still shows names to its author', (await S1.call('GET', 'sheets/' + open + '/questions')).json.questions[0].name === S2.name);

  // the classmates are told when an account is deleted, here b/c this test already has a worker and a class
  const stop = new AbortController(), stream = await fetch(base + '/api/events', { headers: { cookie: S1.cookie }, signal: stop.signal });
  let heard = '';
  (async () => {
    const text = new TextDecoder();
    for await (const part of stream.body) heard += text.decode(part, { stream: true });
  })().catch(() => {});
  const hears = async (type) => {
    for (let i = 0; i < 25; i++) {
      if (heard.split('\n\n').some((e) => e.includes('event: ' + type) && e.includes(room.id))) return true;
      await wait(200);
    }
    return false;
  };
  await wait(500);
  heard = '';
  ok('a student deletes their account', (await S2.call('DELETE', 'account', { password: 'password-stutwo' })).status === 200);
  ok('the class is told that a member left', await hears('roomchange'), heard);
  ok('and not that the class is gone', !heard.includes('roomgone'), heard);
  ok('the teacher deletes their account', (await T.call('DELETE', 'account', { password: 'password-teach' })).status === 200);
  ok('the class is told that it is gone', await hears('roomgone'), heard);
  stop.abort();
} finally {
  w.kill('SIGKILL');
  await wait(300);
}
console.log(failed ? `\n${failed} of ${total} failed` : `\nall ${total} passed`);
process.exit(failed ? 1 : 0);
