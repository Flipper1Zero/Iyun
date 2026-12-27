// the page for an address that does not exist has the site's top bar and a way to search, run: node tests/integration/notfound-test.mjs
import worker from '../../worker/index.js';
let failed = 0;
function ok(name, cond, detail = '') {
  console.log((cond ? '  ✓ ' : '  ✗ ') + name + (cond || !detail ? '' : '  → ' + detail));
  if (!cond) failed++;
}
const env = {
  SITE: { get: async () => null, head: async () => null, list: async () => ({ objects: [] }) },
  DB: {},
};
const r = await worker.fetch(
  new Request('https://x.test/no-such-page', { headers: { accept: 'text/html' } }),
  env
);
const html = await r.text();
ok(
  'it answers 404 with a page',
  r.status === 404 && /text\/html/.test(r.headers.get('content-type'))
);
ok(
  'the page has the site name and the main pages in a labelled nav',
  /<header>.*class="brand".*<nav aria-label="Site">.*Library.*href="\/limud-yomi\.html">Daily Learning.*Notes.*Chavruta/s.test(html)
);
ok('it links to the search', /href="\/#search"/.test(html));
ok('and the way home', /href="\/">Home</.test(html));
ok('it uses no script (the site policy allows none inline)', !/<script/i.test(html));
const t = await worker.fetch(new Request('https://x.test/missing.png'), env);
ok(
  'a missing file that is not a page stays plain text',
  t.status === 404 && /text\/plain/.test(t.headers.get('content-type'))
);
// WebAssembly is allowed to the voice finder's worker file and to nothing else
const found = { ...env, SITE: { ...env.SITE, get: async (key) => (key.startsWith('__') ? null : { body: 'x', httpEtag: '"x"', writeHttpMetadata() {} }) } };
const policy = async (file) => (await worker.fetch(new Request('https://x.test/' + file), found)).headers.get('content-security-policy');
ok('only the voice finder may run WebAssembly', /script-src 'self' 'wasm-unsafe-eval';/.test(await policy('shiur-voices.js')) && /script-src 'self';/.test(await policy('shiur-sync.js')) && /script-src 'self';/.test(await policy('gemara.html')), await policy('shiur-voices.js'));
const status = async (file) => (await worker.fetch(new Request('https://x.test/' + file), found)).status;
ok('only the two public voice model binaries are served', (await status('vendor/voice/ort.wasm')) === 200 && (await status('vendor/voice/speaker.onnx')) === 200 && (await status('texts/another.onnx')) === 404 && (await status('vendor/voice/other.wasm')) === 404);
console.log(failed ? `\n${failed} checks failed` : '\nAll checks passed');
process.exit(failed ? 1 : 0);
