import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { validateRelease, stageManifest, stageFile, activateRelease, activeRelease, releaseFile } from '../../worker/release-store.js';

const enc = new TextEncoder();
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const keys = ['book.html', 'gemara.html', 'index.html', 'sw.js', 'texts/names.json', 'texts/rights-manifest.json'];

function fixture(label, extra = []) {
  const contents = new Map([...keys, ...extra].sort().map((key) => [key, enc.encode(label + ':' + key)]));
  const body = { schema: 1, policy: 'open', files: [...contents].map(([path, bytes]) => ({ path, bytes: bytes.length, sha256: hash(bytes) })) };
  return { contents, manifest: { ...body, release: hash(JSON.stringify(body)) } };
}

class Bucket {
  constructor() { this.objects = new Map(); this.sequence = 0; this.race = false; }
  async get(key) {
    const row = this.objects.get(key);
    if (!row) return null;
    return { ...row, text: async () => new TextDecoder().decode(row.bytes), json: async () => JSON.parse(new TextDecoder().decode(row.bytes)) };
  }
  async head(key) { return this.objects.get(key) || null; }
  async put(key, value, options = {}) {
    const current = this.objects.get(key);
    if (options.onlyIf?.etagDoesNotMatch === '*' && current) return null;
    if (options.onlyIf?.etagMatches && options.onlyIf.etagMatches !== current?.etag) return null;
    if (this.race && key === '__release/active.json') { this.race = false; return null; }
    const bytes = typeof value === 'string' ? enc.encode(value) : value;
    if (options.sha256) assert.equal(hash(bytes), options.sha256);
    const row = { key, bytes, size: bytes.length, etag: String(++this.sequence), customMetadata: options.customMetadata };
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
console.log('Release staging checks passed');
