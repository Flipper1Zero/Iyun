// x08/if-042: copies the draft annotation files to the worker's private review storage, so a signed-in reviewer can load them through /api/review/drafts while the public build keeps leaving them out, the reviewer registry and ledger are never sent, usage: SITE_URL=https://<worker-host> UPLOAD_KEY=<secret> node scripts/release/upload-review-drafts.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { isDraftFile } = require('../../worker/review-access.js');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

// the files a deploy sends: draft tractate files only, a file must parse and hold a dapim object or it is skipped
export function draftFiles(dir) {
  return fs
    .readdirSync(dir)
    .filter((f) => isDraftFile(f))
    .filter((f) => {
      try {
        const d = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
        return d && typeof d.dapim === 'object' && !Array.isArray(d.dapim);
      } catch {
        return false;
      }
    })
    .sort();
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const base = (process.env.SITE_URL || '').replace(/\/$/, ''),
    key = process.env.UPLOAD_KEY,
    dir = process.env.IYUN_ANNOTATIONS || path.join(root, 'annotations');
  if (!base || !key) {
    console.error('Set SITE_URL and UPLOAD_KEY.');
    process.exit(1);
  }
  let sent = 0;
  for (const f of draftFiles(dir)) {
    const url = base + '/__release?' + new URLSearchParams({ op: 'review', key: f });
    let ok = false;
    for (let attempt = 0; attempt < 4 && !ok; attempt++) {
      const r = await fetch(url, { method: 'PUT', headers: { authorization: 'Bearer ' + key }, body: fs.readFileSync(path.join(dir, f)) }).catch(() => null);
      ok = !!r?.ok;
      if (!ok) await new Promise((res) => setTimeout(res, 1000 * (attempt + 1)));
    }
    if (!ok) {
      console.error('could not store the review copy of ' + f);
      process.exit(1);
    }
    sent++;
  }
  console.log('review drafts stored privately:', sent, 'files');
}
