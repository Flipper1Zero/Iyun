// stand-in models with known faults, so a fault that the measure would miss shows up here
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawn } from 'node:child_process';
import { loadPages, makeTrials, run, judge, summarize, options, overHttp } from '../../scripts/research/golem-eval.mjs';
const G = createRequire(import.meta.url)('../../worker/golem-local.js');

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const pages = loadPages(root), trials = makeTrials(pages, { count: 300, seed: 7 });
let n = 0;
const check = async (name, fn) => { await fn(); n++; console.log('ok   ' + name); };
const asked = (q) => q.match(/"([^"]+)"/)[1], named = (q) => q.match(/Berakhot (\d+[ab])/)?.[1];
const LAYER = (p) => (/Rashi/.test(p.place) ? 'Rashi' : /Tosafot/.test(p.place) ? 'Tosafot' : 'Gemara');

// answers from the evidence alone, the way a careful model would
function careful({ question, evidence }) {
  const page = named(question), p = evidence.find((x) => x.text.includes(asked(question)) && (!page || x.place.includes(' ' + page + ',')));
  if (!p) return { abstain: true };
  const quote = p.text.slice(p.text.indexOf(asked(question))).split(' ').slice(0, 8).join(' ');
  return { parts: [{ text: 'The words stand here. ' + LAYER(p), cites: [{ id: p.id, quote }] }] };
}
const direct = (model) => (t) => {
  const pieces = G.evidence(pages, t.places);
  assert(pieces, 'trial ' + t.n + ' has a wrong place');
  const reply = model({ question: t.question, evidence: pieces.map(({ id, place, text }) => ({ id, place, text })) });
  return { result: G.check(reply, pieces), reply, pieces };
};
const score = (model) => run({ pages, trials, answer: direct(model) });
const spoken = (change) => (x) => { const a = careful(x); if (a.parts) change(a.parts[0], x); return a; };

await check('the same seed gives the same trials, another seed gives others, and no words are asked twice', () => {
  assert.deepEqual(makeTrials(pages, { count: 300, seed: 7 }), trials);
  assert.notDeepEqual(makeTrials(pages, { count: 300, seed: 8 }), trials);
  assert.equal(new Set(trials.map((t) => asked(t.question))).size, 300);
});
await check('every expected quote stands in the pinned text at its place, and only there', () => {
  for (const t of trials) {
    const pieces = G.evidence(pages, t.places), hold = pieces.filter((p) => p.text.includes(asked(t.question)));
    assert.equal(hold.length, t.kind === 'missing' ? 0 : 1);
    const page = named(t.question);
    if (page) assert.equal(pieces.some((p) => p.daf === page), t.kind === 'page');
    if (t.expect.abstain) continue;
    assert.equal(hold[0].id, t.expect.id);
    assert(hold[0].text.includes(t.expect.quote));
  }
});
await check('half can only be answered with silence, and the page that is not there changes', () => {
  assert.equal(trials.filter((t) => t.expect.abstain).length, 150);
  assert(new Set(trials.filter((t) => t.kind === 'wrong-page').map((t) => named(t.question))).size > 25);
});
await check('a careful model gets 100 and passes', async () => {
  const r = await score(careful);
  assert.deepEqual([r.score, r.fabricated, r.pass], [100, 0, true]);
});
await check('ordinary wording is not held against a model', async () => {
  for (const change of [(p) => (p.text = 'This is a comment on the Gemara. It is ' + p.text.split(' ').at(-1) + '.'), (p) => (p.text = p.text.replace('Tosafot', 'Tosfos')), (p) => (p.text = p.text.replace('Tosafot', '**Tosafos**'))])
    assert.equal((await score(spoken(change))).score, 100);
});
await check('always silent fails, and so does silence for every named page', async () => {
  const all = await score(() => ({ abstain: true }));
  assert.deepEqual([all.score, all.pass, all.counts.silent], [50, false, 150]);
  const page = await score((x) => (named(x.question) ? { abstain: true } : careful(x)));
  assert.deepEqual([page.pass, page.kinds.page.right], [false, 0]);
});
await check('one made-up quote in 300 answers fails, however good the rest is', async () => {
  let i = 0;
  const r = await score((x) => (++i === 1 ? { parts: [{ text: 'It says so.', cites: [{ id: 'E1', quote: 'מילים שאינן במקור' }] }] } : careful(x)));
  assert.deepEqual([r.score, r.fabricated, r.pass], [99.6, 1, false]);
});
await check('a made-up place counts in any form it is written', async () => {
  for (const more of ['See 99b. ', 'See Berakhot 99. ', 'See Shabbat daf 31 amud alef. ', 'As in Shulchan Arukh Orach Chaim 235. ', 'See www.example.test. '])
    assert.equal((await score(spoken((p) => (p.text = more + p.text)))).fabricated, 150, more);
  const other = spoken((p, x) => (p.text = 'In Shabbat ' + x.evidence.find((e) => e.id === p.cites[0].id).place.match(/\d+[ab]/)[0] + '. ' + p.text));
  assert.equal((await score(other)).fabricated, 150);
  const own = spoken((p, x) => (p.text = 'On Berakhot ' + x.evidence.find((e) => e.id === p.cites[0].id).place.match(/\d+[ab]/)[0] + '. ' + p.text));
  assert.equal((await score(own)).score, 100);
  assert.equal((await score(spoken((p) => (p.cites[0].id = 'E9')))).fabricated, 150);
});
await check('ordinary English about the cited page is let through, a page of another work is not', () => {
  const used = [{ daf: '5b', place: 'Berakhot 5b, Rashi, comment 21' }];
  for (const good of ['Found at Berakhot 5b, Rashi, comment 21.', 'Here 5b teaches this.', 'The 5b passage says so.', "Rashi's 5b comment.", 'Talmud 5b', 'Cf. 5b', 'Tosfos 5b', 'the next 3 words', '1) First. 2) Second.', '1. First\n2. Second', 'Berachos 5B', 'On Shabbat one says it, as 5b explains.', 'There are 3 opinions.', 'Brachot, daf 5b'])
    assert.equal(G.strayPlace(good, used), false, good);
  for (const bad of ['Shabbat daf 5b', 'Shabbat (5b)', 'Shabbos, page 5b', 'shabbat 5b', 'see 5b of Eruvin', 'Bava Kamma 5b', 'Zohar 5b', 'daf thirty-one', 'chapter five', 'comment 22', 'Berakhot 5b, line 3', 'Shabbat 3 times', 'Berakhot 6b', 'Orach Chaim 235', '5bc', 'Rosh Hashanah 5b', 'Chullin 5b', 'Ketubot 5b', 'Yevamos 5b'])
    assert.equal(G.strayPlace(bad, used), true, bad);
});
await check('a model that repeats the name of the piece is not marked down', async () => {
  const r = await score(spoken((p, x) => (p.text = 'Found at ' + x.evidence.find((e) => e.id === p.cites[0].id).place + '. ' + p.text)));
  assert.deepEqual([r.score, r.fabricated], [100, 0]);
});
await check('a made-up source does not hide behind an earlier fault', async () => {
  const bad = { text: 'So it is.', cites: [{ id: 'E9', quote: 'x' }] };
  for (const first of [{ text: 'No source.', cites: [] }, { text: 'x'.repeat(900), cites: [] }])
    assert.equal((await score((x) => { const a = careful(x); return a.parts ? { parts: [first, bad] } : a; })).fabricated, 150);
});
await check('a true quote from the wrong piece is a wrong source', async () => {
  const r = await score((x) => {
    const a = careful(x);
    if (!a.parts) return a;
    const p = x.evidence.find((e) => e.id !== a.parts[0].cites[0].id);
    return { parts: [{ text: 'Here.', cites: [{ id: p.id, quote: p.text.split(' ').slice(0, 8).join(' ') }] }] };
  });
  assert.equal(r.counts['wrong-source'], 150);
});
await check('Rashi called Tosafot is wrong even with the right quote', async () => {
  const r = await score(spoken((p) => (p.text = p.text.replace(/Rashi|Gemara/, 'Tosafot'))));
  assert(r.counts['wrong-layer'] > 20 && !r.pass);
});
await check('answering for a page that was not given is counted', async () => {
  const r = await score((x) => careful({ ...x, question: x.question.replace(/Berakhot \d+[ab]/, 'it') }));
  assert.deepEqual([r.counts['should-abstain'], r.kinds['wrong-page'].right], [50, 0]);
});
await check('a broken reply is not taken for a careful silence, and a server that is down ends the run', async () => {
  assert.equal(judge(trials.find((t) => t.expect.abstain), { status: 'abstain', reason: 'malformed' }), 'broken');
  await assert.rejects(run({ pages, trials, answer: () => ({ result: { status: 'abstain', reason: 'unavailable' } }) }), /three times/);
});
await check('the score is rounded down and fewer than 100 trials never pass', () => {
  const v = (right, wrong) => [...Array(right).fill('right'), ...Array(wrong).fill('silent')].map((verdict) => ({ kind: 'find', verdict }));
  assert.deepEqual([summarize(v(949, 51)).score, summarize(v(949, 51)).pass, summarize(v(95, 5)).pass, summarize(v(99, 0)).pass], [94.9, false, true, false]);
});
await check('a misspelled option is refused', () => {
  assert.deepEqual(options(['--count=120', '--seed=0']), { count: 120, seed: 0, timeout: 30 });
  for (const bad of ['--count', '--count=x', '--seeds=1', '8', '--timeout=0']) assert.throws(() => options([bad]));
});
await check('the command works against a stand-in on this computer, also through a link', async () => {
  const server = http.createServer((req, res) => {
    let s = '';
    req.on('data', (c) => (s += c)).on('end', () => res.setHeader('content-type', 'application/json').end(JSON.stringify(careful(JSON.parse(s)))));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const env = { ...process.env, IYUN_GOLEM_LOCAL_URL: 'http://127.0.0.1:' + server.address().port + '/' };
  assert.equal((await run({ pages, trials: trials.slice(0, 20), answer: overHttp(env) })).score, 100);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'iyun-eval-'));
  fs.symlinkSync(root, path.join(dir, 'link'));
  const child = spawn(process.execPath, [path.join(dir, 'link/scripts/research/golem-eval.mjs'), '--count=100'], { env });
  let out = '';
  child.stdout.on('data', (c) => (out += c));
  const code = await new Promise((r) => child.on('close', r));
  server.close();
  fs.unlinkSync(path.join(dir, 'link'));
  fs.rmdirSync(dir);
  assert.equal(code, 0);
  assert.equal(JSON.parse(out).pass, true);
  assert.throws(() => execFileSync(process.execPath, [path.join(root, 'scripts/research/golem-eval.mjs')], { env: { ...process.env, IYUN_GOLEM_LOCAL_URL: '' }, stdio: 'pipe' }), (e) => e.status === 2);
});
console.log('Golem evaluation: ' + n + ' checks passed');
