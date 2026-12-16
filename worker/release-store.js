// immutable release storage, kept separate from public routing and the upload workflow
const ACTIVE = '__release/active.json';
const MIGRATION = '__release/migration.json';
const prefix = (id) => '__release/' + id + '/';
const digestPattern = /^[a-f0-9]{64}$/;
const required = ['index.html', 'gemara.html', 'book.html', 'sw.js', 'texts/names.json', 'texts/rights-manifest.json'];
const privateFiles = new Set(['server.js', 'annotations/reviewers.json', 'annotations/review-ledger.json']);
const absent = { etagDoesNotMatch: '*' };
const MAX_FILE = 32 * 1024 * 1024;
const MAX_STORED = MAX_FILE + 64 * 1024;
const loaded = new WeakMap();

// Do not buffer an unbounded request before checking its size. Content-Length is
// only a preliminary check; the stream itself is always counted.
export async function readReleaseBody(req, limit = MAX_STORED) {
  const invalid = (message, status) => Object.assign(Error(message), { status });
  const length = req.headers.get('content-length');
  if (length !== null) {
    if (!/^\d+$/.test(length)) throw invalid('Invalid Content-Length.', 400);
    if (!Number.isSafeInteger(Number(length)) || Number(length) > limit)
      throw invalid('Release upload is too large.', 413);
  }
  const reader = req.body?.getReader();
  const chunks = [];
  let size = 0;
  if (reader) {
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > limit) {
          try { await reader.cancel(); } catch {}
          throw invalid('Release upload is too large.', 413);
        }
        if (value.byteLength) chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }
  }
  if (length !== null && size !== Number(length))
    throw invalid('Release upload length mismatch.', 400);
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return bytes;
}
export async function readReleaseJSON(req, limit) {
  const bytes = await readReleaseBody(req, limit);
  try { return JSON.parse(new TextDecoder().decode(bytes)); }
  catch { throw Object.assign(Error('Invalid release JSON.'), { status: 400 }); }
}

function validPath(key) {
  return typeof key === 'string' && key.length > 0 && !key.startsWith('__') &&
    !/[\\%?#\x00-\x1f\x7f]/.test(key) &&
    key.split('/').every((part) => part && !part.startsWith('.') && !part.includes('..')) &&
    !privateFiles.has(key);
}

async function sha256(bytes) {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function validateRelease(manifest) {
  if (!manifest || manifest.schema !== 1 || !['open', 'allow-nc'].includes(manifest.policy) ||
      !Array.isArray(manifest.files) || typeof manifest.release !== 'string' || !digestPattern.test(manifest.release))
    throw Error('Invalid release manifest');
  const files = new Map();
  let previous = '';
  for (const entry of manifest.files) {
    if (!entry || !validPath(entry.path) || entry.path <= previous ||
        !Number.isSafeInteger(entry.bytes) || entry.bytes < 0 || entry.bytes > MAX_FILE ||
        typeof entry.sha256 !== 'string' || !digestPattern.test(entry.sha256))
      throw Error('Invalid release file');
    const file = { path: entry.path, bytes: entry.bytes, sha256: entry.sha256 };
    files.set(file.path, file);
    previous = file.path;
  }
  for (const key of required) if (!files.has(key)) throw Error('Missing release file: ' + key);
  const body = { schema: 1, policy: manifest.policy, files: [...files.values()] };
  if (await sha256(new TextEncoder().encode(JSON.stringify(body))) !== manifest.release)
    throw Error('Release digest mismatch');
  return { manifest: { ...body, release: manifest.release }, files };
}

async function loadRelease(bucket, id) {
  if (typeof id !== 'string' || !digestPattern.test(id)) throw Error('Invalid release id');
  // immutable manifests can be reused, the active pointer itself is never cached
  let cache = loaded.get(bucket);
  if (!cache) {
    cache = new Map();
    loaded.set(bucket, cache);
  }
  if (cache.has(id)) return cache.get(id);
  const pending = (async () => {
    const obj = await bucket.get(prefix(id) + 'manifest.json');
    if (!obj) throw Error('Release manifest not staged');
    const result = await validateRelease(await obj.json());
    if (result.manifest.release !== id) throw Error('Release id mismatch');
    return result;
  })();
  cache.set(id, pending);
  while (cache.size > 2) cache.delete(cache.keys().next().value);
  try {
    return await pending;
  } catch (e) {
    if (cache.get(id) === pending) cache.delete(id);
    throw e;
  }
}

export async function stageManifest(bucket, manifest) {
  const checked = await validateRelease(manifest);
  const id = checked.manifest.release;
  const saved = await bucket.put(prefix(id) + 'manifest.json', JSON.stringify(checked.manifest), { onlyIf: absent });
  if (!saved) await loadRelease(bucket, id);
  return id;
}

function matches(obj, entry) {
  return !!obj && obj.customMetadata?.sha256 === entry.sha256 &&
    obj.customMetadata?.rawBytes === String(entry.bytes) &&
    obj.customMetadata?.storedBytes === String(obj.size);
}

export async function stagedFilePresent(bucket, id, key) {
  const { files } = await loadRelease(bucket, id);
  const entry = files.get(key);
  if (!entry) throw Error('File is not in the release');
  return matches(await bucket.head(prefix(id) + 'files/' + key), entry);
}

// bound decompressed size to the manifest before hashing raw bytes
async function rawBytes(bytes, entry, encoding) {
  if (!(bytes instanceof Uint8Array) || bytes.byteLength > MAX_STORED)
    throw Error('Invalid release file size');
  if (!encoding) return bytes;
  if (encoding !== 'gzip') throw Error('Invalid release encoding');
  const raw = new Uint8Array(entry.bytes);
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
  let offset = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (offset + value.byteLength > raw.byteLength) {
        await reader.cancel();
        throw Error('Release file checksum mismatch');
      }
      raw.set(value, offset);
      offset += value.byteLength;
    }
  } finally {
    reader.releaseLock();
  }
  if (offset !== raw.byteLength) throw Error('Release file checksum mismatch');
  return raw;
}

export async function stageFile(bucket, id, key, bytes, contentType, encoding) {
  const { files } = await loadRelease(bucket, id);
  const entry = files.get(key);
  if (!entry) throw Error('Release file checksum mismatch');
  const raw = await rawBytes(bytes, entry, encoding);
  if (raw.byteLength !== entry.bytes || await sha256(raw) !== entry.sha256)
    throw Error('Release file checksum mismatch');
  const name = prefix(id) + 'files/' + key;
  const saved = await bucket.put(name, bytes, {
    onlyIf: absent,
    sha256: encoding ? await sha256(bytes) : entry.sha256,
    customMetadata: { sha256: entry.sha256, rawBytes: String(entry.bytes), storedBytes: String(bytes.byteLength) },
    httpMetadata: { contentType, ...(encoding ? { contentEncoding: encoding } : {}), cacheControl: 'no-cache' },
  });
  if (!saved && !matches(await bucket.head(name), entry)) throw Error('Immutable release file conflict');
}

// a deploy rarely changes most files, so copy the ones the active release already holds (same path, size and checksum) inside the bucket instead of sending them again, each copy is checked the same way an upload is (decompressed size + checksum against the manifest) and the activation still lists every staged file, so a bad copy cant go live, anything that doesnt qualify is handed back for a normal upload
export async function carryFiles(bucket, id, from, keys) {
  const bad = (message) => Object.assign(Error(message), { status: 400 });
  if (!digestPattern.test(id || '') || !digestPattern.test(from || '')) throw bad('Invalid release id.');
  const current = await pointer(bucket);
  // only the live release is a source, a staged one that never went live isnt trusted
  if (!current || current.release !== from) throw Object.assign(Error('Carry source is not the active release.'), { status: 409 });
  const next = await loadRelease(bucket, id), old = await loadRelease(bucket, from);
  const carried = [], missing = [];
  for (const key of keys) {
    const entry = next.files.get(key);
    if (!entry) throw bad('File is not in the release.');
    const before = old.files.get(key);
    if (!before || before.sha256 !== entry.sha256 || before.bytes !== entry.bytes) { missing.push(key); continue; }
    const name = prefix(id) + 'files/' + key;
    // a repeated call (or an upload that got there first) has nothing left to copy
    if (matches(await bucket.head(name), entry)) { carried.push(key); continue; }
    const source = await bucket.get(prefix(from) + 'files/' + key);
    if (!matches(source, before)) { missing.push(key); continue; }
    const bytes = new Uint8Array(await source.arrayBuffer());
    const encoding = source.httpMetadata?.contentEncoding || undefined;
    try {
      const raw = await rawBytes(bytes, entry, encoding);
      if (bytes.byteLength !== source.size || raw.byteLength !== entry.bytes || await sha256(raw) !== entry.sha256) throw Error('mismatch');
    } catch {
      missing.push(key);
      continue;
    }
    const saved = await bucket.put(name, bytes, {
      onlyIf: absent,
      sha256: await sha256(bytes),
      customMetadata: { sha256: entry.sha256, rawBytes: String(entry.bytes), storedBytes: String(bytes.byteLength) },
      httpMetadata: { contentType: source.httpMetadata?.contentType, ...(encoding ? { contentEncoding: encoding } : {}), cacheControl: 'no-cache' },
    });
    if (!saved && !matches(await bucket.head(name), entry)) throw Error('Immutable release file conflict');
    carried.push(key);
  }
  return { carried, missing };
}

async function pointer(bucket) {
  const obj = await bucket.get(ACTIVE);
  if (!obj) {
    // Once migration starts, a missing pointer is not permission to serve old keys.
    if (await bucket.head(MIGRATION)) throw Error('Active release pointer missing; operator recovery required');
    return null;
  }
  const data = await obj.json();
  if (data.schema !== 1 || typeof data.release !== 'string' || !digestPattern.test(data.release))
    throw Error('Invalid active release pointer');
  return { release: data.release, etag: obj.etag };
}

// list every staged object, including extra or missing keys, before changing the pointer
async function verifyStaged(bucket, id, files) {
  const root = prefix(id) + 'files/';
  const seen = new Set(), cursors = new Set();
  let cursor;
  do {
    const page = await bucket.list({ prefix: root, include: ['customMetadata'], limit: 1000, ...(cursor ? { cursor } : {}) });
    for (const obj of page.objects) {
      const key = obj.key.slice(root.length);
      if (!obj.key.startsWith(root) || seen.has(key) || !files.has(key) || !matches(obj, files.get(key)))
        throw Error('Unexpected or invalid staged file: ' + key);
      seen.add(key);
    }
    if (!page.truncated) break;
    if (!page.cursor || cursors.has(page.cursor)) throw Error('Invalid release listing cursor');
    cursor = page.cursor;
    cursors.add(cursor);
  } while (true);
  if (seen.size !== files.size) throw Error('Release is incomplete');
}

export async function activateRelease(bucket, id, expectedCurrent) {
  const current = await pointer(bucket);
  if (current?.release === id) return id;
  if ((current?.release ?? null) !== expectedCurrent) throw Error('Active release changed');
  const { files } = await loadRelease(bucket, id);
  await verifyStaged(bucket, id, files);
  // Record the one-way migration before the first pointer write. If that write is
  // interrupted, public routing and subsequent activation fail closed; recovery
  // requires an operator, rather than guessing whether a pointer was deleted.
  const migration = await bucket.put(MIGRATION, JSON.stringify({ schema: 1 }), { onlyIf: absent });
  if (!current && !migration) throw Error('Release migration already started; operator recovery required');
  // an old release cannot be selected again after the active pointer moves on
  const marker = prefix(id) + 'activation.json';
  const record = JSON.stringify({ previous: expectedCurrent });
  const recorded = await bucket.put(marker, record, { onlyIf: absent });
  if (!recorded) {
    const old = await bucket.get(marker);
    if (!old || await old.text() !== record) throw Error('Release rollback refused');
  }
  const saved = await bucket.put(ACTIVE, JSON.stringify({ schema: 1, release: id }), {
    onlyIf: current ? { etagMatches: current.etag } : absent,
  });
  if (!saved) throw Error('Active release changed');
  return id;
}

export async function activeReleaseId(bucket) {
  return (await pointer(bucket))?.release ?? null;
}

// take one snapshot per request, do not mix the index of one release with another
export async function activeRelease(bucket) {
  const current = await pointer(bucket);
  return current ? loadRelease(bucket, current.release) : null;
}

export async function releaseFile(bucket, release, key, options) {
  if (!release || !release.files.has(key)) return null;
  return bucket.get(prefix(release.manifest.release) + 'files/' + key, options);
}
