#!/usr/bin/env node
// back up the database (docs/implementation/DATABASE-BACKUP.md), reads only
//   node scripts/release/db-backup.mjs                 the local wrangler dev database
//   node scripts/release/db-backup.mjs --remote        PRODUCTION, needs the owner's approval
//   options: --dry-run  --out <dir>  --config <wrangler config>  --release-id <id>
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { createBackup, root, D1_STATEMENT_LIMIT } from '../lib/db-backup.mjs';

try {
  const { values: o } = parseArgs({
    options: {
      remote: { type: 'boolean', default: false },
      'dry-run': { type: 'boolean', default: false },
      out: { type: 'string', default: path.join(os.homedir(), 'iyun-backups') },
      config: { type: 'string', default: path.join(root, 'wrangler.jsonc') },
      'release-id': { type: 'string' },
    },
  });
  if (o['dry-run']) {
    console.log(`Dry run: would back up the ${o.remote ? 'REMOTE (production)' : 'local'} database into ${path.resolve(o.out)}. Nothing was run.`);
    process.exit(0);
  }
  const { dir, manifest, problems } = createBackup({
    remote: o.remote,
    out: o.out,
    config: o.config,
    note: o['release-id'] ? { releaseId: o['release-id'] } : {},
    log: console.log,
  });
  console.log('Backup: ' + dir);
  for (const [name, t] of Object.entries(manifest.tables)) console.log('  ' + name + ': ' + t.rows + ' rows');
  console.log('database.sql sha256 ' + manifest.files['database.sql'].sha256);
  if (manifest.timeTravel?.bookmark) console.log('Time Travel bookmark ' + manifest.timeTravel.bookmark);
  if (manifest.largestStatementBytes > D1_STATEMENT_LIMIT)
    console.log('Note: some values are too large for "wrangler d1 execute --file". This copy restores to SQLite; roll D1 back with Time Travel.');
  if (problems.length) {
    console.error('NOT VERIFIED, these tables differ from the source: ' + problems.join(', ') + '. Run it again.');
    process.exit(1);
  }
  console.log('Verified against the source. This folder holds personal data: never commit or share it.');
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
