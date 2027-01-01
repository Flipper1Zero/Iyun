// link and label helpers shared by the home page and both readers
(function () {
  'use strict';
  const lib = window.IYUN_LIB;
  if (!lib) return;
  const parashot = [
    ['Bereshit', 1, 6],
    ['Noach', 6, 11],
    ['Lech Lecha', 12, 17],
    ['Vayera', 18, 22],
    ['Chayei Sara', 23, 25],
    ['Toldot', 25, 28],
    ['Vayetzei', 28, 32],
    ['Vayishlach', 32, 36],
    ['Vayeshev', 37, 40],
    ['Miketz', 41, 44],
    ['Vayigash', 44, 47],
    ['Vayechi', 47, 50],
  ];
  const chapters = [
    ['מֵאֵימָתַי · פרק א׳', 'Me’ematai', '2a', '13a'],
    ['הָיָה קוֹרֵא · פרק ב׳', 'Hayah Kore', '13a', '17b'],
    ['מִי שֶׁמֵּתוֹ · פרק ג׳', 'Mi Shemeto', '17b', '26a'],
    ['תְּפִלַּת הַשַּׁחַר · פרק ד׳', 'Tefillat Hashahar', '26a', '30b'],
    ['אֵין עוֹמְדִין · פרק ה׳', 'En Omdim', '30b', '35a'],
    ['כֵּיצַד מְבָרְכִין · פרק ו׳', 'Ketzad Mevarkhim', '35a', '45a'],
    ['שְׁלֹשָׁה שֶׁאָכְלוּ · פרק ז׳', 'Shloshah She’akhlu', '45a', '51b'],
    ['אֵלּוּ דְבָרִים · פרק ח׳', 'Elu Devarim', '51b', '54a'],
    ['הָרוֹאֶה · פרק ט׳', 'Haro’eh', '54a', '64a'],
  ];
  const editions = {
    'Tanach|Bereishit': 'THE ALBERT ‘BERO’ CHEHEBAR A”H EDITION',
    'Talmud|Brachot': 'THE RALPH S. GINDI A”H EDITION',
  };
  function href(book, cat, ref, group) {
    if (cat === 'Talmud')
      return (
        'gemara.html?tractate=' +
        encodeURIComponent(book === 'Brachot' ? 'Berakhot' : book) +
        (ref ? '&daf=' + encodeURIComponent(ref) : '')
      );
    return (
      'book.html?name=' +
      encodeURIComponent(book) +
      '&category=' +
      encodeURIComponent(cat) +
      (ref ? '&ref=' + encodeURIComponent(ref) : '') +
      (group ? '&group=' + encodeURIComponent(group) : '')
    );
  }
  function amudIndex(v) {
    const m = /(\d+)([ab])/.exec(v || '');
    return m ? Number(m[1]) * 2 + (m[2] === 'b' ? 1 : 0) : 4;
  }
  function amudRange(a, b) {
    const out = [];
    for (let i = amudIndex(a); i <= amudIndex(b); i++)
      out.push(Math.floor(i / 2) + (i % 2 ? 'b' : 'a'));
    return out;
  }
  function gemaraTitle(book) {
    return book === 'Brachot' ? 'Berakhot' : book;
  }
  function perekGroupsFromDapim(dapim) {
    const groups = [];
    let current = null;
    (dapim || []).forEach((d) => {
      if (d.perekFirstWord || d.perekOpening) {
        if (current && current.refs.length) groups.push(current);
        current = {
          name: d.runningHead || (d.perekFirstWord || d.perekOpening) + ' פרק',
          refs: [],
        };
      }
      if (!current) current = { name: 'Daf', refs: [] };
      if (d.dafEn) current.refs.push(d.dafEn);
    });
    if (current && current.refs.length) groups.push(current);
    return groups;
  }
  function grouped(ids, book, cat) {
    const valid = new Set(ids);
    if (cat === 'Tanach' && book === 'Bereishit')
      return parashot
        .map(([name, a, b]) => ({
          name,
          refs: Array.from({ length: b - a + 1 }, (_, i) => String(a + i)).filter((x) =>
            valid.has(x)
          ),
        }))
        .filter((g) => g.refs.length);
    if (cat === 'Talmud' && book === 'Brachot')
      return chapters
        .map(([name, _en, a, b]) => ({ name, refs: amudRange(a, b).filter((x) => valid.has(x)) }))
        .filter((g) => g.refs.length);
    return [{ name: cat === 'Talmud' ? 'Daf' : cat === 'Tanach' || cat === 'Mishnah' ? 'Perakim' : 'Sections', refs: ids }];
  }
  const cache = new Map();
  async function fetchJson(url) {
    const r = await fetch(url);
    if (!r.ok) throw new Error('missing ' + url);
    return r.json();
  }
  async function detail(book, cat, group) {
    const key = cat + '|' + group + '|' + book;
    if (cache.has(key)) return cache.get(key);
    const promise = (async () => {
      if (cat === 'Talmud' && book === 'Brachot') {
        const ids = amudRange('2a', '64a');
        return {
          title: book,
          edition: editions[cat + '|' + book],
          groups: grouped(ids, book, cat),
        };
      }
      // the daf index is bavli only, the same title on the yerushalmi shelf needs its own book outline
      if (cat === 'Talmud') {
        const names = await fetchJson('texts/names.json');
        const title = gemaraTitle(book);
        const slug = names.dafs && names.dafs[title];
        if (slug) {
          try {
            const doc = await fetchJson('texts/daf/' + slug + '.json');
            const refs = (doc.dapim || []).map((d) => d.dafEn);
            const groups = perekGroupsFromDapim(doc.dapim);
            return {
              title: book,
              edition: editions[cat + '|' + book] || 'TALMUD BAVLI',
              groups: groups.length ? groups : grouped(refs, book, cat),
            };
          } catch (e) {
            /* fall through to library outline */
          }
        }
      }
      await lib.load();
      const reason = lib.unavailable(cat, group, book);
      if (reason) return { title: book, edition: 'BOOK LIBRARY', unavailable: reason, groups: [] };
      const info = await lib.resolve(cat, book);
      if (!info)
        return { title: book, edition: 'BOOK LIBRARY', unavailable: 'not-in-dataset', groups: [] };
      if (info.collection) {
        const children = window.IYUN_DIRECTORIES?.[key] || info.children || [];
        const parts = (await folderParts())[key];
        return {
          title: book,
          edition: 'BOOK LIBRARY',
          directory: true,
          groups: parts ? parts.groups : [{ name: 'Contents', refs: children }],
          he: parts ? parts.he : {},
        };
      }
      const rec = await lib.book(info.title),
        ids = (rec.outline || []).map((x) => x.id);
      return {
        title: book,
        edition:
          editions[cat + '|' + book] ||
          { Tanach: 'TANACH', Talmud: 'TALMUD BAVLI', 'Talmud Yerushalmi': 'TALMUD YERUSHALMI' }[
            cat
          ] ||
          cat.toUpperCase(),
        groups: grouped(ids, book, cat),
        canonical: info.title,
      };
    })();
    cache.set(key, promise);
    try {
      return await promise;
    } catch (e) {
      cache.delete(key);
      throw e;
    }
  }
  // folder books split into the parts of the work (texts/sections.json, built by build-titles.mjs), fetched once, an empty map when it can't be read so the folder falls back to one list
  let sectionsLoad = null;
  function folderParts() {
    if (!sectionsLoad)
      sectionsLoad = fetch('texts/sections.json')
        .then((r) => (r.ok ? r.json() : {}))
        .catch(() => ({}));
    return sectionsLoad;
  }
  // a volume in a folder is shown without the folder's name in front ("Repentance", not "Mishneh Torah, Repentance") with its hebrew title beside it when the build has one, the full name stays as the link's accessible name
  function fillVolume(el, ref, parent, he) {
    const prefix = parent + ', ';
    const short = ref.startsWith(prefix) ? ref.slice(prefix.length) : ref;
    const heb = he && he[ref] ? (ref.startsWith(prefix) ? he[ref].replace(/^[^,]+,\s*/, '') : he[ref]) : '';
    el.textContent = '';
    const en = document.createElement('span');
    en.textContent = short;
    el.append(en);
    if (heb) {
      const h = document.createElement('span');
      h.className = 'volume-he';
      h.lang = 'he';
      h.dir = 'rtl';
      h.textContent = heb;
      el.append(h);
    }
    if (short !== ref) el.setAttribute('aria-label', ref + (heb ? ', ' + heb : ''));
  }

  // the complete id stays in the link and accessible name, group consecutive numbered sections only
  function partsOf(part) {
    const parts = [];
    for (const ref of part.refs) {
      const match = /^(.+),\s+(\d+[ab]?(?::\d+)*)$/.exec(ref);
      const prefix = match && match[1] !== 'Text' ? match[1] : '';
      if (!parts.length || parts.at(-1).prefix !== prefix)
        parts.push({ name: prefix ? prefix.replace(/;\s+/g, ' · ') : part.name, prefix, refs: [] });
      parts.at(-1).refs.push(ref);
    }
    return parts;
  }

  // the daf reader's library button is a real button, in the book reader it is a link and needs nothing here
  // the unit tests run this file without a page
  const toggle = typeof document !== 'undefined' && document.querySelector('button#readerMenuToggle');
  if (toggle) toggle.addEventListener('click', () => { location.href = 'index.html#library=Talmud'; });

  window.IYUN_NAV = { href, detail, perekGroupsFromDapim, fillVolume, partsOf };
})();
