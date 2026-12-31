// the database backup and restore tools against a real wrangler local D1 built from the repo's migrations,
// all data is made up, nothing here reaches Cloudflare, run: node tests/integration/db-backup-test.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { getPlatformProxy } from 'wrangler';
import { createBackup, userTables, wranglerRunner, root } from '../../scripts/lib/db-backup.mjs';

let failed = 0,
  total = 0;
const ok = (n, c, d = '') => {
  total++;
  if (!c) failed++;
  console.log((c ? '  ✓ ' : '  ✗ ') + n + (!c && d ? ' → ' + d : ''));
};
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'db-backup-'));
const config = path.join(tmp, 'wrangler.json');
fs.writeFileSync(
  config,
  JSON.stringify({
    name: 'db-backup-test',
    compatibility_date: '2025-09-01',
    d1_databases: [{ binding: 'DB', database_name: 'db-backup-test', database_id: '00000000-0000-0000-0000-000000000000', migrations_dir: path.join(root, 'migrations') }],
  })
);
const out = path.join(tmp, 'backups');
const node = (script, ...args) => {
  const r = spawnSync(process.execPath, [path.join(root, 'scripts/release', script), ...args], { cwd: root, encoding: 'utf8' });
  return { status: r.status, text: r.stdout + r.stderr };
};

let r = wranglerRunner(['d1', 'migrations', 'apply', 'DB', '--local', '--config', config], { CI: '1' });
ok('the repo migrations apply to an empty local D1', r.status === 0, r.stderr.slice(-300));

// ---- made-up rows in every table
const SECRET = 'synthetic-private-marker';
const hebrew = 'בְּרֵאשִׁ֖ית בָּרָ֣א אֱלֹהִ֑ים';
const tricky = `${SECRET} 'single' "double" \`tick\`; -- not a comment\n/* nor this */\r\nINSERT INTO users VALUES(1);\n${hebrew}\t😀\u2028`;
const typed = 'typed \\n and \\r beside a real\nline break\r';
const big = (hebrew + "'\n" + 'x').repeat(4000); // well past D1's 100,000 byte statement limit
const rows = {
  users: [
    ['u1', 'one@example.test', tricky, 'salt', 'hash', '2026-01-01'],
    ['u2', 'two@example.test', hebrew, '', 'hash', '2026-01-02'],
  ],
  sessions: [['t1', 'u1', 9007199254740991]],
  user_state: [
    ['u1', 'big', big, 1],
    ['u1', 'mixed', typed, 0],
    ['u2', 'json', JSON.stringify({ a: tricky }), -5],
  ],
  rooms: [['r1', hebrew, 'CODE1', 'u1', '2026', 'class']],
  room_members: [
    ['r1', 'u1', 'coteacher', null],
    ['r1', 'u2', 'member', '2026'],
  ],
  messages: [['m1', 'r1', 'u2', 'Genesis.1.1', typed, '2026']],
  attempts: [['k', 1], ['k', 1]],
  sheets: [['s1', 'u1', 'title', tricky, '2026', 0, 0, null, '', 1]],
  sheet_reports: [['s1', 'anon', '', '2026']],
  room_passages: [['p1', 'r1', 'Genesis.1.1', 0, '/x?a=1&b=2', '2026']],
  room_questions: [['q1', 'r1', 'u2', 'ref', 'NULL', '2026', null, null]],
  assignments: [['a1', 'r1', 'u1', 'ref', '', 'a\0b', null, '2026']],
  assignment_status: [['a1', 'u2', 'r1', null, '']],
  contact_messages: [['c1', 'safety', 'body\n\nwith blank lines\n', '', '2026', 0]],
  sheet_questions: [['sq1', 's1', 'u2', 'question', '2026', null, null]],
  assignment_grades: [['a1', 'u2', 'r1', '100%', 'good\\job', '2026']],
  ai_spend: [['2026-12', 123456789]],
  reviewers: [['u1', '2026']],
  user_notes: [
    ['u1', 'daf:2a', 3, typed, 0, JSON.stringify([tricky]), 'w', 2, 1],
    ['u1', 'daf:2b', 4, null, 1, '[]', '', 0, 2],
  ],
};
{
  const proxy = await getPlatformProxy({ configPath: config, persist: { path: path.join(tmp, '.wrangler/state/v3') } });
  for (const [table, list] of Object.entries(rows))
    for (const row of list)
      await proxy.env.DB.prepare(`INSERT INTO ${table} VALUES(${row.map(() => '?').join(',')})`)
        .bind(...row)
        .run();
  await proxy.dispose();
}
const d1Dir = path.join(tmp, '.wrangler/state/v3/d1/miniflare-D1DatabaseObject');
const sourceFile = fs
  .readdirSync(d1Dir)
  .filter((f) => f.endsWith('.sqlite'))
  .map((f) => path.join(d1Dir, f))
  .find((f) => {
    const db = new DatabaseSync(f);
    const found = userTables(db).includes('users');
    db.close();
    return found;
  });

// schema as the parts that matter, and every value with its type
function snapshot(file) {
  const db = new DatabaseSync(file);
  const out = { schema: {}, rows: {} };
  for (const t of userTables(db)) {
    const cols = db.prepare(`PRAGMA table_info("${t}")`).all();
    const indexes = db
      .prepare(`PRAGMA index_list("${t}")`)
      .all()
      .map((i) => [i.unique, i.origin, i.origin === 'c' ? i.name : '', db.prepare(`PRAGMA index_info("${i.name}")`).all().map((c) => c.name)].join(':'))
      .sort();
    out.schema[t] = JSON.stringify([cols, indexes, db.prepare(`PRAGMA foreign_key_list("${t}")`).all()]);
    out.rows[t] = db
      .prepare(`SELECT ${cols.map((c, i) => `typeof("${c.name}") AS t${i}, hex("${c.name}") AS v${i}`).join(',')} FROM "${t}"`)
      .all()
      .map((row) => JSON.stringify(Object.values(row)))
      .sort();
  }
  db.close();
  return out;
}
const source = snapshot(sourceFile);
const empty = Object.keys(source.rows).filter((t) => !source.rows[t].length);
ok('every table has synthetic rows (add them here with a new migration)', !empty.length, empty.join());

// ---- back up with the real command, restore with the real command
r = node('db-backup.mjs', '--config', config, '--out', out);
ok('a local backup succeeds and is verified', r.status === 0 && /Verified/.test(r.text), r.text);
ok('the backup prints counts and no row contents', /users: 2 rows/.test(r.text) && !r.text.includes(SECRET) && !r.text.includes('example.test') && !r.text.includes(hebrew));
const dir = path.join(out, fs.readdirSync(out)[0]);
ok('the folder and files are private to this account', (fs.statSync(dir).mode & 0o077) === 0 && fs.readdirSync(dir).every((f) => (fs.statSync(path.join(dir, f)).mode & 0o077) === 0));
ok('only the dump, the fixups and the manifest are left', fs.readdirSync(dir).sort().join() === 'database.sql,fixups.sql,manifest.json', fs.readdirSync(dir).join());
const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
ok('the manifest records a row count per table', Object.keys(source.rows).every((t) => manifest.tables[t]?.rows === source.rows[t].length));
ok('the manifest notes values too large for D1 to import', manifest.largestStatementBytes > 100000);

const restored = path.join(tmp, 'restored.sqlite');
r = node('db-restore.mjs', dir, '--to', restored);
ok('the restore succeeds', r.status === 0, r.text);
ok('the restore prints no row contents', !r.text.includes(SECRET) && !r.text.includes('example.test'));
const back = snapshot(restored);
ok('same tables', Object.keys(back.rows).join() === Object.keys(source.rows).join());
for (const t of Object.keys(source.rows)) {
  ok(t + ': same columns, indexes and foreign keys', back.schema[t] === source.schema[t]);
  ok(t + ': same rows, values and types', JSON.stringify(back.rows[t]) === JSON.stringify(source.rows[t]), back.rows[t]?.length + ' of ' + source.rows[t].length);
}
{
  const db = new DatabaseSync(restored);
  ok('no broken foreign keys', db.prepare('PRAGMA foreign_key_check').all().length === 0);
  ok('foreign keys still cascade', (db.exec("DELETE FROM sheets WHERE id='s1'"), db.prepare('SELECT COUNT(*) n FROM sheet_questions').get().n === 0));
  db.close();
}

// ---- a damaged backup is refused and leaves nothing behind
let n = 0;
function refused(name, damage, expect) {
  const copy = path.join(tmp, 'damaged' + ++n),
    to = path.join(tmp, 'damaged' + n + '.sqlite');
  fs.cpSync(dir, copy, { recursive: true });
  damage((f) => path.join(copy, f));
  const got = node('db-restore.mjs', copy, '--to', to);
  ok(name + ' is rejected', got.status === 1 && expect.test(got.text) && !fs.existsSync(to) && !fs.existsSync(to + '.partial') && !got.text.includes(SECRET), got.text);
}
refused('a truncated dump', (f) => fs.truncateSync(f('database.sql'), fs.statSync(f('database.sql')).size - 200), /truncated or altered/);
refused('one altered byte', (f) => {
  const b = fs.readFileSync(f('database.sql'));
  b[b.indexOf('one@example')] = 'O'.charCodeAt(0);
  fs.writeFileSync(f('database.sql'), b);
}, /truncated or altered/);
refused('altered fixups', (f) => fs.writeFileSync(f('fixups.sql'), ''), /truncated or altered/);
refused('a missing dump', (f) => fs.rmSync(f('database.sql')), /missing/);
refused('a truncated manifest', (f) => fs.truncateSync(f('manifest.json'), 100), /manifest/);
refused('a wrong row count in the manifest', (f) => {
  const m = JSON.parse(fs.readFileSync(f('manifest.json'), 'utf8'));
  m.tables.users.rows = 3;
  fs.writeFileSync(f('manifest.json'), JSON.stringify(m));
}, /differ from the manifest: users/);
refused('an unverified backup', (f) => {
  const m = JSON.parse(fs.readFileSync(f('manifest.json'), 'utf8'));
  m.verified = false;
  fs.writeFileSync(f('manifest.json'), JSON.stringify(m));
}, /did not match its source/);

// ---- the guards
const before = fs.readFileSync(restored);
r = node('db-restore.mjs', dir, '--to', restored);
ok('a restore never overwrites a database', r.status === 1 && /already exists/.test(r.text) && fs.readFileSync(restored).equals(before), r.text);
r = node('db-restore.mjs', dir, '--to', path.join(tmp, 'x.sqlite'), '--remote');
ok('a restore refuses --remote', r.status === 1 && /never targets production/.test(r.text) && !fs.existsSync(path.join(tmp, 'x.sqlite')), r.text);
r = node('db-backup.mjs', '--config', config, '--out', path.join(root, 'docs'));
ok('a backup refuses a tracked folder of the repository', r.status === 1 && /inside the repository/.test(r.text) && !fs.readdirSync(path.join(root, 'docs')).some((f) => f.startsWith('iyun-db-')), r.text);
r = node('db-restore.mjs', dir, '--to', path.join(root, 'restored.db'));
ok('a restore refuses a tracked folder of the repository', r.status === 1 && /inside the repository/.test(r.text) && !fs.existsSync(path.join(root, 'restored.db')), r.text);
r = node('db-backup.mjs', '--remote', '--dry-run', '--out', path.join(tmp, 'none'));
ok('a dry run runs nothing', r.status === 0 && /Nothing was run/.test(r.text) && !fs.existsSync(path.join(tmp, 'none')), r.text);

// ---- the production path, with a stand-in for wrangler that answers from the local database
const calls = [];
const standIn = (change) => (args, env) => {
  calls.push(args);
  if (args[1] === 'time-travel') return { status: 0, stdout: '{"bookmark":"made-up-bookmark"}', stderr: '' };
  if (args[0] === 'deployments') return { status: 0, stdout: '{"versions":[{"version_id":"made-up-version","percentage":100}]}', stderr: '' };
  const got = wranglerRunner(args.map((a) => (a === '--remote' ? '--local' : a)), env);
  return change ? change(args, got) : got;
};
const remote = createBackup({ remote: true, out, config, run: standIn() });
ok('--remote exports and checks the remote database, then records the bookmark and Worker version',
  calls.some((a) => a[1] === 'export') && calls.some((a) => a[1] === 'execute') &&
    calls.filter((a) => a[1] === 'export' || a[1] === 'execute').every((a) => a.includes('--remote')) &&
    remote.manifest.verified && remote.manifest.timeTravel.bookmark === 'made-up-bookmark' && remote.manifest.workerDeployment.versions[0].version_id === 'made-up-version');
ok('--remote only reads', calls.every((a) => ['d1 export', 'd1 execute', 'd1 time-travel', 'deployments status'].includes(a.slice(0, 2).join(' '))) &&
    calls.some((a) => a[1] === 'time-travel') && calls.filter((a) => a[1] === 'time-travel').every((a) => a[2] === 'info') &&
    calls.filter((a) => a[1] === 'execute').every((a) => a[a.indexOf('--command') + 1].split(';\n').every((q) => q.startsWith('SELECT '))));
const changed = createBackup({
  out,
  config,
  run: standIn((args, got) => {
    if (args[1] !== 'execute') return got;
    const answer = JSON.parse(got.stdout.slice(got.stdout.search(/^\[/m)));
    answer.find((a) => a.results[0]?.t === 'messages').results[0].n++;
    return { ...got, stdout: JSON.stringify(answer) };
  }),
});
ok('a copy that differs from its source is marked unverified', changed.manifest.verified === false && changed.problems.join() === 'messages', changed.problems.join());

fs.rmSync(tmp, { recursive: true, force: true });
console.log(failed ? `\n${failed} of ${total} failed` : `\nall ${total} passed`);
process.exit(failed ? 1 : 0);
