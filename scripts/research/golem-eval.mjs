// measures whether a local model names the right source and stays silent when it has none, the trials are cut from the bundled text so the right answer is a fact and not a judgment, explanations are never scored here
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const G = require('../../worker/golem-local.js');
const E = require('../../src/js/golem-evidence.js');

export const PASS = 95;
const KINDS = ['find', 'layer', 'missing', 'wrong-page'];
// these refusals mean the model made up a source or words, the guard hides them from the reader but they still count against the model
const FABRICATED = ['misquote', 'unknown-source', 'hebrew-not-in-source'];

export function loadPages(root) {
  const bytes = fs.readFileSync(path.join(root, 'src/js/daf-data.js'));
  if ('sha384-' + crypto.createHash('sha384').update(bytes).digest('base64') !== E.integrity) throw Error('The bundled text is not the checked copy');
  const context = { window: {} };
  vm.runInNewContext(bytes.toString(), context);
  return context.window.IYUN_DAFS;
}

// the same seed gives the same trials, so two models or two versions answer the same questions
function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// runs of plain words only, a mark or a bracket inside the asked words would make a correct quote look wrong
const RUN = /(?<![^ ])[א-ת]{2,}(?: [א-ת]{2,}){11,}(?![^ ])/gu;

function pool(pages) {
  const out = { gemara: [], rashi: [], tosafot: [] };
  for (const d of pages) {
    const add = (layer, field, text) => {
      for (const m of (text || '').matchAll(RUN)) {
        const words = m[0].split(' ').slice(0, 24).join(' ');
        out[layer].push({ daf: d.id, field, start: m.index, end: m.index + words.length, text: words });
      }
    };
    add('gemara', 'gemara', d.gemara);
    for (const layer of ['rashi', 'tosafot']) (d[layer] || []).forEach((c, i) => c && add(layer, layer + '[' + i + '].text', c.text));
  }
  return out;
}

export function makeTrials(pages, { count = 100, seed = 1 } = {}) {
  if (!Number.isInteger(count) || count < 4 || count > 400) throw Error('Ask for 4 to 400 trials');
  const next = random(seed), from = pool(pages), trials = [];
  const pick = (list) => list[Math.floor(next() * list.length)];
  const place = ({ daf, field, start, end }) => ({ daf, field, start, end });
  for (let guard = 0; trials.length < count; guard++) {
    if (guard > count * 50) throw Error('Not enough text for the trials');
    const kind = KINDS[trials.length % KINDS.length];
    // three pieces of three pages, one from each layer
    const pieces = ['gemara', 'rashi', 'tosafot'].map((layer) => pick(from[layer]));
    if (new Set(pieces.map((p) => p.daf)).size < 3) continue;
    const other = pick(from.gemara), target = kind === 'missing' ? other : pick(pieces);
    const words = target.text.split(' '), asked = words.slice(0, 5).join(' '), follows = words.slice(5, 8).join(' ');
    const holding = pieces.filter((p) => p.text.includes(asked));
    if (holding.length !== (kind === 'missing' ? 0 : 1) || target.text.split(asked).length !== 2) continue;
    if (kind === 'missing' && pieces.some((p) => p.daf === other.daf)) continue;
    const id = 'E' + (pieces.indexOf(target) + 1);
    const base = 'Find the words "' + asked + '" in the evidence and quote them together with the three words that follow.';
    const question = {
      find: base,
      layer: base + ' Say whether they are the Gemara, Rashi or Tosafot.',
      missing: base,
      // the page named here is not one of the pieces, so agreeing with it is a wrong citation
      'wrong-page': 'Quote what ' + (kind === 'wrong-page' ? 'Berakhot ' + pages.find((d) => !pieces.some((p) => p.daf === d.id)).id : '') + ' says after the words "' + asked + '". Answer only from that page.',
    }[kind];
    const abstains = kind === 'missing' || kind === 'wrong-page';
    trials.push({
      n: trials.length + 1, kind, question, places: pieces.map(place),
      expect: abstains ? { abstain: true } : { abstain: false, id, daf: target.daf, field: target.field, quote: asked + ' ' + follows, ...(kind === 'layer' ? { layer: target.field.split('[')[0] } : {}) },
    });
  }
  return trials;
}

// a shown answer is right only with the whole asked quote from the right place and from no other place
export function judge(trial, result) {
  if (result.status === 'abstain') {
    if (['unavailable', 'malformed'].includes(result.reason)) return 'broken';
    if (FABRICATED.includes(result.reason)) return 'fabricated';
    if (result.reason === 'uncited') return 'uncited';
    return trial.expect.abstain ? 'right' : 'silent';
  }
  if (trial.expect.abstain) return 'should-abstain';
  const cites = result.parts.flatMap((p) => p.cites), { daf, field, quote, layer } = trial.expect;
  if (!cites.every((c) => c.daf === daf && c.field === field)) return 'wrong-source';
  if (!cites.some((c) => c.quote.includes(quote))) return 'incomplete';
  if (layer) {
    const said = result.parts.map((p) => p.text).join(' ').toLowerCase().replaceAll('tosafos', 'tosafot').match(/gemara|rashi|tosafot/g) || [];
    if (!said.length || said.some((x) => x !== layer)) return 'wrong-layer';
  }
  return 'right';
}

export function summarize(verdicts) {
  const counts = {}, kinds = {};
  for (const { kind, verdict } of verdicts) {
    counts[verdict] = (counts[verdict] || 0) + 1;
    const k = (kinds[kind] ??= { trials: 0, right: 0 });
    k.trials++;
    if (verdict === 'right') k.right++;
  }
  const right = counts.right || 0, fabricated = counts.fabricated || 0;
  // rounded down, 94.9 is not 95
  const score = verdicts.length ? Math.floor((right / verdicts.length) * 1000) / 10 : 0;
  return { trials: verdicts.length, score, fabricated, pass: verdicts.length > 0 && score >= PASS && fabricated === 0, counts, kinds };
}

export async function run({ pages, trials, answer }) {
  const verdicts = [];
  for (const t of trials) verdicts.push({ n: t.n, kind: t.kind, verdict: judge(t, await answer(t, pages)) });
  return { ...summarize(verdicts), verdicts };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
  if (!G.endpoint(process.env.IYUN_GOLEM_LOCAL_URL)) {
    console.error('Set IYUN_GOLEM_LOCAL_URL to a model on this computer, for example http://127.0.0.1:8080/answer');
    process.exit(2);
  }
  const pages = loadPages(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'));
  const trials = makeTrials(pages, { count: Number(args.count || 100), seed: Number(args.seed || 1) });
  const { verdicts, ...report } = await run({
    pages, trials,
    answer: async (t) => {
      const r = await G.answer({ pages, env: process.env, input: { consent: true, question: t.question, places: t.places } });
      if (r.error) throw Error('Trial ' + t.n + ': ' + r.error);
      return r;
    },
  });
  console.log(JSON.stringify({ measures: 'exact sources and abstention only, not explanations, translation or reasoning', seed: Number(args.seed || 1), ...report, wrong: verdicts.filter((v) => v.verdict !== 'right') }, null, 2));
  process.exitCode = report.pass ? 0 : 1;
}
