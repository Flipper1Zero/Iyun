import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { gzipSync, gunzipSync } from 'node:zlib';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import worker from '../../worker/index.js';
import { uploadRelease, releaseClient } from '../../scripts/release/upload-release.mjs';
import { validateRelease, stageManifest, stageFile, activateRelease, activeRelease, releaseFile, readReleaseBody } from '../../worker/release-store.js';

const enc = new TextEncoder();
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const notFound = () => new Response('Not found', { status: 404 });
const keys = ['book.html', 'gemara.html', 'index.html', 'sw.js', 'texts/names.json', 'texts/rights-manifest.json'];

function fixture(label, extra = [], overrides = {}, schema = 1) {
  const contents = new Map([...keys, ...extra].sort().map((key) => [key, enc.encode(overrides[key] ?? (label + ':' + key))]));
  const body = { schema, policy: 'open', files: [...contents].map(([path, bytes]) => ({ path, bytes: bytes.length, sha256: hash(bytes) })) };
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
      arrayBuffer: async () => row.bytes.buffer.slice(row.bytes.byteOffset, row.bytes.byteOffset + row.bytes.byteLength),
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
  async function upload(f, extra = {}) {
    for (const [key, bytes] of f.contents) {
      const file = path.join(tmp, key);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, bytes);
    }
    await uploadRelease({ base: host, key: 'fixture-key', dist: tmp, release: f.manifest, fetcher: request, log() {}, ...extra });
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
  // the secret reaches the worker instances a bit at a time, so any call of the upload can get a bare 404 first, those never reach the bucket (the key check is the first thing the route does) so a retry cant run an op twice
  const slept = [], reached = [];
  const sleep = async (ms) => { slept.push(ms); };
  const counted = (url, init) => { reached.push(new URL(url).searchParams.get('op')); return request(url, init); };
  const rejecting = (op, times, status = 404) => {
    let left = times;
    return async (url, init) => (new URL(url).searchParams.get('op') === op && left-- > 0 ? new Response('Not found', { status }) : counted(url, init));
  };
  const plain = { 'texts/names.json': JSON.stringify({ books: {}, aliases: {} }), 'texts/rights-manifest.json': JSON.stringify({ production: true, policy: 'open' }) };
  const stages = ['active', 'manifest', 'file', 'activate'];
  for (const op of stages) {
    const rel = fixture('late-' + op, [], plain);
    reached.length = slept.length = 0;
    await upload(rel, { fetcher: rejecting(op, 3), sleep });
    assert.equal((await activeRelease(live)).manifest.release, id(rel), 'late key at ' + op);
    assert.equal(slept.length, 3, 'waits at ' + op);
    assert.ok(slept.every((ms) => ms <= 5000));
    assert.equal(reached.filter((o) => o === 'activate').length, 1, 'activated once, ' + op);
    assert.equal(reached.filter((o) => o === 'manifest').length, 1, 'staged once, ' + op);
  }
  // a key that never gets accepted fails at every stage w/ the 404 inside the limits, and nothing gets activated
  for (const op of stages) {
    const before = (await activeRelease(live)).manifest.release;
    slept.length = 0;
    await assert.rejects(upload(fixture('dead-' + op, [], plain), { fetcher: rejecting(op, Infinity), sleep }), /HTTP 404/, op);
    assert.equal((await activeRelease(live)).manifest.release, before, 'still the old release, ' + op);
    assert.ok(slept.length > 0 && slept.reduce((a, b) => a + b, 0) <= 4 * 60000, 'each call stops at 60s, 4 at a time');
  }
  {
    slept.length = 0;
    const wrong = releaseClient({ base: host, key: 'not-the-key', fetcher: request, sleep });
    await assert.rejects(wrong('active'), /HTTP 404.*wrong upload key/);
    assert.ok(slept.reduce((a, b) => a + b, 0) <= 60000);
  }
  // a big release w/ 404s all over it still goes up, b/c the wait is per call and several files go at once, adding every wait together would run out long before anything is actually wrong
  {
    const extra = Array.from({ length: 600 }, (_, n) => 'extra/file-' + n + '.txt');
    const big = fixture('big', extra, plain);
    reached.length = slept.length = 0;
    let n = 0;
    await upload(big, { sleep, fetcher: async (url, init) => (n++ % 3 === 2 ? notFound() : counted(url, init)) });
    assert.equal((await activeRelease(live)).manifest.release, id(big));
    assert.ok(slept.reduce((a, b) => a + b, 0) > 180000, 'more waiting than any one cap');
    assert.equal(reached.filter((o) => o === 'activate').length, 1);
  }
  // the first real deploy had 8675 files and took over 30 min at 2 at a time, the deadline cut it off w/ 7800 done, so a long but healthy release has to finish, here every req takes 1 s of fake time and the whole thing runs ~50 min
  {
    const extra = Array.from({ length: 1500 }, (_, n) => 'extra/slow-' + n + '.txt');
    const slow = fixture('slow', extra, plain);
    let t = 0;
    await upload(slow, { sleep, now: () => t, fetcher: async (url, init) => { t += 1000; return counted(url, init); } });
    assert.equal((await activeRelease(live)).manifest.release, id(slow));
    assert.ok(t > 30 * 60000 && t < 60 * 60000, 'ran ' + Math.round(t / 60000) + ' min of fake time');
  }
  // files go up several at a time, but not more than asked, and each one is sent once
  {
    const extra = Array.from({ length: 40 }, (_, n) => 'extra/par-' + n + '.txt');
    const par = fixture('par', extra, plain);
    let open = 0, most = 0;
    reached.length = 0;
    await upload(par, { fetcher: async (url, init) => {
      open++;
      most = Math.max(most, open);
      await new Promise((resolve) => setTimeout(resolve, 2));
      try { return await counted(url, init); } finally { open--; }
    } });
    assert.equal(most, 4, 'default is 4 at a time');
    assert.equal((await activeRelease(live)).manifest.release, id(par));
    await upload(fixture('par2', extra, plain), { concurrency: 1, fetcher: async (url, init) => { open++; most = Math.max(most, open); try { return await counted(url, init); } finally { open--; } } });
  }
  // retries show in the deploy log w/ the op and the reason, so a slow deploy can be told from a stuck one
  {
    const lines = [];
    const noisy = releaseClient({ base: host, key: 'fixture-key', fetcher: rejecting('active', 1, 503), sleep, log: (m) => lines.push(m) });
    await noisy('active');
    assert.deepEqual(lines, ['Release active: HTTP 503, retry 1']);
    lines.length = 0;
    const waiting = releaseClient({ base: host, key: 'fixture-key', fetcher: rejecting('active', 8), sleep, log: (m) => lines.push(m) });
    await waiting('active');
    assert.equal(lines.length, 1);
    assert.match(lines[0], /still HTTP 404 after \d+s/);
  }
  // the whole upload has a deadline, and a request that hangs gets cut at what is left of it
  {
    let t = 0;
    const calls = [];
    const failing = releaseClient({ base: host, key: 'fixture-key', fetcher: async () => { calls.push(t); return new Response('no', { status: 500 }); }, sleep: async (ms) => { t += ms; }, now: () => t, deadlineMs: 5000 });
    await assert.rejects(failing('active'), /deadline passed/);
    assert.ok(calls.length < 5, 'stops retrying at the deadline');
    // a timeout signal alone doesnt keep node running, a real socket would
    const keepAlive = setInterval(() => {}, 50);
    const started = Date.now();
    const hung = releaseClient({ base: host, key: 'fixture-key', deadlineMs: 300, fetcher: (url, init) => new Promise((resolve, reject) => init.signal.addEventListener('abort', () => reject(init.signal.reason))) });
    await assert.rejects(hung('active'), /deadline passed/);
    clearInterval(keepAlive);
    assert.ok(Date.now() - started < 3000, 'a hung request is cut at the deadline');
  }
  // real errors arent hidden: a 400 fails on the first try, a 500 only gets the usual few retries, and a 429 or a dropped connection does get retried
  {
    let calls = 0;
    slept.length = 0;
    const bad = releaseClient({ base: host, key: 'fixture-key', fetcher: (url, init) => { calls++; return request(url, init); }, sleep });
    await assert.rejects(bad('review', { key: 'Not A Draft.json' }, 'PUT', 'x'), /HTTP 400/);
    assert.equal(calls, 1);
    assert.equal(slept.length, 0);
    calls = 0;
    const broken = releaseClient({ base: host, key: 'fixture-key', fetcher: async () => { calls++; return new Response('no', { status: 500 }); }, sleep });
    await assert.rejects(broken('active'), /HTTP 500/);
    assert.equal(calls, 5);
    assert.deepEqual(slept, [1000, 2000, 3000, 4000]);
    const limited = releaseClient({ base: host, key: 'fixture-key', fetcher: rejecting('active', 2, 429), sleep });
    assert.equal((await limited('active')).release, (await activeRelease(live)).manifest.release);
    let dropped = 0;
    const flaky = releaseClient({ base: host, key: 'fixture-key', fetcher: (url, init) => { if (!dropped++) throw new TypeError('fetch failed'); return request(url, init); }, sleep });
    assert.ok((await flaky('active')).release);
  }
  // the answer to the activate gets lost after the worker already did it, the retry has to come back ok and not activate twice or fail the deploy
  {
    const rel = fixture('lost-answer', [], plain);
    let lost = false;
    await upload(rel, { sleep, fetcher: async (url, init) => {
      const res = await request(url, init);
      if (new URL(url).searchParams.get('op') === 'activate' && !lost) { lost = true; throw new TypeError('fetch failed'); }
      return res;
    } });
    assert.ok(lost);
    assert.equal((await activeRelease(live)).manifest.release, id(rel));
  }
  // the private review copy goes through the same client
  {
    reached.length = slept.length = 0;
    const review = releaseClient({ base: host, key: 'fixture-key', fetcher: rejecting('review', 3), sleep });
    await review('review', { key: 'late-draft.json' }, 'PUT', '{"dapim":{}}');
    assert.equal(slept.length, 3);
    assert.ok(await live.get('private/review/annotations/late-draft.json'));
  }
  // a deploy that changes one file sends one file, the rest are copied from the live release inside the bucket (a whole release took 20 min to send b4 this)
  {
    const extra = Array.from({ length: 25 }, (_, n) => 'texts/b/carry-' + n + '.json');
    const shared = (over = {}) => fixture('carry', extra, { ...plain, ...over });
    const one = shared(), two = shared({ 'index.html': 'a new home page' });
    await upload(one);
    const lines = [], puts = [], carries = [];
    const watching = async (url, init) => {
      const q = new URL(url).searchParams;
      if (q.get('op') === 'file' && init?.method === 'PUT') puts.push(q.get('key'));
      if (q.get('op') === 'carry') carries.push(JSON.parse(init.body).keys.length);
      return request(url, init);
    };
    await upload(two, { fetcher: watching, log: (m) => lines.push(m) });
    assert.equal((await activeRelease(live)).manifest.release, id(two));
    assert.deepEqual(puts, ['index.html'], 'only the changed file is sent');
    assert.ok(lines.some((m) => /^carried \d+ of \d+ files from the live release, 1 to send$/.test(m)), lines.join('|'));
    assert.ok(carries.length > 1 && carries.every((n) => n <= 10), 'small batches: ' + carries.join());
    assert.equal(carries.reduce((a, b) => a + b, 0), two.manifest.files.length, 'every file is offered once');
    // the copy is the same file, still gzip, and the public route serves it
    const served = await page('/texts/b/carry-3.json');
    assert.equal(served.status, 200);
    assert.equal(served.headers.get('content-encoding'), 'gzip');
    assert.equal(gunzipSync(Buffer.from(await served.arrayBuffer())).toString(), 'carry:texts/b/carry-3.json');
    assert.equal(gunzipSync(Buffer.from(await (await page('/index.html')).arrayBuffer())).toString(), 'a new home page');
    assert.equal(live.objects.get('__release/' + id(two) + '/files/texts/b/carry-3.json').customMetadata.sha256, hash(enc.encode('carry:texts/b/carry-3.json')));

    // the route itself: only the live release is a source, only files that are really unchanged are copied, bad bodies are refused, a repeat is harmless
    const post = (rel, body, key = 'fixture-key') => request(host + '/__release?op=carry&release=' + rel, { method: 'POST', headers: { authorization: 'Bearer ' + key }, body: JSON.stringify(body) });
    const three = shared({ 'index.html': 'a third home page', 'sw.js': 'new worker' });
    await stageManifest(live, three.manifest);
    assert.equal((await post(id(three), { from: id(one), keys: ['book.html'] })).status, 409, 'a release that is not live is not a source');
    assert.equal((await post(id(three), { from: id(two), keys: ['book.html', 'index.html', 'sw.js'] }, 'wrong')).status, 404);
    assert.deepEqual(await (await post(id(three), { from: id(two), keys: ['book.html', 'index.html', 'sw.js'] })).json(), { carried: ['book.html'], missing: ['index.html', 'sw.js'] });
    assert.deepEqual(await (await post(id(three), { from: id(two), keys: ['book.html'] })).json(), { carried: ['book.html'], missing: [] }, 'a repeat changes nothing');
    assert.equal((await post(id(three), { from: id(two), keys: ['not-in-release.html'] })).status, 400);
    assert.equal((await post(id(three), { from: id(two), keys: Array.from({ length: 21 }, () => 'book.html') })).status, 400);
    assert.equal((await post(id(three), { from: id(two), keys: 'book.html' })).status, 400);
    assert.equal((await post(id(three), { keys: ['book.html'] })).status, 400);
    assert.equal((await post('nope', { from: id(two), keys: ['book.html'] })).status, 400);
    assert.equal((await request(host + '/__release?op=carry&release=' + id(three), { headers: { authorization: 'Bearer fixture-key' } })).status, 400, 'GET is not a carry');

    // a damaged copy in the live release (wrong bytes, or wrong recorded checksum) is not carried, it comes back as missing and gets sent the normal way
    const rows = (n) => live.objects.get('__release/' + id(two) + '/files/texts/b/carry-' + n + '.json');
    rows(5).bytes = gzipSync(enc.encode('not what the manifest says'));
    rows(5).size = rows(5).bytes.length;
    rows(5).customMetadata = { ...rows(5).customMetadata, storedBytes: String(rows(5).size) };
    rows(6).customMetadata = { ...rows(6).customMetadata, sha256: '0'.repeat(64) };
    const damaged = await (await post(id(three), { from: id(two), keys: ['texts/b/carry-4.json', 'texts/b/carry-5.json', 'texts/b/carry-6.json'] })).json();
    assert.deepEqual(damaged, { carried: ['texts/b/carry-4.json'], missing: ['texts/b/carry-5.json', 'texts/b/carry-6.json'] });
    assert.equal(live.objects.has('__release/' + id(three) + '/files/texts/b/carry-5.json'), false, 'nothing damaged was copied');

    // a release that was only partly carried can not go live
    await assert.rejects(activateRelease(live, id(three), id(two)), /incomplete/);
    assert.equal((await activeRelease(live)).manifest.release, id(two));
    // and a full upload of that same release (damaged files included) does go live, copies and sent files side by side
    await upload(three);
    assert.equal((await activeRelease(live)).manifest.release, id(three));
    assert.equal(gunzipSync(Buffer.from(await (await page('/sw.js')).arrayBuffer())).toString(), 'new worker');
    assert.equal(gunzipSync(Buffer.from(await (await page('/texts/b/carry-5.json')).arrayBuffer())).toString(), 'carry:texts/b/carry-5.json');

    // nothing live yet means nothing to copy from, no carry calls at all
    const ops = [];
    const stub = async (url, init) => {
      const op = new URL(url).searchParams.get('op');
      ops.push(op);
      if (op === 'active') return Response.json({ release: null });
      if (op === 'manifest' || op === 'activate') return Response.json({ release: id(one) });
      return Response.json(init?.method === 'PUT' ? { ok: true } : { present: false });
    };
    await uploadRelease({ base: host, key: 'k', dist: tmp, release: one.manifest, fetcher: stub, log() {} });
    assert.ok(!ops.includes('carry'), ops.join());
    assert.equal(ops.filter((o) => o === 'file').length, 2 * one.manifest.files.length, 'a first release sends every file');

    // a carry that fails for real is not hidden, nothing gets activated
    const before = (await activeRelease(live)).manifest.release;
    const broken = shared({ 'index.html': 'broken carry' });
    await assert.rejects(upload(broken, { sleep, fetcher: async (url, init) => (new URL(url).searchParams.get('op') === 'carry' ? new Response('no', { status: 500 }) : request(url, init)) }), /Release carry: HTTP 500/);
    assert.equal((await activeRelease(live)).manifest.release, before);
    // a late upload key (bare 404) on a carry is waited out like every other call
    slept.length = 0;
    await upload(broken, { sleep, fetcher: rejecting('carry', 3) });
    assert.equal((await activeRelease(live)).manifest.release, id(broken));
    assert.equal(slept.length, 3);
  }
  // content-addressed releases (schema 2): every file is stored once under its checksum, so a deploy only adds files the bucket has never held, the first one copies what the live per-release layout has and every one after sends just what changed
  {
    const extra = Array.from({ length: 25 }, (_, n) => 'texts/b/blob-' + n + '.json');
    const v2 = (over = {}, more = []) => fixture('blob', [...extra, ...more], { ...plain, ...over }, 2);
    const blobKeys = () => [...live.objects.keys()].filter((k) => k.startsWith('__release/blobs/'));
    const watch = () => {
      const seen = { puts: [], carries: 0, blobs: 0, files: [], lines: [] };
      seen.fetcher = async (url, init) => {
        const q = new URL(url).searchParams;
        if (q.get('op') === 'file' && init?.method === 'PUT') seen.puts.push(q.get('key'));
        if (q.get('op') === 'file' && init?.method !== 'PUT') seen.files.push(q.get('key'));
        if (q.get('op') === 'carry') seen.carries++;
        if (q.get('op') === 'blobs') seen.blobs++;
        return request(url, init);
      };
      seen.log = (m) => seen.lines.push(m);
      return seen;
    };
    // first one: the live release (per-release layout) is the only copy there is, so every file is carried across, nothing sent
    await upload(fixture('blob', extra, plain));
    const one = v2();
    const first2 = watch();
    await upload(one, { fetcher: first2.fetcher, log: first2.log });
    assert.equal((await activeRelease(live)).manifest.release, id(one));
    assert.equal((await activeRelease(live)).blobs, true);
    assert.deepEqual(first2.puts, [], 'first content-addressed release only copies');
    assert.ok(first2.carries > 0);
    assert.ok(first2.lines.some((m) => /^bucket already holds 0 of \d+ files/.test(m)), first2.lines.join('|'));
    assert.equal(blobKeys().length, one.manifest.files.length, 'one object per file');
    assert.ok(!live.objects.has('__release/' + id(one) + '/files/index.html'), 'no per-release copy');
    // served the same as before, still gzip, right type
    const home = await page('/index.html');
    assert.equal(home.status, 200);
    assert.equal(home.headers.get('content-encoding'), 'gzip');
    assert.match(home.headers.get('content-type'), /text\/html/);
    assert.equal(gunzipSync(Buffer.from(await home.arrayBuffer())).toString(), 'blob:index.html');
    assert.equal(gunzipSync(Buffer.from(await (await page('/texts/b/blob-3.json')).arrayBuffer())).toString(), 'blob:texts/b/blob-3.json');
    assert.equal((await page('/__release/blobs/' + hash(enc.encode('blob:index.html')) + '.html')).status, 404, 'objects are not public');

    // one file changed: one file is sent, nothing is copied or even asked about per file
    const two = v2({ 'index.html': 'a new blob home page' });
    const second2 = watch();
    await upload(two, { fetcher: second2.fetcher, log: second2.log });
    assert.deepEqual(second2.puts, ['index.html']);
    assert.equal(second2.carries, 0, 'no copy calls when the bucket already holds the rest');
    assert.deepEqual(second2.files, ['index.html'], 'one presence check, for the one new file');
    assert.ok(second2.lines.some((m) => new RegExp('^bucket already holds ' + (two.manifest.files.length - 1) + ' of ' + two.manifest.files.length + ' files, 1 to add$').test(m)), second2.lines.join('|'));
    assert.equal(blobKeys().length, one.manifest.files.length + 1, 'only the new file added an object');
    assert.equal(gunzipSync(Buffer.from(await (await page('/index.html')).arrayBuffer())).toString(), 'a new blob home page');
    assert.equal(gunzipSync(Buffer.from(await (await page('/sw.js')).arrayBuffer())).toString(), 'blob:sw.js');

    // going back to content the bucket already holds adds nothing at all
    const back = v2({ 'index.html': 'blob:index.html', 'sw.js': 'blob:sw.js' }, ['extra-new.txt']);
    const third2 = watch();
    await upload(back, { fetcher: third2.fetcher, log: third2.log });
    assert.deepEqual(third2.puts, ['extra-new.txt']);
    assert.equal(gunzipSync(Buffer.from(await (await page('/index.html')).arrayBuffer())).toString(), 'blob:index.html');

    // same bytes under two paths with the same extension are one object, a different extension is its own (type + gzip come from it)
    const same = v2({ 'a/dup-1.txt': 'twin', 'a/dup-2.txt': 'twin', 'a/dup-3.json': 'twin' }, ['a/dup-1.txt', 'a/dup-2.txt', 'a/dup-3.json']);
    const dups = watch();
    await upload(same, { fetcher: dups.fetcher, log: dups.log });
    assert.deepEqual(dups.puts.sort(), ['a/dup-1.txt', 'a/dup-3.json'].sort(), 'the twin txt is sent once');
    assert.equal((await page('/a/dup-2.txt')).headers.get('content-type').split(';')[0], 'text/plain');
    assert.equal((await page('/a/dup-3.json')).headers.get('content-type').split(';')[0], 'application/json');
    assert.equal(gunzipSync(Buffer.from(await (await page('/a/dup-2.txt')).arrayBuffer())).toString(), 'twin');

    // the blobs listing is paged, only whole objects are offered, and the route needs the key
    const names = [];
    for (let cursor = ''; cursor !== null;) {
      const res = await request(host + '/__release?op=blobs' + (cursor ? '&cursor=' + encodeURIComponent(cursor) : ''), { headers: { authorization: 'Bearer fixture-key' } });
      assert.equal(res.status, 200);
      const body = await res.json();
      names.push(...body.names);
      cursor = body.cursor;
    }
    assert.equal(names.length, blobKeys().length);
    assert.ok(names.every((n) => /^[a-f0-9]{64}\.[a-z0-9]+$/.test(n)));
    assert.equal((await request(host + '/__release?op=blobs', { headers: { authorization: 'Bearer wrong' } })).status, 404);

    // a release that is missing an object can not go live, an object that is damaged is never offered and a new upload of it fails loudly instead of replacing it
    const holes = v2({ 'sw.js': 'needs its own object' });
    await stageManifest(live, holes.manifest);
    const before = (await activeRelease(live)).manifest.release;
    await assert.rejects(activateRelease(live, id(holes), before), /incomplete/);
    assert.equal((await activeRelease(live)).manifest.release, before);
    const swName = '__release/blobs/' + hash(enc.encode('blob:sw.js')) + '.js';
    const damaged = live.objects.get(swName);
    live.objects.set(swName, { ...damaged, customMetadata: { ...damaged.customMetadata, sha256: '0'.repeat(64) } });
    const ids = await (await request(host + '/__release?op=blobs', { headers: { authorization: 'Bearer fixture-key' } })).json();
    assert.ok(!ids.names.includes(swName.slice('__release/blobs/'.length)), 'a damaged object is not offered');
    await assert.rejects(upload(v2({ 'sw.js': 'blob:sw.js', 'index.html': 'for the damaged one' }), { sleep }), /HTTP 500/);
    assert.equal((await activeRelease(live)).manifest.release, before, 'nothing went live');
    live.objects.set(swName, damaged);

    // a first content-addressed release with nothing live sends every file
    const ops = [];
    const stub = async (url, init) => {
      const op = new URL(url).searchParams.get('op');
      ops.push(op);
      if (op === 'active') return Response.json({ release: null });
      if (op === 'blobs') return Response.json({ names: [], cursor: null });
      if (op === 'manifest' || op === 'activate') return Response.json({ release: id(one) });
      return Response.json(init?.method === 'PUT' ? { ok: true } : { present: false });
    };
    await uploadRelease({ base: host, key: 'k', dist: tmp, release: one.manifest, fetcher: stub, log() {} });
    assert.ok(!ops.includes('carry'), ops.join());
    assert.equal(ops.filter((o) => o === 'file').length, 2 * one.manifest.files.length);
    // a late upload key on the new listing is waited out like every other call
    slept.length = 0;
    await upload(v2({ 'index.html': 'late key on blobs' }), { sleep, fetcher: rejecting('blobs', 3) });
    assert.equal(slept.length, 3);
  }
  live.objects.delete('__release/active.json');
  assert.equal((await page('/legacy-only.html')).status, 500);
  assert.equal((await request(host + '/__upload?key=index.html', { headers: { authorization: 'Bearer fixture-key' } })).status, 500);

} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
console.log('Release upload and serving checks passed');
