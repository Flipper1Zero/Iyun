// stage the manifest and every file, then activate the verified release
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const GZIP = /\.(html|css|js|json|svg|txt|xml|webmanifest)$/i;

// 404 waits are counted in ms of requested delay, not wall time, so the limits hold the same in tests
const NOT_FOUND_FIRST = 500, NOT_FOUND_MAX = 5000, NOT_FOUND_PER_CALL = 60000, NOT_FOUND_TOTAL = 180000;
const REQUEST_TIMEOUT = 180000;

export function releaseClient({ base, key, fetcher = fetch, sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)) }) {
  let waitedTotal = 0;
  return async function call(op, params = {}, method = 'GET', body) {
    const url = base + '/__release?' + new URLSearchParams({ op, ...params });
    let retries = 0, waited = 0, rejected = 0;
    for (;;) {
      let response;
      try {
        response = await fetcher(url, { method, headers: { authorization: 'Bearer ' + key }, body, signal: AbortSignal.timeout(REQUEST_TIMEOUT) });
      } catch (e) {
        // a dropped connection can mean the worker already did it, which is fine b/c every op here is safe to repeat (manifest + files only write if absent, activate returns early when that release is already live)
        if (retries >= 4) throw e;
        await sleep(1000 * ++retries);
        continue;
      }
      if (response.ok) return response.json();
      if (response.status === 404) {
        // the route checks the key before it reads the body or touches the bucket, so a 404 means nothing ran and repeating any op is safe, the secret was only just set and takes a few secs to reach every worker instance (or an older version is still answering), which showed up as 404s on diff calls of the same deploy w/ the same key, so every call waits it out w/ a growing delay, a cap per call + one for the whole upload, and a key thats still wrong after that fails w/ the 404 instead of hanging
        const delay = Math.min(NOT_FOUND_FIRST * 2 ** rejected, NOT_FOUND_MAX);
        if (waited + delay > NOT_FOUND_PER_CALL || waitedTotal + delay > NOT_FOUND_TOTAL)
          throw Error('Release ' + op + ': HTTP 404 (still rejected after ' + Math.round(waited / 1000) + 's, wrong upload key or route missing)');
        rejected++;
        waited += delay;
        waitedTotal += delay;
        await sleep(delay);
        continue;
      }
      // a real error from the worker (400, 413, 500 after its retries) is not hidden or retried more than the usual few times
      if ((response.status === 429 || response.status >= 500) && retries < 4) {
        await sleep(1000 * ++retries);
        continue;
      }
      throw Error('Release ' + op + ': HTTP ' + response.status);
    }
  };
}

export async function uploadRelease({ base, key, dist, release, fetcher = fetch, log = console.log, sleep }) {
  const call = releaseClient({ base, key, fetcher, sleep });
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
