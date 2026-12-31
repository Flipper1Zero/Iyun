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

// works a page or a chapter could be named from, Berakhot is left out b/c it is the only one the pieces come from
const OTHER = "(?:shabb?(?:at|os|as|ath)|ei?ru[vb]in|pesa(?:ch|h|kh)im|psachim|shekalim|yoma|su[ck]{1,2}ah?|bei?t?zah?|rosh ha-?shan+ah?|ta['’]?ani[ts]h?|megill?ah?|mo['’]?ed kat+[ao]n|(?:ch|h)agigah?|yeva?mo[ts]h?|[ck]e(?:t|s)[uh]*[vb]o[ts]h?|nedarim|nazir|sotah?|git+in|kid+ushin|ba[vb]a (?:kam+a|me(?:tz|z)iah?|ba[ts]ra)|sanhedrin|mak+o[ts]h?|shevu['’]?o[ts]h?|avodah? zarah?|horayo[ts]h?|zeva(?:ch|h|kh)im|mena(?:ch|h|kh)o[ts]h?|(?:ch|h)ul+in|be(?:ch|kh)oro[ts]h?|ara(?:ch|kh)in|temurah?|kerito[ts]h?|kerisos|me['’]?ilah?|tamid|nid+ah?|yerushalmi|tosefta|zohar|rambam|ramban|rif|rosh|rashba|ritva|tur|sh?ul(?:ch|h)an aru(?:ch|kh)|mishnah? b(?:e|')?rurah?|orach chaim|midrash|genesis|exodus|leviticus|numbers|deuteronomy|bereishi[ts]|shemo[ts]|vayikra|bamidbar|devarim)";
const JOIN = "[\\s,(]*(?:(?:tractate|masekhet|maseches|daf|page|folio|amud|on|at)[\\s,(]+)*";
const BEFORE = new RegExp('(?<!\\p{L})' + OTHER + JOIN + '$', 'iu'), AFTER = new RegExp('^\\)?,?\\s*(?:of|in)\\s+(?:tractate\\s+)?' + OTHER + '(?!\\p{L})', 'iu');
const SPELLED = /(?<!\p{L})(?:daf|page|folio|chapter|siman|perek)\s+(?:number\s+)?(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\p{L}+teen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?!\p{L})/iu;
// a small count of something in the text is not a place
const COUNTED = /^\s(?:more\s+|different\s+|other\s+)?(?:words?|opinions?|views?|reasons?|answers?|questions?|times?|things?|cases?|hours?|watches|days?|nights?|people|parts?|steps?|blessings?)(?!\p{L})/iu;

// a page, a number or a link in the explanation has to be one of the cited pages, other digits could be a made-up place, a book named without a page is not caught
function strayPlace(text, used) {
  if (/https?:|www\./i.test(text) || SPELLED.test(text)) return true;
  // the name of a cited piece is repeated by honest models, the "comment 21" in it is right
  for (const x of used) if (x.place) text = text.split(x.place).join(' ');
  for (const m of text.matchAll(/\p{Nd}+/gu)) {
    const before = text.slice(0, m.index), after = text.slice(m.index + m[0].length);
    if (/^\d$/.test(m[0]) && (/(?:^|[\n.:;]\s*|\s)\(?$/.test(before) && /^\)\s/.test(after) || /(?:^|\n)\s*$/.test(before) && /^\.\s/.test(after))) continue;
    if (/^\d{1,2}$/.test(m[0]) && COUNTED.test(after) && !BEFORE.test(before)) continue;
    const side = /^\s?([ab])(?![\p{L}\p{N}])/iu.exec(after);
    if (!side || !used.some((x) => x.daf === m[0] + side[1].toLowerCase())) return true;
    // the right page of another work is a wrong place too
    if (BEFORE.test(before) || AFTER.test(after.slice(side[0].length))) return true;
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
