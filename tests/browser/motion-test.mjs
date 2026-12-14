// the motion in common.css stays quick, light and optional, run: node tests/browser/motion-test.mjs (the browser part needs the server and playwright)
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import os from 'node:os';
import { createRequire } from 'node:module';
import { freePort } from '../../scripts/lib/free-port.mjs';
const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright'));
}
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
let failed = 0;
function ok(name, cond, detail = '') {
  console.log((cond ? '  ✓ ' : '  ✗ ') + name + (cond || !detail ? '' : '  → ' + detail));
  if (!cond) failed++;
}
const css = fs.readFileSync(path.join(root, 'src/styles/common.css'), 'utf8');
const start = css.indexOf('/* motion:'),
  end = css.indexOf('/* respect reduced-motion settings */');
ok('there is a motion block, ahead of the reduced-motion switch-off', start >= 0 && end > start);
const block = css.slice(start, end);
ok(
  'all of it sits inside prefers-reduced-motion: no-preference',
  /@media \(prefers-reduced-motion: no-preference\) \{/.test(block) &&
    block.indexOf('@media (prefers-reduced-motion: no-preference)') < block.indexOf('@keyframes')
);
const times = [...block.matchAll(/(\d*\.?\d+)s\b/g)]
  .map((m) => Number(m[1]))
  .filter((n) => !Number.isNaN(n));
const finite = [...block.matchAll(/animation: [^;]*?(\d*\.?\d+)s ([^;]*);/g)].filter(
  (m) => !/infinite/.test(m[2])
);
ok(
  'every transition and every one-off animation lasts 0.3 s or less',
  finite.every((m) => Number(m[1]) <= 0.3) &&
    [...block.matchAll(/transform [\d.]+s|\w+-color [\d.]+s|box-shadow [\d.]+s/g)].every(
      (m) => Number(m[0].match(/([\d.]+)s/)[1]) <= 0.3
    ),
  times.join(',')
);
const keyframes = [...block.matchAll(/@keyframes [\w-]+ \{([\s\S]*?)\n  \}\n/g)].map((m) => m[1]);
const props = new Set();
for (const k of keyframes) for (const m of k.matchAll(/([a-z-]+):/g)) props.add(m[1]);
ok(
  'the keyframes change only opacity and transform, so nothing moves the page around',
  keyframes.length >= 5 && [...props].every((p) => p === 'opacity' || p === 'transform'),
  [...props].join(',')
);
ok(
  'the reduced-motion block still switches animations and transitions off',
  /prefers-reduced-motion: reduce\) \{[\s\S]*animation: none !important/.test(css)
);
ok(
  'it never animates the text of a daf or a book',
  !/\.(w|cw|verse|word|col-main|col-commentary|bk-he)\b[^{]*\{[^}]*animation/.test(block)
);

const PORT = await freePort(),
  BASE = 'http://127.0.0.1:' + PORT;
const srv = spawn(process.execPath, ['server.js'], {
  cwd: root,
  env: {
    ...process.env,
    PORT: String(PORT),
    HOST: '127.0.0.1',
    IYUN_DATA_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'motion-')),
  },
  stdio: 'ignore',
});
for (let i = 0; i < 50; i++) {
  try {
    if ((await fetch(BASE + '/api/status')).ok) break;
  } catch {}
  await new Promise((r) => setTimeout(r, 200));
}
const browser = await chromium.launch();
try {
  for (const [label, reduced] of [
    ['with motion allowed', 'no-preference'],
    ['with reduced motion asked for', 'reduce'],
  ]) {
    const ctx = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      serviceWorkers: 'block',
      reducedMotion: reduced,
    });
    const page = await ctx.newPage();
    await page.goto(BASE + '/about.html');
    const name = await page.$eval('.page-main', (e) => getComputedStyle(e).animationName);
    ok(
      label + ': the page ' + (reduced === 'reduce' ? 'does not animate' : 'comes in with a rise'),
      reduced === 'reduce' ? name === 'none' : name === 'iyun-rise',
      name
    );
    await ctx.close();
  }
  // the dictionary card is centred with a transform: it must still be centred once it has opened
  const ctx = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    serviceWorkers: 'block',
    reducedMotion: 'no-preference',
  });
  const page = await ctx.newPage();
  await page.goto(BASE + '/gemara.html?tractate=Berakhot&daf=3a');
  await page.waitForSelector('#colMain .w');
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(800);
  const w = await page.evaluate(async () => {
    const x = [...document.querySelectorAll('#colMain .w')].find(
      (e, i) => i > 30 && window.IYUN_GLOSSARY && window.IYUN_GLOSSARY.find(e.textContent)
    );
    if (!x) return null;
    await window.IYUN_LEX.show(x);
    await new Promise((r) => setTimeout(r, 600));
    const r = document.querySelector('.lex-card').getBoundingClientRect();
    return {
      mid: Math.round(r.left + r.width / 2),
      vw: innerWidth,
      name: getComputedStyle(document.querySelector('.lex-card')).animationName,
    };
  });
  ok(
    'the dictionary card opens with its own animation and is still centred afterwards',
    !w || (w.name === 'iyun-pop-centred' && Math.abs(w.mid - w.vw / 2) <= 2),
    JSON.stringify(w)
  );
  await ctx.close();
} finally {
  await browser.close();
  srv.kill();
}
console.log(failed ? `\n${failed} checks failed` : '\nAll checks passed');
process.exit(failed ? 1 : 0);
