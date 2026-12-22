// speech to words for the Audio sync tool: one short WAV piece in, the words with their times out; nothing is stored, and it is off unless the owner sets LISTEN_ENABLED=1 and adds the Workers AI binding
import { reserve } from './limits.js';
export const MODEL = '@cf/openai/whisper-large-v3-turbo';
const DAY = 86400e3,
  MAX = 2200000; // a little over a minute of 16 kHz mono sound
export const LANGUAGES = ['en', 'he', 'yi'];
export const listenStatus = (env) => env.LISTEN_ENABLED === '1' && !!env.AI;
const count = (v, fallback) => (Number.isSafeInteger(Number(v)) && Number(v) > 0 ? Number(v) : fallback);

// the provider gives word times when it has them; when it only gives sentence times the words share the sentence by length
export function wordsOf(out) {
  const words = [];
  for (const s of (out && out.segments) || []) {
    if (Array.isArray(s.words) && s.words.length) {
      s.words.forEach((w, i) => {
        const word = String(w.word || ''),
          last = words[words.length - 1];
        // one word can come in parts (" B", "'di", "'avad"): only the first part of a word starts with a space
        if (i && last[0] && word && !/^\s/.test(word) && /^\s/.test(String(s.words[0].word))) {
          last[0] = (last[0] + word.trim()).slice(0, 80);
          last[2] = Number(w.end);
        } else words.push([word.trim().slice(0, 80), Number(w.start), Number(w.end)]);
      });
      continue;
    }
    const list = String(s.text || '').split(/\s+/).filter(Boolean),
      size = list.join('').length || 1;
    let at = Number(s.start);
    for (const w of list) {
      const d = ((Number(s.end) - Number(s.start)) * w.length) / size;
      words.push([w.slice(0, 80), at, at + d]);
      at += d;
    }
  }
  return words.filter((w) => w[0] && Number.isFinite(w[1]) && Number.isFinite(w[2])).map((w) => [w[0], Math.round(w[1] * 100) / 100, Math.round(w[2] * 100) / 100]);
}

export async function listen(env, req, userId) {
  if (!listenStatus(env)) return { status: 503, message: 'Automatic listening is not switched on for this site.' };
  const language = new URL(req.url).searchParams.get('language');
  if (!LANGUAGES.includes(language)) return { status: 400, message: 'Choose the language of the shiur.' };
  if (Number(req.headers.get('content-length')) > MAX) return { status: 413, message: 'That piece is too long.' };
  const parts = [];
  let size = 0;
  const reader = req.body && req.body.getReader();
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX) {
      await reader.cancel().catch(() => {});
      return { status: 413, message: 'That piece is too long.' };
    }
    parts.push(value);
  }
  const sound = new Uint8Array(size);
  parts.reduce((at, x) => (sound.set(x, at), at + x.length), 0);
  const tag = (at) => String.fromCharCode(...sound.subarray(at, at + 4));
  if (size < 1000 || tag(0) !== 'RIFF' || tag(8) !== 'WAVE') return { status: 400, message: 'That is not a sound file this tool made.' };
  // each piece costs a little, so both counts are taken before the provider is called and a failure to count means no call
  try {
    if ((await reserve(env, req, 'listen', count(env.LISTEN_PER_USER_DAY, 240), DAY, userId)).over)
      return { status: 429, message: 'You have reached today’s limit for automatic listening. What is done so far is saved; continue tomorrow.' };
    if ((await reserve(env, req, 'listen-site', count(env.LISTEN_PER_DAY, 2000), DAY, 'all')).over)
      return { status: 503, message: 'Automatic listening has reached the site’s limit for today. What is done so far is saved; continue tomorrow.' };
  } catch {
    return { status: 503, message: 'Automatic listening is unavailable right now.' };
  }
  let text = '';
  for (let i = 0; i < size; i += 0x6000) text += btoa(String.fromCharCode(...sound.subarray(i, i + 0x6000)));
  try {
    const out = await env.AI.run(MODEL, { audio: text, task: 'transcribe', language, vad_filter: true, condition_on_previous_text: false });
    return { words: wordsOf(out) };
  } catch {
    return { status: 502, message: 'The listening service did not answer.' };
  }
}
