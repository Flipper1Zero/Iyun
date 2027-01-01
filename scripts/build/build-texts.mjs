// builds the local text library from the open sefaria export dataset, output is texts/names.json (menu name to book lookup) and texts/b/<slug>.json (one file per book), usage: node scripts/build/build-texts.mjs [--only=Tanach,Mishnah,...] [--concurrency=8] [--refresh-names], hebrew comes from the sefaria merged version when there is one, else the first usable hebrew version, its license is recorded and shown to readers, english is only taken from versions with a reusable license (public domain, CC0, cc-by, cc-by-sa, or a non-commercial one, which is flagged)
import { baseOf } from '../lib/commentary-base.mjs';
import { placeNotes } from '../lib/note-offsets.mjs';
import clientPaths from '../lib/client-paths.cjs';
const { clientPath } = clientPaths;
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { isRetryableStatus, retryDelay } from '../lib/http-retry.mjs';
import { tidyEnglish } from './tidy-en.mjs';
import { findEdition, statedLicense } from '../lib/edition-lookup.mjs';
import { choosePinnedHebrew, validatePinnedHebrew } from './library-edition-pins.mjs';
import { repairEntries, buildRepair } from '../lib/edition-repair.mjs';
import { expandCollectionChildren, getUnavailableReason } from '../lib/collection-children.mjs';
import { marksOf, commentPlaces, dafPlaces, placesThrough, THROUGH, UNNAMED_BASE } from '../lib/comment-places.mjs';
import { collapseRepeatedMarks } from '../lib/hebrew-marks.mjs';
import { drawingsOf } from '../lib/drawings.mjs';
import { stripHtmlResidue, stripFootnotes, stripStuckNoteNumbers, notesInLine, OWN_NOTES } from '../lib/text-residue.mjs';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const alignmentBaseline = JSON.parse(fs.readFileSync(path.join(root, 'scripts', 'alignment-baseline.json'), 'utf8')).books || {};
const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, '').split('=');
    return [k, v ?? true];
  })
);
const only = args.only ? String(args.only).split(',') : null,
  concurrency = Number(args.concurrency || 8);
const BUCKET = 'https://storage.googleapis.com/sefaria-export',
  cacheDir = path.join(root, '.cache'),
  outDir = path.join(root, 'texts');
fs.mkdirSync(cacheDir, { recursive: true });
fs.mkdirSync(path.join(outDir, 'b'), { recursive: true });
const OPEN = /^(Public Domain|PD|CC0|CC-BY|CC-BY-SA)$/i;
// non-commercial licenses are accepted too, b/c this is a non-commercial study site, they are shown to readers and the version is flagged nc:true
const NC = /^(CC-BY-NC|CC-BY-NC-SA)$/i;
// number of non-empty strings anywhere in a nested text structure
const countSegments = (v) =>
  typeof v === 'string'
    ? v
      ? 1
      : 0
    : Array.isArray(v)
      ? v.reduce((n, x) => n + countSegments(x), 0)
      : v && typeof v === 'object'
        ? Object.values(v).reduce((n, x) => n + countSegments(x), 0)
        : 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// downloads a url once and keeps the body in .cache, so reruns and ci retries cost nothing, with range only the start of the file is fetched (enough to read a version license), returns null on a 404
async function fetchCached(url, { range, json = true } = {}) {
  const key = path.join(
    cacheDir,
    crypto
      .createHash('sha1')
      .update(url + (range || ''))
      .digest('hex')
  );
  if (fs.existsSync(key)) {
    const b = fs.readFileSync(key, 'utf8');
    return json ? parseLoose(b, !!range) : b;
  }
  for (let i = 0; i < 8; i++) {
    try {
      const r = await fetch(url, { headers: range ? { range } : {} });
      if (r.status === 404) return null;
      if (!r.ok && r.status !== 206) {
        const error = Error('HTTP ' + r.status);
        error.retryable = isRetryableStatus(r.status);
        if (error.retryable && i < 7) {
          const delay = retryDelay(r, i);
          console.warn('  retrying source request after HTTP ' + r.status + ' in ' + delay + 'ms');
          await sleep(delay);
          continue;
        }
        throw error;
      }
      const b = await r.text();
      fs.writeFileSync(key, b);
      return json ? parseLoose(b, !!range) : b;
    } catch (e) {
      if (e.retryable === false || i === 7) throw e;
      const delay = Math.min(10_000, 1_000 * 2 ** i);
      console.warn('  retrying source request after ' + String(e.message || e) + ' in ' + delay + 'ms');
      await sleep(delay);
    }
  }
}
// a ranged download is cut off mid-json, so the few metadata fields are pulled out with regexes instead of JSON.parse
function parseLoose(body, partial) {
  if (!partial) return JSON.parse(body);
  const m = {};
  for (const k of [
    'license',
    'versionTitle',
    'versionSource',
    'language',
    'actualLanguage',
    'isPrimary',
    'priority',
  ]) {
    const r = new RegExp('"' + k + '":\\s*("(?:[^"\\\\]|\\\\.)*"|true|false|[-0-9.]+)').exec(body);
    if (r)
      try {
        m[k] = JSON.parse(r[1]);
      } catch {}
  }
  return m;
}
function entities(s) {
  return s
    .replace(/&nbsp;|&thinsp;|&ensp;|&emsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));
}
// turns a sefaria html string into plain text, footnotes dropped, tags stripped, whitespace collapsed
function clean(s) {
  if (typeof s !== 'string') return '';
  return collapseRepeatedMarks(
    tidyEnglish(
      stripHtmlResidue(
        entities(
          stripFootnotes(s)
            .replace(/<br\s*\/?>/g, ' ')
            .replace(/<[^>]+>/g, '')
        )
      )
        .replace(/\s+/g, ' ')
        .trim()
    )
  );
}
const mapStrings = (v, f) => (Array.isArray(v) ? v.map((x) => mapStrings(x, f)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, mapStrings(x, f)])) : f(v));
const ownNotes = (title, v) => (OWN_NOTES.test(title) ? mapStrings(v, notesInLine) : v);
// cleans every string in a nested text structure, keeping its shape
function cleanAll(v) {
  if (typeof v === 'string') return clean(v);
  if (Array.isArray(v)) return v.map(cleanAll);
  if (v && typeof v === 'object') {
    const o = {};
    for (const k of Object.keys(v)) o[k] = cleanAll(v[k]);
    return o;
  }
  return '';
}
// file name for a book, a readable prefix plus a short hash so similar titles cannot collide
const slug = (t) =>
  t
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') +
  '-' +
  crypto.createHash('sha1').update(t).digest('hex').slice(0, 6);
// runs fn over items with limited parallelism, a failing item becomes { error } in its slot instead of aborting the others
async function pool(items, fn, limit = concurrency) {
  let next = 0,
    done = 0;
  const results = [];
  await Promise.all(
    Array.from({ length: Math.max(1, Math.min(limit, items.length || 1)) }, async () => {
      while (next < items.length) {
        const k = next++;
        try {
          results[k] = await fn(items[k], k);
        } catch (e) {
          results[k] = { error: String(e.message || e) };
        }
        if (++done % 25 === 0) console.log(' ', done + '/' + items.length);
      }
    })
  );
  return results;
}
const win = {};
vm.runInNewContext(fs.readFileSync(clientPath(root, 'catalog.js'), 'utf8'), { window: win });
vm.runInNewContext(fs.readFileSync(clientPath(root, 'catalog-directories.js'), 'utf8'), {
  window: win,
});
const CAT = win.IYUN_CATALOG,
  DIR = win.IYUN_DIRECTORIES || {};
const ALIAS = { Tzefaniah: 'Zephaniah' };
// key used for a menu entry in the unavailable map of names.json and in catalog-directories.js
const menuKey = (cat, group, name) => cat + '|' + group + '|' + name;
// the name that the sefaria name api knows a menu entry by
const queryFor = (cat, name) =>
  ALIAS[name] ||
  (cat === 'Mishnah'
    ? 'Mishnah ' + name
    : cat === 'Tosefta'
      ? 'Tosefta ' + name
      : cat === 'Talmud Yerushalmi'
        ? 'Jerusalem Talmud ' + (name === 'Brachot' ? 'Berakhot' : name)
        : name);
const todo = [];
for (const [cat, groups] of Object.entries(CAT)) {
  if (only && !only.includes(cat)) continue;
  for (const g of groups)
    for (const name of g.books) todo.push({ cat, group: g.group, name, q: queryFor(cat, name) });
}
// volumes listed under a directory entry are books too, resolved with the same category rule
const extra = [];
for (const t of [...todo]) {
  const d = DIR[menuKey(t.cat, t.group, t.name)];
  if (d)
    for (const c of d) extra.push({ cat: t.cat, group: t.group, name: c, q: queryFor(t.cat, c) });
}
const seenQ = new Set(),
  queries = [];
for (const t of [...todo, ...extra]) {
  if (seenQ.has(t.q)) continue;
  seenQ.add(t.q);
  queries.push(t);
}
console.log('catalog entries', todo.length, 'queries', queries.length);
// name lookups go through a committed lock file so a build never depends on how the sefaria live api behaves that day, b/c rate limits there used to silently drop titles, missing entries are fetched and any failure stops the build
const lockFile = path.join(root, 'scripts', 'name-resolution.json'),
  refresh = process.argv.includes('--refresh-names');
const lock =
  !refresh && fs.existsSync(lockFile) ? JSON.parse(fs.readFileSync(lockFile, 'utf8')) : {};
const names = {};
const need = queries.filter((t) => !(t.q in lock));
console.log('name lookups: locked', queries.length - need.length, 'to fetch', need.length);
// Sefaria's name endpoint applies a shared rate limit. Keep this queue serial and
// pace requests so a cold CI cache cannot burst into HTTP 429s. fetchCached still
// honors Retry-After and backs off for transient 429/5xx responses.
const nameLookupGapMs = Math.max(1000, Number(args.nameLookupGapMs || 2500));
const lookups = await pool(need, async (t, index) => {
  if (index > 0) await sleep(nameLookupGapMs);
  const info = await fetchCached('https://www.sefaria.org/api/name/' + encodeURIComponent(t.q));
  if (!info) {
    names[t.q] = { missing: true };
    return;
  }
  if (info.is_ref) names[t.q] = { title: info.index || info.ref, ref: info.ref };
  else
    names[t.q] = {
      collection: true,
      completions: (info.completions || []).filter((x) => x !== t.name && x !== t.q),
    };
}, 1);
const failedLookups = lookups
  .map((r, i) => (r && r.error ? need[i].q + ': ' + r.error : null))
  .filter(Boolean);
if (failedLookups.length)
  throw Error(
    failedLookups.length +
      ' name lookups failed (the build stops rather than drop titles): ' +
      failedLookups.slice(0, 5).join(' | ')
  );
for (const t of queries) if (t.q in lock) names[t.q] = JSON.parse(JSON.stringify(lock[t.q]));
fs.writeFileSync(
  lockFile,
  JSON.stringify(
    Object.fromEntries(queries.map((t) => [t.q, names[t.q]]).sort((a, b) => (a[0] < b[0] ? -1 : 1)))
  )
);
const booksIndex = JSON.parse(
  await fetchCached(
    BUCKET.replace(
      'storage.googleapis.com/sefaria-export',
      'raw.githubusercontent.com/Sefaria/Sefaria-Export/master'
    ) + '/books.json',
    { json: false }
  )
);
const byTitle = new Map();
for (const b of booksIndex.books) {
  if (!byTitle.has(b.title)) byTitle.set(b.title, { he: [], en: [] });
  byTitle.get(b.title)[b.language === 'Hebrew' ? 'he' : 'en'].push(b);
}
const allTitles = [...byTitle.keys()].sort();
// menu names whose dataset title is spelled differently, only unambiguous matches
const OVERRIDE = {
  'Melechet Shlomo': { prefix: 'Melekhet Shelomoh on Mishnah ' },
  "Vilna Gaon's students' letter to the Lost Tribes of Israel": {
    title: 'Letter to the Ten Lost Tribes of Israel',
  },
  'Iggeret Rav Shereira Gaon': { title: 'Epistle of Rav Sherira Gaon' },
};
// the name lookup is ambiguous or misspelled for these, and each target was checked to exist with the right category
const FIX = {
  Nechemiah: 'Nehemiah',
  "Mishnah Ma'aserot": 'Mishnah Maasrot',
  'Mishnah Pirkei Avot': 'Pirkei Avot',
  'Mishnah Bechorot': 'Mishnah Bekhorot',
  'Mishnah Arachin': 'Mishnah Arakhin',
  'Mishnah Machshirin': 'Mishnah Makhshirin',
  Shekalim: 'Jerusalem Talmud Shekalim',
  Betzah: 'Beitzah',
  Zevahim: 'Zevachim',
  Keretot: 'Keritot',
  "Me'ilah": 'Meilah',
  "Tosefta Ma'aserot": 'Tosefta Maasrot',
  'Tosefta Keilim Metzia': 'Tosefta Kelim Metzia',
  // the lookup returned a mixed list (Sefer HaMitzvot, Etz Chaim) instead of the one edition (ml-66)
  'Sefer Yetzirah (Gra Version)': 'Sefer Yetzirah Gra Version',
  // these too came back as lists that mixed in unrelated books (Me'or Einayim, Midrash Shmuel, Aderet Eliyahu, Seder Olam Rabbah) while the dataset spells the one book differently
  'Ein HaTechelet': 'Ein HaTekhelet',
  'Midrash Tanchuma (Buber Edition)': 'Midrash Tanchuma Buber',
  'Tanna DeVei Eliyahu Rabbah': 'Tanna DeBei Eliyahu Rabbah',
  'Be’ur Eser Sefirot': 'Beur Eser Sefirot',
  'Linear Selichot Nusach Lita': 'Selichot Nusach Lita Linear',
  'Darchei Yesharim': 'Darkhei Yesharim',
  'Lecha Dodi': 'Lekha Dodi',
  'Maharam MiRothenburg': 'Teshuvot Maharam',
  'Rabbeinu Shemaiah on Mishnah Middot': "R' Shemaiah on Mishnah Middot",
  'Buber footnotes': 'Buber footnotes on Midrash Mishlei',
  'Meir Ayin': 'Meir Ayin on Seder Olam Rabbah',
  'Yaakov Emden': 'Yaakov Emden on Seder Olam Rabbah',
  'Pri Yitzhak': 'Pri Yitzhak on Sefer Yetzirah Gra Version',
  'Yaakov Lorberbaum': "Nachalat Ya'akov",
};
// menu names with no book of that name in the dataset, whose lookup only offered look-alikes (Iggeret HaRamban for Iggeret HaShabbat), so the shelf says the book isn't in the library yet rather than open the wrong one
const ABSENT = [
  'Iggeret Hashabbat',
  'Kochvei Ohr',
  'Shuvah Yisrael',
  'Toras Habayis',
  'Kitzur Shulchan Aruch Yalkut Yosef',
  'Maadanei Yom Tov',
  'Lev Hachamim',
];
for (const q of ABSENT) if (q in names) names[q] = { missing: true };
for (const [q, t] of Object.entries(FIX)) {
  if (q in names) {
    if (!byTitle.has(t)) throw Error('FIX target missing: ' + t);
    names[q] = { title: t, ref: t };
  }
}
for (const [q, o] of Object.entries(OVERRIDE)) {
  if (!(q in names)) continue;
  names[q] = o.prefix
    ? { collection: true, completions: allTitles.filter((t) => t.startsWith(o.prefix)) }
    : { title: o.title, ref: o.title };
}
for (const [q, x] of Object.entries(names)) {
  if (!x.collection) continue;
  const base = q.replace(/^(Mishnah|Tosefta|Jerusalem Talmud) /, '');
  const pref = OVERRIDE[q]?.prefix
    ? []
    : allTitles.filter(
        (t) =>
          t !== base &&
          (t.startsWith(base + ' on ') || t.startsWith(base + ', ') || t.startsWith(base + ' '))
      );
  x.children = [...new Set([...pref, ...x.completions.filter((c) => byTitle.has(c))])].slice(
    0,
    400
  );
  delete x.completions;
}
// A collection's exact child titles may come from its Sefaria completions rather than a
// separately listed menu entry. Pin those exact titles and include their availability status.
const collectionChildren = expandCollectionChildren(names, [...todo, ...extra]);
const availabilityEntries = [...todo, ...extra, ...collectionChildren];
const wanted = new Set(
  Object.values(names)
    .filter((x) => x.title)
    .map((x) => x.title)
);
for (const x of Object.values(names)) if (x.children) for (const c of x.children) wanted.add(c);
wanted.add('Tamid'); // referenced by the daf yomi calendar
// the printed torah reader places targum onkelos beside the base text and rashi
for (const book of ['Genesis', 'Exodus', 'Leviticus', 'Numbers', 'Deuteronomy'])
  if (byTitle.has('Onkelos ' + book)) wanted.add('Onkelos ' + book);
// every bavli tractate also needs its rashi and tosafot for the vilna daf layout
for (const t of [...wanted]) {
  const c = byTitle.get(t)?.he[0]?.categories || byTitle.get(t)?.en[0]?.categories || [];
  if (c[0] === 'Talmud' && c[1] === 'Bavli' && c.length === 3) {
    wanted.add('Rashi on ' + t);
    wanted.add('Tosafot on ' + t);
    wanted.add('Rashbam on ' + t);
  }
}
// classic commentators for the in-reader commentary panel, '<commentator> on <base>' for every built tanakh and mishnah base text
const COMMENTATORS = [
  'Rashi',
  'Ramban',
  'Ibn Ezra',
  'Sforno',
  'Rashbam',
  'Radak',
  'Chizkuni',
  'Or HaChaim',
  'Kli Yakar',
  'Metzudat David',
  'Bartenura',
  'Ikar Tosafot Yom Tov',
  'Tosafot Yom Tov',
  'Rambam',
];
for (const t of [...wanted]) {
  const c = byTitle.get(t)?.he[0]?.categories || byTitle.get(t)?.en[0]?.categories || [];
  if (
    (c[0] === 'Tanakh' && c.length >= 2 && c.length <= 3) ||
    (c[0] === 'Mishnah' && c.length === 2)
  )
    for (const who of COMMENTATORS) {
      const cand = who + ' on ' + t;
      if (byTitle.has(cand)) wanted.add(cand);
      if (c[0] === 'Mishnah') {
        const bare = who + ' on ' + t.replace(/^Mishnah /, '');
        if (byTitle.has(bare)) wanted.add(bare);
      }
    }
}
const titles = [...wanted].filter((t) => byTitle.has(t));
console.log('books to build', titles.length);
const PREF = [
  'Sefaria Community Translation',
  'The Holy Scriptures A New Translation JPS 1917',
  'Tanakh The Holy Scriptures, published by JPS',
];
// version titles ending in a bracketed language code (for example '[fr]') are translations into other languages
const hasLanguageTag = (v) => /\[[a-z]{2,3}\]\s*$/i.test(v.versionTitle);
// license and source of a version, read from just the head of its file
async function fetchVersionMeta(entry) {
  return (await fetchCached(entry.json_url, { range: 'bytes=0-6000' })) || {};
}

// daf label for an index into a talmud array, 0 gives 1a, 1 gives 1b, 2 gives 2a
const dafLabel = (i) => Math.floor(i / 2) + 1 + (i % 2 ? 'b' : 'a');
// true if the nested structure holds at least one non-empty string
function nonEmpty(v) {
  return typeof v === 'string'
    ? v.length > 0
    : Array.isArray(v)
      ? v.some(nonEmpty)
      : v && typeof v === 'object'
        ? Object.values(v).some(nonEmpty)
        : false;
}
// section outline, [{id, i?, pk?, all?}], id is the label shown and linked, i is the index into the list, pk is the key path into a dict-structured book (including its default empty nodes), all is the whole flat text
function outlineOf(he, en, talmud) {
  const root = he ?? en,
    o = [];
  if (Array.isArray(root)) {
    if (!root.some(Array.isArray)) return nonEmpty(root) ? [{ id: '1', all: 1 }] : [];
    const n = Math.max(he?.length || 0, en?.length || 0);
    for (let i = 0; i < n; i++)
      if (nonEmpty(he?.[i]) || nonEmpty(en?.[i]))
        o.push({ id: talmud ? dafLabel(i) : String(i + 1), i });
    return o;
  }
  (function walkNode(h, e, pk, lp) {
    const keys = [...new Set([...Object.keys(h || {}), ...Object.keys(e || {})])];
    for (const k of keys) {
      const hv = h?.[k],
        ev = e?.[k],
        npk = pk.concat(k),
        nlp = k === '' ? lp : lp.concat(k),
        sample = hv ?? ev;
      if (sample && !Array.isArray(sample) && typeof sample === 'object') {
        walkNode(hv, ev, npk, nlp);
        continue;
      }
      if (!(nonEmpty(hv) || nonEmpty(ev))) continue;
      const label = nlp.join(', ') || 'Text';
      if (Array.isArray(sample) && sample.some(Array.isArray)) {
        const n = Math.max(hv?.length || 0, ev?.length || 0);
        for (let i = 0; i < n; i++)
          if (nonEmpty(hv?.[i]) || nonEmpty(ev?.[i]))
            o.push({ id: label + ', ' + (i + 1), pk: npk, i });
      } else o.push({ id: label, pk: npk });
    }
  })(he, en, [], []);
  return o;
}
const REPAIRS = JSON.parse(fs.readFileSync(path.join(root, 'scripts', 'library-edition-repairs.json'), 'utf8')).titles;
// the marks of the comments in each text, kept until all books are there
const marks = new Map();
function noteMarks(title, text) {
  const found = marksOf(text);
  if (found.size) marks.set(title, found);
}
// hebrew side of a book, the sefaria merged version when there is one, else the first usable version
function keepDrawings(rec, lang, raw, fix = (s) => s) {
  const found = drawingsOf(raw, (s) => fix(clean(s)));
  if (found.length) (rec.drawings ??= {})[lang] = found;
}
async function loadHebrew(entry, rec) {
  const pinned = choosePinnedHebrew(rec.title, entry.he);
  if (pinned) {
    const j = await fetchCached(pinned.json_url);
    rec.heV = validatePinnedHebrew(rec.title, j);
    rec.he = cleanAll(ownNotes(rec.title, j.text));
    keepDrawings(rec, 'he', j.text);
    noteMarks(rec.title, j.text);
    rec.heTitle = j.heTitle || '';
    if (!countSegments(rec.he)) throw new Error('Pinned Hebrew edition empty: ' + rec.title);
    return;
  }
  if (Object.hasOwn(REPAIRS, rec.title)) {
    const repair = REPAIRS[rec.title], files = [];
    for (const e of repairEntries(rec.title, repair, entry.he)) files.push(await fetchCached(e.json_url));
    const built = buildRepair(rec.title, repair, files);
    rec.he = cleanAll(ownNotes(rec.title, built.text));
    keepDrawings(rec, 'he', built.text);
    noteMarks(rec.title, built.text);
    rec.heTitle = files[0].heTitle || '';
    rec.heV = built.heV;
    return;
  }
  const merged = entry.he.find((x) => x.versionTitle === 'merged');
  if (merged) {
    const j = await fetchCached(merged.json_url);
    if (j) {
      rec.he = cleanAll(ownNotes(rec.title, j.text));
      keepDrawings(rec, 'he', j.text);
    noteMarks(rec.title, j.text);
      rec.heTitle = j.heTitle || '';
      const pairs = [];
      for (const x of j.versions || [])
        for (const [t, u] of x.length && Array.isArray(x[0]) ? x : [x]) {
          if (t && !pairs.some((item) => item.title === t)) pairs.push({ title: t, source: u || '' });
        }
      if (!pairs.length) pairs.push({ title: 'merged', source: '' });
      for (const x of pairs) {
        const e = findEdition(entry.he, x.title);
        x.license = statedLicense(x.title, e, e && (await fetchVersionMeta(e)));
      }
      const lic = [...new Set(pairs.map((x) => x.license))];
      rec.heV = {
        title: pairs[0].title,
        license: lic.length === 1 ? lic[0] : lic.join('; '),
        source: pairs[0].source,
      };
      if (pairs.length > 1) {
        rec.heV.mixed = true;
        rec.heV.parts = pairs;
      }
      return;
    }
  }
  const candidates = entry.he.filter((x) => x.versionTitle !== 'merged' && !hasLanguageTag(x));
  const v = candidates[0];
  if (!v) return;
  const j = await fetchCached(v.json_url);
  if (!j) return;
  rec.he = cleanAll(ownNotes(rec.title, j.text));
  keepDrawings(rec, 'he', j.text);
    noteMarks(rec.title, j.text);
  rec.heTitle = j.heTitle || '';
  const m = await fetchVersionMeta(v);
  rec.heV = {
    title: m.versionTitle || v.versionTitle,
    license: (m.license || '').trim(),
    source: m.versionSource || j.versionSource || '',
  };
}
// Count only alignment regressions that the corpus gate checks: English-only slots and
// array/object shape mismatches. Hebrew-only slots are translation coverage, not alignment.
function alignmentMismatches(he, en) {
  let enOnly = 0, shapeDiff = 0;
  const has = (v) => typeof v === 'string' && v.trim() !== '';
  const flatCount = (v) => Array.isArray(v) ? v.reduce((n, x) => n + flatCount(x), 0) : has(v) ? 1 : 0;
  function walk(h, e) {
    const ho = h && typeof h === 'object' && !Array.isArray(h);
    const eo = e && typeof e === 'object' && !Array.isArray(e);
    if (ho || eo) {
      const keys = new Set([...Object.keys(ho ? h : {}), ...Object.keys(eo ? e : {})]);
      for (const k of keys) walk(ho ? h[k] : undefined, eo ? e[k] : undefined);
      return;
    }
    const ha = Array.isArray(h), ea = Array.isArray(e);
    if (ha && ea) {
      for (let i = 0; i < Math.max(h.length, e.length); i++) walk(h[i], e[i]);
    } else if (ha || ea) {
      const arr = ha ? h : e;
      if (h != null && e != null) shapeDiff++;
      if (ea) enOnly += flatCount(arr);
    } else if (!has(h) && has(e)) enOnly++;
  }
  walk(he, en);
  return enOnly + shapeDiff;
}
// english side, of the versions with an allowed license the one covering most of the hebrew wins, open licenses get a small bonus so they win when coverage is close, returns null when no usable version has any text
async function pickEnglish(entry, hebrew, title) {
  const candidates = entry.en
    .filter((x) => x.versionTitle !== 'merged' && !hasLanguageTag(x))
    .sort((a, b) => {
      const pa = PREF.indexOf(a.versionTitle),
        pb = PREF.indexOf(b.versionTitle);
      return (
        (pa < 0 ? 99 : pa) - (pb < 0 ? 99 : pb) || a.versionTitle.localeCompare(b.versionTitle)
      );
    });
  const hebrewCount = hebrew ? countSegments(hebrew) : 0;
  const allowedMismatches = alignmentBaseline[slug(title)]?.mismatched || 0;
  const score = (x) =>
    -x.mismatches * 1000 +
    (hebrewCount ? Math.min(1, x.n / hebrewCount) : x.n ? 1 : 0) +
    (x.open ? 0.05 : 0);
  let best = null,
    tried = 0;
  for (const versionEntry of candidates.slice(0, 14)) {
    const m = await fetchVersionMeta(versionEntry),
      license = (m.license || '').trim(),
      open = OPEN.test(license),
      nc = NC.test(license);
    if (!(open || nc) || (m.language || 'en') === 'he') continue;
    if (++tried > 5) break;
    const j = await fetchCached(versionEntry.json_url);
    if (!j) continue;
    const text = cleanAll(j.text),
      n = countSegments(text);
    const mismatches = alignmentMismatches(hebrew, text);
    if (mismatches > allowedMismatches) continue;
    const cand = {
      text,
      n,
      mismatches,
      open,
      v: {
        title: versionEntry.versionTitle,
        license,
        source: m.versionSource || j.versionSource || '',
        nc,
      },
      heTitle: j.heTitle || '',
      raw: j.text,
    };
    if (!best || score(cand) > score(best)) best = cand;
    if (best.open && best.mismatches === 0 && hebrewCount && best.n / hebrewCount >= 0.9) break;
  }
  return best && best.n ? best : null;
}
// a few books (dict-structured ones) are too big for one file under the cdn limit, so their text moves into texts/b/<slug>.pN.json parts and the main file keeps only the index
function splitIntoParts(rec, title) {
  const keys = Object.keys(rec.he),
    groups = [];
  let current = [],
    size = 0;
  for (const k of keys) {
    const sz = JSON.stringify(rec.he[k]).length + JSON.stringify(rec.en?.[k] || '').length;
    if (size + sz > 12e6 && current.length) {
      groups.push(current);
      current = [];
      size = 0;
    }
    current.push(k);
    size += sz;
  }
  if (current.length) groups.push(current);
  rec.parts = {};
  const heAll = rec.he,
    enAll = rec.en;
  groups.forEach((ks, i) => {
    const name = slug(title) + '.p' + (i + 1);
    const part = { he: {}, en: enAll ? {} : null };
    for (const k of ks) {
      part.he[k] = heAll[k];
      if (enAll && enAll[k] !== undefined) part.en[k] = enAll[k];
      rec.parts[k] = name;
    }
    fs.writeFileSync(path.join(outDir, 'b', name + '.json'), JSON.stringify(part));
  });
  rec.keys = keys;
  rec.he = null;
  rec.en = null;
  rec.hasHe = !!heAll;
  rec.hasEn = !!enAll;
}
async function buildBook(title) {
  const entry = byTitle.get(title);
  if (!entry) return { skip: 'not in export' };
  const file = path.join(outDir, 'b', slug(title) + '.json');
  const schema = await fetchCached(BUCKET + '/schemas/' + encodeURIComponent(title) + '.json');
  const rec = {
    title,
    heTitle: '',
    categories: entry.he[0]?.categories || entry.en[0]?.categories || [],
    he: null,
    en: null,
    heV: null,
    enV: null,
  };
  await loadHebrew(entry, rec);
  rec.he = placeNotes(title, rec.he);
  const english = await pickEnglish(entry, rec.he, title);
  if (english) {
    const guggenheimer = /Guggenheimer/.test(english.v?.title || '');
    rec.en = guggenheimer ? mapStrings(english.text, stripStuckNoteNumbers) : english.text;
    keepDrawings(rec, 'en', english.raw, guggenheimer ? stripStuckNoteNumbers : undefined);
    // the community English of two tractates starts each halacha with its own number, "1:1 ", which the page already shows
    if (/^Tosefta .+ \(Lieberman\)$/.test(title)) rec.en = mapStrings(rec.en, (s) => s.replace(/^\d+:\d+\s+/, ''));
    rec.enV = english.v;
    if (!rec.heTitle) rec.heTitle = english.heTitle;
  }
  if (!rec.he && !rec.en) return { skip: 'no text' };
  rec.addr =
    schema?.schema?.addressTypes?.[0] || (rec.categories.includes('Talmud') ? 'Talmud' : '');
  rec.outline = outlineOf(rec.he, rec.en, rec.addr === 'Talmud');
  let body = JSON.stringify(rec);
  // the limit is in bytes and a Hebrew letter takes two, the Beit Yosef is 16 million letters and 30 million bytes
  if ((body.length > 18e6 || Buffer.byteLength(body) > 24e6) && rec.he && !Array.isArray(rec.he)) {
    splitIntoParts(rec, title);
    body = JSON.stringify(rec);
  }
  fs.writeFileSync(file, body);
  return {
    file: slug(title),
    bytes: body.length,
    he: !!rec.he || !!rec.hasHe,
    en: !!rec.en || !!rec.hasEn,
  };
}
const results = await pool(titles, buildBook);
const built = {};
let total = 0,
  noEn = 0;
const errs = [],
  skips = [];
results.forEach((r, i) => {
  if (r?.error) errs.push([titles[i], r.error]);
  else if (r?.skip) skips.push([titles[i], r.skip]);
  else {
    built[titles[i]] = r.file;
    total += r.bytes;
    if (!r.en) noEn++;
  }
});
// status of every menu entry (and collection volume), so the ui and scripts/maintenance/verify-library.mjs never have to guess
const skipByTitle = new Map(skips);
const unavailable = {};
for (const t of availabilityEntries) {
  const key = menuKey(t.cat, t.group, t.name),
    h = names[t.q];
  const reason = getUnavailableReason({
    lookup: h,
    built,
    children: DIR[key] || h?.children || [],
    skipReason: h?.title ? skipByTitle.get(h.title) : null,
  });
  if (reason) unavailable[key] = reason;
}
// commentators available for each base text ('rashi on genesis' maps to genesis), for the reader commentary panel
const commentaries = {};
for (const t of Object.keys(built)) {
  const base = baseOf(t);
  if (built[base]) (commentaries[base] = commentaries[base] || []).push(t);
}
for (const [base, list] of Object.entries(UNNAMED_BASE))
  if (built[base]) (commentaries[base] = commentaries[base] || []).push(...list.filter((t) => built[t]));
// the line of each comment that is numbered through its section, written once both books are there
let placedBooks = 0;
const idsOf = (rec) => (rec.outline || []).map((o) => o.id);
for (const [base, list] of Object.entries(commentaries)) {
  const baseIds = idsOf(JSON.parse(fs.readFileSync(path.join(outDir, 'b', built[base] + '.json'), 'utf8')));
  for (const t of list) {
    const file = path.join(outDir, 'b', built[t] + '.json'), rec = JSON.parse(fs.readFileSync(file, 'utf8'));
    const at = rec.parts ? null : dafPlaces(t, baseIds, idsOf(rec), rec.he) || commentPlaces(t, base, rec.he, marks.get(base));
    if (!at) continue;
    fs.writeFileSync(file, JSON.stringify({ ...rec, at }));
    placedBooks++;
  }
}
for (const [t, [other, who]] of Object.entries(THROUGH)) {
  if (!built[t] || !built[other]) continue;
  const read = (x) => JSON.parse(fs.readFileSync(path.join(outDir, 'b', built[x] + '.json'), 'utf8'));
  const rec = read(t), at = placesThrough(rec.he, marks.get(other)?.get(who), read(other).at);
  if (at) fs.writeFileSync(path.join(outDir, 'b', built[t] + '.json'), JSON.stringify({ ...rec, at }));
}
console.log('commentaries numbered through the section', placedBooks);
// readable aliases, 'genesis' maps to the hashed file name, so the site can link to texts/b/genesis.json
const aliases = {};
for (const f of Object.values(built)) {
  const a = f.replace(/-[0-9a-f]{6}$/, '');
  if (!aliases[a]) aliases[a] = f;
}
fs.writeFileSync(
  path.join(outDir, 'names.json'),
  JSON.stringify({
    generated: new Date().toISOString(),
    source: 'Sefaria-Export (open dataset)',
    names,
    books: built,
    unavailable,
    commentaries,
    aliases,
  })
);
console.log(
  'unavailable entries',
  Object.keys(unavailable).length,
  '| books with commentaries',
  Object.keys(commentaries).length
);
console.log(
  'books written',
  Object.keys(built).length,
  'size MB',
  (total / 1e6).toFixed(1),
  'without open English',
  noEn,
  'skips',
  skips.length,
  'errors',
  errs.length
);
if (skips.length) console.log('skips', skips.slice(0, 20));
if (errs.length) console.log('errors', errs.slice(0, 20));
