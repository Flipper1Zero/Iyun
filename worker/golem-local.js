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

// from Bava Batra 29b on and on Pesachim 121b the page has Rashbam where Rashi stands elsewhere, and the place says so
const placeOf = (d, tractate, field) => tractate + ' ' + d.dafEn + ', ' + (d.rashiName === 'RASHBAM' ? E.place(field).replace(/^Rashi/, 'Rashbam') : E.place(field));

// the reader sends places and never words, the words are always read here from the text, returns null when any place is wrong
// pages is the list for Berakhot, or a function that gives the list of a tractate
function evidence(pages, places) {
  if (!Array.isArray(places) || !places.length || places.length > LIMITS.pieces) return null;
  const out = [];
  for (const p of places) {
    const m = /^(?:(mishnah|gemara)|(rashi|tosafot)\[(\d{1,3})\]\.(dh|text))$/.exec((p && p.field) || '');
    const tractate = p && p.tractate === undefined ? 'Berakhot' : p && p.tractate;
    if (!m || typeof tractate !== 'string' || !Object.hasOwn(TRACTATES, tractate)) return null;
    const list = typeof pages === 'function' ? pages(tractate) : tractate === 'Berakhot' ? pages : null;
    const d = list && list.find((x) => x.dafEn === p.daf);
    if (!d) return null;
    const text = m[1] ? d[m[1]] : d[m[2]] && d[m[2]][m[3]] && d[m[2]][m[3]][m[4]];
    if (typeof text !== 'string' || !Number.isInteger(p.start) || !Number.isInteger(p.end) || p.start < 0 || p.end <= p.start || p.end > text.length) return null;
    if (p.end - p.start > LIMITS.pieceChars || !whole(text, p.start, p.end) || !text.slice(p.start, p.end).trim()) return null;
    out.push({ id: 'E' + (out.length + 1), tractate, daf: p.daf, field: p.field, start: p.start, end: p.end, rashbam: d.rashiName === 'RASHBAM', place: placeOf(d, tractate, p.field), text: text.slice(p.start, p.end) });
  }
  return out;
}

// where the words stand in the text as whole words, -1 when they do not
function find(text, words) {
  for (let i = text.indexOf(words); i >= 0; i = text.indexOf(words, i + 1)) if (whole(text, i, i + words.length)) return i;
  return -1;
}

// how each tractate is written in English, the title is the one the library uses
const TRACTATES = Object.freeze({
  Berakhot: "b(?:e|['’])?ra(?:ch|kh)[ou][ts]h?",
  Shabbat: "shabb?(?:at|os|as|ath|es|is|us)",
  Eruvin: "ei?ru[vb]in",
  Pesachim: "(?:pesa(?:ch|h|kh)im|psachim)",
  Yoma: "yoma",
  Sukkah: "su[ck]{1,2}ah?",
  Beitzah: "bei?t?[sz]{1,2}ah?",
  "Rosh Hashanah": "rosh ha-?shan+ah?",
  Taanit: "ta['’]?ani[ts]h?",
  Megillah: "megill?ah?",
  "Moed Katan": "mo['’]?ed kat+[ao]n",
  Chagigah: "(?:ch|h)agigah?",
  Yevamot: "yeva?mo[ts]h?",
  Ketubot: "[ck]e(?:t|s)[uh]*[vb]o[ts]h?",
  Nedarim: "nedarim",
  Nazir: "nazir",
  Sotah: "sotah?",
  Gittin: "git+in",
  Kiddushin: "[kq]id+ushin",
  "Bava Kamma": "ba[vb]a kam+a",
  "Bava Metzia": "ba[vb]a m(?:e|')?(?:tz|z|ts)iah?",
  "Bava Batra": "ba[vb]a ba[ts]ra",
  Sanhedrin: "sanhedrin",
  Makkot: "mak+o[ts]h?",
  Shevuot: "shevu['’]?o[ts]h?",
  "Avodah Zarah": "avodah? zarah?",
  Horayot: "horayo[ts]h?",
  Zevachim: "zeva(?:ch|h|kh)im",
  Menachot: "mena(?:ch|h|kh)o[ts]h?",
  Chullin: "(?:ch|h)ul+in",
  Bekhorot: "be(?:ch|kh)oro[ts]h?",
  Arakhin: "(?:ara|er)(?:ch|kh)in",
  Temurah: "temurah?",
  Keritot: "ke?r(?:ei|i)[ts][ou][ts]h?",
  Meilah: "me['’]?ilah?",
  Tamid: "tamid",
  Niddah: "nid+ah?",
});
// other works a page or a chapter could be named from
const WORKS = "shekalim|yerushalmi|tosefta|zohar|rambam|ramban|rif|rosh|rashba|ritva|tur|sh?ul(?:ch|h)an aru(?:ch|kh)|mishnah? b(?:e|')?rurah?|orach chaim|midrash|genesis|exodus|leviticus|numbers|deuteronomy|bereishi[ts]|shemo[ts]|vayikra|bamidbar|devarim";
const NAMED = '(' + Object.values(TRACTATES).join('|') + '|' + WORKS + ')';
const IS = Object.fromEntries(Object.entries(TRACTATES).map(([title, spelled]) => [title, new RegExp('^(?:' + spelled + ')$', 'iu')]));
const JOIN = "[\\s,(]*(?:(?:tractate|masekhet|maseches|daf|page|folio|amud|on|at)[\\s,(]+)*";
const MASECHET = '(?:(?:tractate|masekhet|masechet|maseches)\\s+)?';
const BEFORE = new RegExp('(?<!\\p{L})' + NAMED + JOIN + '$', 'iu');
// "3a of Yoma" and "3a, Yoma." but not the next place in "3a, Yoma 4b"
const AFTER = new RegExp('^\\)?(?:,?\\s*(?:of|in)\\s+' + MASECHET + NAMED + '(?!\\p{L})|,\\s*' + MASECHET + NAMED + '(?=\\s*(?:[.;:)]|$)))', 'iu');
// "Yerushalmi Shabbat 3a" and "Rif on Shabbat 3a" are pages of another work
const WORK = new RegExp('(?<!\\p{L})(?:' + WORKS + ')' + JOIN + '$', 'iu');
// "a sukkah on 2a" is a word and not the tractate
const ARTICLE = /(?<!\p{L})an?\s+$/iu;
const ONLY_WORK = new RegExp('^(?:' + WORKS + ')$', 'iu');
const LIST = /^\s*(?:[,;&–-]|and|or|to|through)+\s*(?:(?:and|or|on)\s+)?$/iu;
const SPELLED = /(?<!\p{L})(?:daf|page|folio|chapter|siman|perek)\s+(?:number\s+)?(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\p{L}+teen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?!\p{L})/iu;
// a small count of something in the text is not a place
const COUNTED = /^\s(?:more\s+|different\s+|other\s+)?(?:words?|opinions?|views?|reasons?|answers?|questions?|times?|things?|cases?|hours?|watches|days?|nights?|people|parts?|steps?|blessings?)(?!\p{L})/iu;

// a page, a number or a link in the explanation has to be one of the cited pages, other digits could be a made-up place, a book named without a page is not caught
function strayPlace(text, used) {
  if (/https?:|www\./i.test(text) || SPELLED.test(text)) return true;
  // the name of a cited piece is repeated by honest models, the "comment 21" in it is right
  for (const x of used) if (x.place) text = text.split(x.place).join(' ');
  // true when a work is named and no cited piece of this page is from it
  const elsewhere = (name, daf) => !!name && !used.some((x) => (!daf || x.daf === daf) && IS[x.tractate || 'Berakhot'].test(name));
  let last = null;
  // the name a number stands under, "Yoma 2a and 3a" is Yoma twice
  const nameOf = (before) => {
    const m = BEFORE.exec(before);
    if (!m) return last && LIST.test(before.slice(last.end)) ? last.name : '';
    const head = before.slice(0, m.index);
    if (WORK.test(head)) return 'another work';
    return ARTICLE.test(head) && !ONLY_WORK.test(m[1]) ? '' : m[1];
  };
  for (const m of text.matchAll(/\p{Nd}+/gu)) {
    const before = text.slice(0, m.index), after = text.slice(m.index + m[0].length);
    if (/^\d$/.test(m[0]) && (/(?:^|[\n.:;]\s*|\s)\(?$/.test(before) && /^\)\s/.test(after) || /(?:^|\n)\s*$/.test(before) && /^\.\s/.test(after))) continue;
    if (/^\d{1,2}$/.test(m[0]) && COUNTED.test(after) && !elsewhere(nameOf(before))) continue;
    const side = /^\s?([ab])(?![\p{L}\p{N}])/iu.exec(after);
    const daf = side && m[0] + side[1].toLowerCase();
    if (!side || !used.some((x) => x.daf === daf)) return true;
    // the right page of another work is a wrong place too
    const name = nameOf(before), next = AFTER.exec(after.slice(side[0].length));
    if (elsewhere(name, daf) || elsewhere(next && (next[1] || next[2]), daf)) return true;
    last = { name, end: m.index + m[0].length + side[0].length };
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
      cites.push({ tractate: piece.tractate, daf: piece.daf, field: piece.field, place: piece.place, start: piece.start + at, end: piece.start + at + quote.length, quote });
    }
    // Hebrew inside the explanation has to stand in a cited piece too, so no phrase is made up
    for (const run of text.match(/[\u0590-\u05FF\uFB1D-\uFB4F"']+(?: [\u0590-\u05FF\uFB1D-\uFB4F"']+)*/g) || []) {
      const words = run.replace(/^["' ]+|["' ]+$/g, '');
      if (HEBREW.test(words) && !used.some((x) => find(x.text, words) >= 0)) return abstain('hebrew-not-in-source');
    }
    if (strayPlace(text, used)) return abstain('unknown-source');
    // Rashbam's words are easily given to Rashi, whose column they are in, a true mention of Rashi beside them is refused too
    if (/(?<!\p{L})rashi(?!\p{L})/iu.test(text) && used.some((x) => x.rashbam) && !used.some((x) => / Rashi,/.test(x.place))) return abstain('wrong-author');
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
