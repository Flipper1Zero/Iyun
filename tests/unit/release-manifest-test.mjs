import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { releaseChecks, checkHost } from '../../scripts/release/verify-release-host.mjs';
import os from 'node:os';
import { checkReleaseBudget } from '../../scripts/release/release-capacity.mjs';
import path from 'node:path';
import { buildReleaseManifest, verifyReleaseManifest } from '../../scripts/release/release-manifest.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'iyun-release-'));
const put = (key, body) => {
  const file = path.join(dir, key);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, body);
};
const remove = (key) => fs.rmSync(path.join(dir, key), { force: true });
try {
  for (const key of ['index.html', 'gemara.html', 'book.html', 'sw.js', 'texts/names.json']) put(key, key);
  put('texts/rights-manifest.json', JSON.stringify({ production: true, policy: 'open' }));
  const baseline = buildReleaseManifest(dir);
  assert.equal(baseline.files.length, 6);
  assert.match(baseline.release, /^[a-f0-9]{64}$/);
  assert.deepEqual(buildReleaseManifest(dir), baseline);
  assert.deepEqual(verifyReleaseManifest(dir, baseline), baseline);
  // schema 2 (files kept by checksum) is the same file list under its own id, and verify follows whatever schema the manifest names
  const v2 = buildReleaseManifest(dir, 2);
  assert.equal(v2.schema, 2);
  assert.deepEqual(v2.files, baseline.files);
  assert.notEqual(v2.release, baseline.release);
  assert.deepEqual(verifyReleaseManifest(dir, v2), v2);
  assert.throws(() => verifyReleaseManifest(dir, { ...v2, schema: 3 }), /Invalid release manifest/);
  assert.throws(() => buildReleaseManifest(dir, 3), /Unknown release schema/);
  put('index.html', 'changed');
  assert.throws(() => verifyReleaseManifest(dir, baseline), /mismatch/);
  put('index.html', 'index.html');
  put('texts/extra.json', '{}');
  assert.throws(() => verifyReleaseManifest(dir, baseline), /mismatch/);
  remove('texts/extra.json');
  remove('book.html');
  assert.throws(() => verifyReleaseManifest(dir, baseline), /Missing required/);
  put('book.html', 'book.html');
  put('texts/rights-manifest.json', JSON.stringify({ production: true, policy: 'transition' }));
  assert.throws(() => buildReleaseManifest(dir), /production rights/);
  put('texts/rights-manifest.json', JSON.stringify({ production: false, policy: 'open' }));
  assert.throws(() => buildReleaseManifest(dir), /production rights/);
  put('texts/rights-manifest.json', JSON.stringify({ production: true, policy: 'open' }));
  put('annotations/review-ledger.json', '{}');
  assert.throws(() => buildReleaseManifest(dir), /Private or server-only/);
  remove('annotations/review-ledger.json');
  fs.symlinkSync('index.html', path.join(dir, 'linked.html'));
  assert.throws(() => buildReleaseManifest(dir), /Not a regular/);
  remove('linked.html');
  put('__internal/test.json', '{}');
  assert.throws(() => buildReleaseManifest(dir), /Invalid release path/);
  fs.rmSync(path.join(dir, '__internal'), { recursive: true });
  assert.throws(() => verifyReleaseManifest(dir, { ...baseline, release: '0'.repeat(64) }), /mismatch/);
  assert.deepEqual(verifyReleaseManifest(dir, baseline), baseline);
  console.log('Release manifest: 14 checks passed');
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}

const published = {
  files: [
    { path: 'index.html', sha256: 'index-hash' },
    { path: 'texts/b/allowed.json' },
    { path: 'texts/names.json', sha256: 'names-hash' },
    { path: 'texts/daf-shards/shabbat/index.json', sha256: 'shard-hash' },
    { path: 'texts/packs.json', sha256: 'pack-hash' },
  ],
};
const checks = releaseChecks(published, [
  'texts/b/allowed.json',
  'texts/b/withheld.json',
  'texts/b/withheld.json',
  'annotations/draft.json',
  'texts/daf-shards/shabbat/withheld.json',
  'texts/chapters/withheld.json',
  'texts/private.txt',
]);
assert.deepEqual(checks, [
  { path: 'index.html', status: 200, sha256: 'index-hash' },
  { path: 'texts/b/allowed.json', status: 200 },
  { path: 'texts/names.json', status: 200, sha256: 'names-hash' },
  { path: 'texts/daf-shards/shabbat/index.json', status: 200, sha256: 'shard-hash' },
  { path: 'texts/packs.json', status: 200, sha256: 'pack-hash' },
  { path: 'texts/b/withheld.json', status: 404 },
  { path: 'annotations/draft.json', status: 404 },
  { path: 'texts/daf-shards/shabbat/withheld.json', status: 404 },
  { path: 'texts/chapters/withheld.json', status: 404 },
  { path: 'private/review/annotations/berakhot.json', status: 404 },
]);
const response = (status) => async () => ({ status });
assert.equal(await checkHost('https://example.test', checks[1], response(200)), null);
assert.equal(await checkHost('https://example.test', checks[5], response(404)), null);
assert.match(await checkHost('https://example.test', checks[5], response(200)), /expected 404/);
assert.match(await checkHost('https://example.test', checks[0], response(404)), /expected 200/);
assert.match(await checkHost('https://example.test', checks[0], response(302)), /got 302/);
const data = Buffer.from('filtered index');
const digest = crypto.createHash('sha256').update(data).digest('hex');
const hashed = { path: 'texts/names.json', status: 200, sha256: digest };
const get = async (url, options) => {
  assert.equal(url, 'https://example.test/texts/names.json');
  assert.equal(options.method, 'GET');
  assert.equal(options.redirect, 'manual');
  return { status: 200, arrayBuffer: async () => data };
};
assert.equal(await checkHost('https://example.test/', hashed, get), null);
assert.match(await checkHost('https://example.test', { ...hashed, sha256: 'bad' }, get), /checksum mismatch/);
console.log('Release host checks passed');

const measured={files:13995,retentionBytesPerRelease:357343832};
assert.deepEqual(checkReleaseBudget(measured,{}),{maxFiles:20000,maxBytes:512*1024*1024});
assert.throws(()=>checkReleaseBudget({...measured,files:20001},{}),/budget exceeded/);
assert.throws(()=>checkReleaseBudget({...measured,retentionBytesPerRelease:512*1024*1024+1},{}),/budget exceeded/);
assert.throws(()=>checkReleaseBudget(measured,{IYUN_RELEASE_MAX_FILES:'invalid'}),/Invalid/);
assert.throws(()=>checkReleaseBudget(measured,{IYUN_RELEASE_MAX_BYTES:'0'}),/Invalid/);
assert.deepEqual(checkReleaseBudget(measured,{IYUN_RELEASE_MAX_FILES:'13995',IYUN_RELEASE_MAX_BYTES:'357343832'}),{maxFiles:13995,maxBytes:357343832});
console.log('Release budget: 6 checks passed');
