// stage the manifest and every file, then activate the verified release
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { blobName } from '../../worker/release-store.js';

const GZIP = /\.(html|css|js|json|svg|txt|xml|webmanifest|wasm|onnx)$/i;

// all in ms, a 404 that keeps coming on one call for NOT_FOUND_PER_CALL means the key or the route is really wrong, the whole upload gets DEADLINE of wall time, and one req gets REQUEST_TIMEOUT or whats left of the deadline, whichever is less
const NOT_FOUND_FIRST = 500, NOT_FOUND_MAX = 5000, NOT_FOUND_PER_CALL = 60000;
// the deploy job itself stops at 90 min and the build + deploy take about 10 of those, a release of 8675 files took over 30 min at 2 uploads at a time (7800 done when a 30 min deadline cut it off), so the deadline has to leave room for that
const REQUEST_TIMEOUT = 180000, DEADLINE = 60 * 60000, CONCURRENCY = 4;
// files per carry req, the worker does 3 or 4 bucket calls for each and one req can only make so many
const CARRY_BATCH = 10;

export function releaseClient({ base, key, fetcher = fetch, log = () => {}, sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)), now = Date.now, deadlineMs = DEADLINE, requestTimeoutMs = REQUEST_TIMEOUT }) {
  const deadline = now() + deadlineMs;
  return async function call(op, params = {}, method = 'GET', body) {
    const url = base + '/__release?' + new URLSearchParams({ op, ...params });
    const late = () => Error('Release ' + op + ': upload deadline passed');
    let retries = 0, waited = 0, rejected = 0;
    // sleeping past the deadline would only delay the same failure
    const pause = async (ms) => {
      if (now() + ms >= deadline) throw late();
      await sleep(ms);
    };
    for (;;) {
      const left = deadline - now();
      if (left <= 0) throw late();
      let response;
      try {
        response = await fetcher(url, { method, headers: { authorization: 'Bearer ' + key }, body, signal: AbortSignal.timeout(Math.min(requestTimeoutMs, left)) });
      } catch (e) {
        // a dropped connection or a stalled req can mean the worker already did it, which is fine b/c every op here is safe to repeat (manifest + files only write if absent, activate returns early when that release is already live)
        if (retries >= 4) throw e;
        log('Release ' + op + ': ' + (e.name || 'error') + ', retry ' + (retries + 1));
        await pause(1000 * ++retries);
        continue;
      }
      if (response.ok) return response.json();
      if (response.status === 404) {
        // the route checks the key b4 it reads the body or touches the bucket, so a 404 means nothing ran and repeating any op is safe, the secret was only just set and takes a few secs to reach every worker instance (or an older version is still answering), which is why diff calls of one deploy w/ the same key got 404s, so each call waits it out w/ a growing delay and a key thats still wrong after NOT_FOUND_PER_CALL fails w/ the 404, the wait isnt added up over the whole upload b/c the file workers wait at the same time and a big release can hit scattered 404s w/o anything being wrong
        const delay = Math.min(NOT_FOUND_FIRST * 2 ** rejected, NOT_FOUND_MAX);
        if (waited + delay > NOT_FOUND_PER_CALL)
          throw Error('Release ' + op + ': HTTP 404 (still rejected after ' + Math.round(waited / 1000) + 's, wrong upload key or route missing)');
        // one line per call, once the wait is long enough that its not just a late secret
        if (waited < 5000 && waited + delay >= 5000) log('Release ' + op + ': still HTTP 404 after ' + Math.round((waited + delay) / 1000) + 's, waiting for the upload key');
        rejected++;
        waited += delay;
        await pause(delay);
        continue;
      }
      // a real error from the worker (400, 413, a 500 that keeps coming) isnt hidden, only 429 + 5xx get the few retries
      if ((response.status === 429 || response.status >= 500) && retries < 4) {
        log('Release ' + op + ': HTTP ' + response.status + ', retry ' + (retries + 1));
        await pause(1000 * ++retries);
        continue;
      }
      throw Error('Release ' + op + ': HTTP ' + response.status);
    }
  };
}

export async function uploadRelease({ base, key, dist, release, fetcher = fetch, log = console.log, concurrency = CONCURRENCY, ...timing }) {
  const call = releaseClient({ base, key, fetcher, log, ...timing });
  const live = await call('active'), current = live.release;
  const id = release.release;
  if ((await call('manifest', {}, 'POST', JSON.stringify(release))).release !== id)
    throw Error('Staged manifest id mismatch');
  // a content-addressed release (schema 2) keeps every file once under its checksum, so what the bucket already holds, from any earlier release, is never sent or copied again, only the files it has no object for are left
  let files = release.files;
  if (release.schema === 2) {
    const have = new Set();
    for (let cursor = ''; cursor !== null;) {
      const page = await call('blobs', cursor ? { cursor } : {});
      for (const name of page.names) have.add(name);
      cursor = page.cursor;
    }
    const seen = new Set();
    files = files.filter((f) => {
      const name = blobName(f.sha256, f.path).slice('__release/blobs/'.length);
      // two paths w/ the same bytes and extension are the same object
      if (have.has(name) || seen.has(name)) return false;
      seen.add(name);
      return true;
    });
    log('bucket already holds ' + (release.files.length - files.length) + ' of ' + release.files.length + ' files, ' + files.length + ' to add');
  }
  // most files dont change between deploys, so the worker copies those from the live release inside the bucket and only the rest are sent, with nothing live yet there is nothing to copy from
  let carried = 0;
  // a live release that already keeps its files by checksum has nothing the bucket doesnt hold, so copying from it can only come back empty
  if (current && !live.blobs && files.length) {
    const batches = [], left = [];
    for (let i = 0; i < files.length; i += CARRY_BATCH) batches.push(files.slice(i, i + CARRY_BATCH).map((f) => f.path));
    let at = 0;
    await Promise.all(Array.from({ length: concurrency }, async () => {
      while (at < batches.length) {
        const res = await call('carry', { release: id }, 'POST', JSON.stringify({ from: current, keys: batches[at++] }));
        carried += res.carried.length;
        left.push(...res.missing);
      }
    }));
    const need = new Set(left);
    files = files.filter((f) => need.has(f.path));
    log('carried ' + carried + ' of ' + (carried + left.length) + ' files from the live release, ' + files.length + ' to send');
  }
  let next = 0, sent = 0, skipped = 0, bytes = 0;
  await Promise.all(Array.from({ length: concurrency }, async () => {
    while (next < files.length) {
      const file = files[next++], params = { release: id, key: file.path };
      if ((await call('file', params)).present) skipped++;
      else {
        const raw = fs.readFileSync(path.join(dist, file.path));
        const gz = GZIP.test(file.path), body = gz ? zlib.gzipSync(raw, { level: 9 }) : raw;
        await call('file', { ...params, ...(gz ? { enc: 'gzip' } : {}) }, 'PUT', body);
        sent++;
        bytes += body.length;
      }
      if ((sent + skipped) % 200 === 0) log(sent + skipped + '/' + files.length);
    }
  }));
  const result = await call('activate', { release: id }, 'POST', JSON.stringify({ expectedCurrent: current }));
  if (result.release !== id) throw Error('Release activation mismatch');
  log('activated', id, 'carried', carried, 'uploaded', sent, 'skipped', skipped, 'MB sent', (bytes / 1e6).toFixed(1));
}
