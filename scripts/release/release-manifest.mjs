import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const required = ['index.html', 'gemara.html', 'book.html', 'sw.js', 'texts/names.json', 'texts/rights-manifest.json'];
const sha = (bytes) => crypto.createHash('sha256').update(bytes).digest('hex');

function validPath(key) {
  return typeof key === 'string' && key.length > 0 &&
    !key.startsWith('__') && !/[\\%?#\x00-\x1f\x7f]/.test(key) &&
    key.split('/').every((part) => part && part !== '.' && !part.includes('..') && !part.startsWith('.'));
}

function readFile(dir, key) {
  if (!validPath(key)) throw Error('Invalid release path: ' + key);
  const file = path.join(dir, key);
  if (!fs.lstatSync(file).isFile()) throw Error('Not a regular file: ' + key);
  return fs.readFileSync(file);
}

// keep the manifest outside dist so it doesnt become part of the release it describes
export function buildReleaseManifest(dir, schema = 1) {
  if (!fs.lstatSync(dir).isDirectory()) throw Error('Release root must be a real directory');
  const entries = [];
  function walk(rel = '') {
    for (const name of fs.readdirSync(path.join(dir, rel)).sort()) {
      const key = rel ? rel + '/' + name : name;
      if (!validPath(key)) throw Error('Invalid release path: ' + key);
      const stat = fs.lstatSync(path.join(dir, key));
      if (stat.isDirectory()) walk(key);
      else if (stat.isFile()) {
        const bytes = readFile(dir, key);
        entries.push({ path: key, bytes: bytes.length, sha256: sha(bytes) });
      } else throw Error('Not a regular release file: ' + key);
    }
  }
  walk();
  entries.sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
  const keys = new Set(entries.map((e) => e.path));
  for (const key of required) if (!keys.has(key)) throw Error('Missing required file: ' + key);
  for (const key of ['annotations/reviewers.json', 'annotations/review-ledger.json', 'server.js'])
    if (keys.has(key)) throw Error('Private or server-only file in release: ' + key);
  const rights = JSON.parse(readFile(dir, 'texts/rights-manifest.json'));
  if (rights.production !== true || !['allow-nc', 'open'].includes(rights.policy))
    throw Error('Release requires a production rights manifest');
  if (![1, 2].includes(schema)) throw Error('Unknown release schema');
  const body = { schema, policy: rights.policy, files: entries };
  return { ...body, release: sha(JSON.stringify(body)) };
}

export function verifyReleaseManifest(dir, manifest) {
  if (!manifest || ![1, 2].includes(manifest.schema) || !Array.isArray(manifest.files)) throw Error('Invalid release manifest');
  const current = buildReleaseManifest(dir, manifest.schema);
  if (JSON.stringify(current) !== JSON.stringify(manifest)) throw Error('Release manifest mismatch');
  return current;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [mode, directory, output] = process.argv.slice(2);
  if (!['build', 'verify'].includes(mode) || !directory || !output)
    throw Error('Usage: node scripts/release/release-manifest.mjs build|verify dist manifest.json');
  const dir = path.resolve(directory), target = path.resolve(output);
  const relative = path.relative(dir, target);
  if (!relative || (!relative.startsWith('..' + path.sep) && relative !== '..' && !path.isAbsolute(relative)))
    throw Error('Manifest must be outside dist');
  const manifest = mode === 'build' ? buildReleaseManifest(dir, Number(process.env.IYUN_RELEASE_SCHEMA || 1)) : verifyReleaseManifest(dir, JSON.parse(fs.readFileSync(target, 'utf8')));
  if (mode === 'build') fs.writeFileSync(target, JSON.stringify(manifest) + '\n');
  console.log('Release', manifest.release, manifest.files.length, 'files, rights:', manifest.policy);
}
