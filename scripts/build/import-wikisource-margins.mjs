// imports the lettered reference markers and the Ein Mishpat Ner Mitzvah notes for a tractate from Hebrew Wikisource into margins/ein-mishpat/<tractate>.json
// usage: node scripts/build/import-wikisource-margins.mjs --tractate=berakhot [--limit=N] [--offline]
//
// what it does and why:
//  - fetches the raw wikitext of each daf page (one request a second at most, cached under .cache/wikisource) and the Ein Mishpat chapter page it transcludes
//  - the page puts a lettered marker ({{שוליים|א}}) just before the word a note belongs to, so the Gemara text is expanded to plain words and aligned
//    (longest common subsequence on letters only) against the words Iyun already ships; a marker is kept only when the word after it matches exactly
//  - notes are the template calls expanded the way the wiki templates print them; a note with a template we do not know is withheld, never guessed
//  - nothing here changes Iyun's own Gemara words or word keys, the output is a separate file that points at the existing word indexes
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { uniqueContextAnchor } from '../lib/margin-anchor-review.mjs';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, '').split('=');
    return [k, v ?? true];
  })
);
const UA = 'IyunResearch/1.0 (open-source Torah learning project)';
const cacheDir = path.join(root, '.cache', 'wikisource');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- fetching
let last = 0;
async function raw(title) {
  fs.mkdirSync(cacheDir, { recursive: true });
  const key = path.join(cacheDir, crypto.createHash('sha1').update(title).digest('hex') + '.txt');
  if (fs.existsSync(key)) {
    const t = fs.readFileSync(key, 'utf8');
    return t === '\u0000missing' ? null : t;
  }
  if (args.offline) return null;
  const url = 'https://he.wikisource.org/w/index.php?action=raw&title=' + encodeURIComponent(title);
  for (let i = 0; i < 6; i++) {
    const wait = 1200 - (Date.now() - last);
    if (wait > 0) await sleep(wait);
    last = Date.now();
    const r = await fetch(url, { headers: { 'User-Agent': UA } });
    if (r.status === 404) {
      fs.writeFileSync(key, '\u0000missing');
      return null;
    }
    if (r.status === 429 || r.status >= 500) {
      await sleep(5000 * (i + 1));
      continue;
    }
    if (!r.ok) throw Error('HTTP ' + r.status + ' for ' + title);
    const t = await r.text();
    fs.writeFileSync(key, t);
    return t;
  }
  throw Error('gave up on ' + title);
}

// ---- hebrew helpers
const letters = (s) => s.replace(/[^\u05D0-\u05EA]/g, '');
const GERESH = '\u05F3',
  GERSHAYIM = '\u05F4';
// what the wiki {{גרשיים}} template does: a mark before the last letter
const gersh = (s) => {
  s = String(s || '').trim();
  const l = letters(s);
  if (!l) return s;
  return l.length === 1 ? l + GERESH : l.slice(0, -1) + GERSHAYIM + l.slice(-1);
};

// the number a marker letter stands for (א=1 ... ת=400), 0 when it is not a plain letter numeral
const VAL = { א: 1, ב: 2, ג: 3, ד: 4, ה: 5, ו: 6, ז: 7, ח: 8, ט: 9, י: 10, כ: 20, ל: 30, מ: 40, נ: 50, ס: 60, ע: 70, פ: 80, צ: 90, ק: 100, ר: 200, ש: 300, ת: 400 };
const gem = (s) => [...letters(s)].reduce((n, c) => n + (VAL[c] || 0), 0);

// ---- the notes
// the templates a note may use, anything else makes the note withheld
function expandNote(body) {
  let unknown = false;
  const out = body
    .replace(/\{\{נר מצוה פתיחה\|[^}]*\}\}/g, '')
    .replace(/\{\{ד"מ\|[^}]*\}\}/g, '')
    .replace(/\{\{עין משפט רמב"ם\|([^|}]*)\|([^|}]*)\|([^|}]*)\}\}/g, (m, ch, name, h) =>
      'מיי\' ' + gersh('פ' + ch.trim()) + ' מהל\' ' + name.trim() + (h.trim() ? ' הלכה ' + gersh(h) : '')
    )
    .replace(/\{\{עין משפט טוש"ע\|([^|}]*)\|([^|}]*)\|?([^|}]*)\}\}/g, (m, sec, siman, seif) =>
      'טור ושו"ע ' + sec.trim() + ' סי\' ' + gersh(siman) + (seif.trim() ? ' סעיף ' + gersh(seif) : '')
    )
    .replace(/\[\[([^\]|]*)\|(.*?)\]\]/g, '$2')
    .replace(/\[\[([^\]]*)\]\]/g, '$1')
    .replace(/'''?/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;|&#32;/g, ' ');
  if (/\{\{|\}\}|<ref|\[\[/.test(out)) unknown = true;
  return { text: out.replace(/\s+/g, ' ').trim(), unknown };
}

// the notes of one amud out of a chapter page, in order, null meaning withheld
function amudNotes(chapter, label) {
  // label like "ב א", the section is "==דף ב עמוד א=="
  const [d, a] = label.split(' ');
  const re = new RegExp('==\\s*דף ' + d + ' עמוד ' + a + '\\s*==([\\s\\S]*?)(?=\\n==|$)');
  const m = chapter.match(re);
  if (!m) return null;
  // in the order they stand, the note letters run on through the chapter while the markers in the gemara start again from א on every amud, so the n-th marker belongs to the n-th note
  const notes = [];
  for (const para of m[1].split(/\n\s*\n/)) {
    const lm = para.match(/\{\{נר מצוה פתיחה\|([^}|]+)\}\}/);
    if (!lm) continue;
    const e = expandNote(para.replace(/<קטע[^>]*\/>/g, ''));
    notes.push(e.unknown || !e.text ? null : e.text);
  }
  return notes;
}

// ---- the gemara words and where the markers sit
function gemaraWords(page) {
  // the gemara is the section headed גמרא when there is one, otherwise everything before the first section heading (the usual case after a chapter's first page)
  const sec = page.match(/==\s*גמרא\s*==([\s\S]*?)(?=\n==|$)/);
  let t;
  if (sec) t = sec[1];
  else {
    const i = page.search(/\n==/);
    t = page.slice(0, i < 0 ? page.length : i).replace(/\{\{כותרת לעמוד בגמרא[^}]*\}\}/, '');
  }
  t = t.replace(/<קטע[^>]*\/>/g, ' ');
  // inline templates, expanded to the words they print, the ones that print references or editor notes are dropped (a missing word only costs an alignment, never a wrong one)
  for (let i = 0; i < 8; i++) {
    t = t
      .replace(/\{\{מתני'\|[^{}]*\}\}/g, ' ')
      .replace(/\{\{(?:תנא|אמורא)\|([^|{}]*)(?:\|([^{}]*))?\}\}/g, (m, a, b) => ' ' + (b || a) + ' ')
      .replace(/\{\{(?:צ|ג|צמ|קט)\|([^|{}]*)(?:\|[^{}]*)?\}\}/g, ' $1 ')
      .replace(/\{\{הפניה לפסוק\|([^|{}]*)\|([^{}]*)\}\}/g, ' $1 $2 ')
      .replace(/\{\{(?:ממ|שם|הערה)\|[^{}]*\}\}/g, ' ')
      .replace(/\{\{קטן\|([^{}]*)\}\}/g, ' $1 ');
  }
  t = t
    .replace(/\{\{שוליים\|([^}|]*)(?:\|[^}]*)?\}\}/g, ' \u0001$1\u0001 ')
    .replace(/\[\[([^\]|]*)\|([^\]]*)\]\]/g, '$2')
    .replace(/\[\[([^\]]*)\]\]/g, '$1')
    .replace(/\{\{[^{}]*\}\}/g, ' ')
    .replace(/'''?/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ');
  const toks = [];
  let pending = [];
  for (const w of t.split(/\s+/)) {
    if (!w) continue;
    const mk = w.match(/^\u0001(.*)\u0001$/);
    if (mk) {
      pending.push(mk[1]);
      continue;
    }
    // a marker glued to a word ({{שוליים|א}}משעה) was split above, so any stray sentinel is just stripped
    const l = letters(w);
    if (!l) continue;
    toks.push({ l, marks: pending });
    pending = [];
  }
  // a marker after the final word has nothing to attach to
  return { toks, trailing: pending };
}

// longest common subsequence of two arrays of strings, returns a map from index in a to index in b
function lcsMap(a, b) {
  const n = a.length,
    m = b.length;
  const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const map = new Map();
  let i = 0,
    j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) map.set(i++, j++);
    else if (dp[i + 1][j] >= dp[i][j + 1]) i++;
    else j++;
  }
  return map;
}

// ---- Iyun's own words per daf
function iyunDapim(tractate) {
  const out = [];
  if (tractate === 'berakhot') {
    const src = fs.readFileSync(path.join(root, 'src/js/daf-data.js'), 'utf8');
    const w = {};
    vm.runInNewContext(src, { window: w, document: {}, console });
    for (const d of w.IYUN_DAFS) out.push(d);
    return out;
  }
  const dir = path.join(root, 'texts', 'daf');
  const f = fs.readdirSync(dir).find((n) => n.startsWith(tractate + '-'));
  if (!f) throw Error('no built daf file for ' + tractate + ', run the text build first');
  return JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')).dapim;
}

const tractate = String(args.tractate || '');
if ((args.limit||args['strict-context'])&&!args['out-dir']) throw Error('Limited/strict imports require --out-dir for staging; do not overwrite published margin data');
if (args['out-dir']) {
  const output=path.resolve(String(args['out-dir']));
  const published=path.join(root,'margins','ein-mishpat');
  const rel=path.relative(published,output);
  if (!rel||(!rel.startsWith('..'+path.sep)&&rel!=='..'&&!path.isAbsolute(rel))) throw Error('Staging destination must be outside published margin data');
}
if (tractate&&!/^[a-z0-9-]+$/.test(tractate)) throw Error('Invalid tractate slug');
if (!tractate) {
  console.error('say which tractate: --tractate=berakhot');
  process.exit(1);
}
const dapim = iyunDapim(tractate);
const limit = args.limit ? +args.limit : Infinity;
if (args.limit && (!Number.isSafeInteger(limit)||limit<1)) throw Error('Invalid positive page limit');
const result = {};
const report = { dapim: 0, noPage: 0, noEm: 0, markers: 0, kept: 0, unaligned: 0, noNote: 0, withheldNotes: 0, notesOnly: 0 };
const chapterCache = {};
const provenance = {};
let done = 0;
for (const D of dapim) {
  if (done >= limit) break;
  done++;
  report.dapim++;
  const heb = letters(D.masechet).length ? D.masechet.replace(/[\u0591-\u05C7]/g, '') : D.masechet,
    title = heb + ' ' + D.daf + ' ' + D.amud;
  const page = await raw(title);
  if (!page) {
    report.noPage++;
    continue;
  }
  const g = gemaraWords(page);
  const tr = page.match(/\{\{קטע עם כותרת\|([^|}]*)\|([^}]*)\}\}/);
  let notes = null;
  let chapterSource = null;
  if (tr) {
    const chTitle = tr[1].trim();
    if (!(chTitle in chapterCache)) chapterCache[chTitle] = await raw(chTitle);
    if (chapterCache[chTitle]) {
      notes = amudNotes(chapterCache[chTitle], tr[2].trim());
      chapterSource={title:chTitle,sha256:crypto.createHash('sha256').update(chapterCache[chTitle]).digest('hex')};
    }
  }
  if (!notes) report.noEm++;
  // the word keys the reader uses: m<i> for the mishnah, g<i> for the gemara
  let mWords = (D.mishnah || '').trim() ? D.mishnah.trim().split(/\s+/) : [];
  // the reader draws a chapter's first word as the ornament and numbers the words after it, so the keys here follow the same rule as tokenize() in gemara.js
  const strip = (x) => x.replace(/[\u0591-\u05C7]/g, '');
  if (D.perekFirstWord && mWords.length && strip(mWords[0]).replace(/[.?,:]/g, '') === strip(D.perekFirstWord)) mWords = mWords.slice(1);
  const gWords = (D.gemara || '').trim() ? D.gemara.trim().split(/\s+/) : [];
  const dafTokens = mWords.concat(gWords);
  const keyOf = (i) => (i < mWords.length ? 'm' + i : 'g' + (i - mWords.length));
  const keepIdx = [],
    keepL = [];
  dafTokens.forEach((w, i) => {
    const l = letters(w);
    if (l) {
      keepIdx.push(i);
      keepL.push(l);
    }
  });
  const map = g ? lcsMap(g.toks.map((x) => x.l), keepL) : new Map();
  const refs = [],
    outNotes = {};
  // the markers have to run א, ב, ג ... without a gap, a page that does not is withheld whole
  const order = g ? g.toks.flatMap((tk) => tk.marks) : [];
  const regular = order.every((m, i) => gem(m) === i + 1) && (!args['strict-context'] || !g.trailing.length);
  // and there has to be exactly one note for each marker, a page where the numbers differ has a note missing somewhere we cannot see, so every later marker could point at the wrong note, it is withheld whole
  if (regular && order.length && (!notes || notes.length !== order.length)) {
    report.countMismatch = (report.countMismatch || 0) + 1;
    report.markers += order.length;
    continue;
  }
  if (!regular) {
    report.irregular = (report.irregular || 0) + 1;
    report.markers += order.length;
    continue;
  }
  g?.toks.forEach((tk, ti) => {
    for (const m of tk.marks) {
      report.markers++;
      if (!map.has(ti)) {
        report.unaligned++;
        continue;
      }
      if(args['strict-context']&&!uniqueContextAnchor(g.toks.map(x=>x.l),keepL,ti,map.get(ti))) {
        report.ambiguousContext=(report.ambiguousContext||0)+1;
        continue;
      }
      const text = notes ? notes[gem(m) - 1] : undefined;
      if (text === undefined) {
        report.noNote++;
        continue;
      }
      if (text === null) {
        report.withheldNotes++;
        continue;
      }
      refs.push({ m, k: keyOf(keepIdx[map.get(ti)]) });
      outNotes[m] = text;
      report.kept++;
    }
  });
  // notes whose letter has no kept marker stay out, the reader only shows linked notes
  if (refs.length) {
    // Strict staging withholds an entire partial page; review separately.
    if(args['strict-context']&&refs.length!==order.length) {
      report.partialPagesWithheld=(report.partialPagesWithheld||0)+1;
      report.kept-=refs.length;
      continue;
    }
    result[D.dafEn] = { refs, notes: outNotes };
    if(args['out-dir']) provenance[D.dafEn]={page:{title,sha256:crypto.createHash('sha256').update(page).digest('hex')},chapter:chapterSource};
  }
}

const dir = args['out-dir'] ? path.resolve(String(args['out-dir'])) : path.join(root, 'margins', 'ein-mishpat');
fs.mkdirSync(dir, { recursive: true });
const out = {
  tractate,
  source:
    'Hebrew Wikisource: the Vilna daf pages (reference markers) and "עין משפט ונר מצוה" chapter pages (notes), CC BY-SA, see NOTICE.md',
  note:
    'refs[].k is the word key the reader already uses (m<i> mishnah, g<i> gemara), a marker sits just before that word. ' +
    'only markers whose next word matches Iyun\'s text exactly and whose note was transcribed with known templates are kept.',
  report,
  dapim: result,
  ...(args['out-dir']?{staged:true,strict_context:!!args['strict-context'],provenance}:{}),
};
fs.writeFileSync(path.join(dir, tractate + '.json'), JSON.stringify(out) + '\n');
console.log(JSON.stringify(report));
