import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { verifyReleaseManifest } from './release-manifest.mjs';

const critical = new Set(['index.html', 'gemara.html', 'book.html', 'texts/names.json', 'texts/rights-manifest.json', 'texts/packs.json', 'sw.js']);
const criticalPath = key => critical.has(key) || /^texts\/daf-shards\/[a-z0-9_-]+\/index\.json$/i.test(key);
const knownText = /^(texts\/(b|daf|daf-shards|chapters|related|lexicon|search|search-en|search-books)\/|annotations\/|punctuation\/|nikud\/|margins\/).+\.json$/;

// check the built release, not the unfiltered source catalog
export function releaseChecks(manifest, sourceKeys) {
  const expected = new Set(manifest.files.map((f) => f.path));
  const checks = manifest.files.map((f) => ({
    path: f.path,
    status: 200,
    ...(criticalPath(f.path) ? { sha256: f.sha256 } : {}),
  }));
  for (const key of new Set(sourceKeys))
    if (knownText.test(key) && !expected.has(key)) checks.push({ path: key, status: 404 });
  // the reviewer copies of the drafts sit under private/, which the static route must never serve
  checks.push({ path: 'private/review/annotations/berakhot.json', status: 404 });
  return checks;
}

export async function checkHost(base, check, fetcher = fetch) {
  const url = base.replace(/\/$/, '') + '/' + check.path.split('/').map(encodeURIComponent).join('/');
  const response = await fetcher(url, {
    method: check.sha256 ? 'GET' : 'HEAD',
    redirect: 'manual',
    headers: { 'cache-control': 'no-cache' },
  });
  if (response.status !== check.status)
    return check.path + ': expected ' + check.status + ', got ' + response.status;
  if (check.sha256) {
    const bytes = await response.arrayBuffer();
    const digest = crypto.createHash('sha256').update(new Uint8Array(bytes)).digest('hex');
    if (digest !== check.sha256) return check.path + ': checksum mismatch';
  }
  return null;
}

function sourceKeys(root) {
  const keys = [];
  function walk(rel) {
    const dir = path.join(root, rel);
    if (!fs.existsSync(dir)) return;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const key = rel + '/' + e.name;
      if (e.isDirectory()) walk(key);
      else if (e.isFile() && knownText.test(key)) keys.push(key);
    }
  }
  for (const dir of ['texts', 'annotations', 'punctuation', 'nikud', 'margins']) walk(dir);
  return keys;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [base, directory, manifestFile] = process.argv.slice(2);
  if (!base || !directory || !manifestFile)
    throw Error('Usage: node scripts/release/verify-release-host.mjs base dist manifest.json');
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const manifest = verifyReleaseManifest(directory, JSON.parse(fs.readFileSync(manifestFile, 'utf8')));
  const checks = releaseChecks(manifest, sourceKeys(root));
  let next = 0;
  const failures = [];
  await Promise.all(Array.from({ length: 8 }, async () => {
    while (next < checks.length) {
      const check = checks[next++];
      let problem;
      for (let attempt = 0; attempt < 4; attempt++) {
        try {
          problem = await checkHost(base, check);
        } catch {
          problem = check.path + ': request failed';
        }
        if (!problem || attempt === 3) break;
        if (!/request failed|got (429|5[0-9]{2})$/.test(problem)) break;
        await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
      }
      if (problem) failures.push(problem);
    }
  }));
  console.log('release', manifest.release, 'checked', checks.length, 'failed', failures.length);
  if (failures.length) {
    console.error(failures.slice(0, 40).join('\n'));
    process.exitCode = 1;
  }
}
