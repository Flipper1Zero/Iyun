// the shiur matcher on made-up shiurim: the words of a real daf spelled the way a recogniser spells them, with English explanation between the lines; no recording and nobody's shiur is in here
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(import.meta.url);
const M = require(path.join(root, 'src/js/shiur-match.js'));
globalThis.window = {};
require(path.join(root, 'src/js/daf-data.js'));
const DAFS = globalThis.window.IYUN_DAFS;
let failed = 0, total = 0;
const ok = (n, c, d = '') => { total++; if (!c) failed++; console.log((c ? '  ✓ ' : '  ✗ ') + n + (!c && d ? ' → ' + d : '')); };
const text = (...list) => list.flatMap((d) => { const x = DAFS.find((y) => y.dafEn === d); return (x.mishnah + ' ' + x.gemara).trim().split(/\s+/); });
const SOUND = { א: 'a', ב: 'v', ג: 'g', ד: 'd', ה: 'h', ו: 'u', ז: 'z', ח: 'ch', ט: 't', י: 'i', כ: 'k', ך: 'ch', ל: 'l', מ: 'm', ם: 'm', נ: 'n', ן: 'n', ס: 's', ע: 'a', פ: 'p', ף: 'f', צ: 'tz', ץ: 'tz', ק: 'k', ר: 'r', ש: 'sh', ת: 's' };
const spell = (w) => [...w.replace(/[^\u05D0-\u05EA]/g, '')].map((c) => SOUND[c]).join('') || 'a';
const TALK = 'so what is he saying here he is telling you that this is the reason because somebody could have thought otherwise right and now we go back inside'.split(' ');
export function shiur(words, lines) {
  const heard = [], truth = [];
  let t = 1;
  const say = (w, d) => { heard.push({ word: w, start: t, end: t + d * 0.9 }); t += d; };
  for (const [a, b] of lines) {
    for (let i = a; i < b; i++) { truth.push([t, i]); say(spell(words[i]), 0.5); }
    TALK.forEach((w) => say(w, 0.3));
  }
  return { heard, truth, end: t };
}

const W = text('15a', '15b');
const plan = [[260, 272], [276, 290], [306, 318], [462, 478], [560, 575], [600, 614]];
const s = shiur(W, plan);
const r = M.align(s.heard, W);
const line = M.timeline(r, s.heard, null);
const at = (t, l = line) => l.filter((x) => x.t <= t + 0.05).pop();
const right = s.truth.filter(([t, i]) => { const x = at(t); return x && Math.abs(x.w - i) <= 1; }).length;
ok('words are placed where they were read', right / s.truth.length > 0.9, right + ' of ' + s.truth.length);
ok('talk between the lines is not matched to the text', r.words.every((x) => plan.some(([a, b]) => x.w >= a - 2 && x.w <= b + 2)));
ok('the line order follows the shiur over two amudim', r.runs.every((x, i) => !i || x.from >= r.runs[i - 1].from));

const wide = text('12a', '12b', '13a', '13b', '14a', '14b', '15a', '15b', '16a', '16b'), before = text('12a', '12b', '13a', '13b', '14a', '14b').length;
const w = M.align(s.heard, wide);
ok('the place is found inside a wide range', w.words.length > 40 && w.words.every((x) => x.w >= before && x.w < before + W.length), w.words.length + ' words');
const decoy = M.align(s.heard, text('30a', '30b', '31a'));
ok('a shiur on another daf matches nothing', decoy.words.length === 0, decoy.words.length + ' words');
ok('English talk alone matches nothing', M.align(Array.from({ length: 900 }, (_, i) => ({ word: TALK[i % TALK.length], start: i * 0.3, end: i * 0.3 + 0.25 })), W).words.length === 0);
ok('nothing heard gives an empty answer', M.align([], W).runs.length === 0 && M.align(s.heard, []).runs.length === 0);

const h = [];
let t0 = 0;
for (let i = 276; i < 300; i++) h.push({ word: W[i], start: (t0 += 0.5), end: t0 + 0.4 });
ok('a recogniser that writes Hebrew letters works too', M.align(h, W).words.length > 12);
ok('abbreviations are matched as they are said', M.phones('ק"ש') === M.phones('קריאת') + M.phones('שמע') && M.phones("ר'") === M.phones('רבי') && M.phones('דא"ר') === M.phones('דאמר') + M.phones('רבי'));
ok('vowel points and maqaf marks do not change a word', M.phones('שְׁמַע') === M.phones('שמע'));

// long recordings: the same shiur ten times over with hours between must stay in memory and still be found
const long = [];
for (let k = 0; k < 10; k++) s.heard.forEach((x) => long.push({ word: x.word, start: x.start + k * 900, end: x.end + k * 900 }));
const began = Date.now(), L = M.align(long, W);
ok('a recording of many stretches is matched to its end', L.runs.length > 30 && L.runs[L.runs.length - 1].start > 8100, L.runs.length + ' runs');
ok('and does not take long', Date.now() - began < 20000, Date.now() - began + 'ms');

// corrections
const some = s.truth[20];
ok('a correction moves the place', at(some[0], M.timeline(r, s.heard, { fixes: [{ t: some[0], w: 400 }] })).w === 400);
const early = M.timeline(r, s.heard, { fixes: [{ t: some[0] + 2, w: some[1] }] });
ok('a small correction shifts the rest of the line with it', Math.abs(at(some[0] + 3, early).w - (some[1] + 2)) <= 1, String(at(some[0] + 3, early).w));
ok('a correction leaves other lines alone', JSON.stringify(early.filter((x) => x.t > 60)) === JSON.stringify(line.filter((x) => x.t > 60)));

// pauses
const quiet = [{ word: 'a', start: 5, end: 6 }, { word: 'b', start: 6.5, end: 7 }, { word: 'c', start: 20, end: 21 }];
const p = M.pauses(quiet, 40, null);
ok('empty stretches are skipped, at the start, middle and end', p.length === 3 && p[0].from === 0 && p[1].from > 7 && p[1].to < 20 && p[2].to === 40, JSON.stringify(p));
ok('speech is never inside a skipped stretch', p.every((x) => quiet.every((q) => q.end <= x.from || q.start >= x.to)));
ok('a stretch the learner wants back is kept', M.pauses(quiet, 40, { keeps: [{ from: 8, to: 9 }] }).length === 2);
ok('a stretch the learner cut is skipped', M.pauses(quiet, 40, { skips: [{ from: 5, to: 6 }] }).some((x) => x.kind === 'own' && x.from === 5));

// transcripts
const srt = M.readTranscript('1\r\n00:01:02,500 --> 00:01:04,500\r\nTanu Rabanan\r\n\r\n2\r\n00:01:05,000 --> 00:01:06,000\r\nאמר רבי\r\n');
ok('SRT is read', srt.length === 4 && srt[0].start === 62.5 && srt[3].word === 'רבי' && srt[3].end <= 66.01, JSON.stringify(srt));
ok('WebVTT is read', M.readTranscript('WEBVTT\n\n00:02.000 --> 00:03.000\nhello there').length === 2);
ok('Whisper JSON is read', M.readTranscript('{"segments":[{"start":1,"end":2,"text":"x y","words":[{"word":" x","start":1,"end":1.4},{"word":"y","start":1.5,"end":2}]}]}')[1].start === 1.5);
ok('anything else gives no words', M.readTranscript('just notes').length === 0 && M.readTranscript('{"a":1}').length === 0 && M.readTranscript('null').length === 0);

// the server side, with a stand-in for the speech service and the counters
const { listen, listenStatus, wordsOf } = await import(path.join(root, 'worker/listen.js'));
const rows = [];
const DB = { prepare: (sql) => ({ bind: (...a) => ({ run: async () => {
  if (/^INSERT/.test(sql)) { const n = rows.filter((x) => x === a[0]).length; if (n >= a[3]) return { meta: { changes: 0 } }; rows.push(a[0]); return { meta: { changes: 1, last_row_id: rows.length } }; }
  return { meta: { changes: 0 } };
} }) }) };
let asked = [];
const AI = { run: async (model, input) => { asked.push(input); return { segments: [{ start: 0, end: 2, text: 'ab cdef', words: [{ word: ' ab', start: 0.1, end: 0.5 }, { word: ' cdef', start: 0.6, end: 1 }] }] }; } };
const sound = new Uint8Array(40001); sound.set([...'RIFF'].map((c) => c.charCodeAt(0))); sound.set([...'WAVE'].map((c) => c.charCodeAt(0)), 8); sound[40000] = 7;
const req = (body = sound, q = 'language=en') => new Request('https://x.test/api/listen?' + q, { method: 'POST', body });
const on = { LISTEN_ENABLED: '1', AI, DB };
ok('listening is off by default, and off without the service', !listenStatus({}) && !listenStatus({ LISTEN_ENABLED: '1' }) && !listenStatus({ AI }) && listenStatus(on));
ok('while off nothing is sent', (await listen({ AI, DB }, req(), 'u')).status === 503 && !asked.length);
ok('the words come back with their times', JSON.stringify((await listen(on, req(), 'u')).words) === '[["ab",0.1,0.5],["cdef",0.6,1]]');
ok('the sound arrives whole', Buffer.from(asked[0].audio, 'base64').equals(Buffer.from(sound)));
ok('sentence times are shared among the words', JSON.stringify(wordsOf({ segments: [{ start: 0, end: 3, text: 'a bb' }] })) === '[["a",0,1],["bb",1,3]]');
// the shape the real service answered with on 2026-12-22
ok('a word that comes in parts is put back together', JSON.stringify(wordsOf({ segments: [{ words: [{ word: ' ab', start: 0, end: 1 }, { word: ' c', start: 1, end: 1.2 }, { word: "'de", start: 1.2, end: 1.4 }, { word: "'fg,", start: 1.4, end: 1.8 }, { word: ' h', start: 2, end: 2.5 }] }, { words: [{ word: ' ij', start: 3, end: 4 }] }] })) === `[["ab",0,1],["c'de'fg,",1,1.8],["h",2,2.5],["ij",3,4]]`);
asked = [];
ok('a file that is not our sound is refused', (await listen(on, req(new Uint8Array(5000)), 'u')).status === 400);
ok('an unknown language is refused', (await listen(on, req(sound, 'language=xx'), 'u')).status === 400);
ok('a piece that is too long is refused', (await listen(on, req(new Uint8Array(2300000)), 'u')).status === 413);
ok('refused pieces cost nothing', asked.length === 0);
const cap = { ...on, LISTEN_PER_USER_DAY: '2' };
await listen(cap, req(), 'v'); await listen(cap, req(), 'v');
ok('each person has a daily limit', (await listen(cap, req(), 'v')).status === 429 && (await listen(cap, req(), 'w')).words.length === 2);
ok('the whole site has a daily limit', (await listen({ ...on, LISTEN_PER_DAY: '1' }, req(), 'z')).status === 503);
ok('when the counters cannot be read no call is made', await (async () => { asked = []; const x = await listen({ ...on, DB: { prepare() { throw Error('down'); } } }, req(), 'u'); return x.status === 503 && !asked.length; })());
ok('a failed service is reported', (await listen({ ...on, AI: { run: async () => { throw Error('x'); } } }, req(), 'u')).status === 502);

console.log(failed ? `\n${failed} of ${total} checks failed` : `\nAll ${total} checks passed`);
process.exit(failed ? 1 : 0);
