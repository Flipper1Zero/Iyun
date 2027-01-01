// reader page for one book (book.html), loads a section from the local library, renders its words and lines, and runs the side tools (markup, punctuation, sync, notes and the rest), book-layout.js adds the printed-page layout on top of this
(function () {
  'use strict';
  // scrolling jumps instead of gliding when the reader asked for less motion
  function smoothScroll() {
    return document.documentElement.dataset.uiMotion === 'off' || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)
      ? 'auto'
      : 'smooth';
  }
  const $ = (id) => document.getElementById(id);
  // a link that names the wrong category, like an old note link that always said tanach, takes the title's catalog place, so recent reading and links show the right kind of book
  function catalogPlace(name, cat, grp) {
    const catalog = window.IYUN_CATALOG || {};
    const dirs = Object.entries(window.IYUN_DIRECTORIES || {});
    const found = [];
    for (const c in catalog) for (const g of catalog[c]) if (g.books.includes(name)) found.push({ category: c, group: g.group });
    // a volume listed under a collection, like mishneh torah, repentance, takes the collection's place
    for (const [key, kids] of dirs) if (kids.includes(name)) found.push({ category: key.split('|')[0], group: key.split('|')[1] });
    if (!catalog[cat] || !found.length || found.some((f) => f.category === cat)) return { category: cat, group: grp };
    return found[0];
  }
  const params = new URLSearchParams(location.search),
    displayName = params.get('name') || 'Bereishit',
    place = catalogPlace(displayName, params.get('category') || 'Tanach', params.get('group') || ''),
    category = place.category,
    group = place.group;
  // the library opens on the shelf this book stands on
  if ((window.IYUN_CATALOG || {})[category]) $('readerMenuToggle').href = 'index.html#library=' + encodeURIComponent(category);
  const cloud = window.IYUN_CLOUD;
  let section = params.get('ref') || (category === 'Talmud' ? '2a' : '1'),
    canonical = '',
    rec = null,
    outline = [],
    complex = false,
    resume = null, // the saved place in this book, used once by the first load
    segments = [],
    active = 0,
    picked = false, // true once the reader picks a line, so + sheet never adds line 1 by default
    words = [],
    cursor = null, // the one word tab stops at
    cursorAt = '',
    tool = '',
    armed = '',
    punct = '';
  const NOT_IN_LIBRARY =
    'This title is in the catalog menu but is not in the open text library, so this site cannot show it.';

  const placeId = 'book:' + category + '|' + displayName;
  // storage is per book and per section, so notes and marks do not mix between passages
  const key = (suffix) => 'iyun.book.' + canonical + '.' + section + '.' + suffix;

  // storage can be blocked or hold bad json, in either case use the fallback instead of failing
  function read(k, fallback) {
    try {
      return JSON.parse(localStorage.getItem(k)) ?? fallback;
    } catch {
      return fallback;
    }
  }
  function write(k, v) {
    try {
      if (window.IYUN_ITEMS) window.IYUN_ITEMS.save(k, JSON.stringify(v));
      else localStorage.setItem(k, JSON.stringify(v));
    } catch {
      /* blocked or full, the choice just wont be remembered */
    }
  }
  // write() stores json ("night" with its quotes), so a saved choice is read the same way; a value stored before that (plain night) is still used as it is
  function pref(k, fallback) {
    try {
      const raw = localStorage.getItem(k);
      if (raw === null || raw === '') return fallback;
      try {
        const v = JSON.parse(raw);
        return v === null || v === '' ? fallback : v;
      } catch {
        return raw;
      }
    } catch {
      return fallback;
    }
  }

  // reference used for bookmarks and live sync, e.g "genesis.1" or "berakhot, 2a"
  function sectionRef() {
    return canonical + (section ? (complex ? ', ' : '.') + section : '');
  }
  function sectionHref(s) {
    return (
      'book.html?name=' +
      encodeURIComponent(displayName) +
      '&category=' +
      encodeURIComponent(category) +
      '&ref=' +
      encodeURIComponent(s)
    );
  }
  // some books name their chapters "Text, 1", "Text, 2" in the data, which reads as a leftover label, so show "Chapter 1" (the id stays as it is for links)
  // chapter titles for the books whose data only numbers them, taken from sefaria's own chapter labels for the book (editorial labels, not the printed headings, if-035)
  const CHAPTER_TITLES = {
    'Mesillat Yesharim': [
      "Man's Duty in the World",
      'The Trait of Watchfulness',
      'The Divisions of Watchfulness',
      'Acquiring Watchfulness',
      'Detriments of Watchfulness',
      'The Trait of Zeal',
      'Divisions of Zeal',
      'Acquiring Zeal',
      'Detriments of Zeal',
      'The Trait of Cleanliness',
      'Particulars of Cleanliness',
      'Acquiring Cleanliness',
      'The Trait of Separation',
      'The Divisions of Separation',
      'Acquiring Separation',
      'The Trait of Purity',
      'Acquiring Purity',
      'The Trait of Piety',
      'Divisions of Piety',
      'Weighing of Piety',
      'Acquiring Piety',
      'The Trait of Humility',
      'Acquiring Humility',
      'The Trait of Fear of Sin',
      'Acquiring Fear of Sin',
      'The Trait of Holiness',
    ],
  };
  function sectionName(id) {
    const m = /^Text, (\d+)$/.exec(String(id));
    const chapter = m ? 0 : lib.chapterOf(canonical, outline.map((o) => o.id), String(id));
    if (chapter) return 'Chapter ' + chapter;
    if (!m) return id;
    const title = (CHAPTER_TITLES[displayName] || [])[m[1] - 1];
    return 'Chapter ' + m[1] + (title ? ': ' + title : '');
  }
  function sectionList() {
    const root = $('sectionsList');
    root.replaceChildren();
    const parts = window.IYUN_NAV.partsOf({ refs: outline.map(o => o.id) });
    function sectionLink(id, prefix) {
      const a = document.createElement('a');
      a.href = sectionHref(id);
      a.textContent = prefix ? id.slice(prefix.length + 1).trim() : sectionName(id);
      a.className = id === section ? 'current' : '';
      // bare "1", "2" mean nothing to a screen reader out of context
      a.setAttribute('aria-label', showTitle(displayName) + ' ' + sectionName(id));
      if (id === section) a.setAttribute('aria-current', 'location');
      a.onclick = (e) => {
        if (!playing() || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        openSection(id);
      };
      return a;
    }
    for (const part of parts) {
      let links = root;
      if (part.prefix) {
        const heading = document.createElement('h3');
        heading.textContent = part.name;
        links = document.createElement('div');
        links.className = 'section-numbers';
        root.append(heading, links);
      }
      for (const ref of part.refs) links.append(sectionLink(ref, part.prefix));
    }
    root.classList.toggle('compact', parts.length === 1 && !parts[0].prefix && outline.every(o => sectionName(o.id).length <= 4));
  }
  const lib = window.IYUN_LIB;
  const showTitle = window.IYUN_DISPLAY?.title || (s => s);

  // titles listed under a catalog collection, the directory, when present, wins over the library's children
  function collectionTitles(info) {
    return (
      window.IYUN_DIRECTORIES?.[category + '|' + group + '|' + displayName] || info.children || []
    );
  }

  async function init() {
    $('sideTitle').textContent = showTitle(displayName);
    try {
      const info = await lib.resolve(category, displayName);
      if (!info) throw Error(NOT_IN_LIBRARY);
      if (info.collection && !collectionTitles(info).length) throw Error(NOT_IN_LIBRARY);
      if (info.collection) {
        showCollection(info);
        return;
      }
      canonical = info.title;
      rec = await lib.book(canonical);
      outline = rec.outline || [];
      complex = outline.some((o) => o.pk);
      if (!outline.length) throw Error('No text in this book');
      // some commentaries name their chapters "Text, 1", "Text, 2", so a link to chapter 1 opens "Text, 1"
      // "Rosh on Shabbos 3" is chapter 3
      const ids = outline.map((o) => o.id),
        byChapter = ids.find((id) => String(lib.chapterOf(canonical, ids, String(id))) === section);
      if (byChapter && !ids.includes(section)) section = byChapter;
      if (!outline.some((o) => o.id === section) && outline.some((o) => o.id === 'Text, ' + section))
        section = 'Text, ' + section;
      const missingRef =
        params.has('ref') && !outline.some((o) => o.id === section) ? section : null;
      if (!params.has('ref') || !outline.some((o) => o.id === section))
        section = ((!lib.chapterOf(canonical, ids, '2a') && outline.find((o) => o.id === '2a')) || outline[0]).id;
      const place = window.IYUN_PLACE,
        saved = place?.get(placeId);
      if (saved) {
        // how the book was shown comes back with any link; where to open comes back only when the link names no spot
        if ($('vowels') && typeof saved.v === 'boolean') $('vowels').checked = saved.v;
        if ($('translation') && typeof saved.t === 'boolean') $('translation').checked = saved.t;
        if (!['ref', 'seg', 'com'].some((p) => params.has(p)) && outline.some((o) => o.id === saved.ref)) {
          section = saved.ref;
          resume = saved;
        }
      }
      sectionList();
      await loadSection();
      if (place && segments.length) {
        const box = $('translation');
        place.track(() => ({
          id: placeId,
          ref: section,
          seg: picked ? active + 1 : 0,
          v: !!$('vowels')?.checked,
          t: box ? (box.dataset.want === undefined ? box.checked : box.dataset.want === '1') : false,
        }));
        place.settle(resume?.word);
        ['change', 'iyun:book-segment'].forEach((n) => window.addEventListener(n, place.changed));
        resume = null;
      }
      // a link to a section this book does not have used to open the first one without saying so
      if (missingRef) {
        const note = document.createElement('p');
        note.id = 'refNotice';
        note.setAttribute('role', 'status');
        note.className = 'ref-notice';
        note.textContent =
          displayName + ' has no section “' + missingRef + '”. Showing ' + section + ' instead.';
        $('bookText').before(note);
        const url = new URL(location.href);
        url.searchParams.set('ref', section);
        history.replaceState(null, '', url);
      }
    } catch (e) {
      $('bookTitle').textContent = 'Text unavailable';
      // the message is english, the page's text runs right to left
      $('bookText').dir = 'ltr';
      $('bookText').lang = 'en';
      document.body.dataset.format = 'error'; // no longer loading: nothing more is on its way
      // a title the site does not carry (withheld for rights, or not in the open library) is not a connection problem, so it says so and offers no retry
      const notCarried = e && e.message === NOT_IN_LIBRARY;
      $('bookText').textContent = notCarried
        ? NOT_IN_LIBRARY + ' Nothing is wrong with your connection.'
        : navigator.onLine === false
          ? 'You are offline and this book is not saved on this device yet. When you are back online, open it once and it will work offline from then on.'
          : 'This book could not be loaded. Check your connection and try again.';
      $('sourceInfo').textContent = '';
      $('reference').textContent = '';
      if (notCarried) {
        const back = document.createElement('a');
        back.href = 'index.html';
        back.textContent = ' Back to the library.';
        $('bookText').append(back);
        console.warn('book load failed:', e.message);
        return;
      }
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'retry';
      retry.textContent = 'Try again';
      retry.onclick = () => location.reload();
      $('bookText').append(retry);
      console.warn('book load failed:', e.message);
    }
  }

  // a catalog entry that groups several books or volumes: show them as links to each one
  function showCollection(info) {
    $('bookTitle').textContent = showTitle(displayName);
    setReference(showTitle(displayName));
    $('bookText').replaceChildren();
    const intro = document.createElement('p');
    intro.dir = 'ltr'; // an english sentence: inside the right-to-left reader its colon landed at the wrong end
    intro.textContent = 'Choose a volume or commentary:';
    intro.style.fontSize = '20px';
    $('bookText').append(intro);
    const only = collectionTitles(info);
    // a picker with one entry is just an extra tap
    if (only.length === 1 && only[0] !== displayName) {
      location.replace(
        'book.html?name=' +
          encodeURIComponent(only[0]) +
          '&category=' +
          encodeURIComponent(category) +
          '&group=' +
          encodeURIComponent(group)
      );
      return;
    }
    collectionTitles(info).forEach((title) => {
      const a = document.createElement('a');
      a.href =
        'book.html?name=' +
        encodeURIComponent(title) +
        '&category=' +
        encodeURIComponent(category) +
        '&group=' +
        encodeURIComponent(group);
      a.textContent = showTitle(title);
      a.style.cssText =
        'display:block;direction:ltr;text-align:left;font:16px Open Sans,sans-serif;padding:8px;color:#0669bd';
      $('bookText').append(a);
    });
    $('sourceInfo').textContent = 'This catalog entry is a collection of books.';
  }

  // the reference shows under the header and in the pill at the top, like the daf name in the daf reader
  function setReference(text) {
    $('reference').textContent = text;
    if ($('topRefName')) $('topRefName').textContent = text;
  }
  // the lines of one section, on screen or not, paired by slot, so a line missing on one side does not move the english of every line after it
  async function linesOf(id) {
    const { pairs } = await lib.section(rec, outline.find((o) => o.id === id));
    return pairs.map((p) => ({ he: p.he, en: p.en || '' })).filter((p) => p.he || p.en);
  }
  // another section without leaving the page, so a shiur that is playing goes on
  async function openSection(id) {
    if (id === section || !outline.some((o) => o.id === id)) return;
    if (tool && tool !== 'sync') closeTool();
    section = id;
    const url = new URL(location.href);
    ['seg', 'com', 'find', 'halakhah'].forEach((p) => (params.delete(p), url.searchParams.delete(p)));
    url.searchParams.set('ref', id);
    history.replaceState(null, '', url);
    await loadSection();
  }
  const playing = () => !!window.IYUN_SHIUR?.player();
  async function loadSection() {
    $('halakhahNotice')?.remove();
    setReference(showTitle(displayName) + ' ' + sectionName(section));
    $('bookTitle').textContent = showTitle(displayName) + ' ' + sectionName(section);
    $('bookText').textContent = 'Loading text…';
    try {
      const item = outline.find((o) => o.id === section);
      if (!item) throw Error('Section not found');
      const lines = await linesOf(section);
      if (item.id !== section) return; // another section was opened while this one loaded
      if (!lines.length) throw Error('No text in this section');
      // a halachah of the yerushalmi ("6:2") is the line it starts at in its chapter; from here on the address names that line
      if (params.has('halakhah')) {
        const { starts } = await lib.section(rec, item);
        if (item.id !== section) return;
        const spot = params.get('halakhah');
        const line = lib.lineOf(starts, spot);
        if (line && !lib.lineOf(starts, spot, true)) {
          const notice = document.createElement('div');
          notice.id = 'halakhahNotice';
          notice.className = 'ref-notice';
          const message = document.createElement('span');
          message.setAttribute('role', 'status');
          const close = document.createElement('button');
          close.type = 'button';
          close.textContent = 'Dismiss';
          close.onclick = () => {
            notice.remove();
            $('bookText').focus({ preventScroll: true });
          };
          notice.append(message, close);
          $('bookText').before(notice);
          message.textContent = 'The requested line is unavailable in this edition. Showing the start of the halachah.';
        }
        params.delete('halakhah');
        params.set('seg', String(line || lines.length + 1));
        const at = new URL(location.href);
        at.searchParams.delete('halakhah');
        at.searchParams.set('seg', params.get('seg'));
        history.replaceState(null, '', at);
      }
      segments = lines;
      cursorAt = '';
      const openEnglish = lines.some((l) => l.en);
      active = 0;
      picked = false;
      beside.clear();
      // a text with no english cannot show a translation, so the box says so and is off, instead of ticked with nothing behind it
      const box = $('translation');
      if (box) {
        if (box.dataset.want === undefined) box.dataset.want = box.checked ? '1' : '';
        box.disabled = !openEnglish;
        box.checked = openEnglish && box.dataset.want === '1';
        box.title = openEnglish ? '' : 'There is no English translation of this text';
        box.parentElement.classList.toggle('is-off', !openEnglish);
        box.dispatchEvent(new Event('change'));
      }
      render();
      renderPhrase();
      showSource();
      noteField.load();
      updateBookmark();
      sectionList();
      document.title = showTitle(displayName) + ' ' + sectionName(section) + ' · Iyun';
      const seg = Number(params.get('seg'));
      if (Number.isInteger(seg) && seg > 0 && seg <= segments.length) goSegment(seg - 1, false); // deep link to one verse or line
      else if (resume && resume.seg > 0 && resume.seg <= segments.length) goSegment(resume.seg - 1, false);
      else if (params.has('seg') && params.get('seg') !== '0') {
        const notice = document.createElement('p');
        notice.className = 'ref-notice'; notice.setAttribute('role', 'status');
        notice.textContent = 'This section does not have the requested line or verse. Showing the start of the section.';
        $('bookText').before(notice);
        params.delete('seg');
        const url = new URL(location.href); url.searchParams.delete('seg'); history.replaceState(null, '', url);
      }
      recordBookVisit(seg > 0 && seg <= segments.length ? seg : picked ? active + 1 : 0);
      window.dispatchEvent(new CustomEvent('iyun:book-loaded', { detail: { section, canonical } }));
      if (picked && !resume?.word) landOnSegment(); // a place kept on this device is brought back to the word by reader-keep-place.js
    } catch (e) {
      showSectionError(e);
    }
  }

  // the source line under the text: the license of each language and how many lines have english
  // the editions printed beside the text (targum, rashi), which book-layout.js adds when it lays them out
  const beside = new Map();
  function showSource() {
    $('sourceInfo').textContent = sourceSummary();
    // paper has no Source panel, so the page itself says where its text is from
    const u = new URL(location.pathname, location.origin);
    u.search = new URLSearchParams({ name: displayName, category, ref: section });
    $('printSource').textContent = showTitle(displayName) + ' ' + sectionName(section) + '. ' + sourceSummary() + ' ' + u;
  }
  // first: the targum is named before the commentary, whichever of the two files arrives first
  function creditBeside(name, version, first) {
    const others = first ? [...beside].filter(([n]) => n !== name) : [];
    if (first) beside.clear();
    beside.set(name, lib.licenseText(version, 'edition not stated'));
    others.forEach(([n, credit]) => beside.set(n, credit));
    showSource();
  }
  function sourceSummary() {
    const hebrewPart = 'Hebrew: ' + lib.licenseText(rec.heV, 'not available for this title') + '. ';
    const englishPart = rec.enV
      ? 'English: ' +
        lib.licenseText(rec.enV) +
        (rec.enV.nc ? ' (non-commercial use only)' : '') +
        '. English lines in this section: ' +
        segments.filter((x) => x.en).length +
        ' of ' +
        segments.length +
        '.'
      : 'No English translation of this title exists in the open dataset.';
    return (
      hebrewPart +
      englishPart +
      [...beside].map(([name, credit]) => ' ' + name + ': ' + credit + '.').join('') +
      ' Text from the open Sefaria-Export dataset; no live service is used.'
    );
  }

  function showSectionError(e) {
    $('bookText').replaceChildren();
    const msg = document.createElement('p');
    msg.textContent =
      navigator.onLine === false
        ? 'You are offline and this section is not saved on this device yet.'
        : 'This section could not be loaded: ' + e.message + '.';
    msg.setAttribute('role', 'alert');
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'retry';
    retry.textContent = 'Try again';
    retry.onclick = () => loadSection();
    $('bookText').append(msg, retry);
    $('sourceInfo').textContent = String(e.message);
    segments = [];
    renderPhrase();
  }

  // one span per word, with the verse number in front, marks and punctuation are stored per word under "segment:word" keys, so they are read here and applied to each word
  function render() {
    const root = $('bookText'),
      hadFocus = !!cursor && cursor === document.activeElement;
    root.replaceChildren();
    words = [];
    const marks = read(key('marks'), {}),
      punctuation = read(key('punctuation'), {});
    const vowels = $('vowels').checked;
    segments.forEach((seg, si) => {
      const row = document.createElement('span');
      row.className = 'verse';
      row.dataset.segment = si;
      const num = document.createElement('span');
      num.className = 'verse-num';
      num.textContent = si + 1 + '.';
      row.append(num);
      const tokenList = seg.he.split(/\s+/).filter(Boolean);
      tokenList.forEach((token, wi) => {
        // sefaria writes the open and closed section breaks of the torah as {פ} and {ס}: shown as a small mark, not as a word with braces (it is not a word to click or look up)
        const brk = /^\{([פס])\}$/.exec(token);
        if (brk) {
          const m = document.createElement('span');
          m.className = 'section-mark';
          m.setAttribute('aria-hidden', 'true');
          m.textContent = brk[1];
          row.append(m, document.createTextNode(' '));
          return;
        }
        const w = document.createElement('span');
        w.className = 'word';
        w.dataset.segment = si;
        w.dataset.word = wi;
        // nikud (vowel signs and cantillation) is hidden unless the vowels checkbox is on, the maqaf stays b/c without it two words run into one
        const raw = vowels ? token : token.replace(/[\u0591-\u05bd\u05bf-\u05c7]/g, '');
        w.textContent = raw + (punctuation[si + ':' + wi] || '');
        if (marks[si + ':' + wi]) w.dataset.mark = marks[si + ':' + wi];
        w.onclick = () => onWordClick(si, wi);
        row.append(w, document.createTextNode(' '));
        words.push(w);
      });
      root.append(row, document.createTextNode(' '));
    });
    root.style.fontSize = $('size').value + 'px';
    cursor = null;
    const at = words.find((w) => w.dataset.segment + ':' + w.dataset.word === cursorAt) || words[0];
    if (!at) return;
    setCursor(at);
    // a frame later, b/c book-layout.js still moves the new lines into their rows and a moved word loses the focus
    if (hadFocus) requestAnimationFrame(() => at.isConnected && document.activeElement === document.body && at.focus());
  }

  // a section can have thousands of words, so tab stops once in the text and the arrows go on from there, only that word is called a button so a screen reader still reads the lines as text
  function setCursor(w) {
    if (w === cursor) return; // taking the tabindex off the focused word would drop the focus
    if (cursor) {
      cursor.removeAttribute('tabindex');
      cursor.removeAttribute('role');
    }
    cursor = w;
    cursorAt = w.dataset.segment + ':' + w.dataset.word;
    w.tabIndex = 0;
    w.setAttribute('role', 'button');
  }
  $('bookText').addEventListener('click', (e) => {
    const w = e.target.closest('.word');
    if (w && words.includes(w)) setCursor(w);
  }, true);
  $('bookText').addEventListener('keydown', (e) => {
    if (e.target !== cursor || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const step = { ArrowLeft: 1, ArrowRight: -1 }[e.key];
    if (!step && e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    e.stopPropagation(); // on a word the arrows go by word, not by line
    if (!step) return cursor.click();
    const next = words[words.indexOf(cursor) + step];
    if (!next) return;
    setCursor(next);
    next.focus();
  });

  // with a tool armed, a click edits that word, otherwise the click just moves to its line
  function onWordClick(si, wi) {
    const k = si + ':' + wi;
    if (armed === 'markup') {
      const marks = read(key('marks'), {});
      if (!marks[k] || marks[k] !== tool) {
        marks[k] = tool;
      } else delete marks[k];
      write(key('marks'), marks);
      render();
      return;
    }
    if (armed === 'punctuate') {
      const punctuation = read(key('punctuation'), {});
      if (punct) punctuation[k] = punct;
      else delete punctuation[k];
      write(key('punctuation'), punctuation);
      render();
      return;
    }
    goSegment(si);
  }

  function recordBookVisit(segment) {
    // one book can be opened by several names and categories, the menu's own keeps one line for it in the recent list
    const place = lib.catalogPlace(canonical) || { name: displayName, category, group };
    window.IYUN_PROGRESS?.recordVisit?.({kind:'book',title:place.name,category:place.category,group:place.group,ref:section,segment,at:Date.now()});
  }
  // a link to one line (or continuing where you were) scrolls to it before the targum and the commentaries are laid out beside the text, and they push it down the page: it is held in view while they arrive, until the reader does anything
  let endLanding = null;
  function landOnSegment() {
    endLanding?.();
    const at = active,
      acts = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
    const hold = () => {
      if (active !== at) return endLanding?.();
      document.querySelector('.verse[data-segment="' + at + '"]')?.scrollIntoView({ block: 'center', behavior: 'instant' });
    };
    const watch = new ResizeObserver(hold);
    const timer = setTimeout(() => endLanding?.(), 6000);
    endLanding = () => {
      endLanding = null;
      watch.disconnect();
      clearTimeout(timer);
      acts.forEach((n) => window.removeEventListener(n, stop, true));
    };
    const stop = () => endLanding?.();
    acts.forEach((n) => window.addEventListener(n, stop, true));
    hold();
    watch.observe($('bookText'));
  }
  // makes line i the active one, only the tab that moved sends the change to others (broadcast), so a tab that is following does not echo it back
  function goSegment(i, broadcast = true) {
    if (!segments.length) return;
    active = Math.max(0, Math.min(segments.length - 1, i));
    picked = true;
    if (broadcast) recordBookVisit(active + 1);
    words.forEach((w) => w.classList.toggle('selected', Number(w.dataset.segment) === active));
    renderPhrase();
    window.dispatchEvent(new CustomEvent('iyun:book-segment', { detail: { index: active } }));
    const row = document.querySelector('.bk-row[data-segment="' + active + '"]');
    const verse = document.querySelector('.verse[data-segment="' + active + '"]');
    const anchor = verse?.getClientRects().length ? verse : row?.querySelector('.bk-en');
    anchor?.scrollIntoView({ block: 'center', behavior: smoothScroll() });
    if (channel && broadcast) channel.postMessage({ ref: sectionRef(), segment: active });
    if (cloud?.user && broadcast && cloud.liveMode() === 'lead')
      cloud
        .request(cloud.liveRoute(), {
          method: 'POST',
          body: JSON.stringify({ ref: sectionRef(), segment: active, url: liveUrl() }),
        })
        .catch(() => {});
  }
  // link to the current line, used when the server relays a live position to other devices
  function liveUrl() {
    const u = new URLSearchParams();
    u.set('name', displayName);
    u.set('category', category);
    u.set('ref', section);
    u.set('seg', String(active + 1));
    return 'book.html?' + u.toString();
  }
  // the phrase bar shows the active line, in english when the translation box is ticked and the line has english
  function renderPhrase() {
    const s = segments[active];
    $('phraseText').textContent = !s ? '' : $('translation').checked && s.en ? s.en : s.he || s.en;
    $('phraseText').lang = (($('translation').checked && s?.en) || !s?.he) ? 'en' : 'he';
    $('phraseText').dir = $('phraseText').lang === 'en' ? 'ltr' : 'rtl';
  }
  function shiftSection(dir) {
    const ids = outline.map((o) => o.id),
      i = ids.indexOf(section),
      next = ids[Math.max(0, Math.min(ids.length - 1, i + dir))];
    if (next === undefined || next === section) return;
    if (playing()) openSection(next).then(() => window.scrollTo(0, 0));
    else location.href = sectionHref(next);
  }

  $('prev').onclick = () => shiftSection(-1);
  $('next').onclick = () => shiftSection(1);
  $('phrasePrev').onclick = () => goSegment(active - 1);
  $('phraseNext').onclick = () => goSegment(active + 1);
  // on a phone the phrase bar can be folded down to one small button, and the page keeps room under the last line for whatever the bar still covers (ml-61)
  const FOLD_KEY = 'iyun.book.phraseFolded';
  const strip = document.querySelector('.translation-strip');
  function setFolded(folded) {
    strip.classList.toggle('folded', folded);
    $('phraseFold').setAttribute('aria-expanded', String(!folded));
    $('phraseFold').setAttribute('aria-label', folded ? 'Show the phrase bar' : 'Hide the phrase bar');
    $('phraseFold').textContent = folded ? '⌃' : '⌄';
  }
  // reading storage throws when the browser blocks it, the strip then simply starts open
  let foldedBefore = false;
  try {
    foldedBefore = localStorage.getItem(FOLD_KEY) === '1';
  } catch {}
  setFolded(foldedBefore);
  $('phraseFold').onclick = () => {
    const folded = !strip.classList.contains('folded');
    setFolded(folded);
    try {
      localStorage.setItem(FOLD_KEY, folded ? '1' : '0');
    } catch {}
  };
  const roomForStrip = () => {
    const r = strip.getBoundingClientRect();
    document.documentElement.style.setProperty('--strip-space', r.height ? Math.ceil(window.innerHeight - r.top + 16) + 'px' : '0px');
  };
  if (window.ResizeObserver) new ResizeObserver(roomForStrip).observe(strip);
  window.addEventListener('resize', roomForStrip);
  roomForStrip();
  // the family styles size the hebrew in rem, so the slider also sets a scale they multiply by (28 is the default size)
  const applySize = () => {
    $('sizeValue').textContent = $('size').value;
    $('bookText').style.fontSize = $('size').value + 'px';
    document.body.style.setProperty('--he-scale', String(Number($('size').value) / 28));
  };
  $('controlsClose').onclick = () => {
    const t = $('settingsToggle');
    if (!$('controls').hidden) t.click();
    t.focus();
  };
  $('size').oninput = () => {
    write('iyun.book.size', $('size').value);
    applySize();
  };
  $('size').value = pref('iyun.book.size', 28);
  applySize();
  $('vowels').onchange = render;
  $('translation').addEventListener('change', (e) => {
    // only a person's own tick or untick is remembered, not the box being switched off for a text without english
    if (e.isTrusted) $('translation').dataset.want = $('translation').checked ? '1' : '';
  });
  $('translation').onchange = renderPhrase;
  $('theme').onchange = () => {
    document.body.dataset.theme = $('theme').value;
    write('iyun.book.theme', $('theme').value);
    window.IYUN_SHELL?.pickReaderTheme($('theme').value === 'day' ? 'light' : $('theme').value);
  };
  const sitePick = window.IYUN_SHELL?.readerTheme() || '';
  $('theme').value = sitePick ? (sitePick === 'light' ? 'day' : sitePick) : pref('iyun.book.theme', 'day');
  document.body.dataset.theme = $('theme').value;
  $('settingsToggle').onclick = () => {
    $('controls').hidden = !$('controls').hidden;
    $('settingsToggle').setAttribute('aria-expanded', String(!$('controls').hidden));
  };
  // under 1150px the control center floats over the text, so it starts closed there (reader sees the text and the sheet button first)
  // the text comes first: the panel opens when it is asked for, as in the daf reader
  $('controls').hidden = true;
  function syncSettingsButton() {
    $('settingsToggle').setAttribute('aria-expanded', String(!$('controls').hidden));
    document.body.classList.toggle('controls-open', !$('controls').hidden);
  }
  $('settingsToggle').onclick = (e) => {
    $('controls').hidden = !$('controls').hidden;
    syncSettingsButton();
    // opened from the keyboard (a click with no pointer): go into the panel, it sits far down the tab order
    if (e.detail === 0 && !$('controls').hidden) $('controlsClose').focus();
  };
  syncSettingsButton();
  // the pill in the header opens the sections list (drawer on a phone, side list otherwise)
  $('topRef').onclick = () => {
    if (getComputedStyle($('sectionsToggle')).display !== 'none') $('sectionsToggle').click();
    else
      (
        $('sectionsList').querySelector('.current') || $('sectionsList').querySelector('a')
      )?.focus();
  };
  $('findTop').onclick = () => $('findToggle').click();
  // a text box kept in step with other tabs, both versions stay if two tabs change it at once (item-merge.js), where is a function so the box follows the section on screen
  const textField = (area, where) =>
    window.IYUN_ITEMS.field(area, { key: where, get: () => String(read(where(), '') || ''), set: (text) => write(where(), text) });
  const noteField = textField($('notes'), () => key('notes'));
  // bookmarks and marks changed in another tab show here
  const fromOtherTab = (k) => {
    if (k === null || k === 'iyun.book.bookmarks') updateBookmark();
    if (segments.length && (k === null || k === key('marks') || k === key('punctuation'))) render();
  };
  window.addEventListener('storage', (e) => fromOtherTab(e.key));
  window.addEventListener('pageshow', (e) => e.persisted && fromOtherTab(null));

  // bookmarks are one list for all books, keyed by section reference
  $('bookmark').onclick = () => {
    const list = read('iyun.book.bookmarks', []),
      id = sectionRef(),
      i = list.indexOf(id);
    if (i < 0) list.push(id);
    else list.splice(i, 1);
    write('iyun.book.bookmarks', list);
    // the sync record remembers removals too, so another device does not bring this bookmark back
    if (window.IYUN_PROGRESS && window.IYUN_PROGRESS.noteBookmark)
      window.IYUN_PROGRESS.noteBookmark(localStorage, 'book', id, i < 0);
    updateBookmark();
  };
  function updateBookmark() {
    const on = read('iyun.book.bookmarks', []).includes(sectionRef());
    $('bookmark').classList.toggle('on', on);
    $('bookmark').setAttribute('aria-pressed', String(on));
    $('bookmark').setAttribute('aria-label', on ? 'Bookmarked' : 'Bookmark this section');
    $('bookmark').title = on ? 'Bookmarked. Press to remove the bookmark' : 'Bookmark this section';
  }

  const apps = [
    ['markup', 'Markup'],
    ['punctuate', 'Punctuation'],
    ['flowcharts', 'Flowcharts'],
    ['sync', 'Audio sync'],
    ['writer', 'Writer'],
    ['touchquiz', 'TouchQuiz'],
    ['related', 'Related sources'],
    ['collections', 'Collections'],
    ['chavruta', 'Chavruta'],
    ['media', 'Media'],
    ['live', 'Live'],
    ['networks', 'Chaburahs'],
    ['ask', 'Ask Leviathan'],
    ['chipus', 'Search'],
  ];

  const commands = $('appsDrawer');
  const groups = [
    ['Read', ['chipus', 'related', 'ask', 'sync']],
    ['Write and review', ['writer', 'flowcharts', 'touchquiz', 'collections']],
    ['Mark a passage', ['markup', 'punctuate', 'media']],
    ['Learn together', ['chavruta', 'networks', 'live']],
  ];
  for (const [title, ids] of groups) {
    const group = document.createElement('fieldset');
    const label = document.createElement('legend');
    label.textContent = title;
    group.append(label);
    for (const id of ids) {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.workspaceTool = id;
      b.textContent = apps.find(item => item[0] === id)[1];
      b.onclick = () => openTool(id);
      group.append(b);
    }
    $('appsList').append(group);
  }
  commands.onkeydown = e => e.stopPropagation();
  $('appsToggle').onclick = () => {
    commands.showModal();
    $('appsToggle').setAttribute('aria-expanded', 'true');
  };
  $('moreTools').onclick = () => {
    const open = $('moreTools').parentElement.classList.toggle('more-open');
    $('moreTools').setAttribute('aria-expanded', String(open));
  };
  $('appsClose').onclick = () => commands.close();
  commands.onclose = () => $('appsToggle').setAttribute('aria-expanded', 'false');
  $('toolClose').onclick = closeTool;

  // closing a tool runs the cleanup hooks it attached to its elements and releases its audio
  function closeTool(switching) {
    const wasOpen = !$('toolPanel').hidden;
    tool = '';
    armed = '';
    $('toolPanel').hidden = true;
    if (wasOpen && switching !== true) window.IYUN_SHELL?.focusBack($('toolPanel'), toolOpener, $('appsToggle'));
    Array.from($('toolBody').querySelectorAll('*')).forEach((item) => item._cleanup?.());
    // the tool panel is emptied on the next open, which also stops audio sync and frees its file
    $('toolBody').replaceChildren();
  }
  function loadScript(src) {
    return new Promise((yes, no) => {
      const s = document.createElement('script');
      s.src = src;
      s.onload = yes;
      s.onerror = () => {
        s.remove();
        no(Error(src));
      };
      document.head.append(s);
    });
  }
  function node(tag, text) {
    const n = document.createElement(tag);
    if (text !== undefined) n.textContent = text;
    return n;
  }
  function button(root, label, fn) {
    const b = node('button', label);
    b.onclick = fn;
    root.append(b);
    return b;
  }
  function paragraph(root, text) {
    root.append(node('p', text));
  }
  function input(root, placeholder) {
    const e = node('input');
    e.placeholder = placeholder;
    e.setAttribute('aria-label',placeholder);
    root.append(e);
    return e;
  }
  function area(root, placeholder, value) {
    const e = node('textarea');
    e.rows = 9;
    e.placeholder = placeholder;
    e.value = value || '';
    root.append(e);
    return e;
  }
  const MARK_CATEGORIES = [
    ['Statement', '#218aff'],
    ['Proof', '#f46d31'],
    ['Attack', '#f14b46'],
    ['Defense', '#4cbd4e'],
    ['Question', '#e6bd00'],
    ['Answer', '#a54af7'],
  ];
  const PUNCTUATION_CHOICES = [
    ['Period', '.'],
    ['Comma', ','],
    ['Colon', ':'],
    ['Question', '?'],
    ['Sof pasuk', '׃'],
    ['Remove', ''],
  ];

  // each tool fills the panel body, dataKey is where that tool keeps its saved data for this section
  const toolBuilders = {
    markup(root) {
      paragraph(
        root,
        'Choose a category, then click words in the text. Your marks are saved in this browser.'
      );
      MARK_CATEGORIES.forEach(([label, color]) => {
        const b = button(root, label, () => {
          tool = label.toLowerCase();
          armed = 'markup';
          root.querySelectorAll('button').forEach((x) => (x.style.outline = ''));
          b.style.outline = '2px solid ' + color;
        });
        b.style.color = color;
      });
      button(root, 'Done', closeTool);
    },

    punctuate(root) {
      paragraph(root, 'Choose punctuation, then click a Hebrew word.');
      const choices=node('div');choices.className='study-mark-choices';root.append(choices);
      PUNCTUATION_CHOICES.forEach(([label,mark])=>{
        const b=button(choices,label+' '+(mark||''),()=>{punct=mark;armed='punctuate';choices.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));});
        b.setAttribute('aria-pressed','false');
      });
      button(root, 'Done', closeTool);
    },

    flowcharts(root) {
      window.IYUN_PERSONAL_FLOW?.mount(root,{key:'iyun.workspace.flow.v1',ref:'book:'+sectionRef(),current:()=>active,text:i=>(segments[i]?.he||segments[i]?.en||'').slice(0,100),open:goSegment});
      paragraph(root, 'Follow this section line by line. Select a node to focus the text.');
      segments.forEach((seg, i) =>
        button(root, i + 1 + '. ' + seg.he.slice(0, 75), () => goSegment(i)).classList.add('study-line-node')
      );
    },

    writer(root, dataKey) {
      paragraph(root, 'Private notes for this section.');
      textField(area(root, 'Write a draft…', ''), () => dataKey);
    },

    // the question helper is part of the site but it only answers where the server has it connected, so say plainly when it is not and never show a made up answer
    ask(root) {
      paragraph(root, 'Leviathan by Iyun is an AI helper. Ask it about this section.');
      const unavailable = (text) => {
        const q = input(root, 'Ask a question');
        q.disabled = true;
        q.setAttribute('aria-label', 'Ask a question');
        const go = button(root, 'Ask', () => {});
        go.disabled = true;
        const note = node('p', text);
        note.setAttribute('role', 'status');
        root.append(note);
      };
      const off = 'Leviathan is not connected on this site yet, so it cannot answer. Search and the other tools still work.';
      if (!cloud) return unavailable(off);
      cloud.ready.then(() => {
        if (tool !== 'ask') return;
        if (!cloud.ai) return unavailable(off);
        if (!cloud.user) return paragraph(root, 'Sign in to ask Leviathan.');
        window.IYUN_CHIPUS.mount(root, {
          cloud,
          ref: 'book:' + sectionRef(),
          label: sectionRef(),
          passage: () => segments.map((s) => s.he + ' ' + s.en).join(' '),
        });
      });
    },

    chipus(root) {
      paragraph(
        root,
        'Find a word in the loaded section. Asking Leviathan, the AI helper, is available when you are signed in and the site has it turned on.'
      );
      const q = input(root, 'Search Hebrew or English');
      const results = node('div');
      root.append(results);
      q.oninput = () => {
        results.replaceChildren();
        const query = window.IYUN_SEARCH_TEXT.plain(q.value);
        if (!query) return;
        segments.forEach((s, i) => {
          if ([s.he, s.en].some((t) => window.IYUN_SEARCH_TEXT.plain(t).includes(query)))
            button(results, i + 1 + '. ' + (s.he || s.en).slice(0, 60), () => goSegment(i));
        });
      };
      if (!cloud) return;
      cloud.ready.then(() => {
        // the panel may have been closed or switched while the account state loaded
        if (tool !== 'chipus' || !cloud.ai || !cloud.user) return;
        // the conversation (history, follow-ups, cancel) is in chipus-log.js
        window.IYUN_CHIPUS.mount(root, {
          cloud,
          ref: 'book:' + sectionRef(),
          label: sectionRef(),
          passage: () => segments.map((s) => s.he + ' ' + s.en).join(' '),
        });
      });
    },

    async sync(root) {
      paragraph(root, 'Loading…');
      try {
        if (!window.IYUN_SHIUR) for (const file of ['shiur-match.js', 'shiur-sync.js']) await loadScript(file);
      } catch {
        if (tool === 'sync' && root.isConnected) root.firstChild.textContent = 'Audio sync could not be loaded. Check your connection and open it again.';
        return;
      }
      if (tool !== 'sync' || root.childElementCount !== 1) return; // closed or opened again meanwhile
      root.replaceChildren();
      window.IYUN_SHIUR.mount(root);
      const hand = node('details'),
        body = node('div');
      hand.className = 'sync-by-hand';
      hand.append(node('summary', 'Link lines by hand'), body);
      root.append(hand);
      // the recording, waveform and cue editor are in audio-sync.js; this supplies the cues of the section on screen
      let shown = '';
      const show = () => {
        if (shown === section) return;
        shown = section;
        const cues = key('sync');
        body.querySelectorAll('*').forEach((x) => x._cleanup?.());
        body.replaceChildren();
        window.IYUN_AUDIO_SYNC.mount(body, {
          get: () => read(cues, []),
          set: (list) => write(cues, list),
          current: () => active,
          text: (i) => (segments[i]?.he || segments[i]?.en || '').slice(0, 100),
          goTo: goSegment,
        });
      };
      show();
      window.addEventListener('iyun:book-loaded', show);
      hand._cleanup = () => window.removeEventListener('iyun:book-loaded', show);
    },

    live(root) {
      paragraph(
        root,
        'Follow this passage in another browser tab. With an account, your other devices follow through the server.'
      );
      button(root, 'Copy this page link', () => navigator.clipboard?.writeText(location.href));
    },

    // cards live in chazarah (chazarah.js); older cards saved under dataKey are brought in by its migration, nothing is written to dataKey any more
    touchquiz(root, dataKey) {
      const Z = window.IYUN_CHAZARAH?.shared?.();
      if (!Z) return paragraph(root, 'Cards are not available right now. Reload the page to try again.');
      paragraph(root, 'Make study cards for this section. They are reviewed in Chazarah, on a schedule.');
      const ref = dataKey.replace(/^iyun\.book\./, '').replace(/\.touchquiz$/, ''),
        question = input(root, 'Question'),
        answer = input(root, 'Answer'),
        msg = node('p'),
        list = node('div');
      question.dir = answer.dir = 'auto';
      question.maxLength = 600;
      answer.maxLength = 2100;
      let attached = null;
      const place = node('p');
      place.setAttribute('role', 'status');
      root.append(place);
      const attach = button(root, 'Attach current line', () => {
        if (!segments[active]) {
          msg.textContent = 'Wait for the text to load before choosing a line.';
          return;
        }
        attached = { ref, readerName: displayName, segment: String(active), label: sectionRef() + ', displayed line ' + (active + 1), url: liveUrl() };
        place.textContent = 'Attached to ' + attached.label;
        detach.hidden = false;
        draft.keep();
      });
      const detach = button(root, 'Remove line link', () => {
        attached = null;
        place.textContent = 'This card is for the section.';
        detach.hidden = true;
        draft.keep();
        attach.focus();
      });
      detach.hidden = true;
      const draft = window.IYUN_SHELL.draft('book.' + ref, [question, answer], () => attached);
      if (draft.extra) {
        attached = draft.extra;
        place.textContent = 'Attached to ' + attached.label;
        detach.hidden = false;
      }
      msg.setAttribute('role', 'status');
      root.append(msg, list);
      const show = () => {
        list.replaceChildren();
        Object.values(Z.load().cards)
          .filter((c) => c.source?.ref === ref)
          .forEach((c) =>
            // clicking a card flips it between question and answer
            button(list, c.front, (ev) => {
              ev.target.textContent = ev.target.textContent === c.front ? c.back : c.front;
            })
          );
        const s = Z.stats(),
          a = node('a');
        a.href = 'chazarah.html';
        a.textContent = 'Review in Chazarah (' + s.due + ' due, ' + s.total + ' in all)';
        list.append(a);
      };
      button(root, 'Add card', () => {
        try {
          const r = Z.addManual(question.value, answer.value, attached || { ref, segment: '' });
          msg.textContent = r.added ? 'Saved.' : 'You already have this card.';
          if (r.added) {
            attached = null;
            detach.hidden = true;
            place.textContent = '';
            question.value = '';
            answer.value = '';
            draft.keep();
          }
        } catch (e) {
          msg.textContent = e.message;
        }
        show();
      });
      show();
    },

    related(root) {
      const verse = !complex && segments.length ? ':' + (active + 1) : '';
      window.IYUN_RELATED_PANEL?.mount(root, {
        ref: canonical + ' ' + section + verse,
        book: canonical,
        getShard: () => lib.related(canonical),
        // a target opens only when the reference resolver finds exactly one place for it in this library
        resolve: (text) => {
          const r = window.IYUN_REF?.resolve(text, { catalog: window.IYUN_CATALOG });
          return r && r.status === 'exact' ? r.candidates[0].url : null;
        },
      });
      // the panel follows the line the reader moves to
      const follow = () => tool === 'related' && toolBuilders.related(root);
      window.addEventListener('iyun:book-segment', follow, { once: true });
    },

    collections(root, dataKey) {
      paragraph(root, 'Save the current line to a named collection in this browser.');
      let items = read(dataKey, []);
      const list = node('div');
      root.append(list);
      const show = () => {
        list.replaceChildren();
        items.forEach((c) => button(list, (c.name ? c.name + ' · ' : '') + (c.he || 'Line ' + (c.segment + 1)).slice(0, 80), () => goSegment(c.segment)));
      };
      const name = document.createElement('input');
      name.placeholder = 'Collection name';
      name.setAttribute('aria-label', 'Collection name');
      name.maxLength = 80;
      root.append(name);
      button(root, 'Save current line', () => {
        items = read(dataKey, []); // another tab may have added lines
        items.push({ name: name.value.trim() || 'Study list', segment: active, he: segments[active]?.he || '' });
        write(dataKey, items);
        name.value = '';
        show();
      });
      const all = document.createElement('p'), link = document.createElement('a');
      link.href = 'notes.html#collections';
      link.textContent = 'All collections';
      all.append(link);
      root.append(all);
      show();
    },

    media(root, dataKey) {
      // older saves are plain url strings; they are read as links not tied to a line
      const items = () => read(dataKey, []).map((x) => (typeof x === 'string' ? { url: x, title: '', segment: null } : x));
      window.IYUN_MEDIA.mount(root, {
        get: items,
        set: (list) => write(dataKey, list),
        current: () => active,
        label: (i) => (segments[i]?.he || segments[i]?.en || '').slice(0, 100),
        goTo: goSegment,
      });
    },

    chavruta(root, dataKey) {
      paragraph(root, 'Keep a private draft or discuss this line with a shared group.');
      textField(area(root, 'What would you ask your chavruta?', ''), () => dataKey);
      if (cloud) {
        const shared = node('div');
        root.append(shared);
        cloud.mountDiscussion(shared, sectionRef() + ':' + active);
      }
    },

    networks(root, dataKey) {
      paragraph(root, 'Name local study groups or create a private shared group.');
      let groups = read(dataKey, []);
      const nameInput = input(root, 'Local group name'),
        list = node('div');
      root.append(list);
      const show = () => {
        list.replaceChildren();
        groups.forEach((g) => paragraph(list, g));
      };
      button(root, 'Add local group', () => {
        if (!nameInput.value.trim()) return;
        groups = read(dataKey, []);
        groups.push(nameInput.value.trim());
        write(dataKey, groups);
        nameInput.value = '';
        show();
      });
      show();
      if (cloud) {
        const shared = node('div');
        root.append(shared);
        cloud.mountNetworks(shared);
      }
    },
  };

  let toolOpener = null;
  function openTool(id) {
    if (!toolBuilders[id]) return;
    const opener = document.activeElement;
    closeTool(true);
    if (opener && !$('toolPanel').contains(opener)) toolOpener = opener;
    if (commands.open) {
      toolOpener = $('appsToggle');
      commands.close();
    }
    tool = id;
    armed = '';
    $('toolPanel').hidden = false;
    $('toolPanel').dataset.studyTool = id;
    $('toolTitle').textContent = apps.find((x) => x[0] === id)[1];
    const root = $('toolBody');
    root.replaceChildren();
    toolBuilders[id](root, key(id));
    $('toolClose').focus();
  }

  // other reader tabs on the same book share their position over this channel, browsers without BroadcastChannel simply do not sync between tabs
  let channel = null;
  try {
    channel = new BroadcastChannel('iyun.book.live');
    channel.onmessage = (e) => {
      if (e.data.ref === sectionRef() && e.data.segment !== active)
        goSegment(e.data.segment, false);
    };
  } catch {}

  // following: move with the leader; if they are in another section or book, go there
  window.addEventListener('iyun:cloudlive', (e) => {
    if (!cloud || cloud.liveMode() !== 'follow') return;
    const d = e.detail;
    if (d.ref === sectionRef()) {
      if (d.segment !== active) goSegment(d.segment, false);
    } else if (d.url) location.href = d.url;
  });

  // keys are ignored while typing in a field, and while ctrl, alt or cmd is held
  document.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if ($('helpDialog') && !$('helpDialog').hidden) return; // the help dialog is modal, reader-extras.js handles its keys
    if (/input|textarea|select/i.test(e.target.tagName) || e.target.isContentEditable) {
      if (e.key === 'Escape') e.target.blur();
      return;
    }
    if (e.key === 'ArrowLeft') goSegment(active + 1);
    if (e.key === 'ArrowRight') goSegment(active - 1);
    // page up and page down are left to the browser, they scroll
    if (e.key === '[') shiftSection(-1);
    if (e.key === ']') shiftSection(1);
    if (e.key === 'Escape') closePanels();
  });
  // escape closes the open tool or drawer and gives focus back to its button
  function closePanels() {
    if (!$('toolPanel').hidden) return closeTool();
    if ($('sectionsPane').classList.contains('open')) {
      $('sectionsToggle').click();
      $('sectionsToggle').focus();
    } else if (
      // the control center only floats over the text on narrower screens, beside it there is nothing to get out of the way
      !$('controls').hidden &&
      window.matchMedia('(max-width: 1150px)').matches &&
      ($('controls').contains(document.activeElement) || document.activeElement === $('settingsToggle'))
    ) {
      $('controlsClose').click();
    }
  }

  // read-only view for reader-extras.js (commentary, find, cite and share), so that file does not need access to this closure
  window.IYUN_BOOK = {
    get rec() {
      return rec;
    },
    get outline() {
      return outline;
    },
    get section() {
      return section;
    },
    creditBeside,
    get canonical() {
      return canonical;
    },
    get segments() {
      return segments;
    },
    get active() {
      return active;
    },
    get picked() {
      return picked;
    },
    get displayName() {
      return displayName;
    },
    get category() {
      return category;
    },
    goSegment,
    linesOf,
    drawing: (lang, text) => lib.drawing(rec, lang, text),
    openSection,
    sectionName,
    sectionRef,
    sectionHref,
    shiftSection,
    words: () => words,
    node,
    button,
  };
  init();
})();
