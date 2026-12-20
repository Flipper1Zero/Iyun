// a built site lists the annotation files it really ships, and the reader never asks for one that is not there; run (needs a built dist): node tests/browser/annotation-requests-test.mjs
import { spawn } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import { freePort } from '../../scripts/lib/free-port.mjs';
const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright'));
}
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PORT = await freePort(),
  BASE = 'http://127.0.0.1:' + PORT,
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'annreq-'));
const srv = spawn(process.execPath, ['server.js'], {
  cwd: root,
  env: {
    ...process.env,
    PORT: String(PORT),
    HOST: '127.0.0.1',
    IYUN_DATA_DIR: data,
    IYUN_SERVE_DIST: '1',
  },
  stdio: 'ignore',
});
for (let i = 0; i < 50; i++) {
  try {
    if ((await fetch(BASE + '/api/status')).ok) break;
  } catch {}
  await new Promise((r) => setTimeout(r, 200));
}
let total = 0,
  failed = 0;
const ok = (n, c, d = '') => {
  total++;
  if (!c) failed++;
  console.log((c ? '  ✓ ' : '  ✗ ') + n + (!c && d ? ' :: ' + d : ''));
};
const browser = await chromium.launch();
try {
  const man = await (await fetch(BASE + '/annotations/published.json')).json();
  const onDisk = fs
    .readdirSync(path.join(root, 'dist', 'annotations'))
    .filter(
      (f) =>
        f.endsWith('.json') &&
        !['index.json', 'review-priority.json', 'review-state.json', 'published.json'].includes(f)
    )
    .map((f) => f.replace(/\.json$/, ''))
    .sort();
  ok(
    'published.json lists exactly the tractate files in dist',
    Array.isArray(man.tractates) && man.tractates.join() === onDisk.join(),
    JSON.stringify([man, onDisk])
  );
  for (const [t, d] of [
    ['Berakhot', '2a'],
    ['Shabbat', '2a'],
  ]) {
    const ctx = await browser.newContext({ serviceWorkers: 'block' });
    const p = await ctx.newPage();
    const asked = [],
      missing = [];
    p.on('response', (r) => {
      const u = new URL(r.url());
      if (u.pathname.startsWith('/annotations/')) {
        asked.push(u.pathname);
        if (!r.ok()) missing.push(u.pathname);
      }
    });
    await p.goto(BASE + '/gemara.html?tractate=' + t + '&daf=' + d);
    await p.waitForSelector('#colMain .w');
    await p.waitForTimeout(500);
    ok(t + ' ' + d + ': no annotation request fails', missing.length === 0, missing.join());
    const slug = '/annotations/' + t.toLowerCase() + '.json';
    const want = man.tractates.includes(t.toLowerCase());
    ok(
      t + ' ' + d + ': the tractate file is asked for only when it is listed, and once',
      asked.filter((x) => x === slug).length === (want ? 1 : 0),
      asked.join()
    );
    await ctx.close();
  }
  // a source checkout has no manifest and the page does not ask for one, so nothing fails there either
  {
    const SP = await freePort(),
      src = spawn(process.execPath, ['server.js'], {
        cwd: root,
        env: { ...process.env, PORT: String(SP), HOST: '127.0.0.1', IYUN_DATA_DIR: data },
        stdio: 'ignore',
      });
    for (let i = 0; i < 50; i++) {
      try {
        if ((await fetch('http://127.0.0.1:' + SP + '/api/status')).ok) break;
      } catch {}
      await new Promise((r) => setTimeout(r, 200));
    }
    try {
      const ctx = await browser.newContext({ serviceWorkers: 'block' });
      const p = await ctx.newPage();
      const bad = [];
      p.on('response', (r) => {
        if (r.url().includes('/annotations/published.json')) bad.push('asked for published.json');
      });
      await p.goto('http://127.0.0.1:' + SP + '/gemara.html?tractate=Shabbat&daf=10b');
      await p.waitForSelector('#colMain .w');
      ok('source mode does not request annotations/published.json', bad.length === 0, bad.join());
      await ctx.close();
    } finally {
      src.kill();
    }
  }
} finally {
  await browser.close();
  srv.kill();
}
console.log(`\n${total - failed}/${total} passed`);
process.exit(failed ? 1 : 0);
