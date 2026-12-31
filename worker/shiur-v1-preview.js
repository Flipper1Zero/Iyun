// Local-only, explicit opt-in preview for the exact frozen synthetic V1 sample.
// No upload, queue, database writes, production storage, AI call or admin bypass.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const PREFIX = '/api/shiur-v1/sample/';
const FIXTURE = 'tests/fixtures/shiur-v1';
const SHA256 = Object.freeze({
  manifest: 'cc0f2904daca416ad27836a59430583d47db69e4b3d125aa0aadcc4bdfee6525',
  shiur: 'abe00b483270489a7758ba00d8cfa6736ffd73dd4c30e2154b19a5a76739d6ed',
  clean: 'db9f893de9947e487773b8c5412320de0057192cbde6c9e3def9fe6c693d2458',
  helper: 'e0921210b331f6e4a218746c9cac27ecfa59479c350d1f56878e3715c197836e',
});
const HASH = (bytes) => crypto.createHash('sha256').update(bytes).digest('hex');
const FILES = Object.freeze({
  player: ['src/private/shiur-v1/player.html', 'text/html; charset=utf-8'],
  'player.js': ['src/private/shiur-v1/player.js', 'text/javascript; charset=utf-8'],
  'player.css': ['src/private/shiur-v1/player.css', 'text/css; charset=utf-8'],
  'iyun-shiur.js': [FIXTURE + '/iyun-shiur.js', 'text/javascript; charset=utf-8'],
  'shiur.json': [FIXTURE + '/sample/shiur.json', 'application/json; charset=utf-8'],
  'clean.wav': [FIXTURE + '/sample/clean.wav', 'audio/wav'],
});
const HEADERS = Object.freeze({
  'cache-control': 'private, no-store, max-age=0',
  'pragma': 'no-cache',
  'vary': 'Cookie',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'x-frame-options': 'DENY',
  'permissions-policy': 'camera=(), microphone=(), geolocation=()',
  'content-security-policy':
    "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; media-src 'self'; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
});
const loopbackHost = (h) => ['127.0.0.1', '::1', 'localhost'].includes(h);
const loopbackPeer = (h) => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(h);

function utcMillis(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/.test(value))
    return NaN;
  const n = Date.parse(value);
  if (!Number.isFinite(n)) return NaN;
  return new Date(n).toISOString() === (value.includes('.') ? value : value.replace('Z', '.000Z'))
    ? n : NaN;
}

// This explicit consent is scoped only to the synthetic sample, for one
// existing signed-in tester. It is never an owner/admin privilege, never
// changes the frozen manifest, and cannot grant access to another recording.
// The site server, not a browser request, supplies the environment and clock.
function configured({ env = {}, publicOnly, host, peer, now }) {
  const until = utcMillis(env.IYUN_SHIUR_V1_CONSENT_UNTIL);
  return !publicOnly && env.NODE_ENV !== 'production' && env.IYUN_SERVE_DIST !== '1' &&
    loopbackHost(host) && loopbackPeer(peer) && env.IYUN_SHIUR_V1_PREVIEW === '1' &&
    typeof env.IYUN_SHIUR_V1_TESTER_ID === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(env.IYUN_SHIUR_V1_TESTER_ID) &&
    !env.IYUN_SHIUR_V1_CONSENT_REVOKED &&
    Number.isFinite(until) && Number.isFinite(now) && now < until;
}

function authorized(config, user) {
  return configured(config) && !!user && typeof user.id === 'string' &&
    user.id === config.env.IYUN_SHIUR_V1_TESTER_ID;
}

function readAsset(root, rel) {
  const absolute = path.join(root, rel);
  const real = fs.realpathSync(absolute);
  // Never follow symlinks to another file, even within the checkout.
  if (real !== path.join(fs.realpathSync(root), rel) || !fs.statSync(real).isFile())
    throw Error('Preview file unavailable');
  return fs.readFileSync(real);
}
function pinned(root, rel, expected) {
  const bytes = readAsset(root, rel);
  if (HASH(bytes) !== expected) throw Error('Preview fixture changed');
  return bytes;
}

// Verify exactly the approved synthetic fixture, not any arbitrary bundle
// that happens to match the schema. Review/approval are deliberately unset.
function readSample(root) {
  const manifest = JSON.parse(pinned(root, FIXTURE + '/sample/manifest.json', SHA256.manifest));
  const shiurBytes = pinned(root, FIXTURE + '/sample/shiur.json', SHA256.shiur);
  const clean = pinned(root, FIXTURE + '/sample/clean.wav', SHA256.clean);
  const helper = pinned(root, FIXTURE + '/iyun-shiur.js', SHA256.helper);
  const shiur = JSON.parse(shiurBytes);
  const entries = manifest.files || [];
  const cleanEntries = entries.filter((f) => f.name === 'clean.wav');
  const jsonEntries = entries.filter((f) => f.name === 'shiur.json');
  if (manifest.audience !== 'private' || manifest.rights.granted !== false ||
      manifest.rights.revoked !== null || manifest.rights.until !== null ||
      manifest.approval.approved !== false ||
      manifest.reviews.torah.passed !== false ||
      shiur.id !== manifest.id || manifest.recordingSha256 !== shiur.recording.sha256 ||
      shiur.recording.sound.clean.file !== 'clean.wav' ||
      shiur.recording.sound.clean.sha256 !== SHA256.clean ||
      cleanEntries.length !== 1 || cleanEntries[0].sha256 !== SHA256.clean ||
      cleanEntries[0].bytes !== clean.length ||
      jsonEntries.length !== 1 || jsonEntries[0].sha256 !== SHA256.shiur ||
      jsonEntries[0].bytes !== shiurBytes.length || entries.length !== 2)
    throw Error('Invalid synthetic preview');
  return { 'shiur.json': shiurBytes, 'clean.wav': clean, 'iyun-shiur.js': helper };
}

// Standard single byte range including suffix/open-ended requests. Unknown or
// malformed ranges are refused; the caller has already been authorized.
function rangeFor(header, size) {
  if (header == null) return null;
  const m = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!m || (!m[1] && !m[2]) || !Number.isSafeInteger(size) || size <= 0) return false;
  const a = m[1] === '' ? null : Number(m[1]);
  const b = m[2] === '' ? null : Number(m[2]);
  if ((a !== null && !Number.isSafeInteger(a)) || (b !== null && !Number.isSafeInteger(b))) return false;
  if (a === null) return b > 0 ? [Math.max(0, size - b), size - 1] : false;
  if (a >= size || (b !== null && b < a)) return false;
  return [a, Math.min(b === null ? size - 1 : b, size - 1)];
}

function reply(req, res, status, data, type, extra = {}) {
  res.writeHead(status, { ...HEADERS, 'content-type': type, 'content-length': data.length, ...extra });
  res.end(req.method === 'HEAD' ? undefined : data);
}
const jsonType = 'application/json; charset=utf-8';
function notFound(req, res) {
  return reply(req, res, 404, Buffer.from('{"error":"API route not found."}'), jsonType);
}
function serve(req, res, { pathname, root, publicOnly, host, env, lookupUser }) {
  // Check every individual response, including status and HEAD/range requests,
  // before even inspecting the fixture or session (when disabled).
  const config = { env, publicOnly, host, peer: req.socket.remoteAddress, now: Date.now() };
  const name = pathname.startsWith(PREFIX) ? pathname.slice(PREFIX.length) : '';
  if (!configured(config) || !['GET', 'HEAD'].includes(req.method) ||
      (name !== 'status' && !Object.hasOwn(FILES, name))) return notFound(req, res);
  let user;
  try { user = lookupUser(); } catch { return notFound(req, res); }
  if (!authorized({ ...config, now: Date.now() }, user)) return notFound(req, res);
  let bytes;
  try {
    const assets = readSample(root);
    if (name === 'status')
      bytes = Buffer.from(JSON.stringify({ enabled: true, preview: true, synthetic: true, originalAvailable: false }));
    else bytes = Object.hasOwn(assets, name) ? assets[name] : readAsset(root, FILES[name][0]);
  } catch {
    return notFound(req, res);
  }
  // Recheck expiry immediately before bytes leave the server.
  if (!authorized({ ...config, now: Date.now() }, user)) return notFound(req, res);
  const type = name === 'status' ? jsonType : FILES[name][1];
  if (name === 'clean.wav') {
    const extra = { 'accept-ranges': 'bytes' };
    const range = req.method === 'GET' ? rangeFor(req.headers.range, bytes.length) : null;
    if (range === false)
      return reply(req, res, 416, Buffer.alloc(0), type, { ...extra, 'content-range': 'bytes */' + bytes.length });
    if (range) {
      const [start, end] = range;
      return reply(req, res, 206, bytes.subarray(start, end + 1), type, {
        ...extra, 'content-range': 'bytes ' + start + '-' + end + '/' + bytes.length,
      });
    }
    return reply(req, res, 200, bytes, type, extra);
  }
  return reply(req, res, 200, bytes, type);
}

module.exports = { configured, authorized, utcMillis, rangeFor, serve };
