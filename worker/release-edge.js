import { releaseObjectKey } from './release-store.js';
// Cache bodies, never release selection. The active manifest must authorize every lookup.
const MAX_RAW = 1024 * 1024;
const TTL = 86400;
const bypass = ['authorization','range','if-range','if-match','if-none-match','if-modified-since','if-unmodified-since'];
const publicAsset = key => /^(?:fonts\/|icons\/|vendor\/|texts\/)/.test(key) || /^[a-z0-9_-]+\.(?:js|css)$/i.test(key);

// Restrict caching to exact manifest paths and small objects. No aliases, HTML,
// private state, requests to the API, conditional requests or old flat storage.
export function edgePlan(req, env, ctx, release, key) {
  if (env.IYUN_EDGE_CACHE !== '1' || !ctx?.waitUntil || !release || req.method !== 'GET' ||
      !publicAsset(key) || key === 'sw.js' || bypass.some(h => req.headers.has(h)) ||
      /(?:no-cache|no-store|max-age\s*=\s*0)(?:\b|$)/i.test(req.headers.get('cache-control') || '') ||
      /no-cache/i.test(req.headers.get('pragma') || '')) return null;
  const entry = release.files.get(key);
  if (!entry || entry.bytes > MAX_RAW) return null;
  try {
    const cache = globalThis.caches?.default;
    if (!cache) return null;
    const url = new URL(req.url);
    // No extension on the synthetic key: the cached representation is opaque
    // bytes, not a public JSON/CSS/JS response. Never reachable through routing.
    url.pathname = '/__edge/v1/' + release.manifest.release + '/' +
      key.split('/').map(encodeURIComponent).join('/') + '/body';
    url.search = '';
    url.hash = '';
    const cacheKey = new Request(url, {headers:{'accept-encoding':'identity'}});
    return {cache,cacheKey,ctx,entry,objectKey:releaseObjectKey(release,key)};
  } catch { return null; }
}

export async function readEdge(plan, security) {
  if (!plan) return null;
  try {
    const hit = await plan.cache.match(plan.cacheKey);
    if (!hit) return null;
    const encoding = hit.headers.get('x-iyun-encoding');
    const type = hit.headers.get('x-iyun-content-type');
    const etag = hit.headers.get('x-iyun-etag');
    if (hit.status !== 200 || hit.headers.has('content-encoding') ||
        hit.headers.get('x-iyun-sha256') !== plan.entry.sha256 ||
        !['identity','gzip'].includes(encoding) || !type || !etag || !hit.body) {
      if (hit.body) await hit.body.cancel();
      return null;
    }
    const headers = new Headers(security);
    headers.set('content-type',type);
    if (encoding !== 'identity') headers.set('content-encoding',encoding);
    headers.set('etag',etag);
    headers.set('cache-control','no-cache');
    headers.set('vary','accept-encoding');
    headers.set('x-iyun-edge-cache','HIT');
    return new Response(hit.body,{headers,encodeBody:'manual'});
  } catch { return null; }
}

export function writeEdge(plan, obj, headers) {
  if (!plan || obj.key !== plan.objectKey || obj.customMetadata?.sha256 !== plan.entry.sha256 ||
      obj.customMetadata?.rawBytes !== String(plan.entry.bytes) ||
      obj.customMetadata?.storedBytes !== String(obj.size) || !Number.isSafeInteger(obj.size) ||
      obj.size > MAX_RAW || !obj.body) return obj.body;
  const encoding = headers.get('content-encoding') || 'identity';
  const type = headers.get('content-type'), etag = headers.get('etag');
  if (!['identity','gzip'].includes(encoding) || !type || !etag) return obj.body;
  // The cache holds the already-compressed R2 bytes as an opaque octet stream.
  // This avoids compression/decompression by the cache API; the outward response
  // restores the original representation with encodeBody: manual.
  const raw = new Response(obj.body,{headers:{
    'content-type':'application/octet-stream',
    'cache-control':'public, max-age='+TTL+', no-transform',
    'x-iyun-sha256':plan.entry.sha256,
    'x-iyun-encoding':encoding,
    'x-iyun-content-type':type,
    'x-iyun-etag':etag,
  }});
  const copy=raw.clone();
  // Bound each cacheable object to 1 MiB. Cache failures must not fail reading.
  plan.ctx.waitUntil(Promise.resolve().then(()=>plan.cache.put(plan.cacheKey,copy)).catch(()=>{}));
  headers.set('x-iyun-edge-cache','MISS');
  return raw.body;
}
