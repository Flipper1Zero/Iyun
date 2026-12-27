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

// tangents: planted between the lines of the made-up shiur
const EN = ['Whoever says his prayer must hear with his ears the words he speaks', 'If the deaf person reads the Megillah it is invalid', 'he has fulfilled his obligation'];
const LIFE = 'so on the way here i was stuck on the highway for forty minutes a truck flipped over by the bridge and the police closed two lanes my wife calls and says you left the lights on in the garage again i told her there are four hundred cars behind me and the guy next to me starts selling coffee for five dollars a cup so i bought two and my phone died'.split(' ');
const EXPLAIN = 'so picture it like this a fellow is standing there and he says the words quietly so quietly that he himself does not hear them did he do it or did he not do it one side says the main thing is that he said it and the other side says no you have to actually hear it with your ears so that is what they are fighting about and it does not matter what language he uses'.split(' ');
function plant(talk) {
  const cut = s.truth[28][0] - 0.01, d = talk.length * 0.35;
  return { at: cut, end: cut + d, heard: [...s.heard.filter((x) => x.start < cut), ...talk.map((w, i) => ({ word: w, start: cut + i * 0.35, end: cut + i * 0.35 + 0.3 })), ...s.heard.filter((x) => x.start >= cut).map((x) => ({ ...x, start: x.start + d, end: x.end + d }))] };
}
const find = (p) => { const res = M.align(p.heard, W); return M.asides(p.heard, W, res, EN); };
const life = plant(LIFE), aside = find(life);
ok('a tangent about everyday life is noticed, about where it is', aside.length === 1 && Math.abs(aside[0].from - life.at) < 6 && Math.abs(aside[0].to - life.end) < 6, JSON.stringify(aside) + ' for ' + life.at + '-' + life.end);
ok('it says how the tangent begins', /highway|stuck/.test(aside[0]?.words || ''));
ok('explaining the text in plain English is not called a tangent', find(plant(EXPLAIN)).length === 0);
ok('the shiur without the tangent has none', M.asides(s.heard, W, r, EN).length === 0);
{ // the same class with a far amud chosen too, whose English happens to use the everyday words of the tangent
  const everyday = life.heard.map((x) => x.word).join(' '), far = { from: W.length + 400, lines: [everyday] };
  const wide = W.concat(Array(800).fill('קקקקק')), res = M.align(life.heard, wide), near = [{ from: 0, lines: EN }, { from: W.length, lines: [] }, far];
  ok('an amud that was chosen but not learned does not hide a tangent', M.asides(life.heard, wide, res, near).length > 0 && M.asides(life.heard, wide, res, EN.concat(everyday)).length === 0);
}
ok('a recording that matched nothing is not judged', M.asides(life.heard, W, { words: [], runs: [] }, EN).length === 0);

// the teacher goes on just where they stopped: the match is one run over both lines, and what came between is still seen
const straight = shiur(W, [[260, 276]]).heard.slice(0, 16), then = straight[15].end + LIFE.length * 0.35 + 0.5;
const joined = [...straight, ...LIFE.map((w, i) => ({ word: w, start: straight[15].end + 0.3 + i * 0.35, end: straight[15].end + 0.6 + i * 0.35 })), ...W.slice(276, 292).map((w, i) => ({ word: spell(w), start: then + i * 0.5, end: then + i * 0.5 + 0.45 }))];
ok('a tangent in the middle of one line is noticed', find({ heard: joined }).length === 1, JSON.stringify(find({ heard: joined })));

// other works named
const says = (t) => M.mentions(t.split(' ').map((w, i) => ({ word: w, start: i, end: i + 0.5 }))).map((x) => x.name).join();
ok('works from outside the page are noticed', says('the Rambam writes and the Shulchan Aruch brings and הרשב"א asks') === 'Rambam,Shulchan Aruch,Rashba', says('the Rambam writes and the Shulchan Aruch brings and הרשב"א asks'));
ok('the rosh yeshiva and Rosh Chodesh are not the Rosh', says('the rosh yeshiva said on rosh chodesh and rosh hashanah') === '' && says('the Rosh says') === 'Rosh');
ok('one named again and again is listed once', says('Rambam says and Rambam says') === 'Rambam');

// who speaks
const talkers = M.readTranscript(JSON.stringify({ segments: [{ start: 0, end: 6, text: 'a b c', speaker: 'SPEAKER_01' }, { start: 6, end: 9, text: 'd e', speaker: 'SPEAKER_00' }, { start: 9, end: 20, text: 'f g', speaker: 'SPEAKER_01' }] }));
const told = M.speakers(talkers);
ok('a transcript that names speakers gives the voices, the one heard most first', told.voices.length === 2 && told.each[2] === 0 && told.each[7] === 1 && told.each[12] === 0 && told.voices[0].name === '', JSON.stringify(told));
ok('WebVTT and Deepgram speakers are read too', M.readTranscript('WEBVTT\n\n00:02.000 --> 00:03.000\n<v Rabbi Levi>hello there')[0].who === 'Rabbi Levi' && M.readTranscript('{"results":{"channels":[{"alternatives":[{"words":[{"word":"x","start":1,"end":2,"speaker":1}]}]}]}}')[0].who === '1');
ok('a transcript without speakers gives no voices, also when each word has a confidence beside it', M.speakers(srt) === null && M.speakers(M.readTranscript('{"words":[["a",0,1,0.25],["b",1,2,0.99]]}')) === null);
const unusualNames = M.speakers(M.readTranscript(JSON.stringify({ words: [
  { word: 'test', start: 0, end: 2, speaker: 'constructor' },
  { word: 'again', start: 2, end: 3, speaker: '__proto__' }
] })));
ok('arbitrary transcript speaker names cannot collide with object properties', unusualNames.voices.length === 2 &&
  unusualNames.voices[0].name === 'constructor' && unusualNames.voices[1].name === '__proto__');
const unknownVoices = { heard: [{ word: 'word', start: 0, end: 9 }], voices: { voices: [{}, {}], each: [0, -1, -1, 0, 1, 1, -1, 1, 1] }, keepVoices: [0], result: { words: [] }, own: {} };
const skippedVoices = M.parts(unknownVoices, 9, { voice: true, pause: false }).filter(x => x.skip);
ok('unassigned speech neither gets skipped nor bridges known other-voice intervals',
  JSON.stringify(skippedVoices.map(x => [x.from, x.to])) === '[[4,6],[7,9]]', JSON.stringify(skippedVoices));
const all = { heard: [{ word: 'x', start: 0, end: 60 }], voices: { voices: [{}, {}], each: Array.from({ length: 60 }, (_, i) => (i >= 10 && i < 16) || (i >= 30 && i < 34) ? 1 : i === 50 ? 1 : 0) }, asides: [{ from: 40, to: 48, kind: 'aside' }], result: { runs: [{ start: 0, end: 60 }], words: [30, 31, 32, 33].map((t) => ({ start: t, end: t + 0.9 })) }, own: { fixes: [], skips: [], keeps: [] } };
const on = (skip, own) => M.parts({ ...all, own: { ...all.own, ...own } }, 60, skip).filter((x) => x.skip).map((x) => x.kind + x.from).join();
ok('other voices are skipped, one lone second is not, nor a voice reading the text', on({ voice: true }) === 'voice10', on({ voice: true }));
ok('a tangent is only skipped when asked', on({ pause: true }) === '' && on({ aside: true }) === 'aside40');
ok('a part the learner brings back is played though the switch is on, and only that kind', on({ voice: true, aside: true }, { keeps: [{ from: 40, to: 48, kind: 'aside' }] }) === 'voice10' && on({ voice: true }, { keeps: [{ from: 10, to: 16, kind: 'aside' }] }) === 'voice10');
ok('keeping the second voice too leaves nothing to skip', M.parts({ ...all, keepVoices: [0, 1] }, 60, { voice: true }).every((x) => x.kind !== 'voice'));

// voices told apart from their prints
const V = require(path.join(root, 'src/js/shiur-voices.js'));
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
const person = () => V.unit(Float32Array.from({ length: 64 }, rnd)), rabbi = person(), asks = person();
const print = (p) => V.unit(p.map((x) => x + rnd() * 0.18));
const prints = []; for (let t = 0; t < 120; t++) { if (t > 70 && t < 76) continue; prints.push({ t, v: print(t >= 40 && t < 48 ? asks : rabbi) }); }
const g = V.group(prints);
ok('two people are two voices, the teacher first', g.voices.length === 2 && g.each[20] === 0 && g.each[44] === 1 && g.each[100] === 0 && g.voices[0].seconds > 90, JSON.stringify(g.voices));
ok('silence belongs to nobody', g.each[74] === null);
ok('one person alone is one voice, and nobody is none', V.group(prints.filter((x) => x.t < 40)).voices.length === 1 && V.group([]).voices.length === 0);
const hum = Float32Array.from({ length: 16000 * 10 }, (_, i) => (i > 48000 && i < 112000 ? 0.3 : 0.001) * Math.sin(i * 0.2));
ok('only the loud part is listened to', V.spoken(hum, 100).every((t) => t >= 102 && t <= 106) && V.spoken(hum, 100).length >= 3, V.spoken(hum, 100).join());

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
const live = { LISTEN_ENABLED: '1', AI, DB };
ok('listening is off by default, and off without the service', !listenStatus({}) && !listenStatus({ LISTEN_ENABLED: '1' }) && !listenStatus({ AI }) && listenStatus(live));
ok('while off nothing is sent', (await listen({ AI, DB }, req(), 'u')).status === 503 && !asked.length);
ok('the words come back with their times', JSON.stringify((await listen(live, req(), 'u')).words) === '[["ab",0.1,0.5],["cdef",0.6,1]]');
ok('the sound arrives whole', Buffer.from(asked[0].audio, 'base64').equals(Buffer.from(sound)));
ok('sentence times are shared among the words', JSON.stringify(wordsOf({ segments: [{ start: 0, end: 3, text: 'a bb' }] })) === '[["a",0,1],["bb",1,3]]');
// the shape the real service answered with on 2026-12-22
ok('a word that comes in parts is put back together', JSON.stringify(wordsOf({ segments: [{ words: [{ word: ' ab', start: 0, end: 1 }, { word: ' c', start: 1, end: 1.2 }, { word: "'de", start: 1.2, end: 1.4 }, { word: "'fg,", start: 1.4, end: 1.8 }, { word: ' h', start: 2, end: 2.5 }] }, { words: [{ word: ' ij', start: 3, end: 4 }] }] })) === `[["ab",0,1],["c'de'fg,",1,1.8],["h",2,2.5],["ij",3,4]]`);
asked = [];
ok('a file that is not our sound is refused', (await listen(live, req(new Uint8Array(5000)), 'u')).status === 400);
ok('an unknown language is refused', (await listen(live, req(sound, 'language=xx'), 'u')).status === 400);
ok('a piece that is too long is refused', (await listen(live, req(new Uint8Array(2300000)), 'u')).status === 413);
ok('refused pieces cost nothing', asked.length === 0);
const cap = { ...live, LISTEN_PER_USER_DAY: '2' };
await listen(cap, req(), 'v'); await listen(cap, req(), 'v');
ok('each person has a daily limit', (await listen(cap, req(), 'v')).status === 429 && (await listen(cap, req(), 'w')).words.length === 2);
ok('the whole site has a daily limit', (await listen({ ...live, LISTEN_PER_DAY: '1' }, req(), 'z')).status === 503);
ok('when the counters cannot be read no call is made', await (async () => { asked = []; const x = await listen({ ...live, DB: { prepare() { throw Error('down'); } } }, req(), 'u'); return x.status === 503 && !asked.length; })());
ok('a failed service is reported', (await listen({ ...live, AI: { run: async () => { throw Error('x'); } } }, req(), 'u')).status === 502);

console.log(failed ? `\n${failed} of ${total} checks failed` : `\nAll ${total} checks passed`);
process.exit(failed ? 1 : 0);
