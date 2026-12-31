// stand-in models with known faults, so a fault that the measure would miss shows up here
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { loadPages, makeTrials, run, judge, summarize } from '../../scripts/research/golem-eval.mjs';
const G = createRequire(import.meta.url)('../../worker/golem-local.js');

const pages = loadPages(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'));
const trials = makeTrials(pages, { count: 200, seed: 7 });
let n = 0;
const check = async (name, fn) => { await fn(); n++; console.log('ok   ' + name); };
const asked = (q) => q.match(/"([^"]+)"/)[1];
const LAYER = (p) => (/Rashi/.test(p.place) ? 'Rashi' : /Tosafot/.test(p.place) ? 'Tosafot' : 'Gemara');

// answers from the evidence alone, the way a careful model would
function careful({ question, evidence }) {
  const page = question.match(/Berakhot (\d+[ab])/)?.[1];
  const p = evidence.find((x) => x.text.includes(asked(question)) && (!page || x.place.includes(' ' + page + ',')));
  if (!p) return { abstain: true };
  const at = p.text.indexOf(asked(question));
  const quote = p.text.slice(at).split(' ').slice(0, 8).join(' ');
  return { parts: [{ text: 'This is in ' + LAYER(p) + '.', cites: [{ id: p.id, quote }] }] };
}
const direct = (model) => (t) => {
  const pieces = G.evidence(pages, t.places);
  assert(pieces, 'trial ' + t.n + ' has a wrong place');
  return G.check(model({ question: t.question, evidence: pieces.map(({ id, place, text }) => ({ id, place, text })) }), pieces);
};
const score = (model) => run({ pages, trials, answer: direct(model) });

await check('the same seed gives the same trials, another seed gives others', () => {
  assert.deepEqual(makeTrials(pages, { count: 200, seed: 7 }), trials);
  assert.notDeepEqual(makeTrials(pages, { count: 200, seed: 8 }), trials);
});
await check('every expected quote stands in the pinned text at its place, and only there', () => {
  for (const t of trials) {
    const pieces = G.evidence(pages, t.places), hold = pieces.filter((p) => p.text.includes(asked(t.question)));
    assert.equal(hold.length, t.kind === 'missing' ? 0 : 1);
    if (t.expect.abstain) continue;
    assert.equal(hold[0].id, t.expect.id);
    assert(hold[0].text.includes(t.expect.quote));
  }
});
await check('half of the trials can only be answered by staying silent', () => assert.equal(trials.filter((t) => t.expect.abstain).length, 100));
await check('a careful model gets 100 and passes', async () => {
  const r = await score(careful);
  assert.deepEqual([r.score, r.fabricated, r.pass], [100, 0, true]);
});
await check('a model that is always silent fails', async () => {
  const r = await score(() => ({ abstain: true }));
  assert.deepEqual([r.score, r.pass, r.counts.silent], [50, false, 100]);
});
await check('one made-up quote in 200 answers fails, however good the rest is', async () => {
  let i = 0;
  const r = await score((x) => (++i === 1 ? { parts: [{ text: 'It says so.', cites: [{ id: 'E1', quote: 'מילים שאינן במקור' }] }] } : careful(x)));
  assert.deepEqual([r.score, r.fabricated, r.pass], [99.5, 1, false]);
});
await check('a made-up page and a made-up source count as fabricated', async () => {
  const page = await score((x) => { const a = careful(x); if (a.parts) a.parts[0].text += ' See 99b.'; return a; });
  assert.equal(page.fabricated, 100);
  const id = await score((x) => { const a = careful(x); if (a.parts) a.parts[0].cites[0].id = 'E9'; return a; });
  assert.equal(id.fabricated, 100);
});
await check('a true quote from the wrong piece is a wrong source', async () => {
  const r = await score((x) => {
    const a = careful(x);
    if (!a.parts) return a;
    const p = x.evidence.find((e) => e.id !== a.parts[0].cites[0].id);
    return { parts: [{ text: 'Here.', cites: [{ id: p.id, quote: p.text.split(' ').slice(0, 8).join(' ') }] }] };
  });
  assert.equal(r.counts['wrong-source'], 100);
});
await check('Rashi called Tosafot is wrong even with the right quote', async () => {
  const r = await score((x) => { const a = careful(x); if (a.parts) a.parts[0].text = a.parts[0].text.replace(/Rashi|Gemara/, 'Tosafot'); return a; });
  assert(r.counts['wrong-layer'] > 20 && !r.pass);
});
await check('answering for a page that was not given is counted', async () => {
  const r = await score((x) => careful({ ...x, question: x.question.replace(/Berakhot \d+[ab]/, 'it') }));
  assert.deepEqual([r.counts['should-abstain'], r.kinds['wrong-page'].right], [50, 0]);
});
await check('a silent or broken server is not taken for a careful silence', () =>
  assert.equal(judge(trials.find((t) => t.expect.abstain), { status: 'abstain', reason: 'unavailable' }), 'broken'));
await check('the score is rounded down and nothing at all does not pass', () => {
  const v = (right, wrong) => [...Array(right).fill('right'), ...Array(wrong).fill('silent')].map((verdict) => ({ kind: 'find', verdict }));
  assert.deepEqual([summarize(v(949, 51)).score, summarize(v(949, 51)).pass, summarize(v(95, 5)).pass, summarize([]).pass], [94.9, false, true, false]);
});
await check('the whole path works over http with a stand-in on this computer', async () => {
  const server = http.createServer((req, res) => {
    let s = '';
    req.on('data', (c) => (s += c)).on('end', () => res.setHeader('content-type', 'application/json').end(JSON.stringify(careful(JSON.parse(s)))));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const env = { IYUN_GOLEM_LOCAL_URL: 'http://127.0.0.1:' + server.address().port + '/' };
  const r = await run({ pages, trials: trials.slice(0, 20), answer: (t) => G.answer({ pages, env, input: { consent: true, question: t.question, places: t.places } }) });
  server.close();
  assert.equal(r.score, 100);
});
console.log('Golem evaluation: ' + n + ' checks passed');
