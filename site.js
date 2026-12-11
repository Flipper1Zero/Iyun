// Home page script: app tiles, the library overlay, site search,
// the Daf Yomi and weekly parasha links, and the sign in / sign up dialog.
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const catalog = window.IYUN_CATALOG || {};
  // Inline SVG paths for the app tiles, drawn in a 40x40 box.
  const icons = {
    markup:
      '<circle cx="20" cy="20" r="16"/><path d="M13 28V18a2 2 0 014 0V9a2 2 0 014 0v8a2 2 0 014 0v1a2 2 0 014 0v8c0 5-4 8-9 8h-2c-4 0-7-2-9-6l-2-4a2 2 0 013-3l3 3"/>',
    sync: '<path d="M33 14A14 14 0 008 17m2-9-2 9 9-2M7 26a14 14 0 0025-4m-2 10 2-10-9 2"/><path d="m17 15 9 5-9 5z"/>',
    punctuate:
      '<path d="M20 7c-6 0-9 4-9 10s4 9 9 9c2 0 4-.5 6-2-2 7-7 10-13 11 12 0 20-10 20-19 0-6-5-9-13-9z"/>',
    chavruta:
      '<circle cx="15" cy="15" r="7"/><circle cx="29" cy="16" r="6"/><path d="M2 35c1-8 6-12 13-12s12 4 13 12M26 24c6 0 11 4 12 11"/>',
    flowcharts:
      '<rect x="15" y="3" width="10" height="9" rx="1"/><rect x="3" y="28" width="10" height="9" rx="1"/><rect x="15" y="28" width="10" height="9" rx="1"/><rect x="27" y="28" width="10" height="9" rx="1"/><path d="M20 12v9M8 28v-7h24v7M20 21v7"/>',
    media: '<rect x="2" y="5" width="36" height="30" rx="4"/><path d="m16 12 13 8-13 8z"/>',
    live: '<circle cx="20" cy="20" r="16"/><path d="m22 8-9 14h8l-3 10 11-16h-9z"/>',
    notes: '<path d="M10 5h21v30l-10.5-7L10 35z"/>',
    networks:
      '<circle cx="20" cy="20" r="5"/><circle cx="20" cy="4" r="2"/><circle cx="20" cy="36" r="2"/><circle cx="4" cy="20" r="2"/><circle cx="36" cy="20" r="2"/><circle cx="8" cy="8" r="2"/><circle cx="32" cy="8" r="2"/><circle cx="8" cy="32" r="2"/><circle cx="32" cy="32" r="2"/><path d="M20 6v9m0 10v9M6 20h9m10 0h9M9 9l8 8m6 6 8 8M31 9l-8 8m-6 6-8 8"/>',
  };
  const appInfo = [
    ['markup', 'Markup', 'Explore semantic structure and mark text'],
    ['sync', 'Audio sync', 'Link audio to a passage'],
    ['punctuate', 'Punctuation', 'Add your punctuation'],
    ['chavruta', 'Chavruta', 'Keep discussion beside the text'],
    ['flowcharts', 'Flowcharts', 'Follow the argument visually'],
    ['media', 'Media', 'Attach a media link to a passage'],
    ['live', 'Live', 'Follow a group member through a text'],
    ['networks', 'Chaburahs', 'Private learning groups'],
    ['notes', 'Notes', 'Keep your learning notes'],
  ];
  // Chavruta, Live and Networks all live on the chavruta page; the rest are tools inside the daf reader.
  function appHref(id) {
    if (id === 'notes') return 'notes.html';
    return id === 'chavruta' || id === 'live' || id === 'networks'
      ? 'chavruta.html'
      : 'gemara.html?daf=2a&tool=' + id;
  }
  appInfo.forEach(([id, name, description]) => {
    const svg = '<svg viewBox="0 0 40 40" aria-hidden="true">' + icons[id] + '</svg>';
    const hero = document.createElement('a');
    hero.className = 'hero-app';
    hero.href = appHref(id);
    hero.innerHTML = svg + '<span>' + name + '</span>';
    $('heroApps').append(hero);
    const card = document.createElement('a');
    card.className = 'app-card';
    card.id = id === 'networks' ? 'groups' : id;
    card.href = appHref(id);
    card.innerHTML =
      '<span class="app-card-icon">' +
      svg +
      '</span><strong>' +
      name +
      '</strong><small>' +
      description +
      '</small>';
    $('appCards').append(card);
  });
  // learning progress from progress.js
  // home page offers to continue where the reader stopped, talmud tab shows how far each tractate has gone
  const progress = window.IYUN_PROGRESS;
  function resumeLink(className) {
    const last = latestVisit();
    if (!last) return null;
    const a = document.createElement('a');
    a.className = className;
    a.href = progress.visitHref(last);
    const kicker = document.createElement('span');
    kicker.className = 'resume-kicker';
    kicker.textContent = window.IYUN_I18N?.t('home.resume','Continue learning') || 'Continue learning';
    const strong = document.createElement('strong');
    strong.textContent = last.title + ' ' + last.ref;
    a.append(kicker, strong);
    if (last.kind !== 'daf') return a;
    const sum = progress.summary(last.title);
    // Show real progress, including zero learned, once the reader knows the total.
    if (sum.total > 0) {
      const bar = document.createElement('span');
      bar.className = 'progress-mini';
      bar.setAttribute('role', 'progressbar');
      bar.setAttribute('aria-label', last.title + ' progress');
      bar.setAttribute('aria-valuemin', '0');
      bar.setAttribute('aria-valuemax', String(sum.total));
      bar.setAttribute('aria-valuenow', String(sum.learned));
      const description = sum.learned + ' of ' + sum.total + ' amudim learned';
      bar.setAttribute('aria-valuetext', description);
      const fill = document.createElement('span');
      fill.style.width = (sum.learned / sum.total * 100) + '%';
      bar.append(fill);
      const small = document.createElement('small');
      small.textContent = description;
      a.append(bar, small);
    }
    return a;
  }
  // Combine older Gemara history (including synced resume) with new sefer visits.
  function latestVisit() {
    if (!progress) return null;
    const local = progress.history()[0];
    const last = progress.last();
    const synced = last ? {kind:'daf',title:last.title,ref:last.daf,at:Number(last.at)||0} : null;
    return local && (!synced || local.at >= synced.at) ? local : synced;
  }
  function recentRow(skip) {
    if (!progress) return null;
    const old = progress.recent().map(r=>({kind:'daf',title:r.title,ref:r.daf,at:0}));
    const list = [...progress.history(),...old].filter((r,i,all) =>
      (!skip || progress.visitKey(r) !== progress.visitKey(skip)) &&
      all.findIndex(v=>progress.visitKey(v)===progress.visitKey(r))===i
    );
    if (!list.length) return null;
    const row = document.createElement('nav');
    row.className = 'recent-row';
    row.setAttribute('aria-label', 'Recently opened');
    const label = document.createElement('span');
    label.textContent = window.IYUN_I18N?.t('home.recent','Recent') || 'Recent';
    row.append(label);
    list.slice(0, 5).forEach((r) => {
      const a = document.createElement('a');
      a.href = progress.visitHref(r);
      a.textContent = r.title + ' ' + r.ref;
      row.append(a);
    });
    return row;
  }
  function renderResume() {
    const link = resumeLink('resume-card');
    const recents = recentRow(latestVisit());
    $('resumeSlot').replaceChildren(...(link ? [link] : []), ...(recents ? [recents] : []));
  }
  renderResume();
  window.addEventListener('iyun:history', renderResume);
  window.addEventListener('storage', e => {
    if (!e.key || e.key === 'iyun.reading-history.v1' || e.key === 'iyun.recent.v1' || e.key.startsWith('iyun.progress.')) renderResume();
  });
  window.addEventListener('iyun:lang', renderResume);
  window.addEventListener('iyun:progress', () => {
    renderResume();
    if (!$('library').hidden && !selected) renderGroups();
  });
  // The library overlay shows one category at a time; `selected` is the open book, if any.
  let category = 'Tanach',
    selected = null;
  // Yerushalmi is reached through the Talmud tab's Bavli/Yerushalmi switch, not its own tab.
  const tabs = Object.keys(catalog).filter((x) => x !== 'Talmud Yerushalmi');
  function openLibrary(cat) {
    category = cat || category;
    $('library').hidden = false;
    $('menuToggle').setAttribute('aria-expanded', 'true');
    renderTabs();
    renderGroups();
    document.body.style.overflow = 'hidden';
  }
  function closeLibrary() {
    $('library').hidden = true;
    $('menuToggle').setAttribute('aria-expanded', 'false');
    document.body.style.overflow = '';
  }
  function renderTabs() {
    $('libraryTabs').replaceChildren();
    tabs.forEach((tab) => {
      const b = document.createElement('button');
      b.textContent = window.IYUN_I18N ? window.IYUN_I18N.tab(tab) : tab;
      b.className =
        tab === category || (tab === 'Talmud' && category === 'Talmud Yerushalmi') ? 'active' : '';
      b.setAttribute('aria-pressed', String(b.className === 'active'));
      b.onclick = () => {
        category = tab;
        selected = null;
        renderTabs();
        renderGroups();
      };
      $('libraryTabs').append(b);
    });
  }
  function renderGroups() {
    const root = $('libraryBody');
    root.replaceChildren();
    if (category.startsWith('Talmud')) root.append(talmudSubtabs());
    if (category === 'Talmud') {
      const resume = resumeLink('resume-row');
      if (resume) root.append(resume);
    }
    const filter=document.createElement('input');filter.type='search';filter.className='library-filter';filter.placeholder='Filter this collection';filter.setAttribute('aria-label','Filter current collection');
    const groups=bookGroups();root.append(filter,groups);
    filter.addEventListener('input',()=>{const q=normalizeQuery(filter.value);groups.querySelectorAll('.book-group').forEach(g=>{g.querySelectorAll('.book-button').forEach(b=>{b.hidden=!!q&&!normalizeQuery(b.textContent).includes(q);});g.hidden=![...g.querySelectorAll('.book-button')].some(b=>!b.hidden);});});
    // Book names load lazily. Redraw once they arrive so titles that are not in the open library get marked.
    if (!window.IYUN_LIB.names)
      window.IYUN_LIB.load()
        .then(() => {
          if (!$('library').hidden && !selected) renderGroups();
        })
        .catch(() => {});
  }
  // The Talmud tab has a Bavli / Yerushalmi switch in place of its own tab.
  function talmudSubtabs() {
    const sub = document.createElement('div');
    sub.className = 'library-subtabs';
    ['Bavli', 'Yerushalmi'].forEach((label, i) => {
      const b = document.createElement('button');
      b.textContent = label;
      b.className =
        (i === 0 && category === 'Talmud') || (i === 1 && category === 'Talmud Yerushalmi')
          ? 'active'
          : '';
      b.onclick = () => {
        category = i === 0 ? 'Talmud' : 'Talmud Yerushalmi';
        selected = null;
        renderTabs();
        renderGroups();
      };
      sub.append(b);
    });
    return sub;
  }
  function bookGroups() {
    const wrap = document.createElement('div');
    wrap.className = 'book-groups';
    (catalog[category] || []).forEach((group) => {
      const col = document.createElement('div');
      col.className = 'book-group';
      const h = document.createElement('h2');
      h.textContent = group.group;
      col.append(h);
      group.books.forEach((book) => col.append(bookButton(book, group.group)));
      wrap.append(col);
    });
    return wrap;
  }
  function bookButton(book, groupName) {
    const b = document.createElement('button');
    b.className = 'book-button';
    b.textContent = book;
    // Titles in the public menu that the open dataset does not contain are marked, so they are not dead links.
    if (window.IYUN_LIB.unavailable(category, groupName, book)) {
      b.classList.add('unavailable');
      b.title = 'Not in the open text library';
      b.setAttribute('aria-label', book + ' (not in the open text library)');
      const s = document.createElement('small');
      s.className = 'na';
      s.textContent = 'not in open library';
      b.append(s);
    }
    if (category === 'Talmud' && progress) {
      const bar = progress.miniBar(progress.titleFor(book));
      if (bar) b.append(bar);
    }
    b.onclick = () => showBook(book, groupName);
    return b;
  }
  function bookTarget(book, cat, ref, group) {
    if (cat === 'Talmud')
      return (
        'gemara.html?tractate=' +
        encodeURIComponent(book) +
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
  // Dates are compared as local calendar days, not UTC, so the daf changes at local midnight.
  function localIsoDate(d) {
    return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  }
  function linkTodaysDaf(cal, today) {
    const dayIndex = Math.round((Date.parse(localIsoDate(today)) - Date.parse(cal.start)) / 864e5),
      dafRef = cal.daf[dayIndex];
    if (!dafRef) return;
    const mishnah = /^Mishnah (.*?)\s+\d+:/.exec(dafRef),
      daf = mishnah ? null : /^(.*?)\s+(\d+)([ab])?$/.exec(dafRef);
    if (mishnah) {
      $('todayDaf').href = bookTarget(mishnah[1], 'Mishnah');
      $('todayDaf').title = 'Daf Yomi: ' + dafRef;
    } else if (daf) {
      $('todayDaf').href = bookTarget(daf[1], 'Talmud', daf[2] + (daf[3] || 'a'));
      $('todayDaf').title = 'Daf Yomi: ' + dafRef;
    }
  }
  function linkWeeklyParasha(cal, today) {
    // The parasha is keyed by the Shabbat that ends the current week.
    const shabbat = new Date(today);
    shabbat.setDate(shabbat.getDate() + ((6 - shabbat.getDay() + 7) % 7));
    const parasha = cal.parasha[localIsoDate(shabbat)];
    if (!parasha?.ref) return;
    const m = /^(.*?)\s+(\d+)/.exec(parasha.ref);
    if (m) {
      $('weeklyParasha').href = 'daf-yomi.html#shnayimMikra';
      $('weeklyParasha').title = 'Weekly Parasha: ' + (parasha.name || parasha.ref);
    }
  }
  (async () => {
    // Weekly Parasha and Today's Daf come from a static calendar built from open data (texts/calendar.json).
    const cal = await window.IYUN_LIB.calendar();
    if (!cal) return;
    const today = new Date();
    linkTodaysDaf(cal, today);
    linkWeeklyParasha(cal, today);
    const index = Math.round((Date.parse(localIsoDate(today)) - Date.parse(cal.start)) / 864e5);
    const mishnahRef = cal.mishnah?.[index];
    const dafRef = cal.daf?.[index];
    if (mishnahRef) {
      $('homeMishnahRef').textContent = mishnahRef;
      const match = /^Mishnah (.+?) (\d+):/.exec(mishnahRef);
      if (match && window.IYUN_BOOK_CITE) {
        const hit = window.IYUN_BOOK_CITE.parseBookCite('Mishnah ' + match[1] + ' ' + match[2], catalog, window.IYUN_DAF_JUMP);
        if (hit) $('homeMishnah').href = bookTarget(hit.name, hit.category, match[2], hit.group);
      }
    }
    if (dafRef) $('homeDafRef').textContent = dafRef;
    const shabbat = new Date(today);
    shabbat.setDate(shabbat.getDate() + ((6 - shabbat.getDay() + 7) % 7));
    const parasha = cal.parasha?.[localIsoDate(shabbat)];
    if (parasha?.name || parasha?.ref) $('homeParashaRef').textContent = parasha.name || parasha.ref;
  })().catch(() => {});
  // Builds the book detail panel. The caller fills in the edition, sections and note once the lookup returns.
  function bookDetailPanel(book) {
    const detail = document.createElement('div');
    detail.className = 'book-detail';
    const back = document.createElement('button');
    back.className = 'detail-back';
    back.textContent = '‹ ' + category;
    back.onclick = renderGroups;
    const edition = document.createElement('div');
    edition.className = 'edition';
    edition.textContent = 'BOOK LIBRARY';
    const flourish = document.createElement('div');
    flourish.className = 'detail-flourish';
    flourish.textContent = '❧';
    const title = document.createElement('h2');
    title.textContent = book.toUpperCase();
    const sections = document.createElement('div');
    sections.className = 'detail-sections';
    const note = document.createElement('p');
    note.className = 'detail-note';
    note.textContent = 'Loading sections…';
    detail.append(back, edition, flourish, title, flourish.cloneNode(true), sections, note);
    return { detail, edition, sections, note };
  }
  // One heading and its grid of links. A directory entry links to whole books, otherwise to sections of this book.
  // in a tractate the learned amudim are marked, and in checklist mode the cells turn into buttons that mark an amud learned (or not) instead of opening it
  function sectionBlock(part, book, group, directory, checklist) {
    const block = document.createElement('section');
    block.className = 'detail-section';
    const h = document.createElement('h3');
    h.textContent = part.name;
    block.append(h);
    const grid = document.createElement('div');
    grid.className = 'detail-grid';
    const tractate =
      !directory && category === 'Talmud' && progress ? progress.titleFor(book) : null;
    part.refs.forEach((ref) => {
      const learned = !!tractate && progress.isLearned(tractate, ref);
      let cell;
      if (checklist && tractate) {
        cell = document.createElement('button');
        cell.type = 'button';
        cell.setAttribute('aria-pressed', String(learned));
        cell.onclick = () => {
          const on = progress.toggle(tractate, ref).learned[ref];
          cell.setAttribute('aria-pressed', String(!!on));
          cell.classList.toggle('learned', !!on);
          updateDetailProgress(tractate);
        };
      } else {
        cell = document.createElement('a');
        cell.href = directory
          ? bookTarget(ref, category, null, group)
          : bookTarget(book, category, ref, group);
        if (learned) cell.setAttribute('aria-label', ref + ', learned');
      }
      cell.textContent = ref;
      cell.classList.toggle('learned', learned);
      grid.append(cell);
    });
    block.append(grid);
    return block;
  }
  // summary line at the top of a tractate: a bar, a count, a resume link + the checklist switch
  function detailProgress(tractate, total, onChecklist) {
    progress.setTotal(tractate, total);
    const box = document.createElement('div');
    box.className = 'detail-progress';
    box.id = 'detailProgress';
    const text = document.createElement('span');
    text.className = 'detail-progress-text';
    const track = document.createElement('span');
    track.className = 'progress-mini wide';
    track.setAttribute('role', 'progressbar');
    track.setAttribute('aria-label', tractate + ' progress');
    track.setAttribute('aria-valuemin', '0');
    track.setAttribute('aria-valuemax', '100');
    track.append(document.createElement('span'));
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'detail-checklist';
    toggle.setAttribute('aria-pressed', 'false');
    toggle.textContent = 'Checklist';
    toggle.title = 'Mark amudim as learned by hand';
    toggle.onclick = () => {
      const on = toggle.getAttribute('aria-pressed') !== 'true';
      toggle.setAttribute('aria-pressed', String(on));
      toggle.textContent = on ? 'Done' : 'Checklist';
      onChecklist(on);
    };
    box.append(track, text, toggle);
    const last = progress.last();
    if (last && last.title === tractate) {
      const resume = document.createElement('a');
      resume.className = 'detail-resume';
      resume.href = progress.href(last.title, last.daf);
      resume.textContent = 'Continue at ' + last.daf;
      box.append(resume);
    }
    return box;
  }
  function updateDetailProgress(tractate) {
    const box = $('detailProgress');
    if (!box) return;
    const sum = progress.summary(tractate);
    box.querySelector('.detail-progress-text').textContent =
      sum.learned + ' of ' + sum.total + ' amudim learned · ' + sum.percent + '%';
    const track = box.querySelector('.progress-mini');
    track.setAttribute('aria-valuenow', String(sum.percent));
    track.firstChild.style.width = sum.percent + '%';
  }
  async function showBook(book, group) {
    selected = book;
    const root = $('libraryBody');
    root.replaceChildren();
    const panel = bookDetailPanel(book);
    root.append(panel.detail);
    try {
      const result = await window.IYUN_NAV.detail(book, category, group);
      // The user may have chosen another book or category while this one was loading.
      if (selected !== book) return;
      panel.edition.textContent = result.edition;
      if (result.unavailable) {
        panel.note.textContent =
          'This title is unavailable here because it is not in the open text library.';
        return;
      }
      const drawSections = (checklist) =>
        panel.sections.replaceChildren(
          ...result.groups.map((part) =>
            sectionBlock(part, book, group, result.directory, checklist)
          )
        );
      drawSections(false);
      if (category === 'Talmud' && !result.directory && progress) {
        // progress is saved under the librarys title, which needs the name list
        await window.IYUN_LIB.load().catch(() => {});
        if (selected !== book) return;
        const tractate = progress.titleFor(book),
          total = result.groups.reduce((n, part) => n + part.refs.length, 0);
        panel.sections.before(detailProgress(tractate, total, drawSections));
        updateDetailProgress(tractate);
        if (window.IYUN_PACKS) panel.sections.before(window.IYUN_PACKS.control(tractate));
      }
      panel.note.textContent = '';
    } catch {
      panel.note.textContent = 'Could not load sections. Check the library build.';
    }
  }
  $('menuToggle').onclick = () => openLibrary();
  $('menuClose').onclick = closeLibrary;
  $('librarySearch').onclick = () => {
    closeLibrary();
    openSearch();
  };
  $('searchToggle').onclick = openSearch;
  function openSearch() {
    $('siteSearch').hidden = false;
    $('searchInput').focus();
    renderSearch();
  }
  function closeSearch() {
    $('siteSearch').hidden = true;
    $('searchInput').value = '';
  }
  $('searchClose').onclick = closeSearch;
  $('homeSearchScope').addEventListener('change',renderSearch);
  $('siteSearch').addEventListener('click', (e) => {
    if (e.target === $('siteSearch')) closeSearch();
  });
  const entries = [];
  Object.keys(catalog).forEach((cat) =>
    (catalog[cat] || []).forEach((g) =>
      g.books.forEach((name) => entries.push({ cat, name, group: g.group }))
    )
  );
  // Search uses MiniSearch (MIT, vendor/minisearch.js) for prefix and typo-tolerant matching over English names, Hebrew names (vowels
  // and cantillation ignored), categories and groups. It loads on first use; until then (or if it fails) a plain substring match runs.
  let searchIndex = null,
    searchLoading = null;
  function normalizeQuery(t) {
    return String(t)
      .toLowerCase()
      .replace(/[\u0591-\u05C7]/g, '')
      .replace(/[\u05BE\-\u2013]/g, ' ')
      .replace(/[\u05F3\u05F4'"\u2019]/g, '')
      .trim();
  }
  function loadSearchIndex() {
    if (searchLoading) return searchLoading;
    searchLoading = (async () => {
      await new Promise((ok, no) => {
        const sc = document.createElement('script');
        sc.src = 'vendor/minisearch.js';
        sc.onload = ok;
        sc.onerror = no;
        document.head.append(sc);
      });
      let he = {};
      try {
        he = await (await fetch('texts/titles.json')).json();
      } catch {}
      entries.forEach((x) => {
        x.he = he[x.name] || '';
      });
      const ms = new window.MiniSearch({
        fields: ['name', 'he', 'cat', 'group'],
        idField: 'id',
        processTerm: (t) => normalizeQuery(t) || null,
      });
      ms.addAll(
        entries.map((x, i) => ({ id: i, name: x.name, he: x.he, cat: x.cat, group: x.group || '' }))
      );
      searchIndex = ms;
      renderSearch();
    })().catch(() => {
      searchIndex = null;
    });
    return searchLoading;
  }
  function findBooks(q) {
    if (searchIndex) {
      // typo tolerance only for longer words: on a 3-4 letter Hebrew word one wrong letter is a different word (גמרא vs גמא)
      const opt = { prefix: true, fuzzy: q.length >= 6 ? 0.2 : 0, boost: { name: 3, he: 3 } };
      let r = searchIndex.search(q, { ...opt, combineWith: 'AND' });
      if (!r.length) r = searchIndex.search(q, { ...opt, combineWith: 'OR' });
      return r.slice(0, 55).map((h) => entries[h.id]);
    }
    const low = q.toLowerCase();
    return entries
      .filter((x) => x.name.toLowerCase().includes(low) || x.cat.toLowerCase().includes(low))
      .slice(0, 55);
  }
  // results are one listbox: books first, then talmud hits when the query is hebrew, then a link to see every match in the daf reader
  // search-list.js handles arrows + enter
  const resultsList = window.IYUN_SEARCH_LIST
    ? window.IYUN_SEARCH_LIST.attach($('searchInput'), $('searchResults'), {
        label: 'Search results',
      })
    : null;
  let searchRun = 0,
    talmudResult = null;
  function resultGroup(label) {
    const group = document.createElement('div');
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', label);
    const title = document.createElement('div');
    title.className = 'site-search-group';
    title.setAttribute('aria-hidden', 'true');
    title.textContent = label;
    group.append(title);
    return group;
  }
  // a typed daf citation -> { group } w/ a link to that daf, or a plain explanation when the daf does not exist
  function citeJump(raw) {
    const J = window.IYUN_DAF_JUMP;
    const r = J?.parseDafJump(raw, {});
    // "Genesis 1:3", "Psalms 23", "Mishnah Brachot 2" go to that chapter (and verse) in the book itself
    const bc = window.IYUN_BOOK_CITE?.parseBookCite(raw, catalog, J);
    const info = r && J.tractates.find((t) => t.name === r.tractate);
    const group = resultGroup('Go to');
    const option = (href, text, sub) => {
      const a = document.createElement('a');
      a.setAttribute('role', 'option');
      a.href = href;
      const strong = document.createElement('strong');
      strong.textContent = text;
      const small = document.createElement('small');
      small.textContent = sub;
      a.append(strong, small);
      return a;
    };
    const explicit = /^\s*(talmud\s+)?(mishn|yerushalmi|tanach|tanakh|משנה|ירושלמי|תנ)/i.test(raw);
    const bcOption = () => {
      const where = bc.name + ' ' + bc.ref + (bc.seg ? ':' + bc.seg : '');
      const kind = bc.category === 'Talmud Yerushalmi' ? 'Yerushalmi' : bc.category;
      group.append(
        option(
          'book.html?name=' +
            encodeURIComponent(bc.name) +
            '&category=' +
            encodeURIComponent(bc.category) +
            '&group=' +
            encodeURIComponent(bc.group) +
            '&ref=' +
            encodeURIComponent(bc.ref) +
            (bc.seg ? '&seg=' + encodeURIComponent(bc.seg) : ''),
          where,
          kind + (bc.seg ? ' · chapter ' + bc.ref + ', verse ' + bc.seg : ' · chapter ' + bc.ref)
        )
      );
    };
    if (!r) {
      if (bc) bcOption();
      return bc ? { group } : null;
    }
    const daf = (d, text) =>
      option(
        'gemara.html?tractate=' + encodeURIComponent(r.tractate) + '&daf=' + encodeURIComponent(d),
        text,
        'Talmud Bavli' + (info ? ' · ' + info.he : '')
      );
    const nameOnly = !!J.resolveTractate(raw);
    if (r.error) {
      // a chapter cite like "Mishnah Brachot 2" is not a mistyped daf, so the daf error stays out of the way
      if (bc) {
        bcOption();
        return { group };
      }
      const msg = document.createElement('p');
      msg.className = 'site-search-wait';
      msg.setAttribute('role', 'status');
      msg.textContent = 'Talmud Bavli: ' + r.error;
      group.append(msg);
      if (info) group.append(daf(info.first, 'Open ' + r.tractate + ' ' + info.first + ' instead'));
    } else {
      group.append(
        daf(r.daf, nameOnly ? r.tractate + ' · from ' + r.daf : r.tractate + ' ' + r.daf)
      );
    }
    return { group };
  }
  function renderSearch() {
    const raw = $('searchInput').value.trim(),
      root = $('searchResults'),
      run = ++searchRun;
    talmudResult?.cancel(); // the old talmud search stops reading files as soon as the query changes
    talmudResult = null;
    root.replaceChildren();
    // Starts the MiniSearch load in the background. Results fall back to substring matching until it is ready.
    loadSearchIndex();
    if (!raw) {
      $('searchHint').textContent =
        'Search the book library by English or Hebrew name, or type Hebrew to search the text of every tractate.';
      resultsList?.reset();
      return;
    }
    const scope = $('homeSearchScope').value;
    const hits = scope==='talmud' ? [] : findBooks(raw);
    // "Berachos 46a", "ברכות מו ע״א" and the like go straight to the daf. This is the Bavli (daf numbering), so it says so,
    // and the other Brachot books still show under Books
    const jump = scope==='talmud' ? null : citeJump(raw);
    if (jump) root.append(jump.group);
    $('searchHint').textContent =
      scope==='talmud' || hits.length || jump ? '' : scope==='books' ? 'No sefer matches. Try another spelling.' : 'No book matches. Try another spelling, or search the text below.';
    if (hits.length) {
      const books = resultGroup('Books');
      // several books can share a name (Brachot is a Mishnah, a Talmud, a Tosefta and a Yerushalmi), so say which one in the title
      const seen = {};
      hits.forEach((x) => (seen[x.name] = (seen[x.name] || 0) + 1));
      hits.forEach((x) => books.append(bookHitLink(x, seen[x.name] > 1)));
      root.append(books);
    }
    if(scope==='books'){resultsList?.reset();return;}
    const hebrew = /[\u05D0-\u05EA].*[\u05D0-\u05EA]/.test(raw);
    const talmud = resultGroup('Talmud');
    if (hebrew) {
      const waiting = document.createElement('p');
      waiting.className = 'site-search-wait';
      waiting.textContent = 'Searching every tractate…';
      talmud.append(waiting);
      searchTalmud(raw, run, talmud, waiting);
    } else if (raw.length >= 3 && /^[\x20-\x7e]+$/.test(raw)) {
      // English letters: a well known word ("shema", "Rabbi Akiva") is searched as its Hebrew, anything else in the English
      // translations. A query that names a book ("Genesis") is left to the book list unless it has several words
      loadDafSearch()
        .then((S) => {
          if (run !== searchRun) return;
          // a known Hebrew-spelling word is always searched; other English is searched in the translations unless it names a
          // book (one word with a book match) such as "Genesis"
          if (hits.length && !S.transliterate(raw) && !/\s/.test(raw.trim())) return;
          const waiting = document.createElement('p');
          waiting.className = 'site-search-wait';
          waiting.textContent = 'Searching every tractate…';
          talmud.insertBefore(waiting, talmud.lastChild);
          resultsList?.refresh();
          return searchTalmud(raw, run, talmud, waiting);
        })
        .catch(() => {});
    }
    talmud.append(gemaraSearchLink(raw));
    root.append(talmud);
    resultsList?.reset();
  }
  // daf-search.js + its index only load once someone types hebrew here
  let dafSearchLoading = null;
  function loadDafSearch() {
    if (window.IYUN_DAF_SEARCH) return Promise.resolve(window.IYUN_DAF_SEARCH);
    dafSearchLoading ||= new Promise((ok, no) => {
      const sc = document.createElement('script');
      sc.src = 'daf-search.js';
      sc.onload = () => ok(window.IYUN_DAF_SEARCH);
      sc.onerror = () => {
        dafSearchLoading = null;
        no(new Error('Could not load daf-search.js'));
      };
      document.head.append(sc);
    });
    return dafSearchLoading;
  }
  async function searchTalmud(raw, run, group, waiting) {
    try {
      const S = await loadDafSearch();
      if (run !== searchRun) return;
      const result = await S.search(raw);
      if (run !== searchRun) return;
      talmudResult = result;
      // an English-letter query that is a known word was searched as Hebrew; link and mark with the Hebrew
      if (result.asked) {
        const note = document.createElement('p');
        note.className = 'site-search-wait';
        note.textContent =
          'Searching the Talmud for ' + result.query + ' (“' + result.asked + '”).';
        group.insertBefore(note, waiting);
        raw = result.query;
      }
      const english = !/[\u0590-\u05FF]/.test(result.query || raw) && !result.asked;
      if (english) {
        const credit = document.createElement('p');
        credit.className = 'site-search-wait';
        credit.textContent =
          'Searching the English translations (William Davidson Edition and the other open editions credited on each daf). Every word must appear; put the words in quotes for an exact phrase.';
        group.insertBefore(credit, waiting);
      }
      const hits = await result.more(6, { budget: 300 });
      if (run !== searchRun) return;
      waiting.remove();
      const link = group.lastChild;
      hits.forEach((h) => group.insertBefore(talmudHitLink(S, h, raw), link));
      if (!hits.length) {
        const none = document.createElement('p');
        none.className = 'site-search-wait';
        none.textContent = result.done
          ? 'No matches in the Talmud text.'
          : 'No matches in the first ' +
            result.scanned +
            ' places. Search the whole Talmud below to keep going.';
        group.insertBefore(none, link);
      }
      resultsList?.refresh();
    } catch {
      if (run === searchRun) waiting.textContent = 'The Talmud search index is not available here.';
    }
  }
  function talmudHitLink(S, h, raw) {
    const a = document.createElement('a');
    a.setAttribute('role', 'option');
    a.className = 'talmud-hit';
    a.href = S.href(h, raw);
    const strong = document.createElement('strong');
    strong.textContent = h.tractate + ' ' + h.daf;
    const snip = document.createElement('span');
    snip.className = 'talmud-snip';
    snip.lang = h.lang === 'en' ? 'en' : 'he';
    snip.dir = h.lang === 'en' ? 'ltr' : 'rtl';
    const mark = document.createElement('mark');
    mark.textContent = h.snippet.match;
    snip.append(h.snippet.before, mark, h.snippet.after);
    const small = document.createElement('small');
    small.textContent =
      h.source.charAt(0) + h.source.slice(1).toLowerCase() + (h.lang === 'en' ? ' (English)' : '');
    a.append(strong, snip, small);
    return a;
  }
  function bookHitLink(x, shared) {
    const a = document.createElement('a');
    a.setAttribute('role', 'option');
    a.href = bookTarget(x.name, x.cat, null, x.group);
    const strong = document.createElement('strong');
    strong.textContent = shared ? x.name + ' (' + x.cat + ')' : x.name;
    const small = document.createElement('small');
    small.textContent = shared ? x.he || '' : x.cat + (x.he ? ' · ' + x.he : '');
    a.append(strong, small);
    return a;
  }
  // every match opens in the daf readers search (set to all tractates) so its always offered last
  function gemaraSearchLink(raw) {
    const daf = document.createElement('a');
    daf.setAttribute('role', 'option');
    daf.href = 'gemara.html?search=' + encodeURIComponent(raw) + '&scope=all';
    const strong = document.createElement('strong');
    strong.textContent = 'Search the whole Talmud for “' + raw + '”';
    const small = document.createElement('small');
    small.textContent = 'Gemara, Rashi, Tosafot';
    daf.append(strong, small);
    return daf;
  }
  $('searchInput').addEventListener('input', renderSearch);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeLibrary();
      closeSearch();
      closeAccount();
    }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      openSearch();
    }
  });
  // Interface language (Hebrew/English) is handled by i18n.js; refresh the labels this script builds when it changes.
  function relabel() {
    const I = window.IYUN_I18N;
    if (!I) return;
    const he = I.lang() === 'he';
    $('heroApps')
      .querySelectorAll('span')
      .forEach((s, i) => {
        s.textContent = he ? I.t('app.' + appInfo[i][0], appInfo[i][1]) : appInfo[i][1];
      });
    $('appCards')
      .querySelectorAll('strong')
      .forEach((s, i) => {
        s.textContent = he ? I.t('app.' + appInfo[i][0], appInfo[i][1]) : appInfo[i][1];
      });
    if (!$('library').hidden) {
      renderTabs();
      if (!selected) renderGroups();
    }
  }
  window.addEventListener('iyun:lang', relabel);
  relabel();
  let accountMode = 'signin';
  function openAccount(kind) {
    accountMode = kind;
    $('accountDialog').hidden = false;
    $('accountTitle').textContent = kind === 'signup' ? 'Sign up' : 'Sign in';
    $('accountSubmit').textContent = kind === 'signup' ? 'Create account' : 'Sign in';
    $('accountName').parentElement.hidden = kind !== 'signup';
    $('accountName').required = kind === 'signup';
    $('accountAgeRow').hidden = kind !== 'signup';
    $('accountAge').required = kind === 'signup';
    $('accountPassword').autocomplete = kind === 'signup' ? 'new-password' : 'current-password';
    $('accountIntro').textContent = window.IYUN_CLOUD?.available
      ? 'Your notes and marks sync when you sign in on another device.'
      : 'Run this site with node server.js to use accounts and syncing.';
    $('accountStatus').textContent = '';
    ['accountNameErr', 'accountEmailErr', 'accountPasswordErr', 'accountAgeErr'].forEach((id) => {
      $(id).hidden = true;
      $(id).textContent = '';
    });
    // the way to the other form from inside the dialog: a new visitor who tapped Sign in had no way to sign up from here
    $('accountSwitch').textContent =
      kind === 'signup' ? 'Already have an account? Sign in' : 'No account yet? Sign up';
    document.body.style.overflow = 'hidden';
  }
  $('accountSwitch').onclick = () => openAccount(accountMode === 'signup' ? 'signin' : 'signup');
  function closeAccount() {
    $('accountDialog').hidden = true;
    document.body.style.overflow = '';
  }
  ['signIn', 'footerSignIn'].forEach((id) => ($(id).onclick = () => openAccount('signin')));
  ['signUp', 'footerSignUp'].forEach((id) => ($(id).onclick = () => openAccount('signup')));
  $('accountClose').onclick = closeAccount;
  $('accountDialog').addEventListener('click', (e) => {
    if (e.target === $('accountDialog')) closeAccount();
  });
  $('accountForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    // the browser's own bubbles are off (novalidate): each problem is written under its field and the first one gets the focus
    const fields = [
      [
        'accountName',
        'accountNameErr',
        accountMode === 'signup' && !$('accountName').value.trim(),
        'Enter your name.',
      ],
      [
        'accountEmail',
        'accountEmailErr',
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test($('accountEmail').value.trim()),
        'Enter an email address like name@example.com.',
      ],
      [
        'accountPassword',
        'accountPasswordErr',
        accountMode === 'signup'
          ? $('accountPassword').value.length < 8
          : !$('accountPassword').value,
        accountMode === 'signup' ? 'Use at least 8 characters.' : 'Enter your password.',
      ],
      [
        'accountAge',
        'accountAgeErr',
        accountMode === 'signup' && !$('accountAge').checked,
        'Tick the box to confirm.',
      ],
    ];
    let firstBad = null;
    fields.forEach(([id, errId, bad, msg]) => {
      $(errId).hidden = !bad;
      $(errId).textContent = bad ? msg : '';
      $(id).setAttribute('aria-invalid', bad ? 'true' : 'false');
      if (bad && !firstBad) firstBad = $(id);
    });
    if (firstBad) {
      $('accountStatus').textContent = '';
      firstBad.focus();
      return;
    }
    const cloud = window.IYUN_CLOUD;
    if (!cloud?.available) {
      $('accountStatus').textContent = 'Start this site with node server.js, then try again.';
      return;
    }
    const email = $('accountEmail').value.trim(),
      name = $('accountName').value.trim(),
      password = $('accountPassword').value;
    try {
      $('accountSubmit').disabled = true;
      await (accountMode === 'signup'
        ? cloud.signUp(name, email, password, $('accountAge').checked)
        : cloud.signIn(email, password));
      $('accountStatus').textContent = 'Signed in. Your study data is syncing.';
      setTimeout(() => location.reload(), 500);
    } catch (err) {
      $('accountStatus').textContent = err.message;
    } finally {
      $('accountSubmit').disabled = false;
    }
  });
  window.IYUN_CLOUD?.ready.then((cloud) => {
    if (!cloud.user) return;
    ['signIn', 'footerSignIn'].forEach((id) => ($(id).textContent = cloud.user.name));
    ['signUp', 'footerSignUp'].forEach((id) => {
      $(id).textContent = 'Sign out';
      $(id).onclick = () => cloud.signOut();
    });
  });
  if (location.hash === '#signin') openAccount('signin');
  if (location.hash === '#signup') openAccount('signup');
  if (location.hash === '#search') openSearch();

  // Home actions share the real library and search rather than a separate sample catalog.
  $('homeSearch').onclick = openSearch;
  $('homeBrowse').onclick = () => openLibrary();
  const bookColors = ['#376daf','#a16056','#367b73','#7669a7','#9d783d','#426ba2','#8b576e','#658452'];
  const categoryLetters = { Tanach:'ת', Mishnah:'מ', Talmud:'ת', Halacha:'ה', Halakhah:'ה', Midrash:'מ', Chassidus:'ח', Kabbalah:'ק', Mussar:'מ' };
  const homeCats = Object.keys(catalog).filter(cat => cat !== 'Talmud Yerushalmi');
  function renderHomeCategories() {
    const I = window.IYUN_I18N;
    $('homeCategories').replaceChildren(...homeCats.map((cat, index) => {
      const b = document.createElement('button');
      b.type = 'button';
      const spine = document.createElement('span');
      spine.className = 'iyun-spine';
      spine.lang = 'he';
      spine.style.setProperty('--spine', bookColors[index % bookColors.length]);
      spine.textContent = categoryLetters[cat] || 'ס';
      const label = document.createElement('span');
      label.textContent = I && I.lang() === 'he' ? I.tab(cat) : cat === 'Tanach' ? 'Tanakh' : cat;
      const arrow = document.createElement('span');
      arrow.className = 'iyun-category-arrow';
      arrow.setAttribute('aria-hidden', 'true');
      arrow.textContent = '›';
      b.append(spine, label, arrow);
      b.onclick = () => { selected = null; openLibrary(cat); };
      return b;
    }));
  }
  renderHomeCategories();
  window.addEventListener('iyun:lang', renderHomeCategories);

  // Click or swipe the top book to cycle; its explicit link opens the reader.
  const stack = $('homeStack'), cards = Array.from(stack.querySelectorAll('.iyun-preview'));
  const names = ['Gemara', 'Chumash', 'Rambam'];
  // Read-only previews use actual library data and never instantiate a reader or record a visit.
  async function populatePreview(index){
    const lib=window.IYUN_LIB,card=cards[index];if(!lib||!card||card.dataset.previewLoaded)return;
    card.dataset.previewLoaded='loading';
    const specs=[{title:'Berakhot',ref:'2a',type:'daf'},{title:'Genesis',ref:'1',type:'chumash'},{title:'Mishneh Torah, Foundations of the Torah',ref:'1',type:'rambam'}],s=specs[index];
    try{
      const rec=await lib.book(s.title),item=rec.outline.find(o=>String(o.id)===s.ref);if(!item)throw Error('missing section');
      const data=await lib.section(rec,item);if(!data.he.length)throw Error('missing text');
      const block=card.querySelector('.iyun-daf,.iyun-chumash,.iyun-rambam');
      const create=(tag,txt,cls)=>{const e=document.createElement(tag);if(txt)e.textContent=txt;if(cls)e.className=cls;return e;};
      const quote=lines=>lines.slice(0,5).join(' ');
      if(s.type==='daf'){
        const columns=create('div',null,'iyun-daf-columns'),main=create('p',quote(data.he)); 
        async function commentary(title,label){const side=create('aside');side.append(create('strong',label));try{const r=await lib.book(title),o=r.outline.find(x=>String(x.id)===s.ref);if(o){const d=await lib.section(r,o);side.append(create('p',d.he.slice(0,3).join(' ')));}}catch{}return side;}
        const [rashi,tos]=await Promise.all([commentary('Rashi on Berakhot','רש״י'),commentary('Tosafot on Berakhot','תוספות')]);columns.append(rashi,main,tos);
        block.replaceChildren(create('h3','ברכות · ב ע״א'),columns);
      }else if(s.type==='chumash'){
        const he=create('div'),en=create('div');he.lang='he';he.dir='rtl';he.append(create('h3','בראשית'),create('p',quote(data.he)));en.append(create('h3','Genesis 1'),create('p',data.en.length?quote(data.en):'Translation unavailable'));block.replaceChildren(he,en);
      }else block.replaceChildren(create('h3','הלכות יסודי התורה'),create('p','פרק ראשון'),create('p',quote(data.he)));
      card.dataset.previewLoaded='true';
    }catch{delete card.dataset.previewLoaded;} // original excerpt remains available offline
  }
  populatePreview(0);
  let active = 0, start = null, suppressClick = false, departing = null;
  function rotateBooks(direction) {
    const old = cards[active], focused = old.contains(document.activeElement);
    if (departing) departing.cancel();
    active = (active + direction + cards.length) % cards.length;
    cards.forEach((card, index) => {
      const depth = (index - active + cards.length) % cards.length;
      card.dataset.depth = String(depth);
      card.inert = depth !== 0;
      card.setAttribute('aria-hidden', String(depth !== 0));
    });
    populatePreview(active);
    $('homeStackStatus').textContent = names[active] + ', ' + (active + 1) + ' of ' + cards.length;
    if (homePrefs.stackMotion !== false && document.body.dataset.homeMotion !== 'off' && !matchMedia('(prefers-reduced-motion: reduce)').matches && old.animate) {
      departing = old.animate([
        {transform:'translate(0,0)', zIndex:4},
        {transform:'translateX(' + (-direction * 55) + 'px) rotate(' + (-direction * 5) + 'deg)', opacity:.75, zIndex:4, offset:.45},
        {opacity:1, zIndex:1}
      ], {duration:380,easing:'cubic-bezier(.22,.75,.22,1)'});
    }
    if (focused) cards[active].querySelector('.iyun-stack-hit').focus({preventScroll:true});
  }
  stack.querySelectorAll('.iyun-stack-hit').forEach(b => b.onclick = () => rotateBooks(1));
  stack.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); rotateBooks(e.key === 'ArrowRight' ? 1 : -1); }
  });
  stack.addEventListener('pointerdown', e => {
    suppressClick = false;
    if (e.target.closest('.iyun-preview-foot') || e.button !== 0) return;
    start = {x:e.clientX, y:e.clientY, id:e.pointerId};
  });
  stack.addEventListener('pointerup', e => {
    if (!start || start.id !== e.pointerId) return;
    const x = e.clientX-start.x, y = e.clientY-start.y; start = null;
    if (Math.abs(x)>38 && Math.abs(x)>Math.abs(y)*1.25) { suppressClick = true; rotateBooks(x<0 ? 1 : -1); }
  });
  stack.addEventListener('pointercancel', () => { start = null; suppressClick = false; });
  stack.addEventListener('click', e => {
    if (suppressClick) { e.preventDefault(); e.stopImmediatePropagation(); suppressClick = false; }
  }, true);

  // These preferences are intentionally local to the homepage. Reader settings stay independent.
  const homeDefaults = {theme:'blue', accent:'blue', density:'comfortable', motion:true, order:['daily','library','tools','reference'], hidden:[]};
  const homeLabels = {daily:'Daily learning', library:'Sefarim', tools:'Study tools', reference:'Reference'};
  let homePrefs = {...homeDefaults};
  try {
    const saved = JSON.parse(localStorage.getItem('iyun.workspace.appearance.v1') || localStorage.getItem('iyun-home-design-v1') || '{}') || {};
    if (['blue','night','light','sepia'].includes(saved.theme)) homePrefs.theme = saved.theme;
    if (['blue','green','gold','purple'].includes(saved.accent)) homePrefs.accent = saved.accent;
    if (['comfortable','compact'].includes(saved.density)) homePrefs.density = saved.density;
    if (typeof saved.motion === 'boolean') homePrefs.motion = saved.motion;
    if(typeof saved.stackMotion==='boolean')homePrefs.stackMotion=saved.stackMotion;
    if(typeof saved.panelMotion==='boolean')homePrefs.panelMotion=saved.panelMotion;
    if(typeof saved.customSurface==='string'&&/^#[0-9a-f]{6}$/i.test(saved.customSurface))homePrefs.customSurface=saved.customSurface;
    if (typeof saved.customAccent === 'string' && /^#[0-9a-f]{6}$/i.test(saved.customAccent)) homePrefs.customAccent=saved.customAccent;
    if (Array.isArray(saved.order)) homePrefs.order = [...new Set([...saved.order.filter(k => Object.hasOwn(homeLabels,k)),...homeDefaults.order])];
    if (Array.isArray(saved.hidden)) homePrefs.hidden = saved.hidden.filter(k => Object.hasOwn(homeLabels,k));
  } catch {}
  function applyHomePrefs() {
    document.body.dataset.homeTheme = homePrefs.theme;
    $('homeSurfaceEnabled').checked=!!homePrefs.customSurface;$('homeSurface').value=homePrefs.customSurface||'#112442';
    $('homeStackMotion').checked=homePrefs.stackMotion!==false;$('homePanelMotion').checked=homePrefs.panelMotion!==false;
    if(homePrefs.customSurface){const palette=window.IYUN_PALETTE_THEME?.make(homePrefs.customSurface);if(palette)Object.entries(palette).forEach(([k,v])=>document.body.style.setProperty('--home-'+k,v));}else ['bg','panel','hero','ink','muted','line','accent'].forEach(k=>document.body.style.removeProperty('--home-'+k));
    document.body.dataset.homeAccent = homePrefs.accent;
    const custom=homePrefs.customAccent;
    $('homeCustomAccent').value=custom || '#8ac4f7';
    $('homeCustomAccentEnabled').checked=!!custom;
    if(custom) document.body.style.setProperty('--home-custom-accent',custom); else document.body.style.removeProperty('--home-custom-accent');
    document.body.toggleAttribute('data-custom-accent',!!custom);
    document.body.dataset.homeDensity = homePrefs.density;
    document.body.dataset.homeMotion = homePrefs.motion ? 'on' : 'off';
    $('homeTheme').value = homePrefs.theme;
    $('homeAccent').value = homePrefs.accent;
    $('homeDensity').value = homePrefs.density;
    $('homeMotion').checked = homePrefs.motion;
    homePrefs.order.forEach(k => {
      const el = document.querySelector('[data-home-section="'+k+'"]');
      if(!el)return;
      $('homeSections').append(el);
      el.hidden = homePrefs.hidden.includes(k);
    });
    $('homeSectionPrefs').replaceChildren(...homePrefs.order.map((key,i) => {
      const row = document.createElement('div'), label = document.createElement('label'), check = document.createElement('input');
      row.className = 'iyun-pref-row';
      row.draggable = true;
      row.dataset.sectionKey = key;
      row.addEventListener('dragstart', e => { e.dataTransfer.setData('text/plain',key); e.dataTransfer.effectAllowed='move'; });
      row.addEventListener('dragover', e => { e.preventDefault(); e.dataTransfer.dropEffect='move'; });
      row.addEventListener('drop', e => { e.preventDefault(); const from=e.dataTransfer.getData('text/plain'); if (!homePrefs.order.includes(from)||from===key) return; homePrefs.order.splice(homePrefs.order.indexOf(from),1); homePrefs.order.splice(homePrefs.order.indexOf(key),0,from); applyHomePrefs(); });
      check.type = 'checkbox'; check.checked = !homePrefs.hidden.includes(key);
      label.append(check,document.createTextNode(' '+homeLabels[key]));
      check.onchange = () => { homePrefs.hidden = check.checked ? homePrefs.hidden.filter(k => k!==key) : [...homePrefs.hidden,key]; applyHomePrefs(); };
      row.append(label);
      [-1,1].forEach(dir => {
        const b = document.createElement('button'); b.type='button'; b.textContent = dir<0 ? '↑' : '↓';
        b.setAttribute('aria-label','Move '+homeLabels[key]+(dir<0 ? ' up' : ' down'));
        b.disabled = i+dir<0 || i+dir>=homePrefs.order.length;
        b.onclick = () => { const j=i+dir; [homePrefs.order[i],homePrefs.order[j]]=[homePrefs.order[j],homePrefs.order[i]]; applyHomePrefs(); };
        row.append(b);
      });
      return row;
    }));
    try { localStorage.setItem('iyun.workspace.appearance.v1',JSON.stringify(homePrefs)); localStorage.removeItem('iyun-home-design-v1'); } catch {}
    window.dispatchEvent(new Event('iyun:appearance'));
  }
  $('homeSettingsOpen').onclick = $('homeCustomize').onclick = () => $('homeSettings').showModal();
  $('homeSettingsClose').onclick = () => $('homeSettings').close();
  ['Theme','Accent','Density'].forEach(k => $('home'+k).onchange = e => { homePrefs[k.toLowerCase()] = e.target.value; applyHomePrefs(); });
  $('homeSurface').oninput=e=>{homePrefs.customSurface=e.target.value;applyHomePrefs();};
  $('homeSurfaceEnabled').onchange=e=>{if(e.target.checked)homePrefs.customSurface=$('homeSurface').value;else delete homePrefs.customSurface;applyHomePrefs();};
  $('homeStackMotion').onchange=e=>{homePrefs.stackMotion=e.target.checked;applyHomePrefs();};
  $('homePanelMotion').onchange=e=>{homePrefs.panelMotion=e.target.checked;applyHomePrefs();};
  window.addEventListener('iyun:theme-ready',()=>{if(homePrefs.customSurface)applyHomePrefs();});
  $('homeCustomAccent').oninput=e=>{homePrefs.customAccent=e.target.value;applyHomePrefs();};
  $('homeCustomAccentEnabled').onchange=e=>{if(e.target.checked)homePrefs.customAccent=$('homeCustomAccent').value;else delete homePrefs.customAccent;applyHomePrefs();};
  $('homeMotion').onchange = e => { homePrefs.motion=e.target.checked; applyHomePrefs(); };
  $('homeReset').onclick = () => { homePrefs = {...homeDefaults,order:[...homeDefaults.order],hidden:[]}; applyHomePrefs(); };
  applyHomePrefs();
  if (location.hash === '#appearance') $('homeSettings').showModal();
})();
