// asks a model on this same computer to explain exact pieces of the bundled text, and shows an answer only when every part of it quotes one of them, off unless three settings are given and never on in production
'use strict';
const http = require('node:http');
const E = require('../src/js/golem-evidence.js');

const LIMITS = Object.freeze({ question: 500, pieces: 6, pieceChars: 1500, parts: 12, partChars: 800, reply: 65536, timeout: 30000 });
const LABEL = 'Computer-generated and not reviewed. The quotations match the text, the explanation can still be wrong.';
const loopback = (h) => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(h);
const HEBREW = /[\u0590-\u05FF\uFB1D-\uFB4F]/;
const inWord = /[\p{L}\p{N}\p{M}\u05F3\u05F4"']/u;

// a name such as localhost goes through a lookup that can be pointed elsewhere, so only the two addresses are taken
function endpoint(value) {
  let u;
  try {
    u = new URL(value);
  } catch {
    return null;
  }
  if (u.protocol !== 'http:' || !['127.0.0.1', '[::1]'].includes(u.hostname) || u.username || u.password || u.search || u.hash) return null;
  return u;
}

function configured({ env = {}, publicOnly, host, peer }) {
  return (
    !publicOnly && env.NODE_ENV !== 'production' && env.IYUN_SERVE_DIST !== '1' && loopback(host) && loopback(peer) &&
    env.IYUN_GOLEM_LOCAL === '1' && /^[0-9a-f-]{36}$/.test(env.IYUN_GOLEM_LOCAL_TESTER_ID || '') && !!endpoint(env.IYUN_GOLEM_LOCAL_URL)
  );
}

// true when a slice starts and ends between words
const whole = (text, start, end) => !(inWord.test(text.charAt(start - 1)) && inWord.test(text.charAt(start))) && !(inWord.test(text.charAt(end)) && inWord.test(text.charAt(end - 1)));

// the reader sends places and never words, the words are always read here from the checked text, returns null when any place is wrong
function evidence(pages, places) {
  if (!Array.isArray(places) || !places.length || places.length > LIMITS.pieces) return null;
  const out = [];
  for (const p of places) {
    const m = /^(?:(mishnah|gemara)|(rashi|tosafot)\[(\d{1,3})\]\.(dh|text))$/.exec((p && p.field) || '');
    const d = m && pages.find((x) => x.id === p.daf);
    if (!d) return null;
    const text = m[1] ? d[m[1]] : d[m[2]] && d[m[2]][m[3]] && d[m[2]][m[3]][m[4]];
    if (typeof text !== 'string' || !Number.isInteger(p.start) || !Number.isInteger(p.end) || p.start < 0 || p.end <= p.start || p.end > text.length) return null;
    if (p.end - p.start > LIMITS.pieceChars || !whole(text, p.start, p.end) || !text.slice(p.start, p.end).trim()) return null;
    out.push({ id: 'E' + (out.length + 1), daf: p.daf, field: p.field, start: p.start, end: p.end, place: 'Berakhot ' + p.daf + ', ' + E.place(p.field), text: text.slice(p.start, p.end) });
  }
  return out;
}

// where the words stand in the text as whole words, -1 when they do not
function find(text, words) {
  for (let i = text.indexOf(words); i >= 0; i = text.indexOf(words, i + 1)) if (whole(text, i, i + words.length)) return i;
  return -1;
}

// a page, a number or a link in the explanation has to be one of the cited pages, any other digits could be a made-up place, a book named without a number is not caught
function strayPlace(text, used) {
  if (/https?:|www\./i.test(text)) return true;
  for (const m of text.matchAll(/\p{Nd}+/gu)) {
    const side = /^\s?([ab])(?![\p{L}\p{N}])/iu.exec(text.slice(m.index + m[0].length));
    if (!side || !used.some((x) => x.daf === m[0] + side[1].toLowerCase())) return true;
    // the right page of another tractate is a wrong place too
    const before = /(\p{Lu}[\p{L}'’]*),?\s*$/u.exec(text.slice(0, m.index));
    if (before && !/^(?:Bera[ck]h?o[ts]|Bera[ck]h?oth|Bra[ck]h?o[ts]|Daf|Page|Folio|In|On|At|See|From|Gemara|Mishnah|Rashi|Tosafo[ts])$/i.test(before[1])) return true;
  }
  return false;
}

const abstain = (reason) => ({ status: 'abstain', reason });

// one bad part rejects the whole answer, b/c the rest may lean on it
function check(reply, pieces) {
  if (!reply || typeof reply !== 'object' || Array.isArray(reply)) return abstain('malformed');
  if (reply.abstain === true) return abstain('model');
  if (!Array.isArray(reply.parts) || !reply.parts.length || reply.parts.length > LIMITS.parts) return abstain('malformed');
  const parts = [];
  for (const part of reply.parts) {
    const text = part && typeof part.text === 'string' ? part.text.trim() : '';
    if (!text || text.length > LIMITS.partChars || !Array.isArray(part.cites)) return abstain('malformed');
    if (!part.cites.length || part.cites.length > LIMITS.pieces) return abstain('uncited');
    const cites = [], used = [];
    for (const c of part.cites) {
      const piece = c && pieces.find((x) => x.id === c.id);
      if (!piece) return abstain('unknown-source');
      const quote = typeof c.quote === 'string' ? c.quote : '';
      const at = quote.trim() && quote === quote.trim() ? find(piece.text, quote) : -1;
      if (at < 0) return abstain('misquote');
      used.push(piece);
      cites.push({ daf: piece.daf, field: piece.field, place: piece.place, start: piece.start + at, end: piece.start + at + quote.length, quote });
    }
    // Hebrew inside the explanation has to stand in a cited piece too, so no phrase is made up
    for (const run of text.match(/[\u0590-\u05FF\uFB1D-\uFB4F"']+(?: [\u0590-\u05FF\uFB1D-\uFB4F"']+)*/g) || []) {
      const words = run.replace(/^["' ]+|["' ]+$/g, '');
      if (HEBREW.test(words) && !used.some((x) => find(x.text, words) >= 0)) return abstain('hebrew-not-in-source');
    }
    if (strayPlace(text, used)) return abstain('unknown-source');
    parts.push({ text, cites });
  }
  return { status: 'answer', label: LABEL, parts };
}

// its own agent, so a proxy set for the whole process never sees the question, and a redirect is an error like any other status
function ask(url, payload, timeout = LIMITS.timeout) {
  return new Promise((resolve) => {
    const data = Buffer.from(JSON.stringify(payload));
    const agent = new http.Agent({ keepAlive: false });
    let timer;
    const done = (v) => {
      clearTimeout(timer);
      req.destroy();
      resolve(v);
    };
    const req = http.request(url, { method: 'POST', agent, headers: { 'content-type': 'application/json', 'content-length': data.length } }, (res) => {
      if (res.statusCode !== 200) return done(null);
      const chunks = [];
      let size = 0;
      res.on('data', (c) => {
        size += c.length;
        if (size > LIMITS.reply) return done(null);
        chunks.push(c);
      });
      res.on('error', () => done(null));
      res.on('end', () => {
        try {
          done(JSON.parse(Buffer.concat(chunks).toString('utf8')));
        } catch {
          done(null);
        }
      });
    });
    req.on('error', () => done(null));
    // for the whole answer and not only for silence, a slow drip must not hold the request open
    timer = setTimeout(() => done(null), timeout);
    req.end(data);
  });
}

// inspect sees the raw reply next to the pieces, for measuring a model, the reader never gets it
async function answer({ pages, env, input, timeout, inspect }) {
  const question = typeof input.question === 'string' ? input.question.trim() : '';
  if (input.consent !== true) return { error: 'Confirm that the question may be sent to the model on this computer.' };
  if (!question || question.length > LIMITS.question) return { error: 'Enter a question of up to ' + LIMITS.question + ' characters.' };
  const pieces = evidence(pages, input.places);
  if (!pieces) return { error: 'Choose one to ' + LIMITS.pieces + ' places in the text.' };
  const reply = await ask(endpoint(env.IYUN_GOLEM_LOCAL_URL), {
    version: 1,
    question,
    evidence: pieces.map(({ id, place, text }) => ({ id, place, text })),
    rules: 'Use only the evidence. Every part cites at least one piece by id with an exact quote from it. Return {"abstain":true} when the evidence does not answer the question.',
  }, timeout);
  if (reply !== null && inspect) inspect(reply, pieces);
  return reply === null ? abstain('unavailable') : check(reply, pieces);
}

module.exports = { LABEL, LIMITS, answer, check, configured, endpoint, evidence, find, strayPlace };
