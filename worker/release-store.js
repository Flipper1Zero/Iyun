// immutable release storage, kept separate from public routing and the upload workflow
const ACTIVE = '__release/active.json';
const prefix = (id) => '__release/' + id + '/';
const digestPattern = /^[a-f0-9]{64}$/;
const required = ['index.html', 'gemara.html', 'book.html', 'sw.js', 'texts/names.json', 'texts/rights-manifest.json'];
const privateFiles = new Set(['server.js', 'annotations/reviewers.json', 'annotations/review-ledger.json']);
const absent = { etagDoesNotMatch: '*' };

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
        !Number.isSafeInteger(entry.bytes) || entry.bytes < 0 ||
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
  const obj = await bucket.get(prefix(id) + 'manifest.json');
  if (!obj) throw Error('Release manifest not staged');
  const result = await validateRelease(await obj.json());
  if (result.manifest.release !== id) throw Error('Release id mismatch');
  return result;
}

export async function stageManifest(bucket, manifest) {
  const checked = await validateRelease(manifest);
  const id = checked.manifest.release;
  const saved = await bucket.put(prefix(id) + 'manifest.json', JSON.stringify(checked.manifest), { onlyIf: absent });
  if (!saved) await loadRelease(bucket, id);
  return id;
}

function matches(obj, entry) {
  return !!obj && obj.size === entry.bytes && obj.customMetadata?.sha256 === entry.sha256;
}

// the stored representation is raw bytes, so r2 can also check the same digest
export async function stageFile(bucket, id, key, bytes, contentType) {
  const { files } = await loadRelease(bucket, id);
  const entry = files.get(key);
  if (!entry || !(bytes instanceof Uint8Array) || bytes.byteLength !== entry.bytes ||
      await sha256(bytes) !== entry.sha256) throw Error('Release file checksum mismatch');
  const name = prefix(id) + 'files/' + key;
  const saved = await bucket.put(name, bytes, {
    onlyIf: absent,
    sha256: entry.sha256,
    customMetadata: { sha256: entry.sha256 },
    httpMetadata: { contentType, cacheControl: 'no-cache' },
  });
  if (!saved && !matches(await bucket.head(name), entry)) throw Error('Immutable release file conflict');
}

async function pointer(bucket) {
  const obj = await bucket.get(ACTIVE);
  if (!obj) return null;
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

// take one snapshot per request, do not mix the index of one release with another
export async function activeRelease(bucket) {
  const current = await pointer(bucket);
  return current ? loadRelease(bucket, current.release) : null;
}

export async function releaseFile(bucket, release, key, options) {
  if (!release || !release.files.has(key)) return null;
  return bucket.get(prefix(release.manifest.release) + 'files/' + key, options);
}
