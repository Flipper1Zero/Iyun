import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import worker from '../../worker/index.js';
import { uploadRelease } from '../../scripts/release/upload-release.mjs';
import { validateRelease, stageManifest, stageFile, activateRelease, activeRelease, releaseFile, readReleaseBody } from '../../worker/release-store.js';

const enc = new TextEncoder();
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const keys = ['book.html', 'gemara.html', 'index.html', 'sw.js', 'texts/names.json', 'texts/rights-manifest.json'];

function fixture(label, extra = [], overrides = {}) {
  const contents = new Map([...keys, ...extra].sort().map((key) => [key, enc.encode(overrides[key] ?? (label + ':' + key))]));
  const body = { schema: 1, policy: 'open', files: [...contents].map(([path, bytes]) => ({ path, bytes: bytes.length, sha256: hash(bytes) })) };
  return { contents, manifest: { ...body, release: hash(JSON.stringify(body)) } };
}

class Bucket {
  constructor() { this.objects = new Map(); this.sequence = 0; this.race = false; }
  async get(key) {
    const row = this.objects.get(key);
    if (!row) return null;
    return {
      ...row,
      body: new Blob([row.bytes]).stream(),
      httpEtag: '"' + row.etag + '"',
      writeHttpMetadata(headers) {
        for (const [key, value] of Object.entries(row.httpMetadata || {}))
          headers.set(key.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase()), value);
      },
      text: async () => new TextDecoder().decode(row.bytes),
      json: async () => JSON.parse(new TextDecoder().decode(row.bytes)),
    };
  }
  async head(key) { return this.objects.get(key) || null; }
  async put(key, value, options = {}) {
    const current = this.objects.get(key);
    if (options.onlyIf?.etagDoesNotMatch === '*' && current) return null;
    if (options.onlyIf?.etagMatches && options.onlyIf.etagMatches !== current?.etag) return null;
    if (this.race && key === '__release/active.json') { this.race = false; return null; }
    const bytes = typeof value === 'string' ? enc.encode(value) : value;
    if (options.sha256) assert.equal(hash(bytes), options.sha256);
    const row = { key, bytes, size: bytes.length, etag: String(++this.sequence), customMetadata: options.customMetadata, httpMetadata: options.httpMetadata };
    this.objects.set(key, row);
    return row;
  }
  async list({ prefix, cursor }) {
    const objects = [...this.objects.values()].filter((o) => o.key.startsWith(prefix)).sort((a, b) => a.key.localeCompare(b.key));
    const offset = Number(cursor || 0);
    return { objects: objects.slice(offset, offset + 2), truncated: offset + 2 < objects.length, cursor: String(offset + 2) };
  }
}

const bucket = new Bucket();
const a = fixture('a', ['texts/b/old.json']), b = fixture('b'), c = fixture('c');
const id = (f) => f.manifest.release;
const stage = async (f) => {
  await stageManifest(bucket, f.manifest);
  for (const [key, bytes] of f.contents) await stageFile(bucket, id(f), key, bytes, 'application/octet-stream');
};
assert.equal(await activeRelease(bucket), null);
assert.equal(await releaseFile(bucket, null, 'index.html'), null);
await assert.rejects(validateRelease({ ...a.manifest, policy: 'transition' }), /Invalid/);
await assert.rejects(validateRelease({ ...a.manifest, release: '0'.repeat(64) }), /digest/);
await assert.rejects(validateRelease({ ...a.manifest, files: [...a.manifest.files].reverse() }), /Invalid release file/);
await assert.rejects(validateRelease({ ...a.manifest, files: a.manifest.files.filter((f) => f.path !== 'index.html') }), /Missing/);
await stageManifest(bucket, a.manifest);
await assert.rejects(activateRelease(bucket, id(a), null), /incomplete/);
await assert.rejects(stageFile(bucket, id(a), 'index.html', enc.encode('wrong')), /checksum/);
await assert.rejects(stageFile(bucket, id(a), '__internal/x', enc.encode('wrong')), /checksum/);
await stage(a);
await stage(a);
await assert.rejects(stageFile(bucket, id(a), 'index.html', gzipSync('wrong'), 'text/html', 'gzip'), /checksum/);
assert.equal(await activeRelease(bucket), null);
assert.equal(await activateRelease(bucket, id(a), null), id(a));
const first = await activeRelease(bucket);
assert.equal(await (await releaseFile(bucket, first, 'texts/b/old.json')).text(), 'a:texts/b/old.json');
await stage(b);
assert.equal((await activeRelease(bucket)).manifest.release, id(a));
await assert.rejects(activateRelease(bucket, id(b), null), /changed/);
assert.equal(await activateRelease(bucket, id(b), id(a)), id(b));
const second = await activeRelease(bucket);
assert.equal(await releaseFile(bucket, second, 'texts/b/old.json'), null);
assert.equal(await (await releaseFile(bucket, first, 'index.html')).text(), 'a:index.html');
assert.equal(await (await releaseFile(bucket, second, 'index.html')).text(), 'b:index.html');
await assert.rejects(activateRelease(bucket, id(a), id(b)), /rollback/);
await stage(c);
await bucket.put('__release/' + id(c) + '/files/unexpected.json', '{}');
await assert.rejects(activateRelease(bucket, id(c), id(b)), /Unexpected/);
bucket.objects.delete('__release/' + id(c) + '/files/unexpected.json');
bucket.race = true;
await assert.rejects(activateRelease(bucket, id(c), id(b)), /changed/);
assert.equal((await activeRelease(bucket)).manifest.release, id(b));
assert.equal(await activateRelease(bucket, id(c), id(b)), id(c));
assert.equal(await activateRelease(bucket, id(c), id(b)), id(c));
// Count the actual bytes even when the sender omits or understates Content-Length.
const streamRequest = (parts, length) => ({
  headers: new Headers(length == null ? {} : {'content-length': String(length)}),
  body: new ReadableStream({ start(controller) { for (const p of parts) controller.enqueue(enc.encode(p)); controller.close(); } })
});
assert.equal(new TextDecoder().decode(await readReleaseBody(streamRequest(['ab','cd']), 4)), 'abcd');
await assert.rejects(readReleaseBody(streamRequest(['abc','de']), 4), e => e.status === 413);
await assert.rejects(readReleaseBody(streamRequest(['abc','de'], 2), 4), e => e.status === 413);
await assert.rejects(readReleaseBody(streamRequest(['ab'], 3), 4), e => e.status === 400);
await assert.rejects(readReleaseBody(streamRequest(['a'], 5), 4), e => e.status === 413);
const interrupted = new Bucket();
await stageManifest(interrupted, a.manifest);
for (const [key, bytes] of a.contents) await stageFile(interrupted, id(a), key, bytes, 'text/plain');
interrupted.race = true;
await assert.rejects(activateRelease(interrupted, id(a), null), /changed/);
await assert.rejects(activeRelease(interrupted), /pointer missing/);
await assert.rejects(activateRelease(interrupted, id(a), null), /pointer missing/);
bucket.objects.delete('__release/active.json');
await assert.rejects(activeRelease(bucket), /pointer missing/);
await assert.rejects(activateRelease(bucket, id(a), null), /pointer missing/);
console.log('Release staging checks passed');

const live = new Bucket();
const env = { SITE: live, UPLOAD_KEY: 'fixture-key' };
const host = 'https://example.test';
const request = (url, options) => worker.fetch(new Request(url, options), env);
const page = (key) => request(host + key);
await live.put('legacy-only.html', 'legacy', { httpMetadata: { contentType: 'text/html' } });
assert.equal(await (await page('/legacy-only.html')).text(), 'legacy');
assert.equal((await page('/__release?op=active')).status, 404);
const title = 'Old Book';
const filename = 'old-a1b2c3';
const firstRelease = fixture('first', ['texts/b/' + filename + '.json'], {
  'texts/names.json': JSON.stringify({ books: { [title]: filename }, aliases: { old: filename } }),
  'texts/rights-manifest.json': JSON.stringify({ production: true, policy: 'open' }),
});
const secondRelease = fixture('second', [], {
  'texts/names.json': JSON.stringify({ books: {}, aliases: {} }),
  'texts/rights-manifest.json': JSON.stringify({ production: true, policy: 'open' }),
});
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'iyun-stage-'));
try {
  async function upload(f) {
    for (const [key, bytes] of f.contents) {
      const file = path.join(tmp, key);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, bytes);
    }
    await uploadRelease({ base: host, key: 'fixture-key', dist: tmp, release: f.manifest, fetcher: request, log() {} });
  }
  await upload(firstRelease);
  assert.equal((await page('/legacy-only.html')).status, 404);
  assert.equal((await page('/texts/b/old.json')).status, 200);
  assert.equal((await page('/texts/b/' + filename + '.json')).status, 200);
  assert.equal((await page('/texts/b/old.json')).headers.get('content-encoding'), 'gzip');
  assert.equal((await (await page('/texts/b/')).json()).count, 1);
  assert.equal((await page('/__release/' + id(firstRelease) + '/files/index.html')).status, 404);
  await upload(secondRelease);
  assert.equal((await page('/texts/b/old.json')).status, 404);
  assert.equal((await page('/texts/b/' + filename + '.json')).status, 404);
  assert.equal((await (await page('/texts/b/')).json()).count, 0);
  assert.equal((await request(host + '/__upload?key=index.html', { headers: { authorization: 'Bearer fixture-key' } })).status, 409);
  assert.equal((await page('/index.html')).headers.get('cache-control'), 'no-cache');
  await upload(secondRelease);
  assert.equal((await activeRelease(live)).manifest.release, id(secondRelease));
  const oversized = await request(host + '/__release?op=file&release=' + id(secondRelease) + '&key=index.html', {
    method: 'PUT', headers: { authorization: 'Bearer fixture-key', 'content-length': String(64*1024*1024) }, body: 'short'
  });
  assert.equal(oversized.status, 413);
  // the upload key put just before the upload may answer 404 for a few seconds on any call, the upload waits for it and gives up if it never comes
  const third = fixture('third');
  for (const [key, bytes] of third.contents) fs.writeFileSync(path.join(tmp, key), bytes);
  let pending = 2, waits = 0;
  const slowKey = (url, options) => (pending-- > 0 ? Promise.resolve(new Response('Not found', { status: 404 })) : request(url, options));
  await uploadRelease({ base: host, key: 'fixture-key', dist: tmp, release: third.manifest, fetcher: slowKey, log() {}, wait: async () => { waits++; } });
  assert.equal(waits, 2);
  assert.equal((await activeRelease(live)).manifest.release, id(third));
  const neverKey = () => Promise.resolve(new Response('Not found', { status: 404 }));
  await assert.rejects(uploadRelease({ base: host, key: 'fixture-key', dist: tmp, release: third.manifest, fetcher: neverKey, log() {}, wait: async () => {} }), /Release active: HTTP 404/);
  let calls = 0, misses = 2;
  const laterMiss = (url, options) => (calls++ > 0 && misses-- > 0 ? Promise.resolve(new Response('Not found', { status: 404 })) : request(url, options));
  waits = 0;
  await uploadRelease({ base: host, key: 'fixture-key', dist: tmp, release: third.manifest, fetcher: laterMiss, log() {}, wait: async () => { waits++; } });
  assert.equal(waits, 2);
  const badRequest = () => Promise.resolve(new Response('{}', { status: 400 }));
  await assert.rejects(uploadRelease({ base: host, key: 'fixture-key', dist: tmp, release: third.manifest, fetcher: badRequest, log() {}, wait: async () => { throw Error('should not wait'); } }), /Release active: HTTP 400/);
  live.objects.delete('__release/active.json');
  assert.equal((await page('/legacy-only.html')).status, 500);
  assert.equal((await request(host + '/__upload?key=index.html', { headers: { authorization: 'Bearer fixture-key' } })).status, 500);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
console.log('Release upload and serving checks passed');
