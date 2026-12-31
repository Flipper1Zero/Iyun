// Frozen producer handoff: check every file against the owner-approved archive.
// No recording, real class or private data is used in this test.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const fixture = path.join(root, 'tests/fixtures/shiur-v1');
const hashes = {
  "FORMAT.md": "308c791d1ccf5cd6475a844e7a7bd582ffb8e8cd217f092e928c6c00ff7b4d3e",
  "access.js": "7a5897f2bd1da5c57083f673f38d5a4c1e625d2d94a55ad1afd4e31abdc10392",
  "check.cjs": "00aa5fe6b5aac157f24cfe27b70da9389586f2b3998d137d2fb9e97533e833f8",
  "iyun-shiur.js": "e0921210b331f6e4a218746c9cac27ecfa59479c350d1f56878e3715c197836e",
  "job.schema.json": "79d79f8cb631c49a429e93f800030d2ececc10c7f09ec32f5dead4a3232b96d2",
  "make_sample.py": "709c31b1ab70cc3df23cfc8bec2516bbc56ab63a2076338a519c7c3ff32e2093",
  "manifest.schema.json": "145b1a8bf9445699620eaebcc93d261b1fa7efbe2e92e33641cbfc4e8c85eff5",
  "reader_keys.cjs": "f913c65db96291dbf40160f5065b2944c9e29f1e56c7bed7dcc04d970a7f7171",
  "sample/clean.wav": "db9f893de9947e487773b8c5412320de0057192cbde6c9e3def9fe6c693d2458",
  "sample/job.json": "607b0c341f9cae4aa72b6a937ddbf803d5b38c015746e2fd3afd4c9b8fb49e2a",
  "sample/manifest.json": "cc0f2904daca416ad27836a59430583d47db69e4b3d125aa0aadcc4bdfee6525",
  "sample/shiur.json": "abe00b483270489a7758ba00d8cfa6736ffd73dd4c30e2154b19a5a76739d6ed",
  "schema.json": "c1752a82bfd076c387b7fd4f4dffba0d30d8ae144fd69ad1989d2b74e85b55d2",
  "test.cjs": "85d423def27ca24bc363da3709006770017c381fb148f842d42f413c81b6b4e9"
};
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
function walk(dir, prefix = '', strict = true) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const rel = prefix + entry.name;
    if (strict) assert.ok(!entry.isSymbolicLink(), `unexpected symlink: ${rel}`);
    return entry.isDirectory() ? walk(path.join(dir, entry.name), rel + '/', strict) : [rel];
  });
}
assert.deepEqual(walk(fixture).sort(), Object.keys(hashes).sort(), 'exact frozen files only');
for (const [name, sha] of Object.entries(hashes)) {
  assert.equal(digest(readFileSync(path.join(fixture, name))), sha, `changed frozen asset: ${name}`);
}
const sample = JSON.parse(readFileSync(path.join(fixture, 'sample/shiur.json'), 'utf8'));
const manifest = JSON.parse(readFileSync(path.join(fixture, 'sample/manifest.json'), 'utf8'));
assert.equal(manifest.audience, 'private');
assert.equal(manifest.rights.granted, false);
assert.equal(manifest.approval.approved, false);
assert.equal(manifest.reviews.torah.passed, false);
assert.equal(manifest.reviews.names.sound, false);
assert.equal(manifest.recordingSha256, sample.recording.sha256);
for (const asset of manifest.files) {
  const bytes = readFileSync(path.join(fixture, 'sample', asset.name));
  assert.equal(bytes.length, asset.bytes);
  assert.equal(digest(bytes), asset.sha256);
}
assert.equal(sample.recording.sound.clean.sha256, manifest.files.find((a) => a.name === sample.recording.sound.clean.file).sha256);
// The public build must not contain either the fixture or private player assets.
if (existsSync(path.join(root, 'dist'))) {
  const forbidden = new Set(['shiur-v1.html','shiur-v1-player.js','shiur-v1.css','iyun-shiur.js','shiur-v1-preview', 'player.html', 'player.js', 'player.css']);
  for (const rel of walk(path.join(root, 'dist'), '', false)) {
    assert.ok(!rel.includes('shiur-v1/') && !forbidden.has(path.basename(rel)), `preview escaped into public build: ${rel}`);
  }
}
console.log(`Frozen producer contract: ${Object.keys(hashes).length} exact files, synthetic manifest closed, audio bound, no public preview artifacts`);
