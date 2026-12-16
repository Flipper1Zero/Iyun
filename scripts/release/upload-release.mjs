// stage the manifest and every file, then activate the verified release
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const GZIP = /\.(html|css|js|json|svg|txt|xml|webmanifest)$/i;

export async function uploadRelease({ base, key, dist, release, fetcher = fetch, log = console.log, keyWaitMs = 5000 }) {
  async function call(op, params = {}, method = 'GET', body, waitForKey = false) {
    const url = base + '/__release?' + new URLSearchParams({ op, ...params });
    for (let attempt = 0; ; attempt++) {
      let response;
      try {
        response = await fetcher(url, { method, headers: { authorization: 'Bearer ' + key }, body });
      } catch (e) {
        if (attempt >= 4) throw e;
      }
      if (response?.ok) return response.json();
      // the secret was only just set, so it can take a few secs to reach every worker instance and the route answers 404 until then, wait it out on the first req (12 waits, keyWaitMs apart) instead of failing the whole deploy, a key thats still wrong after that has to fail w/ the 404 so a real bad key isnt hidden
      if (waitForKey && response?.status === 404 && attempt < 12) {
        await new Promise((resolve) => setTimeout(resolve, keyWaitMs));
        continue;
      }
      if (response && ((response.status !== 429 && response.status < 500) || attempt >= 4))
        throw Error('Release ' + op + ': HTTP ' + response.status);
      await new Promise((resolve) => setTimeout(resolve, 1000 * (attempt + 1)));
    }
  }
  const current = (await call('active', {}, 'GET', undefined, true)).release;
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
