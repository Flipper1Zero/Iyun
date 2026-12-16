// takes the temporary upload secret off the worker after a deploy and then checks it is really gone, usage: SITE_URL=https://<worker-host> UPLOAD_KEY=<the key the deploy used> node scripts/release/close-upload.mjs
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// wrangler gets the same cloudflare env the deploy steps give it, input is for the "are you sure" prompt of secret delete
function wrangler(args, input) {
  const res = spawnSync('npx', ['wrangler', ...args], { input, encoding: 'utf8', env: process.env });
  return { status: res.status, out: (res.stdout || '') + (res.stderr || '') };
}

export async function closeUpload({
  base,
  key,
  run = wrangler,
  fetcher = fetch,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  now = Date.now,
  log = console.log,
  settleMs = 120000,
  rejectionsNeeded = 5,
}) {
  // the delete can fail once and work on the next try, so a failed delete alone isnt the end, what counts is that the list doesnt show the secret afterwards, and a failed list is a failure too b/c an unreadable list isnt proof that its gone
  let listed = true;
  for (let round = 1; round <= 3 && listed; round++) {
    const del = run(['secret', 'delete', 'UPLOAD_KEY'], 'y\n');
    if (del.status !== 0) log('secret delete failed (try ' + round + ')');
    const list = run(['secret', 'list']);
    if (list.status !== 0) {
      if (round === 3) throw Error('Could not list the worker secrets, so the upload key is not confirmed removed.');
      continue;
    }
    // any output format works if it names the secret, UPLOAD_KEY_X etc would not match
    listed = /\bUPLOAD_KEY\b/.test(list.out);
  }
  if (listed) throw Error('UPLOAD_KEY is still set on the worker after 3 delete tries.');
  log('UPLOAD_KEY is no longer in the worker secrets');
  if (!key) {
    log('no key was kept by the open step, so the route could not be tested with it');
    return;
  }
  // the secret list can be right while some worker instance still has the old secret, so the key itself is tried against the route until it is refused several times in a row, b/c instances change over a bit at a time and one 404 could just be an instance that already has the new config
  const deadline = now() + settleMs;
  let refused = 0;
  while (refused < rejectionsNeeded) {
    if (now() >= deadline) throw Error('The upload key was still accepted ' + Math.round(settleMs / 1000) + 's after it was removed.');
    let status = null;
    try {
      status = (await fetcher(base + '/__release?op=active', { headers: { authorization: 'Bearer ' + key } })).status;
    } catch {
      status = null;
    }
    refused = status === 404 ? refused + 1 : 0;
    if (refused < rejectionsNeeded) await sleep(2000);
  }
  log('the route refuses the old upload key (' + rejectionsNeeded + ' refusals in a row)');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const base = (process.env.SITE_URL || '').replace(/\/$/, '');
  if (!base) {
    console.error('Set SITE_URL.');
    process.exit(1);
  }
  try {
    await closeUpload({ base, key: process.env.UPLOAD_KEY || '' });
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
