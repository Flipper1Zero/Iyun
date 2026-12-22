// shared by scripts/release/db-backup.mjs and db-restore.mjs (docs/implementation/DATABASE-BACKUP.md)
// nothing here may print a row: backups hold personal data
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const DUMP = 'database.sql';
export const FIXUPS = 'fixups.sql';
export const MANIFEST = 'manifest.json';
export const D1_STATEMENT_LIMIT = 100000;

export const sha256 = (bytes) => crypto.createHash('sha256').update(bytes).digest('hex');
const id = (name) => '"' + name.replaceAll('"', '""') + '"';
const lit = (text) => "'" + text.replaceAll("'", "''") + "'";

// true when `target` may hold personal data: outside the repository, or ignored by git
export function safeLocation(target) {
  let dir = path.resolve(target);
  const missing = [];
  while (!fs.existsSync(dir)) {
    missing.unshift(path.basename(dir));
    dir = path.dirname(dir);
  }
  const full = path.join(fs.realpathSync(dir), ...missing);
  const rel = path.relative(fs.realpathSync(root), full);
  if (rel === '..' || rel.startsWith('..' + path.sep) || path.isAbsolute(rel)) return true;
  return rel !== '' && spawnSync('git', ['check-ignore', '-q', '--', rel], { cwd: root }).status === 0;
}

export function userTables(db) {
  return db
    .prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
    .all()
    .map((r) => r.name)
    .filter((n) => !/^(sqlite_|_cf_)/.test(n));
}
const columns = (db, table) => db.prepare('PRAGMA table_info(' + id(table) + ')').all();

// load a dump into an empty database, errors never quote the file b/c it is personal data
export function loadDump(db, dump, fixups = '') {
  // the export writes a NUL character as it is, and sql text ends at a NUL, it can only be inside a quoted value
  const sql = dump.toString('utf8').replaceAll('\0', "'||char(0)||'");
  try {
    db.exec('BEGIN');
    db.exec(sql);
    if (fixups.length) db.exec(fixups.toString('utf8'));
    db.exec('COMMIT');
  } catch (e) {
    throw Error('The SQL does not load (SQLite error ' + (e.errcode ?? 'unknown') + ')');
  }
  if (db.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok') throw Error('Integrity check failed');
  const broken = db.prepare('PRAGMA foreign_key_check').all();
  if (broken.length) throw Error('Broken foreign keys in: ' + [...new Set(broken.map((r) => r.table))].join(', '));
}

// rows and a digest of every value and its type, per table
export function describeTables(db) {
  const out = {};
  for (const table of userTables(db)) {
    const cols = columns(db, table).map((c, i) => `typeof(${id(c.name)}) AS t${i}, hex(${id(c.name)}) AS v${i}`);
    const rows = db
      .prepare(`SELECT ${cols.join(',')} FROM ${id(table)}`)
      .all()
      .map((r) => JSON.stringify(Object.values(r)))
      .sort();
    out[table] = { rows: rows.length, sha256: sha256(rows.join('\n')) };
  }
  return out;
}

// counts, byte totals and null totals that can be asked of D1 and of the loaded dump alike
function fingerprintSql(db, table) {
  const parts = columns(db, table).flatMap((c, i) => [
    `total(length(CAST(${id(c.name)} AS BLOB))) AS b${i}`,
    `total(${id(c.name)} IS NULL) AS n${i}`,
  ]);
  return `SELECT ${lit(table)} AS t, count(*) AS n, ${parts.join(', ')} FROM ${id(table)}`;
}

// wrangler's export turns a typed backslash-n into a line break when the same value also holds a real one,
// so those values are fetched again as exact bytes and written back over the loaded dump
function fixupSql(db, table) {
  const cols = columns(db, table);
  const key = cols.filter((c) => c.pk);
  if (!key.length) return [];
  const where = key.map((c) => `'CAST(${id(c.name)} AS BLOB)=X'''||hex(${id(c.name)})||''''`).join("||' AND '||");
  return cols
    .filter((c) => /TEXT/i.test(c.type))
    .map((c) => {
      const col = id(c.name);
      return (
        `SELECT 'UPDATE ${id(table)} SET ${col}=CAST(X'''||hex(${col})||''' AS TEXT) WHERE '||${where}||';' AS fix FROM ${id(table)}` +
        ` WHERE (instr(${col},char(10))>0 OR instr(${col},char(13))>0) AND (instr(${col},'\\n')>0 OR instr(${col},'\\r')>0)`
      );
    });
}

export function wranglerRunner(args, env) {
  const r = spawnSync(path.join(root, 'node_modules/.bin/wrangler'), args, {
    encoding: 'utf8',
    maxBuffer: 1 << 30,
    env: { ...process.env, ...env, WRANGLER_SEND_METRICS: 'false' },
  });
  return { status: r.status, stdout: r.stdout || '', stderr: r.stderr || String(r.error || '') };
}

const json = (text) => JSON.parse(text.slice(text.search(/^[[{]/m)));

export function createBackup({ remote = false, out, config = path.join(root, 'wrangler.jsonc'), note = {}, run = wranglerRunner, log = () => {} }) {
  if (!out) throw Error('No output directory');
  if (!safeLocation(out)) throw Error('Refusing to write a backup inside the repository (git does not ignore ' + out + ')');
  const source = remote ? 'remote' : 'local';
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  fs.mkdirSync(out, { recursive: true, mode: 0o700 });
  const dir = path.join(path.resolve(out), `iyun-db-${source}-${stamp}`);
  fs.mkdirSync(dir, { mode: 0o700 });
  // wrangler's debug log can hold query results, keep it with the backup and delete it
  const logs = path.join(dir, 'wrangler-logs');
  const write = (name, data) => fs.writeFileSync(path.join(dir, name), data, { mode: 0o600 });
  const call = (args, what) => {
    const r = run([...args, '--config', path.resolve(config)], { WRANGLER_LOG_PATH: logs });
    if (r.status !== 0) throw Error(what + ' failed:\n' + r.stderr.split('\n').filter(Boolean).slice(-8).join('\n'));
    return r.stdout;
  };
  const optional = (args, what) => {
    try {
      return json(call(args, what));
    } catch {
      log('Warning: could not read ' + what + ', record it by hand.');
      return null;
    }
  };
  try {
    const manifest = { format: 1, createdAt: new Date().toISOString(), source, verified: false, ...note };
    if (remote) {
      // taken before the export, so restoring to it is never later than the copy
      manifest.timeTravel = optional(['d1', 'time-travel', 'info', 'DB', '--json'], 'the Time Travel bookmark');
      manifest.workerDeployment = optional(['deployments', 'status', '--json'], 'the live Worker version');
    }
    const dumpFile = path.join(dir, DUMP);
    log('Exporting the ' + source + ' database' + (remote ? ' (other requests wait while this runs)' : ''));
    call(['d1', 'export', 'DB', '--' + source, '--skip-confirmation', '--output', dumpFile], 'Export');
    fs.chmodSync(dumpFile, 0o600);
    const dump = fs.readFileSync(dumpFile);

    const draft = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
    loadDump(draft, dump);
    const tables = userTables(draft);
    if (!tables.includes('users') || !tables.includes('d1_migrations')) throw Error('The export is missing the users or d1_migrations table');
    const queries = [
      "SELECT name FROM sqlite_master WHERE type='table'",
      ...tables.map((t) => fingerprintSql(draft, t)),
      ...tables.flatMap((t) => fixupSql(draft, t)),
    ];
    const answer = json(call(['d1', 'execute', 'DB', '--' + source, '--json', '--command', queries.join(';\n')], 'Source check'));
    if (answer.length !== queries.length) throw Error('Source check returned ' + answer.length + ' results for ' + queries.length + ' queries');
    const fixups = answer
      .slice(1 + tables.length)
      .flatMap((a) => a.results.map((r) => r.fix + '\n'))
      .join('');
    write(FIXUPS, fixups);

    const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
    loadDump(db, dump, fixups);
    const problems = [];
    const live = answer[0].results.map((r) => r.name).filter((n) => !/^(sqlite_|_cf_)/.test(n));
    for (const t of live) if (!tables.includes(t)) problems.push(t + ' (table not exported)');
    tables.forEach((t, i) => {
      const a = answer[1 + i].results[0];
      const b = db.prepare(queries[1 + i]).get();
      if (Object.keys(b).some((k) => a[k] !== b[k])) problems.push(t);
    });
    const statements = dump.toString('utf8').split(/;\n(?=INSERT |CREATE |DELETE |PRAGMA )/);
    Object.assign(manifest, {
      verified: problems.length === 0,
      files: {
        [DUMP]: { bytes: dump.length, sha256: sha256(dump) },
        [FIXUPS]: { bytes: Buffer.byteLength(fixups), sha256: sha256(fixups) },
      },
      largestStatementBytes: statements.reduce((max, s) => Math.max(max, Buffer.byteLength(s)), 0),
      tables: describeTables(db),
    });
    write(MANIFEST, JSON.stringify(manifest, null, 2) + '\n');
    return { dir, manifest, problems };
  } catch (e) {
    e.message += '\nIncomplete backup, do not rely on it: ' + dir;
    throw e;
  } finally {
    fs.rmSync(logs, { recursive: true, force: true });
  }
}

export function restoreBackup({ from, to, allowUnverified = false }) {
  const target = path.resolve(to);
  if (!safeLocation(target)) throw Error('Refusing to restore inside the repository (git does not ignore ' + to + ')');
  for (const f of [target, target + '-wal', target + '-shm', target + '-journal'])
    if (fs.lstatSync(f, { throwIfNoEntry: false })) throw Error('Target already exists, a restore only makes a new database: ' + f);
  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(path.join(from, MANIFEST), 'utf8'));
  } catch {
    throw Error('Backup rejected: manifest.json is missing or damaged');
  }
  if (manifest.format !== 1 || !manifest.tables || !manifest.files?.[DUMP] || !manifest.files[FIXUPS])
    throw Error('Backup rejected: unknown or incomplete manifest');
  if (manifest.verified !== true && !allowUnverified)
    throw Error('Backup rejected: it did not match its source when it was made (--allow-unverified loads it anyway)');
  const read = (name) => {
    const file = path.join(from, name);
    const bytes = fs.existsSync(file) ? fs.readFileSync(file) : null;
    if (!bytes || bytes.length !== manifest.files[name].bytes || sha256(bytes) !== manifest.files[name].sha256)
      throw Error('Backup rejected: ' + name + ' is missing, truncated or altered');
    return bytes;
  };
  const dump = read(DUMP);
  const fixups = read(FIXUPS);
  fs.mkdirSync(path.dirname(target), { recursive: true, mode: 0o700 });
  const part = target + '.partial';
  fs.writeFileSync(part, '', { mode: 0o600, flag: 'wx' });
  try {
    const db = new DatabaseSync(part, { enableForeignKeyConstraints: false });
    try {
      loadDump(db, dump, fixups);
      const got = describeTables(db);
      const names = new Set([...Object.keys(got), ...Object.keys(manifest.tables)]);
      const wrong = [...names].filter((t) => got[t]?.rows !== manifest.tables[t]?.rows || got[t]?.sha256 !== manifest.tables[t]?.sha256);
      if (wrong.length) throw Error('Restored tables differ from the manifest: ' + wrong.join(', '));
    } finally {
      db.close();
    }
    // link fails if the target appeared meanwhile, rename would overwrite it
    fs.linkSync(part, target);
  } finally {
    fs.rmSync(part, { force: true });
  }
  return manifest;
}
