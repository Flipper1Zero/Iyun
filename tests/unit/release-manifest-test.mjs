import assert from 'node:assert/strict';
import fs from 'node:fs';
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
