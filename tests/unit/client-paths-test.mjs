// source paths move, but the public urls and cached bytes must stay the same
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import clientPaths from '../../scripts/client-paths.cjs';

const { clientPath, styleFiles, pageFiles } = clientPaths;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const record = JSON.parse(fs.readFileSync(path.join(root, 'scripts/sw-version.json'), 'utf8'));
assert.deepEqual(fs.readdirSync(path.join(root, 'src/styles')).sort(), [...styleFiles].sort());
assert.deepEqual(fs.readdirSync(path.join(root, 'src/pages')).sort(), [...pageFiles].sort());
const dist = fs.mkdtempSync(path.join(os.tmpdir(), 'iyun-paths-'));
try {
  for (const name of [...styleFiles, ...pageFiles]) {
    const source = path.join(root, 'src', name.endsWith('.css') ? 'styles' : 'pages', name);
    assert.equal(clientPath(root, name), source);
    assert.equal(clientPath(root, '/' + name), source);
    assert.equal(fs.existsSync(path.join(root, name)), false);
    const bytes = fs.readFileSync(source);
    const hash = crypto.createHash('sha1').update('blob ' + bytes.length + '\0').update(bytes).digest('hex');
    assert.equal(hash, record.files[name]);
    assert.equal(clientPath(dist, name), path.join(dist, name));
  }
  assert.equal(clientPath(root, 'fonts/fonts.css'), path.join(root, 'fonts/fonts.css'));
  assert.equal(clientPath(root, 'not-a-style.css'), path.join(root, 'not-a-style.css'));
  assert.equal(clientPath(root, 'server.js'), path.join(root, 'server.js'));
  console.log('frontend source paths and public fingerprints match (' + (styleFiles.length + pageFiles.length) + ' files)');
} finally {
  fs.rmSync(dist, { recursive: true, force: true });
}
