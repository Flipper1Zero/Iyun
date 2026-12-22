# Database backup, restore and rollback

Ledger tasks IY-T216 (backup and restore) and LIM-08. Run this before every deploy. Running it against production needs the owner's approval each time.

## What is covered

| Data | Covered by this backup |
|---|---|
| D1 database: accounts, sessions, synced notes and settings, classes, messages, questions, grades, sheets, reports, contact messages, reviewers, AI spend, migration list | Yes, every table |
| R2: site files and text library of each release | No. A deploy rebuilds them from the repository and the source datasets |
| R2: release manifests and the active release pointer | No |
| R2: review drafts under private storage | No. A deploy uploads them again from `annotations/` |
| Durable Object `Hub` (who is online) | No. It stores nothing |
| Worker code, settings and secrets (`ADMIN_KEY`, API keys) | No. Code is in Git. Keep secrets in your password manager |
| Data kept only in a reader's browser | No |

## Before a deploy

You need Node 22.13 or newer, `npm ci`, and `npx wrangler login` (or `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` in your shell). Use a computer you control with an encrypted disk. Pick a quiet time: the export makes other database requests wait while it runs.

```
node scripts/release/db-backup.mjs --remote --release-id <release ID from the last deploy log>
```

The command only reads. It writes a new folder in `~/iyun-backups/` (change with `--out`):

- `database.sql`: wrangler's export.
- `fixups.sql`: exact copies of values the export would change. Wrangler's export turns a typed `\n` into a line break when the same value also holds a real line break.
- `manifest.json`: time, row count and digest of each table, file checksums, the Time Travel bookmark, the live Worker version and the release ID you gave.

Go on only if it ends with `Verified against the source`. `NOT VERIFIED` usually means someone wrote to the database during the run, so run it again. Without `--remote` it backs up your local `wrangler dev` database. `--dry-run` does nothing.

Then test the restore:

```
node scripts/release/db-restore.mjs ~/iyun-backups/iyun-db-remote-<time> --to ~/iyun-backups/restore-test.sqlite
```

It checks the file checksums, loads a new database, checks foreign keys and compares every table with the manifest. Compare the row counts with what you expect. Then delete `restore-test.sqlite`.

In the deploy record write the backup time, bookmark, Worker version and release ID. Do not copy rows into it.

## Restore

`db-restore.mjs` only makes a new local SQLite file. It never overwrites a file and cannot reach production. A self-hosted server can use the result: stop it, move the old `iyun.sqlite*` files away, restore to `<IYUN_DATA_DIR>/iyun.sqlite`, and start it.

## Roll back

First decide what broke. All three steps below change production and need the owner's approval.

1. **Worker code.** Migrations so far only add tables and columns, so an older Worker can run on a newer database. Run `npx wrangler deployments list`, then `npx wrangler rollback <version ID>`. Check this again for any migration that renames, drops or rewrites.
2. **Site files.** See [release operations](RELEASE-OPERATIONS.md). Revert the change on `main` and run Deploy again. Deploy refuses a re-run of an older run. Do not repoint an old release ID.
3. **Database, only if data is damaged.** Use D1 Time Travel. It overwrites the database in place, and everything written after the bookmark is lost. It can go back 7 days on the Workers Free plan and 30 days on Paid.

```
npx wrangler d1 time-travel info orbitdodge-mercava
npx wrangler d1 time-travel restore orbitdodge-mercava --bookmark=<bookmark from manifest.json>
```

Note the bookmark that the restore prints. It undoes the restore.

## Limit: loading the SQL file back into D1

D1 refuses any SQL statement over 100,000 bytes. A long note or sheet makes such a statement, and `wrangler d1 execute --file` then fails with `SQLITE_TOOBIG`. The backup command says when this applies. So the file copy restores to SQLite, and Time Travel is the way to roll D1 back. There is no tool yet that loads this file into a new D1 database, for example if the database itself was deleted or the damage is older than Time Travel keeps. That would need one that sends large values as bound parameters.

## Privacy

A backup holds email addresses, names, password hashes, session hashes, private notes, class messages and grades.

- Keep it on an encrypted disk, readable only by you. Do not put it in the repository, a pull request, an issue, a chat, an AI tool or shared cloud storage.
- The tools print table names and counts, never rows. They refuse a folder inside the repository that Git does not ignore.
- Keep it only while you might roll back. Delete it within 30 days, sooner once the release is stable. A deleted account stays in old copies until you delete them.
- To dispose of it, delete the whole folder and any restored database, then empty the trash. Check that sync or system backup tools did not copy it.

## Test

`npm run test:db-backup` seeds every table of a local D1 with made-up data, backs it up, restores it and compares schema, counts and values. It also checks that damaged copies are refused. CI runs it. A new table needs a seed row there.
