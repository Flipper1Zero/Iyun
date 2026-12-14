// the deploy upload removes annotation files that the public build leaves out (drafts shipped by an older build), and nothing else uses a stand-in for the site's upload route and temporary folders; run: node tests/integration/upload-stale-test.mjs
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
let failed = 0;
function ok(name, cond, detail = '') {
  console.log((cond ? '  ✓ ' : '  ✗ ') + name + (cond || !detail ? '' : '  → ' + detail));
  if (!cond) failed++;
}
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'upload-stale-'));
const dist = path.join(tmp, 'dist'),
  src = path.join(tmp, 'annotations');
fs.mkdirSync(path.join(dist, 'annotations'), { recursive: true });
fs.mkdirSync(src);
fs.writeFileSync(path.join(dist, 'index.html'), '<p>hi</p>');
fs.writeFileSync(
  path.join(dist, 'annotations', 'kept.json'),
  '{"dapim":{"2a":{"status":"reviewed"}}}'
);
fs.writeFileSync(path.join(src, 'kept.json'), '{}');
fs.writeFileSync(path.join(src, 'drafts-only.json'), '{}');
fs.writeFileSync(path.join(src, 'notes.md'), 'not json');
const calls = [];
const srv = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  calls.push(req.method + ' ' + (u.searchParams.get('key') || ''));
  if (req.headers.authorization !== 'Bearer test-key') {
    res.writeHead(404).end('Not found');
    return;
  }
  req.resume();
  req.on('end', () => {
    res.writeHead(req.method === 'GET' ? 404 : 200, { 'content-type': 'application/json' });
    res.end('{}');
  });
});
await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const base = 'http://127.0.0.1:' + srv.address().port;
const child = spawn('node', ['scripts/release/upload-site.mjs'], {
  cwd: root,
  env: {
    ...process.env,
    SITE_URL: base,
    UPLOAD_KEY: 'test-key',
    IYUN_DIST: dist,
    IYUN_ANNOTATIONS: src,
  },
});
let out = '';
child.stdout.on('data', (d) => (out += d));
child.stderr.on('data', (d) => (out += d));
const run = { status: await new Promise((r) => child.on('close', r)), stdout: out, stderr: out };
srv.close();
const deletes = calls.filter((c) => c.startsWith('DELETE'));
ok('the upload finishes', run.status === 0, run.stderr || run.stdout);
ok(
  'the annotation file the build left out is removed from the site',
  deletes.includes('DELETE annotations/drafts-only.json'),
  JSON.stringify(deletes)
);
ok(
  'and only that one: nothing in the build and nothing that is not a json file',
  deletes.length === 1,
  JSON.stringify(deletes)
);
ok(
  'the file that is in the build is sent, not removed',
  calls.includes('PUT annotations/kept.json')
);
console.log(failed ? `\n${failed} checks failed` : '\nAll checks passed');
process.exit(failed ? 1 : 0);
