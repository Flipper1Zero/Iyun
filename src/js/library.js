// local text library: reads the static json built by scripts/build-texts.mjs, no network services are called
(function () {
  'use strict';
  const lib = { store: null, books: new Map(), parts: new Map() };
  const ALIAS = { Tzefaniah: 'Zephaniah' };
  lib.queryFor = function (cat, name) {
    return (
      ALIAS[name] ||
      (cat === 'Mishnah'
        ? 'Mishnah ' + name
        : cat === 'Tosefta'
          ? 'Tosefta ' + name
          : cat === 'Talmud Yerushalmi'
            ? 'Jerusalem Talmud ' + (name === 'Brachot' ? 'Berakhot' : name)
            : name)
    );
  };
  async function json(url) {
    const r = await fetch(url);
    if (!r.ok)
      throw Error(
        r.status === 404
          ? 'This text is not in the local library. Build it with: node scripts/build-texts.mjs'
          : 'Could not load ' + url
      );
    return r.json();
  }
  lib.names = null; // set once texts/names.json has loaded
  lib.load = function () {
    return (
      lib.store ||
      (lib.store = json('texts/names.json').then(function (s) {
        lib.names = s;
        return s;
      }).catch(function (error) {
        lib.store = null;
        throw error;
      }))
    );
  };
  // why a menu entry cannot be opened ('' when it can): "not-in-dataset", "no-volumes-in-dataset", "no-text-in-dataset"
  lib.unavailable = function (category, group, name) {
    return lib.names && lib.names.unavailable
      ? lib.names.unavailable[category + '|' + group + '|' + name] || ''
      : '';
  };
  // commentators built for a base text, like "genesis" -> ["rashi on genesis", "ramban on genesis", ...]
  lib.commentaries = function (title) {
    return lib.names && lib.names.commentaries ? lib.names.commentaries[title] || [] : [];
  };
  // how many chapters each Bavli tractate has
  const PERAKIM = { Berakhot: 9, Shabbat: 24, Eruvin: 10, Pesachim: 10, 'Rosh Hashanah': 4, Yoma: 8, Sukkah: 5, Beitzah: 5, Taanit: 4, Megillah: 4, 'Moed Katan': 3, Chagigah: 3, Yevamot: 16, Ketubot: 13, Nedarim: 11, Nazir: 9, Sotah: 9, Gittin: 9, Kiddushin: 4, 'Bava Kamma': 10, 'Bava Metzia': 10, 'Bava Batra': 10, Sanhedrin: 11, Makkot: 3, Shevuot: 8, 'Avodah Zarah': 5, Horayot: 3, Zevachim: 14, Menachot: 13, Chullin: 12, Bekhorot: 9, Arakhin: 9, Temurah: 7, Keritot: 6, Meilah: 6, Tamid: 7, Niddah: 10 };
  // the source numbers the chapters of the Rosh, the Yerushalmi and the minor tractates 1a, 1b, 2a..., as if they were amudim. -> the chapter an id stands for, or 0 when the ids are real pages (a daf, or a page of the Rif or of a gloss on it). the ids themselves stay, saved places and links use them
  lib.chapterOf = function (title, ids, id) {
    const at = (x) => {
      const m = /^(\d{1,3})([ab])$/.exec(x);
      return m ? (m[1] - 1) * 2 + (m[2] === 'b' ? 2 : 1) : 0;
    };
    // there is no 1a or 1b in the Bavli
    if (!at(id) || !(ids.includes('1a') || ids.includes('1b')) || /^Rif |^Hagahot (HaBach|Chavot Yair|MeAlfas Yashan) on /.test(title) || title === 'Rabbeinu Yonah on Berakhot') return 0;
    if (!/Jerusalem Talmud|Tractate |Avot D/.test(title)) {
      const base = / on (?:.* on )?(.+)$/.exec(title);
      if (!base || !(Math.max(...ids.map(at)) <= PERAKIM[base[1]])) return 0;
    }
    return at(id);
  };
  // the category, group and menu name a library title is listed under ("Mishnah Berakhot" -> Mishnah, Zeraim, Brachot), so a link made from a stored title is the one the library itself uses. needs the names list and the catalog, null when either is missing or the title is on no menu
  let places = null;
  lib.catalogPlace = function (title) {
    const s = lib.names,
      catalog = window.IYUN_CATALOG;
    if (!s || !catalog) return null;
    if (!places) {
      places = new Map();
      const put = (category, group, name) => {
        const hit = s.names[lib.queryFor(category, name)],
          own = lib.queryFor(category, name),
          full = hit && !hit.missing ? hit.title : s.books[own] ? own : s.books[name] ? name : '';
        // Shekalim stands on the Bavli's menu too, but it is the Yerushalmi's book
        if (category === 'Talmud' && /^Jerusalem Talmud /.test(full)) return;
        if (full && !places.has(full)) places.set(full, { category, group, name });
      };
      for (const category in catalog) for (const g of catalog[category]) g.books.forEach((name) => put(category, g.group, name));
      for (const [key, kids] of Object.entries(window.IYUN_DIRECTORIES || {})) {
        const [category, group] = key.split('|');
        kids.forEach((name) => put(category, group, name));
      }
    }
    return places.get(title) || null;
  };
  // -> {title} | {collection:true,children:[...]} | null
  lib.resolve = async function (category, name) {
    const s = await lib.load(),
      hit = s.names[lib.queryFor(category, name)];
    if (hit && !hit.missing) return hit;
    // "Mishnah Berakhot" is only a book title (the names list has "Mishnah Brachot"), so try the category's own title before the bare name, which for Berakhot is the Bavli
    const own = lib.queryFor(category, name);
    if (own !== name && s.books[own]) return { title: own };
    if (s.books[name]) return { title: name };
    return null;
  };
  lib.hasBook = async function (title) {
    return !!(await lib.load()).books[title];
  };
  // Share in-flight and successful requests, but allow a failed request to be retried.
  function cached(map, key, load) {
    if (!map.has(key)) {
      const pending = Promise.resolve().then(load).catch(error => {
        if (map.get(key) === pending) map.delete(key);
        throw error;
      });
      map.set(key, pending);
    }
    return map.get(key);
  }
  lib.book = async function (title) {
    const s = await lib.load();
    if (!s.books[title]) throw Error('This title is not in the open text library.');
    return cached(lib.books, title, () => json('texts/b/' + s.books[title] + '.json'));
  };
  // Keep verse-aligned nesting; old builds and saved offline books use the full-book path.
  function chapters(node) {
    return Array.isArray(node) ? node : node && Array.isArray(node['']) ? node[''] : null;
  }
  lib.commentaryChapter = async function (title, index) {
    if (!Number.isSafeInteger(index) || index < 0) throw Error('Invalid chapter');
    const names = await lib.load();
    if (!names.books[title]) throw Error('Commentary unavailable');
    const file = names.commentaryChapters?.[title]?.[index];
    if (typeof file === 'string' && /^[a-z0-9_-]+\.[0-9]+\.[0-9a-f]{64}\.json$/i.test(file)) {
      try {
        return await cached(lib.parts, 'commentary:' + file, () => json('texts/chapters/' + file));
      } catch (error) {
        // An offline pack may have the original book but not the new shard.
      }
    }
    const rec = await lib.book(title);
    return { he: chapters(rec.he)?.[index] ?? null, en: chapters(rec.en)?.[index] ?? null,
      heV: rec.heV, enV: rec.enV, drawings: rec.drawings, at: Array.isArray(rec.at) ? rec.at[index] : rec.at, first: rec.outline?.[0]?.id };
  };
  // typed links for a book (texts/related/<slug>.json, see scripts/build-related.mjs), or null when there is none
  lib.related = async function (title) {
    const s = await lib.load();
    if (!s.books[title]) return null;
    if (!lib.relatedShards) lib.relatedShards = new Map();
    return cached(lib.relatedShards, title, async () => {
      const r = await fetch('texts/related/' + s.books[title] + '.json');
      if (r.status === 404) return null;
      if (!r.ok) throw Error('Could not load related sources');
      return r.json();
    });
  };
  async function part(name) {
    return cached(lib.parts, name, () => json('texts/b/' + name + '.json'));
  }
  function flat(v, out = []) {
    if (typeof v === 'string') {
      if (v) out.push(v);
    } else if (Array.isArray(v)) v.forEach((x) => flat(x, out));
    return out;
  }
  function at(node, pk) {
    let n = node;
    for (const k of pk) {
      if (n == null) return undefined;
      n = n[k];
    }
    return n;
  }
  // -> {he:[strings], en:[strings]} for one outline item
  lib.section = async function (rec, item) {
    // flattening each side dropped empty slots, so a verse missing on one side slid every later english line up against the wrong hebrew, `pairs` keeps the slots
    async function node(lang) {
      let root = rec[lang];
      if (item.pk && rec.parts) {
        const p = await part(rec.parts[item.pk[0]]);
        root = p[lang];
      }
      if (root == null) return undefined;
      let n = item.all ? root : item.pk ? at(root, item.pk) : root;
      if (item.i != null) n = n?.[item.i];
      return n;
    }
    const heNode = await node('he'),
      enNode = await node('en'),
      pairs = lib.pair(heNode, enNode);
    // he and en follow the same slots as pairs, so line N is the same line for the reader, a cite, a reference check and a preview. a side with no text at all stays empty
    const he = pairs.some((p) => p.he) ? pairs.map((p) => p.he) : [],
      en = pairs.some((p) => p.en) ? pairs.map((p) => p.en) : [];
    return { he, en, pairs, starts: lib.starts(heNode, enNode), places: lib.places(heNode, enNode) };
  };
  // lines of the two sides paired by their place in the source, a slot empty on one side is paired with the other side's line instead of shifting everything after it, slots empty on both sides are dropped
  lib.pair = function (h, e, out = []) {
    const ha = Array.isArray(h),
      ea = Array.isArray(e);
    if (ha && ea) {
      const n = Math.max(h.length, e.length);
      for (let i = 0; i < n; i++) lib.pair(h[i], e[i], out);
    } else if (ha || ea) {
      const hs = flat(h),
        es = flat(e),
        n = Math.max(hs.length, es.length);
      for (let i = 0; i < n; i++) out.push({ he: hs[i] || '', en: es[i] || '' });
    } else {
      const hs = typeof h === 'string' ? h : '',
        es = typeof e === 'string' ? e : '';
      if (hs || es) out.push({ he: hs, en: es });
    }
    return out;
  };
  // where each line of lib.pair stands in its chapter, [2, 0] for the first line of the third halachah. a commentary is divided the same way, so its comments are found by this and not by the count of lines
  lib.places = function (h, e, path = [], out = []) {
    const leaves = (v, p, list) => {
      if (Array.isArray(v)) v.forEach((x, i) => leaves(x, [...p, i], list));
      else if (typeof v === 'string' && v) list.push(p);
      return list;
    };
    if (Array.isArray(h) && Array.isArray(e)) {
      for (let i = 0, n = Math.max(h.length, e.length); i < n; i++) lib.places(h[i], e[i], [...path, i], out);
    } else {
      const a = leaves(h, path, []),
        b = leaves(e, path, []);
      out.push(...(a.length >= b.length ? a : b));
    }
    return out;
  };
  // a chapter that is itself divided (a chapter of the yerushalmi into its halachos): the line each division starts at, null when the chapter is plain lines
  lib.starts = function (h, e) {
    const inner = (v) => Array.isArray(v) && v.some(Array.isArray);
    if (!inner(h) && !inner(e)) return null;
    const out = [];
    let line = 0;
    for (let i = 0, n = Math.max(h?.length || 0, e?.length || 0); i < n; i++) {
      out.push(line);
      line += lib.pair(h?.[i], e?.[i]).length;
    }
    out.push(line);
    return out;
  };
  // the line of "2:5" (halachah 2, line 5 in it) in a divided chapter, 1 for the first, 0 when the chapter has no such halachah. a line past the end of the halachah gives its first line
  // an exact lookup lets readers distinguish an unavailable line from a request for the opening line
  lib.lineOf = function (starts, spot, exact = false) {
    const m = /^(\d{1,3})(?::(\d{1,4}))?$/.exec(spot || ''),
      from = m && starts ? starts[m[1] - 1] : undefined,
      to = m && starts ? starts[m[1]] : undefined;
    if (!(to > from)) return 0;
    const line = from + (Number(m[2]) || 1);
    if (exact && (line > to || Number(m[2]) === 0)) return 0;
    return line <= to ? line : from + 1;
  };
  // the drawings of a line, an element to put under it, or null. they are kept by the text of their line (scripts/lib/drawings.mjs)
  lib.drawing = function (rec, lang, text) {
    const found = text && rec?.drawings?.[lang]?.find((d) => d[0] === text);
    return found ? lib.pictures(found[1]) : null;
  };
  lib.pictures = function (list) {
    const box = document.createElement('div');
    box.className = 'text-drawings';
    list.forEach((src) => {
      // only pictures that are in the library file itself, never an address
      const inside = /^data:image\/(png|jpe?g|gif);base64,/.test(src),
        one = document.createElement(inside ? 'img' : 'p');
      if (inside) {
        one.src = src;
        one.alt = 'Drawing from this edition';
      } else one.textContent = 'This edition has a drawing here that is not shown.';
      box.append(one);
    });
    return box;
  };
  lib.licenseText = function (v, fallback) {
    if (!v) return fallback;
    const l = !v.license || /^unknown$/i.test(v.license) ? 'license not stated' : v.license;
    // a part from another edition under its own license is named too, a BY license asks for it
    const others = (v.parts || []).slice(1).filter((p) => /BY/.test(p.license || '') && p.license !== v.parts[0].license);
    return v.title + ' (' + l + ')' + (others.length ? ', with ' + others.map((p) => p.title + (/wikisource\.org/.test(p.source || '') ? ', Wikisource' : '') + ' (' + p.license + ')').join(', ') : '');
  };
  // daily calendar (built from open data): daf yomi by date, weekly parasha by saturday
  lib.calendar = async function () {
    try {
      return await json('texts/calendar.json');
    } catch {
      return null;
    }
  };
  window.IYUN_LIB = lib;
})();
