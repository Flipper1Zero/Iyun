// stage the manifest and every file, then activate the verified release
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const GZIP = /\.(html|css|js|json|svg|txt|xml|webmanifest)$/i;

// a secret put just before the upload can take a few seconds to reach every edge, and until it has the worker answers 404 to any release call, even after an earlier call was let in, so every call waits for it, the release route gives 404 for nothing else
const SECRET_WAIT_ATTEMPTS = 8;
export async function uploadRelease({ base, key, dist, release, fetcher = fetch, log = console.log, wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)) }) {
  async function call(op, params = {}, method = 'GET', body) {
    const url = base + '/__release?' + new URLSearchParams({ op, ...params });
    for (let attempt = 0; ; attempt++) {
      let response;
      try {
        response = await fetcher(url, { method, headers: { authorization: 'Bearer ' + key }, body });
      } catch (e) {
        if (attempt >= 4) throw e;
      }
      if (response?.ok) return response.json();
      const secretPending = response?.status === 404 && attempt < SECRET_WAIT_ATTEMPTS;
      if (response && !secretPending && ((response.status !== 429 && response.status < 500) || attempt >= 4))
        throw Error('Release ' + op + ': HTTP ' + response.status);
      if (secretPending) log('upload key not active yet, waiting');
      await wait(1000 * (attempt + 1));
    }
  }
  const current = (await call('active')).release;
  const id = release.release;
  if ((await call('manifest', {}, 'POST', JSON.stringify(release))).release !== id)
    throw Error('Staged manifest id mismatch');
  let next = 0, sent = 0, skipped = 0, bytes = 0;
  await Promise.all(Array.from({ length: 2 }, async () => {
    while (next < release.files.length) {
      const file = release.files[next++], params = { release: id, key: file.path };
      if ((await call('file', params)).present) skipped++;
      else {
        const raw = fs.readFileSync(path.join(dist, file.path));
        const gz = GZIP.test(file.path), body = gz ? zlib.gzipSync(raw, { level: 9 }) : raw;
        await call('file', { ...params, ...(gz ? { enc: 'gzip' } : {}) }, 'PUT', body);
        sent++;
        bytes += body.length;
      }
      if ((sent + skipped) % 200 === 0) log(sent + skipped + '/' + release.files.length);
    }
  }));
  const result = await call('activate', { release: id }, 'POST', JSON.stringify({ expectedCurrent: current }));
  if (result.release !== id) throw Error('Release activation mismatch');
  log('activated', id, 'uploaded', sent, 'skipped', skipped, 'MB sent', (bytes / 1e6).toFixed(1));
}
