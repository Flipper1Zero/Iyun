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

  function browse(panel, body) {
    const catalog = window.IYUN_CATALOG;
    const title = window.IYUN_DISPLAY?.title || (s => s);
    const terms = window.IYUN_DISPLAY?.terms || title;
    const node = (tag, value) => {
      const n = document.createElement(tag);
      n.textContent = value || '';
      return n;
    };
    const tabs = node('div'), filter = node('input');
    tabs.id = 'libraryTabs';
    tabs.setAttribute('role', 'group');
    tabs.setAttribute('aria-label', panel.getAttribute('aria-label'));
    tabs.onkeydown = event => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const buttons = Array.from(tabs.children);
      const at = buttons.indexOf(event.target);
      if (at < 0) return;
      const step = getComputedStyle(tabs).direction === 'rtl' ? -1 : 1;
      let to;
      if (event.key === 'Home') to = 0;
      else if (event.key === 'End') to = buttons.length - 1;
      else if (event.key === 'ArrowLeft') to = at - step;
      else if (event.key === 'ArrowRight') to = at + step;
      else return;
      event.preventDefault();
      buttons[(to + buttons.length) % buttons.length].focus();
    };
    filter.type = 'search';
    filter.placeholder = 'Filter this shelf';
    filter.setAttribute('aria-label', filter.placeholder);
    body.removeAttribute('role');
    body.before(tabs, filter);
    let category = /gemara\.html$/.test(location.pathname) ? 'Talmud' : new URLSearchParams(location.search).get('category');
    if (!Object.hasOwn(catalog, category)) category = Object.keys(catalog)[0];
    let serial = 0;
    function list() {
      serial++;
      filter.hidden = false;
      const q = filter.value.trim().toLowerCase();
      body.replaceChildren();
      for (const { group, books } of catalog[category]) {
        const grid = node('div');
        for (const name of books) {
          if (q && !terms(name).toLowerCase().includes(q)) continue;
          const button = node('button', title(name));
          if (lib.unavailable(category, group, name)) {
            button.disabled = true;
            button.append(node('small', 'Not in open library'));
          }
          button.onclick = () => sections(name, group, button);
          grid.append(button);
        }
        if (grid.childElementCount) body.append(node('h3', title(group)), grid);
      }
      if (!body.childElementCount) body.append(node('p', 'No matching books on this shelf.'));
      body.scrollTop = 0;
    }
    async function sections(book, group, opener) {
      const turn = ++serial;
      const top = body.scrollTop;
      const at = Array.from(body.querySelectorAll('button')).indexOf(opener);
      const back = node('button', '‹ ' + title(book)), message = node('p', 'Loading sections…');
      message.setAttribute('role', 'status');
      filter.hidden = true;
      body.replaceChildren(back, message);
      back.focus();
      back.onclick = () => {
        list();
        body.scrollTop = top;
        const original = body.querySelectorAll('button')[at];
        (original && !original.disabled ? original : filter).focus({ preventScroll: true });
      };
      try {
        const data = await detail(book, category, group);
        if (!panel.open || turn !== serial) return;
        if (data.unavailable || !data.groups.length) {
          message.textContent = 'This title is unavailable in the open library.';
          return;
        }
        message.remove();
        for (const part of data.directory ? data.groups : data.groups.flatMap(partsOf)) {
          const grid = node('div');
          if (!data.directory && part.refs.every(r => part.prefix || String(r).length < 7)) grid.className = 'numbers';
          for (const ref of part.refs) {
            const a = node('a');
            if (data.directory) {
              fillVolume(a, ref, book, data.he);
              a.href = href(ref, category, '', group);
            } else {
              const chapter = data.canonical && lib.chapterOf(data.canonical, part.refs, ref);
              a.textContent = chapter ? 'Ch. ' + chapter : part.prefix ? ref.slice(part.prefix.length + 1).trim() : ref;
              a.setAttribute('aria-label', title(book) + ' ' + (chapter ? a.textContent : ref));
              a.href = href(book, category, ref, group);
            }
            grid.append(a);
          }
          body.append(node('h3', part.name), grid);
        }
      } catch {
        if (turn === serial) message.textContent = 'Sections could not load. Go back to try again.';
      }
    }
    function select(key) {
      category = key;
      filter.value = '';
      for (const b of tabs.children) {
        const on = b.dataset.key === key;
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', String(on));
        if (on) b.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
      list();
    }
    for (const key of Object.keys(catalog)) {
      const b = node('button', window.IYUN_I18N?.tab(key) || key);
      b.dataset.key = key;
      b.onclick = () => select(key);
      tabs.append(b);
    }
    filter.oninput = list;
    select(category);
    const turn = serial;
    lib.load().then(() => {
      if (panel.open && turn === serial && !body.contains(document.activeElement)) list();
    }).catch(() => {});
  }
  window.IYUN_NAV = { href, detail, perekGroupsFromDapim, fillVolume, partsOf, browse };
})();
