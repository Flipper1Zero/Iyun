// an account that already holds notes under the old rows moves to per-note sync and back: the database is built the old way, notes are saved through the old state route, the new table is added the way a deploy adds it, then every note must be there, nothing may show as a conflict, the old route must keep showing the same notes (rollback), and what the old route writes afterwards must be folded in, run on the node server (sqlite) and on the worker (wrangler local D1 with the repo's migrations), run: node tests/integration/notes-migration-test.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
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
const DAF = 'iyun.daf.notes',
  PN = 'iyun.daf.pnotes.v1',
  BK = 'iyun.book.Genesis.1.notes',
  BKW = 'iyun.book.Genesis.1.writer';
const pn = (id, text) => ({ id, dafId: '2a', start: 'a', end: 'b', quote: 'q', text, created: 1, updated: 1 });
const legacy = {
  [DAF]: { '2a': 'old daf note', '3b': 'second daf note', '7a': 'third' },
  [PN]: { '2a': [pn('p1', 'phrase one'), pn('p2', 'phrase two')] },
  [BK]: 'old book note',
  [BKW]: 'old book draft',
};
async function signup(base, tag) {
  const r = await fetch(base + '/api/auth/signup', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: tag, email: tag + Date.now() + '@example.test', password: 'password-' + tag, ageConfirmed: true }),
  });
  const m = /iyun_session=([^;]*)/.exec(r.headers.get('set-cookie') || '');
  const u = { cookie: 'iyun_session=' + (m ? m[1] : '') };
  u.call = async (method, route, body) => {
    const x = await fetch(base + '/api/' + route, { method, headers: { 'content-type': 'application/json', cookie: u.cookie }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: x.status, json: await x.json().catch(() => ({})) };
  };
  return u;
}
async function populate(u, extra = {}) {
  for (const [key, value] of Object.entries({ ...legacy, ...extra })) ok('old route saves ' + key, (await u.call('PUT', 'state', { key, value })).status === 200);
}
const stateOf = async (u) => Object.fromEntries((await u.call('GET', 'state')).json.items.map((i) => [i.key, i.value]));
// the checks both runtimes share, `u` is an account whose notes were saved through the old route before the table existed
async function afterUpgrade(u, label) {
  const items = (await u.call('GET', 'notes')).json.items;
  const live = items.filter((i) => !i.deleted);
  ok(label + ': every old note is a note (3 daf + 2 phrase + 2 book)', live.length === 7, live.map((i) => i.id).join());
  ok(label + ': ids are stable and typed', ['daf:2a', 'daf:3b', 'daf:7a', 'pn:p1', 'pn:p2', 'bk:' + BK, 'bk:' + BKW].every((id) => live.some((i) => i.id === id)));
  ok(label + ': text is unchanged', live.find((i) => i.id === 'daf:2a').value === 'old daf note' && live.find((i) => i.id === 'pn:p2').value.text === 'phrase two' && live.find((i) => i.id === 'bk:' + BK).value === 'old book note');
  ok(label + ': nothing is marked as a conflict', items.every((i) => !i.alts.length));
  const again = (await u.call('GET', 'notes')).json.items;
  ok(label + ': a second read changes nothing (no duplicates, same revisions)', JSON.stringify(again.map((i) => [i.id, i.rev])) === JSON.stringify(items.map((i) => [i.id, i.rev])));
  // rollback view: what an old page reads is exactly what was saved
  const st = await stateOf(u);
  ok(label + ': the old route still shows the same notes', JSON.stringify(st[DAF]) === JSON.stringify(legacy[DAF]) && st[BK] === legacy[BK] && st[BKW] === legacy[BKW] && st[PN]['2a'].length === 2, JSON.stringify(st[DAF]));
  // a new-style edit shows up for an old page
  const rev = (id) => live.find((i) => i.id === id).rev;
  await u.call('POST', 'notes', { ops: [{ id: 'daf:2a', base: rev('daf:2a'), value: 'edited by a new page', writer: 'new' }, { id: 'daf:7a', base: rev('daf:7a'), deleted: true, writer: 'new' }, { id: 'daf:9z', base: 0, value: 'added by a new page', writer: 'new' }] });
  const st2 = await stateOf(u);
  ok(label + ': an old page sees new edits, additions and deletions', st2[DAF]['2a'] === 'edited by a new page' && st2[DAF]['9z'] === 'added by a new page' && !('7a' in st2[DAF]) && st2[DAF]['3b'] === 'second daf note', JSON.stringify(st2[DAF]));
  // an old page (rollback window) edits and deletes through the old route
  await u.call('PUT', 'state', { key: DAF, value: { ...st2[DAF], '3b': 'edited by an old page' } });
  let after = (await u.call('GET', 'notes')).json.items;
  ok(label + ': an old page edit of an untouched note is folded in cleanly', after.find((i) => i.id === 'daf:3b').value === 'edited by an old page' && !after.find((i) => i.id === 'daf:3b').alts.length);
  const st3 = await stateOf(u);
  const gone = { ...st3[DAF] };
  delete gone['9z'];
  delete gone['3b'];
  await u.call('PUT', 'state', { key: DAF, value: gone });
  after = (await u.call('GET', 'notes')).json.items;
  ok(label + ': an old page deletion of a note it wrote last becomes a deletion', after.find((i) => i.id === 'daf:3b').deleted === true);
  const z = after.find((i) => i.id === 'daf:9z');
  ok(label + ': but its deletion of a note a newer page wrote last is kept as a version, not applied', z.deleted === false && z.alts.length === 1 && z.alts[0].deleted === true, JSON.stringify(z));
  // an old page overwrites a note a new page wrote last: both versions are kept
  await u.call('PUT', 'state', { key: DAF, value: { ...gone, '2a': 'old page overwrite' } });
  after = (await u.call('GET', 'notes')).json.items;
  const clash = after.find((i) => i.id === 'daf:2a');
  ok(label + ': an old page clash with a newer page keeps both', clash.alts.length === 1 && [clash.value, clash.alts[0].value].sort().join('|') === 'edited by a new page|old page overwrite', JSON.stringify(clash));
  // two resolutions of the same conflict at once: one wins, the other is told it is stale
  const rs = await Promise.all(
    ['first', 'second'].map((v) => u.call('POST', 'notes', { ops: [{ id: 'daf:2a', base: clash.rev, value: v, resolve: true, writer: v }] }))
  );
  const sts = rs.map((r) => r.json.results[0].status).sort().join();
  ok(label + ': two resolutions of one conflict: one applies, the other is stale', sts === 'ok,stale', sts);
  const fin = (await u.call('GET', 'notes')).json.items.find((i) => i.id === 'daf:2a');
  ok(label + ': and the conflict is closed', fin.alts.length === 0 && ['first', 'second'].includes(fin.value));
  ok(label + ': the old route follows the resolution', (await stateOf(u))[DAF]['2a'] === fin.value);
  // delete versus edit
  const cur = (await u.call('GET', 'notes')).json.items.find((i) => i.id === 'bk:' + BK);
  await u.call('POST', 'notes', { ops: [{ id: 'bk:' + BK, base: cur.rev, deleted: true, writer: 'a' }] });
  const de = await u.call('POST', 'notes', { ops: [{ id: 'bk:' + BK, base: cur.rev, value: 'edit against delete', writer: 'b' }] });
  const d = (await u.call('GET', 'notes')).json.items.find((i) => i.id === 'bk:' + BK);
  ok(label + ': an edit against a deletion keeps the deletion and the edit', de.json.results[0].status === 'conflict' && d.deleted === true && d.alts[0].value === 'edit against delete');
}
// ---- node server
{
  console.log('node server (sqlite)');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'notes-mig-'));
  const start = async () => {
    const port = await freePort();
    const p = spawn(process.execPath, ['server.js'], { cwd: root, env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', IYUN_DATA_DIR: dir }, stdio: 'ignore' });
    const base = 'http://127.0.0.1:' + port;
    for (let i = 0; i < 60; i++) {
      try {
        if ((await fetch(base + '/api/status')).ok) break;
      } catch {}
      await wait(200);
    }
    return { p, base };
  };
  let s = await start();
  const u = await signup(s.base, 'mig');
  await populate(u);
  const email = (await u.call('GET', 'auth/me')).json.user.email;
  s.p.kill();
  await wait(400);
  // the database as it was before this change: no user_notes table
  const db = new DatabaseSync(path.join(dir, 'iyun.sqlite'));
  db.exec('DROP TABLE user_notes');
  const rows = db.prepare('SELECT COUNT(*) AS n FROM user_state').get().n;
  db.close();
  ok('the old database holds the notes and no notes table', rows >= 4);
  s = await start();
  const db2 = new DatabaseSync(path.join(dir, 'iyun.sqlite'));
  ok('starting the new server adds the table', !!db2.prepare("SELECT name FROM sqlite_master WHERE name='user_notes'").get());
  db2.close();
  const again = await fetch(s.base + '/api/auth/signin', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'password-mig' }) });
  const m = /iyun_session=([^;]*)/.exec(again.headers.get('set-cookie') || '');
  const u2 = { call: async (method, route, body) => {
    const x = await fetch(s.base + '/api/' + route, { method, headers: { 'content-type': 'application/json', cookie: 'iyun_session=' + m[1] }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: x.status, json: await x.json().catch(() => ({})) };
  } };
  await afterUpgrade(u2, 'node');
  const other = await signup(s.base, 'someone');
  ok('node: another account sees none of it', (await other.call('GET', 'notes')).json.items.length === 0 && !(await stateOf(other))[DAF]);
  s.p.kill();
}
// ---- worker
if (!fs.existsSync(wrangler)) console.log('wrangler is not installed, worker part skipped');
else {
  console.log('worker (wrangler local D1)');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'notes-mig-w-'));
  const run = (args) => spawnSync(wrangler, args, { cwd: root, encoding: 'utf8' });
  let r = run(['d1', 'migrations', 'apply', 'DB', '--local', '--persist-to', dir]);
  ok('worker: migrations apply', r.status === 0);
  // put the database back to before 0013
  r = run(['d1', 'execute', 'DB', '--local', '--persist-to', dir, '--command', "DROP TABLE user_notes; DELETE FROM d1_migrations WHERE name LIKE '0013%'"]);
  ok('worker: database set back to before 0013', r.status === 0, (r.stdout + r.stderr).slice(-200));
  const port = await freePort();
  const w = spawnTree(wrangler, ['dev', '--local', '--port', String(port), '--inspector-port', String(await freePort()), '--persist-to', dir], { cwd: root, stdio: 'ignore' });
  const base = 'http://127.0.0.1:' + port;
  try {
    for (let i = 0; i < 120; i++) {
      try {
        if ((await fetch(base + '/api/status')).ok) break;
      } catch {}
      await wait(500);
    }
    const u = await signup(base, 'wmig');
    await populate(u);
    const before = await u.call('GET', 'notes');
    const oldState = await stateOf(u);
    ok(
      'worker: the old worker code path works without the table for plain state saves',
      JSON.stringify(oldState[DAF]) === JSON.stringify(legacy[DAF]) &&
        oldState[BK] === legacy[BK] &&
        oldState[BKW] === legacy[BKW] &&
        oldState[PN]['2a'].length === 2
    );
    ok('worker: asking for notes before the migration fails loudly, not with empty data', before.status >= 500 || (before.json.items || []).length === 7);
    r = run(['d1', 'migrations', 'apply', 'DB', '--local', '--persist-to', dir]);
    ok('worker: 0013 applies to the populated database', r.status === 0 && /0013_user_notes/.test(r.stdout + r.stderr), (r.stdout + r.stderr).slice(-200));
    await afterUpgrade(u, 'worker');
  } finally {
    w.kill('SIGKILL');
    await wait(300);
  }
}
console.log(failed ? `\n${failed} of ${total} failed` : `\nall ${total} passed`);
process.exit(failed ? 1 : 0);
