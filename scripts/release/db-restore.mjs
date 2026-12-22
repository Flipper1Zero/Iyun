#!/usr/bin/env node
// load a backup into a NEW local SQLite file (docs/implementation/DATABASE-BACKUP.md)
// it never runs wrangler and has no way to reach production
//   node scripts/release/db-restore.mjs <backup folder> --to <new file.sqlite> [--allow-unverified]
import { parseArgs } from 'node:util';
import { restoreBackup } from '../lib/db-backup.mjs';

try {
  if (process.argv.some((a) => a === '--remote' || a.startsWith('--remote=')))
    throw Error('Refusing: a restore never targets production, it only makes a new local file.');
  const { values: o, positionals } = parseArgs({
    allowPositionals: true,
    options: { to: { type: 'string' }, 'allow-unverified': { type: 'boolean', default: false } },
  });
  if (positionals.length !== 1 || !o.to) throw Error('Usage: db-restore.mjs <backup folder> --to <new file.sqlite>');
  const manifest = restoreBackup({ from: positionals[0], to: o.to, allowUnverified: o['allow-unverified'] });
  console.log('Restored into ' + o.to);
  for (const [name, t] of Object.entries(manifest.tables)) console.log('  ' + name + ': ' + t.rows + ' rows');
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
