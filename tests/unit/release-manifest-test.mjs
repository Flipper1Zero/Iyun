import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { releaseChecks, checkHost } from '../../scripts/release/verify-release-host.mjs';
import os from 'node:os';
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
    { path: 'index.html' },
    { path: 'texts/b/allowed.json' },
    { path: 'texts/names.json', sha256: 'names-hash' },
  ],
};
const checks = releaseChecks(published, [
  'texts/b/allowed.json',
  'texts/b/withheld.json',
  'texts/b/withheld.json',
  'annotations/draft.json',
  'texts/private.txt',
]);
assert.deepEqual(checks, [
  { path: 'index.html', status: 200 },
  { path: 'texts/b/allowed.json', status: 200 },
  { path: 'texts/names.json', status: 200, sha256: 'names-hash' },
  { path: 'texts/b/withheld.json', status: 404 },
  { path: 'annotations/draft.json', status: 404 },
]);
const response = (status) => async () => ({ status });
assert.equal(await checkHost('https://example.test', checks[0], response(200)), null);
assert.equal(await checkHost('https://example.test', checks[3], response(404)), null);
assert.match(await checkHost('https://example.test', checks[3], response(200)), /expected 404/);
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
