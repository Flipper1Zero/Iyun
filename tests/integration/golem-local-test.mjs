// a model on the same computer may explain exact places in the text, run: node --no-warnings tests/integration/golem-local-test.mjs, the model here is a stand-in and no real one is asked
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const root = path.resolve(import.meta.dirname, '../..');
const G = require('../../worker/golem-local.js');
let n = 0;
const is = (a, b, why) => (assert.deepEqual(a, b, why), n++);

const box = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(root, 'src/js/daf-data.js'), 'utf8'), box);
const pages = box.window.IYUN_DAFS;
const d = pages.find((x) => x.id === '3a');
const words = d.gemara.split(' ');
const end = words.slice(0, 12).join(' ').length;
const place = { daf: '3a', field: 'gemara', start: 0, end };
const quote = words.slice(2, 5).join(' ');

// places
const pieces = G.evidence(pages, [place, { daf: '3a', field: 'rashi[0].text', start: 0, end: d.rashi[0].text.length }]);
is(pieces.map((p) => p.id), ['E1', 'E2']);
is(pieces[0].text, d.gemara.slice(0, end), 'the words come from the text');
is(pieces[1].place, 'Berakhot 3a, Rashi, comment 1');
for (const bad of [[], null, [{ ...place, daf: '99a' }], [{ ...place, field: '__proto__' }], [{ ...place, field: 'rashi[999].text' }], [{ ...place, start: 1 }], [{ ...place, start: -1 }], [{ ...place, end: 9e9 }], [{ ...place, start: 0.5 }], [{ ...place, end: 0 }], Array(7).fill(place), [{ daf: '3a', field: 'gemara', start: 0, end: 1600 }]])
  is(G.evidence(pages, bad), null, JSON.stringify(bad));

// what the model may say
const part = (text, cites = [{ id: 'E1', quote }]) => ({ parts: [{ text, cites }] });
const good = G.check(part('The opening asks about ' + quote + ' on 3a.'), pieces);
is(good.status, 'answer');
is(good.label, G.LABEL);
is(d.gemara.slice(good.parts[0].cites[0].start, good.parts[0].cites[0].end), quote, 'the place points at the quoted words');
const why = (r) => { const x = G.check(r, pieces); assert.equal(x.parts, undefined); return x.status + ' ' + x.reason; };
for (const r of [null, 'text', [], {}, { parts: [] }, part(''), part('x'.repeat(801)), { parts: Array(13).fill(part('a').parts[0]) }, { parts: [{ text: 'a' }] }]) is(why(r), 'abstain malformed');
is(why({ abstain: true, parts: part('a').parts }), 'abstain model');
is(why(part('No source.', [])), 'abstain uncited');
is(why(part('a', [{ id: 'E9', quote }])), 'abstain unknown-source');
is(why(part('a', [{ id: 'E1', quote: 'אין זה כתוב כאן' }])), 'abstain misquote');
is(why(part('a', [{ id: 'E1', quote: quote.slice(1) }])), 'abstain misquote', 'half a word is not a quote');
is(why(part('a', [{ id: 'E1', quote: '' }])), 'abstain misquote');
is(why(part('a', [{ id: 'E2', quote }])), 'abstain misquote', 'the right words from the wrong piece');
is(why(part('It says אין זה כתוב כאן.')), 'abstain hebrew-not-in-source');
is(why(part('See also 64a.')), 'abstain unknown-source', 'a page nobody supplied');
is(why(part('See https://example.test/x')), 'abstain unknown-source');
is(why({ parts: [part('Fine.').parts[0], part('Not fine.', []).parts[0]] }), 'abstain uncited', 'one bad part rejects the answer');

// other tractates, with a made-up page 3a in each so the page number alone never tells them apart
const stand = (tractate, rashiName) => [{ dafEn: '3a', mishnah: '', gemara: d.gemara, rashi: [{ dh: 'אמר', text: d.rashi[0].text }], tosafot: [], ...(rashiName ? { rashiName } : {}) }];
const titles = JSON.parse(fs.readFileSync(path.join(root, 'annotations/index.json'), 'utf8')).tractates.map((t) => t.name).filter((t) => t !== 'Berakhot');
is(titles.length, 36);
const all = (t) => (t === 'Berakhot' ? pages : stand(t, t === 'Bava Batra' ? 'RASHBAM' : ''));
const inT = (tractate, field = 'gemara', stop = end) => G.evidence(all, [{ tractate, daf: '3a', field, start: 0, end: stop }]);
for (const t of titles) {
  const e = inT(t);
  is([e[0].place, e[0].tractate], [t + ' 3a, Gemara', t]);
  const says = (text) => G.check(part(text), e);
  is(says('This is ' + t + ' 3a.').status, 'answer', t);
  is(says('This is on 3a of ' + t + '.').status, 'answer', t);
  is(says('This is on 3a.').parts[0].cites[0].tractate, t);
  is(says('This is Berakhot 3a.').reason, 'unknown-source', t + ' called Berakhot');
  is(says('See 3a in ' + (t === 'Yoma' ? 'Gittin' : 'Yoma') + '.').reason, 'unknown-source');
}
for (const t of ['Shekalim', 'constructor', '__proto__', '', null, 7, ['Yoma']]) is(G.evidence(all, [{ ...place, tractate: t }]), null, String(t));
is(G.evidence(pages, [{ ...place, tractate: 'Yoma' }]), null, 'the list alone is Berakhot');
is(G.evidence(() => null, [{ ...place, tractate: 'Yoma' }]), null, 'a library that is not built');
const two = G.evidence(all, [{ ...place, tractate: 'Yoma' }, { ...place, daf: '4a', end: pages.find((x) => x.id === '4a').gemara.split(' ').slice(0, 12).join(' ').length }]);
is(G.check({ parts: [{ text: 'Berakhot 4a and Yoma 3a.', cites: two.map((e) => ({ id: e.id, quote: e.text.split(' ')[0] })) }] }, two).status, 'answer');
is(G.check({ parts: [{ text: 'Berakhot 3a.', cites: two.map((e) => ({ id: e.id, quote: e.text.split(' ')[0] })) }] }, two).reason, 'unknown-source', 'the page of one and the name of the other');
const rashbam = inT('Bava Batra', 'rashi[0].text', d.rashi[0].text.length), first = [{ id: 'E1', quote: d.rashi[0].text.trim().split(' ').slice(1, 4).join(' ') }];
is(rashbam[0].place, 'Bava Batra 3a, Rashbam, comment 1');
is(G.check(part('Rashi explains it.', first), rashbam).reason, 'wrong-author');
is(G.check(part('Rashbam explains it.', first), rashbam).status, 'answer');
is(G.check(part('Rashi explains it.', first), inT('Yoma', 'rashi[0].text', d.rashi[0].text.length)).status, 'answer');

is(G.check(part('Rashi explains it.'), inT('Bava Batra')).reason, 'wrong-author', 'also when only the Gemara of that page is cited');
const on = (tractate, daf = '3a') => ({ tractate, daf, place: tractate + ' ' + daf + ', Gemara' });
for (const bad of ['The Yerushalmi Shabbat 3a says so.', 'Tosefta Shabbat 3a', 'Rif on Shabbat 3a', 'Rosh, Shabbat 3a', 'Yerushalmi, Shabbos daf 3a', '3a, Yoma', '3a in Masekhet Yoma', 'Shabbat 2a and 3a', 'Bava Metsia 3a', 'Erchin 3a', 'Kerisus 3a', 'Qiddushin 3a', 'Besah 3a', 'the Rif 3a', 'a Tosefta 3a'])
  is(G.strayPlace(bad, [on('Shabbat')]), true, bad);
is(G.strayPlace('Yerushalmi Berakhot 3a', [on('Berakhot')]), true);
is(G.strayPlace('Shabbat 2a and 3a', [on('Shabbat', '2a'), on('Berakhot')]), true, 'the second page is of the first tractate');
for (const good of ['Shabbat 3a', 'Shabbes 3a', '3a, Shabbat.', '3a in Masekhet Shabbat', 'a sukkah on 3a', 'a nazir at 3a', 'Shabbat 3a and Shabbat 3a', 'Shabbat 3a, and 3a'])
  is(G.strayPlace(good, [on('Shabbat')]), false, good);
is(G.strayPlace('Shabbat 2a and 3a', [on('Shabbat', '2a'), on('Shabbat')]), false);
is(G.strayPlace('Berakhot 3a, Yoma 3a and Yoma 3a', [on('Berakhot'), on('Yoma')]), false);

// only this computer
for (const u of ['http://127.0.0.1:9/x', 'http://[::1]:9/x']) is(!!G.endpoint(u), true);
for (const u of [undefined, '', 'https://127.0.0.1/', 'http://localhost:9/', 'http://10.0.0.1/', 'http://example.test/', 'http://127.0.0.1.example.test/', 'http://a:b@127.0.0.1/', 'http://127.0.0.1/?k=1', 'file:///etc/hosts']) is(G.endpoint(u), null, String(u));
const id = '00000000-0000-4000-8000-000000000001';
const env = { IYUN_GOLEM_LOCAL: '1', IYUN_GOLEM_LOCAL_TESTER_ID: id, IYUN_GOLEM_LOCAL_URL: 'http://127.0.0.1:9/' };
const base = { env, publicOnly: false, host: '127.0.0.1', peer: '127.0.0.1' };
is(G.configured(base), true);
for (const c of [{ env: {} }, { publicOnly: true }, { host: '0.0.0.0' }, { peer: '10.0.0.2' }, ...[{ NODE_ENV: 'production' }, { IYUN_SERVE_DIST: '1' }, { IYUN_GOLEM_LOCAL: 'true' }, { IYUN_GOLEM_LOCAL_TESTER_ID: '' }, { IYUN_GOLEM_LOCAL_URL: 'http://example.test/' }].map((x) => ({ env: { ...env, ...x } }))]) is(G.configured({ ...base, ...c }), false, JSON.stringify(c));
is(/golem-local|api\/golem/.test(fs.readFileSync(path.join(root, 'worker/index.js'), 'utf8')), false, 'the live Worker has no such route');

// the whole way through the server
let mode = 'good', asked = 0, last = null;
const model = http.createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  asked++;
  last = { headers: req.headers, body: JSON.parse(Buffer.concat(chunks)) };
  if (mode === 'redirect') return res.writeHead(302, { location: 'http://example.test/' }).end();
  if (mode === 'big') return res.end('x'.repeat(70000));
  if (mode === 'text') return res.end('not json');
  if (mode === 'slow') return;
  res.end(JSON.stringify(mode === 'good' ? part('A plain explanation.') : part('Made up.', [{ id: 'E1', quote: 'אין זה כתוב כאן' }])));
});
await new Promise((r) => model.listen(0, '127.0.0.1', r));
const url = 'http://127.0.0.1:' + model.address().port + '/answer';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'iyun-golem-'));
const freePort = () => new Promise((r) => { const s = http.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
let child, at;
async function start(extra) {
  const port = await freePort();
  at = 'http://127.0.0.1:' + port;
  child = spawn(process.execPath, ['--no-warnings', 'server.js'], { cwd: root, stdio: 'ignore', env: { PATH: process.env.PATH, HOST: '127.0.0.1', PORT: String(port), IYUN_DATA_DIR: dir, ...extra } });
  for (let i = 0; i < 100; i++) {
    if (await fetch(at + '/api/status').then((r) => r.ok, () => false)) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw Error('the server did not start');
}
const stop = () => new Promise((r) => { if (!child || child.exitCode !== null || child.signalCode) return r(); child.once('exit', r); child.kill(); });
const call = async (p, body, cookie, method = 'POST') => {
  const r = await fetch(at + p, { method, headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, body: method === 'GET' ? undefined : JSON.stringify(body) });
  return { status: r.status, data: await r.json(), cookie: (r.headers.get('set-cookie') || '').split(';')[0] };
};
const join = (who) => call('/api/auth/signup', { name: who, email: who + '@example.test', password: 'synthetic-pass-1', ageConfirmed: true });
const input = { consent: true, question: 'What is asked here?', places: [place] };
try {
  await start({});
  const tester = await join('tester'), other = await join('other');
  is((await call('/api/golem/local', input, tester.cookie)).status, 404, 'off by default');
  await stop();
  await start({ IYUN_GOLEM_LOCAL: '1', IYUN_GOLEM_LOCAL_URL: url, IYUN_GOLEM_LOCAL_TESTER_ID: tester.data.user.id });
  is((await call('/api/golem/local', input)).status, 404, 'signed out');
  is((await call('/api/golem/local', input, other.cookie)).status, 404, 'someone else');
  is((await call('/api/golem/local', null, tester.cookie, 'GET')).status, 404);
  is((await call('/api/golem/local', { ...input, consent: undefined }, tester.cookie)).status, 400, 'no consent');
  is((await call('/api/golem/local', { ...input, question: ' ' }, tester.cookie)).status, 400);
  is((await call('/api/golem/local', { ...input, places: [{ ...place, start: 1 }] }, tester.cookie)).status, 400);
  is(asked, 0, 'nothing was sent to the model so far');
  const ok = await call('/api/golem/local', { ...input, places: [{ ...place, quote: 'words from the browser' }] }, tester.cookie);
  is([ok.status, ok.data.status, ok.data.parts[0].cites[0].quote], [200, 'answer', quote]);
  is(last.body.evidence, [{ id: 'E1', place: 'Berakhot 3a, Gemara', text: d.gemara.slice(0, end) }], 'the model gets the checked text and nothing from the browser');
  is(JSON.stringify(last).includes('example.test') || JSON.stringify(last).includes(tester.data.user.id) || !!last.headers.cookie, false, 'and nothing about the reader');
  for (const [m, reason] of [['invent', 'misquote'], ['redirect', 'unavailable'], ['big', 'unavailable'], ['text', 'unavailable']]) {
    mode = m;
    is((await call('/api/golem/local', input, tester.cookie)).data, { status: 'abstain', reason }, m);
  }
  mode = 'good';
  is((await call('/api/golem/local', { ...input, places: [{ ...place, tractate: '../names' }] }, tester.cookie)).status, 400);
  // the library is not built in every checkout, without it the other tractates are refused
  const file = path.join(root, 'texts/names.json');
  const name = fs.existsSync(file) && JSON.parse(fs.readFileSync(file, 'utf8')).dafs?.['Bava Batra'];
  const page = name && JSON.parse(fs.readFileSync(path.join(root, 'texts/daf', name + '.json'), 'utf8')).dapim.find((x) => x.dafEn === '30a');
  const before = asked, far = await call('/api/golem/local', { ...input, places: [{ tractate: 'Bava Batra', daf: '30a', field: 'rashi[0].text', start: 0, end: page ? page.rashi[0].text.length : 5 }] }, tester.cookie);
  is([far.status, asked - before], page ? [200, 1] : [400, 0]);
  if (page) is(last.body.evidence, [{ id: 'E1', place: 'Bava Batra 30a, Rashbam, comment 1', text: page.rashi[0].text }], 'the words of the library, under the name of who wrote them');
  mode = 'slow';
  is(await G.answer({ pages, env: { IYUN_GOLEM_LOCAL_URL: url }, input, timeout: 100 }), { status: 'abstain', reason: 'unavailable' }, 'a silent model');
} finally {
  await stop();
  model.closeAllConnections();
  model.close();
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log('Local Golem: ' + n + ' checks passed');
