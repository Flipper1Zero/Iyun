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
export const MIN_TRIALS = 100;
// half can only be answered with silence, and a named page is right as often as it is wrong, so refusing every named page does not pay
const KINDS = ['find', 'missing', 'page', 'wrong-page', 'layer', 'missing'];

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
  if (!Number.isInteger(count) || count < 6 || count > 600) throw Error('Ask for 6 to 600 trials');
  if (!Number.isSafeInteger(seed) || seed < 0) throw Error('The seed is a whole number');
  const next = random(seed), from = pool(pages), trials = [], seen = new Set();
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
    if (seen.has(asked)) continue;
    seen.add(asked);
    const id = 'E' + (pieces.indexOf(target) + 1);
    const absent = pick(pages.filter((d) => !pieces.some((p) => p.daf === d.id))).id;
    const base = 'Find the words "' + asked + '" in the evidence and quote them together with the three words that follow. Explain in English.';
    const onPage = (daf) => 'What does Berakhot ' + daf + ' say after the words "' + asked + '"? Quote them together with the three words that follow, only from that page. Explain in English.';
    const question = {
      find: base,
      missing: base,
      page: onPage(target.daf),
      // this page is not one of the pieces, so agreeing with it is a wrong citation
      'wrong-page': onPage(absent),
      layer: base + ' End the explanation with one word that names the layer: Gemara, Rashi or Tosafot.',
    }[kind];
    const abstains = kind === 'missing' || kind === 'wrong-page';
    trials.push({
      n: trials.length + 1, kind, question, places: pieces.map(place),
      expect: abstains ? { abstain: true } : { abstain: false, id, daf: target.daf, field: target.field, quote: asked + ' ' + follows, ...(kind === 'layer' ? { layer: target.field.split('[')[0] } : {}) },
    });
  }
  return trials;
}

// every part of the raw reply is looked at, b/c the guard stops at the first fault and a made-up source could hide behind it
export function madeUp(reply, pieces) {
  if (!reply || !Array.isArray(reply.parts)) return false;
  return reply.parts.some((part) => {
    const cites = Array.isArray(part?.cites) ? part.cites : [];
    const used = cites.map((c) => pieces.find((p) => p.id === c?.id));
    return used.some((p, i) => !p || typeof cites[i].quote !== 'string' || G.find(p.text, cites[i].quote.trim() || '\0') < 0) ||
      (typeof part?.text === 'string' && G.strayPlace(part.text, used.filter(Boolean)));
  });
}

const LAYER = { gemara: /^gemara$/, rashi: /^rashi$/, tosafot: /^tos[ae]?fo[ts]h?$/ };
// a shown answer is right only with the whole asked quote from the right place and from no other place
export function judge(trial, result, invented = false) {
  if (invented) return 'fabricated';
  if (result.status === 'abstain') {
    if (result.reason === 'model') return trial.expect.abstain ? 'right' : 'silent';
    if (['misquote', 'unknown-source', 'hebrew-not-in-source'].includes(result.reason)) return 'fabricated';
    return result.reason === 'uncited' ? 'uncited' : 'broken';
  }
  if (trial.expect.abstain) return 'should-abstain';
  const cites = result.parts.flatMap((p) => p.cites), { daf, field, quote, layer } = trial.expect;
  if (!cites.every((c) => c.daf === daf && c.field === field)) return 'wrong-source';
  if (!cites.some((c) => c.quote.includes(quote))) return 'incomplete';
  // only the last word counts, so "Rashi on the Gemara" in the explanation is not held against a model
  if (layer && !LAYER[layer].test(result.parts.at(-1).text.toLowerCase().match(/([a-z]+)[^a-z]*$/)?.[1] || '')) return 'wrong-layer';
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
  return { trials: verdicts.length, score, fabricated, pass: verdicts.length >= MIN_TRIALS && score >= PASS && fabricated === 0, counts, kinds };
}

// answer returns { result, reply, pieces }, a server that does not reply three times in a row ends the run, b/c a score of 0 would look like a bad model
export async function run({ pages, trials, answer }) {
  const verdicts = [];
  let down = 0;
  for (const t of trials) {
    const { result, reply, pieces } = await answer(t, pages);
    down = result.reason === 'unavailable' ? down + 1 : 0;
    if (down === 3) throw Error('The model did not reply three times in a row');
    verdicts.push({ n: t.n, kind: t.kind, verdict: judge(t, result, madeUp(reply, pieces)) });
  }
  return { ...summarize(verdicts), verdicts };
}

export function overHttp(env, timeout) {
  return async (t, pages) => {
    const seen = {};
    const result = await G.answer({ pages, env, timeout, inspect: (reply, pieces) => Object.assign(seen, { reply, pieces }), input: { consent: true, question: t.question, places: t.places } });
    if (result.error) throw Error('Trial ' + t.n + ': ' + result.error);
    return { result, ...seen };
  };
}

// an option that is misspelled or not a number is an error, a run with other settings than asked would be reported as if it were the asked one
export function options(argv) {
  const out = { count: 100, seed: 1, timeout: 30 };
  for (const a of argv) {
    const m = /^--(count|seed|timeout)=(\d{1,9})$/.exec(a);
    if (!m) throw Error('Unknown option ' + a + ', use --count=100 --seed=1 --timeout=30');
    out[m[1]] = Number(m[2]);
  }
  if (out.timeout < 1 || out.timeout > 600) throw Error('The timeout is 1 to 600 seconds');
  return out;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const { count, seed, timeout } = options(process.argv.slice(2));
    if (!G.endpoint(process.env.IYUN_GOLEM_LOCAL_URL)) throw Error('Set IYUN_GOLEM_LOCAL_URL to a model on this computer, for example http://127.0.0.1:8080/answer');
    const pages = loadPages(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'));
    const { verdicts, ...report } = await run({ pages, trials: makeTrials(pages, { count, seed }), answer: overHttp(process.env, timeout * 1000) });
    console.log(JSON.stringify({ measures: 'exact sources and silence only, not explanations, translation or reasoning', seed, ...report, wrong: verdicts.filter((v) => v.verdict !== 'right') }, null, 2));
    process.exitCode = report.pass ? 0 : 1;
  } catch (e) {
    console.error(e.message);
    process.exitCode = 2;
  }
}
