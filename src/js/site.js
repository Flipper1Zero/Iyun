// home page script: the library browser, site search, resume strip, today's learning and the sign in / sign up dialog, the stack of featured sefarim and the section tiles are in home.js
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const catalog = window.IYUN_CATALOG || {};
  const showTitle = window.IYUN_DISPLAY?.title || (s => s);
  const titleTerms = window.IYUN_DISPLAY?.terms || (s => s);
  // the five books are called chumash on screen, but the stored group name stays Torah so saved places and old links keep working
  const showGroup = (cat, g) => (cat === 'Tanach' && g === 'Torah' ? 'Chumash' : showTitle(g));
  const showRef = window.IYUN_DISPLAY?.ref || (s => s);
  // learning progress from progress.js home page offers to continue where the reader stopped, talmud tab shows how far each tractate has gone
  const progress = window.IYUN_PROGRESS;
  // the bar fills from empty to the real percentage the first time it is drawn on a page; later redraws just show it
  let barsAnimated = false;
  function fillTo(span, pct) {
    const target = pct + '%';
    if (barsAnimated || !window.IYUN_SHELL || !window.IYUN_SHELL.motionAllowed()) {
      span.style.width = target;
      return;
    }
    barsAnimated = true;
    span.style.width = '0%';
    span.style.transition = 'width .95s cubic-bezier(.2,.75,.2,1) .5s';
    requestAnimationFrame(() => requestAnimationFrame(() => (span.style.width = target)));
  }
  // the Mishnah, the Tosefta and the two Talmuds share their names, so a visit says which one it was; a plain name is the Gemara
  const SHARED = { Mishnah: 'Mishnah ', Tosefta: 'Tosefta ', 'Talmud Yerushalmi': 'Yerushalmi ' };
  const visitTitle = (r) => {
    const name = showTitle(r.title);
    const which = (r.kind === 'book' && SHARED[r.category]) || '';
    return (name.startsWith(which) ? '' : which) + name + ' ' + r.ref;
  };
  // tab is 'Talmud' or 'Talmud Yerushalmi' for the library row, nothing for the home card (whatever was opened last)
  function resumeLink(className, tab) {
    const last = latestVisit(tab);
    if (!last) return null;
    const a = document.createElement('a');
    a.className = className;
    a.href = progress.visitHref(last);
    const kicker = document.createElement('span');
    kicker.className = 'resume-kicker';
    kicker.textContent = window.IYUN_I18N?.t('home.resume','Continue learning') || 'Continue learning';
    const strong = document.createElement('strong');
    strong.textContent = visitTitle(last);
    a.append(kicker, strong);
    if (last.kind !== 'daf') return a;
    const sum = progress.summary(last.title);
    // show real progress, including zero learned, once the reader knows the total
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
      fillTo(fill, sum.learned / sum.total * 100);
      bar.append(fill);
      const small = document.createElement('small');
      small.textContent = description;
      a.append(bar, small);
    }
    return a;
  }
  // combine older gemara history (including synced resume) with new sefer visits
  function latestVisit(tab) {
    if (!progress) return null;
    // a bavli daf is saved as a daf visit and a yerushalmi page as a book visit, so the two tabs each get their own
    const isYer = (r) => r.kind === 'book' && r.category === 'Talmud Yerushalmi';
    if (tab === 'Talmud Yerushalmi') return progress.history().find(isYer) || null;
    const local = tab ? progress.history().find((r) => r.kind === 'daf') : progress.history()[0];
    const last = progress.last();
    const synced = last ? {kind:'daf',title:last.title,ref:last.daf,at:Number(last.at)||0} : null;
    return local && (!synced || local.at >= synced.at) ? local : synced;
  }
  // "clear" hides what was opened before this moment from the recent row, on this device only, the reading history is synced and merges between devices, so it is not deleted; the time is kept here and older visits are filtered out
  const CLEARED_KEY = 'iyun.recent.clearedAt';
  function clearedAt() {
    try {
      return Number(localStorage.getItem(CLEARED_KEY)) || 0;
    } catch {
      return 0;
    }
  }
  function recentRow(skip) {
    if (!progress) return null;
    const cutoff = clearedAt();
    const old = progress.recent().map(r=>({kind:'daf',title:r.title,ref:r.daf,at:0}));
    const list = [...progress.history(),...old].filter((r,i,all) =>
      (!cutoff || r.at > cutoff) &&
      (!skip || progress.visitKey(r) !== progress.visitKey(skip)) &&
      all.findIndex(v=>progress.visitKey(v)===progress.visitKey(r))===i
    );
    // nothing recent: no row at all, so no "recent" label and no clear button
    if (!list.length) return null;
    const row = document.createElement('nav');
    row.className = 'recent-row';
    row.setAttribute('aria-label', 'Recently opened');
    const label = document.createElement('span');
    label.textContent = window.IYUN_I18N?.t('home.recent','Recent') || 'Recent';
    row.append(label);
    list.slice(0, 3).forEach((r) => {
      const a = document.createElement('a');
      a.href = progress.visitHref(r);
      a.textContent = visitTitle(r);
      row.append(a);
    });
    const clear = document.createElement('button');
    clear.type = 'button';
    clear.className = 'recent-clear';
    clear.textContent = window.IYUN_I18N?.t('home.clear','Clear') || 'Clear';
    clear.setAttribute('aria-label', 'Clear the recently opened list');
    clear.onclick = () => {
      try {
        localStorage.setItem(CLEARED_KEY, String(Date.now()));
      } catch {}
      renderResume();
    };
    row.append(clear);
    return row;
  }
  function renderResume() {
    const link = resumeLink('resume-card');
    const recents = recentRow(latestVisit());
    $('resumeSlot').replaceChildren(...(link ? [link] : []), ...(recents ? [recents] : []));
  }
  // several events fire as the page loads; drawing once after they settle lets the progress bar fill a single time
  let resumeTimer = null;
  function scheduleResume() {
    clearTimeout(resumeTimer);
    resumeTimer = setTimeout(renderResume, 120);
  }
  scheduleResume();
  window.addEventListener('iyun:history', scheduleResume);
  window.addEventListener('storage', e => {
    if (!e.key || e.key === 'iyun.reading-history.v1' || e.key === 'iyun.recent.v1' || e.key.startsWith('iyun.progress.')) scheduleResume();
  });
  window.addEventListener('iyun:lang', scheduleResume);
  window.addEventListener('iyun:progress', () => {
    scheduleResume();
    if (!$('library').hidden && !selected) renderGroups();
  });
  // the library overlay shows one category at a time; `selected` is the open book, if any
  let category = 'Tanach',
    selected = null;
  // yerushalmi is reached through the talmud tab's bavli/yerushalmi switch, not its own tab
  const tabs = Object.keys(catalog).filter((x) => x !== 'Talmud Yerushalmi');
  // a plain press on library starts at the first section, b/c remembering the last tab sent people back to talmud after they had left it, only a category tile or a #library=name link picks another one
  let libraryOpener = null,
    searchOpener = null;
  function openLibrary(cat) {
    if ($('library').hidden) libraryOpener = document.activeElement;
    category = (Object.hasOwn(catalog, cat || '') && cat) || tabs[0] || 'Tanach';
    selected = null;
    $('library').hidden = false;
    renderTabs();
    renderGroups();
    document.body.style.overflow = 'hidden';
  }
  function closeLibrary() {
    if (/^#library/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search);
    const wasOpen = !$('library').hidden;
    libraryIsArrival = false;
    $('library').hidden = true;
    document.body.style.overflow = '';
    if (wasOpen) window.IYUN_SHELL?.focusBack($('library'), libraryOpener);
  }
  // someone who came to the library from another page goes back to that page when they close it
  function fromPage() {
    try {
      const from = new URL(document.referrer);
      return from.origin === location.origin && !/^\/(index(\.html)?)?$/.test(from.pathname) && history.length > 1;
    } catch {
      return false;
    }
  }
  let libraryIsArrival = /^#library/.test(location.hash) && fromPage();
  function leaveLibrary() {
    if (libraryIsArrival && !$('library').hidden) history.back();
    else closeLibrary();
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
    // on a phone the strip scrolls sideways, so the chosen tab is brought into it rather than left past the edge (ml-62), only the strip scrolls, never the page
    const strip = $('libraryTabs'),
      on = strip.querySelector('.active');
    if (on && strip.scrollWidth > strip.clientWidth) {
      const left = on.getBoundingClientRect().left - strip.getBoundingClientRect().left + strip.scrollLeft;
      if (left < strip.scrollLeft || left + on.offsetWidth > strip.scrollLeft + strip.clientWidth)
        strip.scrollLeft = left - (strip.clientWidth - on.offsetWidth) / 2;
    }
  }
  let groupsWidth = 0;
  window.addEventListener('resize', () => {
    clearTimeout(groupsWidth);
    groupsWidth = setTimeout(() => {
      if (!$('library').hidden && !selected) renderGroups();
    }, 160);
  });
  function renderGroups() {
    const root = $('libraryBody');
    root.replaceChildren();
    // one slim bar above the lists: the bavli / yerushalmi switch and, for the bavli, where you left off
    const bar = document.createElement('div');
    bar.className = 'library-bar';
    if (category.startsWith('Talmud')) bar.append(talmudSubtabs());
    if (category.startsWith('Talmud')) {
      const resume = resumeLink('resume-row', category);
      if (resume) bar.append(resume);
    }
    if (bar.childNodes.length) root.append(bar);
    // the pill can only slide once the switch is in the page, it starts where it sat b4 the click
    const sub = bar.querySelector('.library-subtabs');
    if (sub) placeThumb(sub, thumbFrom);
    thumbFrom = null;
    root.append(bookGroups());
    // book names load lazily, redraw once they arrive so titles that are not in the open library get marked
    if (!window.IYUN_LIB.names)
      window.IYUN_LIB.load()
        .then(() => {
          if (!$('library').hidden && !selected) renderGroups();
        })
        .catch(() => {});
  }
  // where the switch's pill was before a click, the list is redrawn on every click so the pill has to start from the old spot
  let thumbFrom = null;
  function placeThumb(sub, from) {
    const active = sub.querySelector('button.active');
    if (!active) return;
    let thumb = sub.querySelector('.thumb');
    if (!thumb) {
      thumb = document.createElement('span');
      thumb.className = 'thumb';
      thumb.setAttribute('aria-hidden', 'true');
      sub.prepend(thumb);
    }
    const at = (x, w) => {
      thumb.style.width = w + 'px';
      thumb.style.transform = 'translateX(' + x + 'px)';
    };
    if (from && window.IYUN_SHELL && window.IYUN_SHELL.motionAllowed()) {
      thumb.style.transition = 'none';
      at(from.x, from.w);
      sub.offsetWidth;
      thumb.style.transition = '';
    }
    at(active.offsetLeft, active.offsetWidth);
  }
  // the talmud tab has a bavli / yerushalmi switch in place of its own tab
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
        const was = sub.querySelector('button.active');
        thumbFrom = was ? { x: was.offsetLeft, w: was.offsetWidth } : null;
        category = i === 0 ? 'Talmud' : 'Talmud Yerushalmi';
        selected = null;
        renderTabs();
        renderGroups();
      };
      sub.append(b);
    });
    return sub;
  }
  // the groups of a collection are packed into as many columns as fit the width, each group going under the shortest column so a small group (taharot) fills a gap instead of sitting alone below, a long group splits into two inside its column
  function bookGroups() {
    const wrap = document.createElement('div');
    wrap.className = 'book-groups';
    const groups = catalog[category] || [];
    const width = Math.min(1240, Math.max(280, window.innerWidth - 48));
    const count = Math.max(1, Math.min(groups.length, Math.floor((width + 24) / 200)));
    wrap.style.setProperty('--cols', count);
    const cols = Array.from({ length: count }, () => {
      const c = document.createElement('div');
      c.className = 'book-col';
      c.size = 0;
      return c;
    });
    groups.forEach((group) => {
      const col = document.createElement('div');
      col.className = 'book-group';
      const h = document.createElement('h2');
      h.textContent = showGroup(category, group.group);
      const list = document.createElement('div');
      list.className = 'book-list' + (group.books.length > 12 && width / count >= 340 ? ' multi' : '');
      group.books.forEach((book) => list.append(bookButton(book, group.group)));
      col.append(h, list);
      const target = cols.reduce((m, c) => (c.size < m.size ? c : m), cols[0]);
      target.append(col);
      target.size += 2 + (list.classList.contains('multi') ? Math.ceil(group.books.length / 2) : group.books.length);
    });
    wrap.append(...cols);
    return wrap;
  }
  function bookButton(book, groupName) {
    const b = document.createElement('button');
    b.className = 'book-button';
    b.textContent = showTitle(book);
    // titles in the public menu that the open dataset does not contain are marked, so they are not dead links
    if (window.IYUN_LIB.unavailable(category, groupName, book)) {
      b.classList.add('unavailable');
      b.title = 'Not in the open text library';
      b.setAttribute('aria-label', book + ' (not in the open text library)');
      const s = document.createElement('small');
      s.className = 'na';
      s.textContent = 'Not in open library';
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
  // dates are compared as local calendar days, not utc, so the daf changes at local midnight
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
    // the parasha is keyed by the shabbat that ends the current week
    const shabbat = new Date(today);
    shabbat.setDate(shabbat.getDate() + ((6 - shabbat.getDay() + 7) % 7));
    const parasha = cal.parasha[localIsoDate(shabbat)];
    if (!parasha?.ref) return;
    const m = /^(.*?)\s+(\d+)(?::(\d+))?/.exec(parasha.ref);
    if (m) {
      // straight to the text of the parasha: its first verse in the chumash, which is mid-chapter for portions like vayigash (ml-58)
      const hit = window.IYUN_BOOK_CITE && window.IYUN_BOOK_CITE.parseBookCite(m[1] + ' ' + m[2], catalog, window.IYUN_DAF_JUMP);
      if (hit) $('weeklyParasha').href = bookTarget(hit.name, hit.category, m[2], hit.group) + (m[3] && m[3] !== '1' ? '&seg=' + m[3] : '');
      $('weeklyParasha').title = 'Weekly Parasha: ' + (parasha.name || parasha.ref);
    }
  }
  (async () => {
    // weekly parasha and today's daf come from a static calendar built from open data (texts/calendar.json)
    const cal = await window.IYUN_LIB.calendar();
    if (!cal) return;
    const today = new Date();
    linkTodaysDaf(cal, today);
    linkWeeklyParasha(cal, today);
    const index = Math.round((Date.parse(localIsoDate(today)) - Date.parse(cal.start)) / 864e5);
    const mishnahRef = cal.mishnah?.[index];
    const dafRef = cal.daf?.[index];
    if (mishnahRef) {
      $('homeMishnahRef').textContent = showRef(mishnahRef);
      const match = /^Mishnah (.+?) (\d+):/.exec(mishnahRef);
      if (match && window.IYUN_BOOK_CITE) {
        const hit = window.IYUN_BOOK_CITE.parseBookCite('Mishnah ' + match[1] + ' ' + match[2], catalog, window.IYUN_DAF_JUMP);
        if (hit) $('homeMishnah').href = bookTarget(hit.name, hit.category, match[2], hit.group);
      }
    }
    if (dafRef) $('homeDafRef').textContent = showRef(dafRef);
    const shabbat = new Date(today);
    shabbat.setDate(shabbat.getDate() + ((6 - shabbat.getDay() + 7) % 7));
    const parasha = cal.parasha?.[localIsoDate(shabbat)];
    if (parasha?.name || parasha?.ref) $('homeParashaRef').textContent = parasha.name || parasha.ref;
    const hebrew = window.IYUN_BOOK_CITE.dailyHebrew;
    for (const [id, label] of [
      ['homeMishnahRef', hebrew(mishnahRef)],
      ['homeDafRef', hebrew(dafRef)],
      ['homeParashaRef', window.IYUN_REF.portionHebrew(parasha?.name) || hebrew(parasha?.ref)],
    ]) {
      if (!label) continue;
      const row = document.createElement('div'), he = document.createElement('bdi');
      row.className = 'daily-pair';
      he.lang = 'he';
      he.dir = 'rtl';
      he.textContent = label;
      $(id).dir = 'ltr';
      $(id).lang = 'en';
      $(id).before(row);
      row.append($(id), he);
    }
  })().catch(() => {});
  // builds the book detail panel, the caller fills in the edition, sections and note once the lookup returns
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
    title.textContent = showTitle(book).toUpperCase();
    const sections = document.createElement('div');
    sections.className = 'detail-sections';
    const note = document.createElement('p');
    note.className = 'detail-note';
    note.textContent = 'Loading sections…';
    detail.append(back, edition, flourish, title, flourish.cloneNode(true), sections, note);
    return { detail, edition, sections, note };
  }
  // what can be marked learned in an open book: amudim of a tractate, or chapters of a tanach or mishnah book, null for everything else
  function learnedMarks(book, canonical, directory, groups) {
    if (directory) return null;
    if (category === 'Talmud' && progress) {
      const tractate = progress.titleFor(book);
      return {
        title: tractate, unit: 'amudim', last: progress.last(),
        isLearned: (ref) => progress.isLearned(tractate, ref),
        toggle: (ref) => !!progress.toggle(tractate, ref).learned[ref],
        summary: () => progress.summary(tractate),
      };
    }
    const chapters = window.IYUN_CHAPTERS;
    if (!chapters || !canonical || !['Tanach', 'Mishnah'].includes(category) || / on /.test(canonical)) return null;
    const refs = groups.flatMap((part) => part.refs);
    return {
      title: showTitle(book), unit: 'chapters', last: null,
      isLearned: (ref) => chapters.isLearned(canonical, ref),
      toggle: (ref) => chapters.toggle(canonical, ref),
      summary: () => chapters.summary(canonical, refs),
    };
  }
  // one heading and its grid of links, a directory entry links to whole books, otherwise to sections of this book, the learned ones are marked, and in checklist mode the cells turn into buttons that mark one learned (or not) instead of opening it
  function sectionBlock(part, book, group, directory, checklist, he, named, marks) {
    const block = document.createElement('section');
    block.className = 'detail-section';
    const h = document.createElement('h3');
    h.textContent = part.name;
    block.append(h);
    const grid = document.createElement('div');
    grid.className = 'detail-grid' + (directory ? ' volumes' : '');
    part.refs.forEach((ref) => {
      const learned = !!marks && marks.isLearned(ref);
      let cell;
      if (checklist && marks) {
        cell = document.createElement('button');
        cell.type = 'button';
        cell.dataset.ref = ref;
        cell.setAttribute('aria-pressed', String(learned));
        cell.onclick = () => {
          const on = marks.toggle(ref);
          // a chapter that ends one portion and opens the next is shown in both
          document.querySelectorAll('#libraryBody .detail-grid button').forEach((b) => {
            if (b.dataset.ref !== ref) return;
            b.setAttribute('aria-pressed', String(on));
            b.classList.toggle('learned', on);
          });
          updateDetailProgress(marks);
        };
      } else {
        cell = document.createElement('a');
        cell.href = directory
          ? bookTarget(ref, category, null, group)
          : bookTarget(book, category, ref, group);
        if (learned) cell.setAttribute('aria-label', ref + ', learned');
      }
      if (directory) window.IYUN_NAV.fillVolume(cell, ref, book, he);
      else {
        const chapter = named ? window.IYUN_LIB.chapterOf(named, part.refs, ref) : 0;
        cell.textContent = chapter ? 'Ch. ' + chapter : part.prefix ? ref.slice(part.prefix.length + 1).trim() : ref;
        if (part.prefix) cell.setAttribute('aria-label', ref);
        if (String(cell.textContent).length > 8) grid.classList.add('wide-labels');
      }
      cell.classList.toggle('learned', learned);
      grid.append(cell);
    });
    block.append(grid);
    return block;
  }
  // summary line at the top of a book: a bar, a count, a resume link and the checklist switch
  function detailProgress(marks, onChecklist) {
    const box = document.createElement('div');
    box.className = 'detail-progress';
    box.id = 'detailProgress';
    const text = document.createElement('span');
    text.className = 'detail-progress-text';
    const track = document.createElement('span');
    track.className = 'progress-mini wide';
    track.setAttribute('role', 'progressbar');
    track.setAttribute('aria-label', marks.title + ' progress');
    track.setAttribute('aria-valuemin', '0');
    track.setAttribute('aria-valuemax', '100');
    track.append(document.createElement('span'));
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'detail-checklist';
    toggle.setAttribute('aria-pressed', 'false');
    toggle.textContent = 'Checklist';
    toggle.title = 'Mark ' + marks.unit + ' as learned by hand';
    toggle.onclick = () => {
      const on = toggle.getAttribute('aria-pressed') !== 'true';
      toggle.setAttribute('aria-pressed', String(on));
      toggle.textContent = on ? 'Done' : 'Checklist';
      onChecklist(on);
    };
    box.append(track, text, toggle);
    const last = marks.last;
    if (last && last.title === marks.title) {
      const resume = document.createElement('a');
      resume.className = 'detail-resume';
      resume.href = progress.href(last.title, last.daf);
      resume.textContent = 'Continue at ' + last.daf;
      box.append(resume);
    }
    return box;
  }
  function updateDetailProgress(marks) {
    const box = $('detailProgress');
    if (!box) return;
    const sum = marks.summary();
    box.querySelector('.detail-progress-text').textContent =
      sum.learned + ' of ' + sum.total + ' ' + marks.unit + ' learned · ' + sum.percent + '%';
    const track = box.querySelector('.progress-mini');
    track.setAttribute('aria-valuenow', String(sum.percent));
    track.firstChild.style.width = sum.percent + '%';
  }
  async function showBook(book, group) {
    selected = book;
    // two categories can have a book of the same name (Brachot is a mishnah and a tractate), so the name alone does not say it is still open
    const opened = category,
      left = () => selected !== book || category !== opened;
    const root = $('libraryBody');
    root.replaceChildren();
    const panel = bookDetailPanel(book);
    root.append(panel.detail);
    try {
      const result = await window.IYUN_NAV.detail(book, category, group);
      // the user may have chosen another book or category while this one was loading
      if (left()) return;
      panel.edition.textContent = result.edition;
      if (result.unavailable) {
        panel.note.textContent =
          'This title is unavailable here because it is not in the open text library.';
        return;
      }
      const groups = result.directory ? result.groups : result.groups.flatMap(window.IYUN_NAV.partsOf);
      let marks = null;
      const drawSections = (checklist) =>
        panel.sections.replaceChildren(
          ...groups.map((part) =>
            sectionBlock(part, book, group, result.directory, checklist, result.he, result.canonical, marks)
          )
        );
      marks = learnedMarks(book, result.canonical, result.directory, groups);
      drawSections(false);
      if (category === 'Talmud' && !result.directory && progress) {
        // progress is saved under the library's title, which needs the name list
        await window.IYUN_LIB.load().catch(() => {});
        if (left()) return;
        const tractate = progress.titleFor(book),
          total = new Set(result.groups.flatMap((part) => part.refs)).size; // an amud where one chapter ends and the next opens is listed under both
        progress.setTotal(tractate, total);
        // the name list may have changed the title the marks are under
        marks = learnedMarks(book, result.canonical, false, groups);
        drawSections(false);
        panel.sections.before(detailProgress(marks, drawSections));
        updateDetailProgress(marks);
        if (window.IYUN_PACKS) panel.sections.before(window.IYUN_PACKS.control(tractate));
      } else if (marks) {
        panel.sections.before(detailProgress(marks, drawSections));
        updateDetailProgress(marks);
      }
      if (category !== 'Talmud' && result.canonical && window.IYUN_PACKS && window.IYUN_PACKS.supported) {
        // a chumash or mishnah book can be saved too, any other title has no pack and nothing is shown
        const packs = await window.IYUN_PACKS.list().catch(() => null);
        if (left()) return;
        if (packs && window.IYUN_PACKS.plan(packs, result.canonical))
          panel.sections.before(window.IYUN_PACKS.control(result.canonical, window.IYUN_DISPLAY ? window.IYUN_DISPLAY.title(result.canonical) : book));
      }
      panel.note.textContent = '';
    } catch {
      panel.note.textContent = 'Could not load sections. Check the library build.';
    }
  }
  $('menuClose').onclick = leaveLibrary;
  // over the library, so closing the search is still the library and its way back
  $('librarySearch').onclick = () => openSearch();
  window.IYUN_OPEN_SEARCH = (q, origin) => openSearch(q, origin);
  window.IYUN_OPEN_LIBRARY = (cat) => openLibrary(cat);
  // the card grows out of the box it was opened from (the home page's search bar) instead of appearing from nowhere
  function openSearch(q, origin) {
    if ($('siteSearch').hidden) searchOpener = document.activeElement;
    $('siteSearch').hidden = false;
    if (typeof q === 'string') $('searchInput').value = q;
    renderSearch();
    const card = $('siteSearch').querySelector('.search-card');
    card.classList.remove('from-origin');
    if (origin && origin.getBoundingClientRect && window.IYUN_SHELL && window.IYUN_SHELL.motionAllowed() && card.animate) {
      const a = origin.getBoundingClientRect(),
        b = card.getBoundingClientRect();
      if (a.width > 0 && b.width > 0) {
        card.classList.add('from-origin');
        card.style.transformOrigin = 'top left';
        card
          .animate(
            [
              { transform: 'translate(' + (a.left - b.left) + 'px,' + (a.top - b.top) + 'px) scale(' + a.width / b.width + ',' + Math.max(0.2, a.height / b.height) + ')', opacity: 0.55 },
              { transform: 'none', opacity: 1 },
            ],
            { duration: 380, easing: 'cubic-bezier(.2,.75,.2,1)' }
          )
;
        // the class stays until the next time the search opens, so the plain pop animation does not start again
      }
    }
    $('searchInput').focus();
  }
  function closeSearch() {
    const wasOpen = !$('siteSearch').hidden;
    $('siteSearch').hidden = true;
    $('searchInput').value = '';
    if (wasOpen) window.IYUN_SHELL?.focusBack($('siteSearch'), searchOpener);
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
  // the volumes inside a folder book ("Hilchos Shabbos" in the Mishneh Torah, "Orach Chayim" in the Shulchan Arukh) are found by name too, commentary folders are left out b/c every tractate name would bring back dozens of them
  const listed = new Set(entries.map((x) => x.cat + '|' + x.name));
  Object.entries(window.IYUN_DIRECTORIES || {}).forEach(([key, children]) => {
    const [cat, group, parent] = key.split('|');
    if (cat === 'Commentaries') return;
    children.forEach((name) => {
      if (name === parent || listed.has(cat + '|' + name)) return;
      listed.add(cat + '|' + name);
      entries.push({ cat, name, group, parent });
    });
  });
  // search uses minisearch (mit, vendor/minisearch.js) for prefix and typo-tolerant matching over english names, hebrew names (vowels and cantillation ignored), categories and groups, it loads on first use; until then (or if it fails) a plain substring match runs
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
        // shekalim has no Bavli, so its bare name is listed under the Yerushalmi's hebrew title; the mishnah and tosefta have their own
        if (/^תלמוד ירושלמי /.test(x.he) && /^(Mishnah|Tosefta)$/.test(x.cat)) x.he = he[x.cat + ' ' + x.name] || x.he;
      });
      const ms = new window.MiniSearch({
        fields: ['name', 'he', 'cat', 'group', 'aliases'],
        idField: 'id',
        processTerm: (t) => normalizeQuery(t) || null,
      });
      ms.addAll(
        entries.map((x, i) => ({
          id: i,
          name: x.name,
          he: x.he,
          cat: x.cat,
          // the five books are also found as chumash, and onkelos is read inside them (ml-48), kept on the group so all five rank alike and in order
          group: (x.group || '') + (x.cat === 'Tanach' && x.group === 'Torah' ? ' Chumash Chumashim חומש Onkelos Onkeles אונקלוס' : ''),
          aliases: titleTerms(x.name),
        }))
      );
      searchIndex = ms;
      renderSearch();
    })().catch(() => {
      searchIndex = null;
    });
    return searchLoading;
  }
  // spelling-blind key for comparing a query with a title: "Shulchan Aruch" and "Shulchan Arukh" are the same, as are "Bereishis" and "Bereishit" once letters are doubled or not
  function looseKey(t) {
    return normalizeQuery(t)
      .replace(/kh/g, 'ch')
      .replace(/([a-z])\1+/g, '$1')
      .replace(/[^a-z0-9\u05D0-\u05EA]/g, '');
  }
  // a title or alias that is exactly what was typed comes first, then one that starts with it, the rest keep minisearch's order
  // "rambam" is an author, and the work people mean by it leads
  const LEADS = { rambam: 'Mishneh Torah', 'רמבם': 'Mishneh Torah' };
  function rankTier(x, key) {
    const names = [x.name, x.he].concat(window.IYUN_DISPLAY?.names ? window.IYUN_DISPLAY.names(x.name) : []).map(looseKey);
    if (names.includes(key)) return 0;
    if (names.some((n) => n && n.startsWith(key))) return 1;
    return 2;
  }
  // "Esther 1:1" is about Esther, not about every book with a 1 in its title: the place at the end is left off unless a title really ends that way ("Teshuvot HaRadbaz Volume 1")
  function findBooks(q) {
    const place = /^(.*\D)\s+\d{1,4}(?:[:.]\d{1,5}|[ab])?[.:]?$/i.exec(q.trim());
    if (place) {
      const key = looseKey(q);
      const named = searchTitles(q).filter((x) => rankTier(x, key) < 2);
      return named.length ? named : searchTitles(place[1]);
    }
    return searchTitles(q);
  }
  // "rosh berachos", "rif on shabbos": the volume of a commentary that is filed in a folder, which the index leaves out
  function commentaryOn(q) {
    const names = (t) => (window.IYUN_DISPLAY?.names ? window.IYUN_DISPLAY.names(t) : [t]).map(looseKey);
    const words = q.trim().split(/\s+/);
    for (let k = 1; k < words.length; k++) {
      const who = looseKey(words.slice(0, k).join(' ')),
        on = looseKey(words.slice(k).join(' ').replace(/^on\s+(?:(?:rif|tosefta)\s+(?:on\s+)?)?/i, ''));
      if (!on) continue;
      for (const [key, volumes] of Object.entries(window.IYUN_DIRECTORIES || {})) {
        const [cat, group, parent] = key.split('|');
        if (cat !== 'Commentaries' || !names(parent).includes(who)) continue;
        const name = volumes.find((v) => names(v.includes(' on ') ? v.split(' on ').pop().replace(/^Rif /, '') : v.replace(parent + ' ', '')).includes(on));
        if (name) return [{ cat, group, parent, name }];
      }
    }
    return [];
  }
  function searchTitles(q) {
    // quote marks only mean "exact words" to the text search, left in they made the query long enough for typo matching and "Shema" in quotes listed Shem MiShmuel (if-033)
    q = q.replace(/["\u201c\u201d\u201e]/g, '').trim();
    if (searchIndex) {
      // typo tolerance only for longer words: on a 3-4 letter hebrew word one wrong letter is a different word (גמרא vs גמא), a volume inside a folder book ranks a little below a book of its own
      const opt = {
        prefix: true,
        fuzzy: q.length >= 6 ? 0.2 : 0,
        boost: { name: 3, he: 3, aliases: 3 },
        boostDocument: (id) => (entries[id].parent ? 0.7 : 1),
      };
      let r = searchIndex.search(q, { ...opt, combineWith: 'AND' });
      // any-word matching is only a fallback for a short title, a phrase of three or more words with no title match is a text search, so loose title hits would only be noise
      if (!r.length && q.trim().split(/\s+/).length <= 2) r = searchIndex.search(q, { ...opt, combineWith: 'OR' });
      const key = looseKey(q);
      const lead = LEADS[key] ? entries.filter((x) => x.name === LEADS[key] && x.cat !== 'Commentaries') : [];
      const other = (x) => +(!/lieb/i.test(q) && / \(Lieberman\)$/.test(x.name));
      const ranked = r
        .slice(0, 55)
        .map((h, i) => ({ x: entries[h.id], i, tier: rankTier(entries[h.id], key) }))
        // the standard Tosefta first, unless Lieberman is asked for
        .sort((a, b) => a.tier - b.tier || other(a.x) - other(b.x) || a.i - b.i)
        .map((o) => o.x);
      return lead.concat(ranked).filter(once());
    }
    const low = q.toLowerCase();
    return entries
      .filter((x) => titleTerms(x.name).toLowerCase().includes(low) || x.cat.toLowerCase().includes(low))
      .slice(0, 55);
  }
  // results are one listbox: books first, then talmud hits when the query is hebrew, then a link to see every match in the daf reader, search-list.js handles arrows and enter
  const resultsList = window.IYUN_SEARCH_LIST
    ? window.IYUN_SEARCH_LIST.attach($('searchInput'), $('searchResults'), {
        label: 'Search results',
      })
    : null;
  // the same book filed twice under one category is one row
  function once() {
    const seen = new Set();
    return (x) => {
      const k = x.cat + '|' + looseKey(showTitle(x.name)) + '|' + (x.cat === 'Commentaries' ? x.group : '');
      return !seen.has(k) && !!seen.add(k);
    };
  }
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
  // a typed citation -> { group } of links, through the one reference resolver (ref-resolver.js): an exact or section match is one link, an ambiguous one lists every reading so nothing is guessed, an unavailable one says why
  function citeJump(raw) {
    const R = window.IYUN_REF;
    if (!R) return null;
    // when the library index is already loaded a commentator's cite is only offered for a commentary the library has
    const r = R.resolve(raw, { catalog, books: window.IYUN_LIB?.names?.books });
    const J = window.IYUN_DAF_JUMP;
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
    const sub = (c) => {
      if (c.work === 'Talmud Bavli') {
        const info = J && J.tractates.find((t) => t.name === c.title);
        return 'Talmud Bavli' + (info ? ' · ' + info.he : '') + (c.layer ? ' · ' + c.layer + ' is printed beside the Gemara' : '') + (c.kind === 'tractate' ? ' · opens at the first daf' : '');
      }
      if (c.work === 'Commentary')
        return 'Commentary · ' + (c.kind === 'book' ? 'opens at the start' : c.verse ? 'opens at the chapter, look for verse ' + c.verse : c.kind);
      const kind = c.work === 'Talmud Yerushalmi' ? 'Yerushalmi' : c.work;
      return kind + (c.kind === kind.toLowerCase() ? '' : ' · ' + c.kind);
    };
    if (r.status === 'unavailable') {
      // text that does not look like a citation is an ordinary search word, so it gets no message
      const looksLikeCite = !!(J && J.parseDafJump(raw, {}));
      if (!looksLikeCite) return null;
      const msg = document.createElement('p');
      msg.className = 'site-search-wait';
      msg.setAttribute('role', 'status');
      msg.textContent = 'Talmud Bavli: ' + r.message;
      group.append(msg);
      const t = J.parseDafJump(raw, {});
      const info = t && J.tractates.find((x) => x.name === t.tractate);
      if (info) {
        // past the end leads to the last daf, before the beginning (tamid starts at 25b) to the first
        const at = (d) => parseInt(d, 10) * 2 + (/b$/.test(d) ? 1 : 0),
          near = at(t.daf) > at(info.last) ? info.last : info.first;
        group.append(option('gemara.html?tractate=' + encodeURIComponent(info.name) + '&daf=' + encodeURIComponent(near), 'Open ' + showTitle(info.name) + ' ' + near + ' instead', 'Talmud Bavli · ' + info.he));
      }
      return { group };
    }
    if (r.status === 'ambiguous') {
      const msg = document.createElement('p');
      msg.className = 'site-search-wait';
      msg.setAttribute('role', 'status');
      msg.textContent = 'This could be more than one text. Choose one:';
      group.append(msg);
    }
    r.candidates.forEach((c) => {
      const a = option(c.url, c.layer ? showTitle(c.layer) + ' on ' + showRef(c.ref.replace(/^[^,]+, /, '')) : showRef(c.ref), sub(c));
      group.append(a);
      if (c.verified === false) checkPlace(c, a.querySelector('small'));
    });
    return { group, found: r.candidates.length > 0 };
  }
  // looks the pasuk or mishnah up in the library's own edition and says what it found, or that it could not look
  function checkPlace(c, small) {
    const R = window.IYUN_REF,
      library = window.IYUN_LIB;
    if (!R?.verify || !library) return;
    // the Mishnah and the Talmuds share names, so the work is named too
    const work = c.work === 'Mishnah' ? 'Mishnah ' : c.work === 'Talmud Yerushalmi' ? 'Yerushalmi ' : '';
    R.verify(work + c.ref, { catalog, library })
      .then((v) => {
        if (v.status === 'unavailable') small.textContent += ' · ' + v.message;
        else if (v.candidates.some((x) => x.verified && x.url === c.url)) small.textContent += ' · Checked against the edition in the library';
      })
      .catch(() => {});
  }
  // "rambam teshuva 3", "orach chaim 1", "tanya 12": a book found by its name plus a section number, offered as a Go to once the library confirms that edition has that section (ml-24)
  function bookSectionJump(raw, run, root) {
    const m = /^(.+?)\s+(\d{1,4})(?::(\d{1,5}))?$/.exec(raw);
    const R = window.IYUN_REF,
      lib = window.IYUN_LIB;
    if (!m || !R?.verify || !lib || !searchIndex) return;
    const key = looseKey(m[1]);
    const found = findBooks(m[1]);
    // one book, or the same name in several places, has to be meant: an exact name first, else a name that only one book starts with (rambam teshuva for rambam teshuvah), anything looser is left to the book list
    let names = [...new Set(found.filter((x) => rankTier(x, key) === 0).map((x) => x.name))];
    if (!names.length) names = [...new Set(found.filter((x) => rankTier(x, key) === 1).map((x) => x.name))];
    if (names.length !== 1) return;
    checkedGoTo(names[0] + ' ' + m[2] + (m[3] ? ':' + m[3] : ''), showTitle(names[0]) + ' ' + m[2] + (m[3] ? ':' + m[3] : ''), 'Checked against the edition in the library', run, root);
  }
  // a weekly portion (vayigash, פרשת ויגש) opens the chumash where it starts
  function parashaJump(raw, run, root) {
    const p = window.IYUN_REF?.parasha?.(raw);
    if (!p) return false;
    checkedGoTo(p.ref, 'Parashat ' + p.name, 'Starts at ' + showTitle(p.book) + ' ' + p.chapter + ':' + p.verse, run, root);
    return true;
  }
  // the link goes up only once the library shows the place exists
  function checkedGoTo(ref, title, note, run, root) {
    const R = window.IYUN_REF,
      lib = window.IYUN_LIB;
    if (!R?.verify || !lib) return;
    R.verify(ref, { catalog, library: lib })
      .then((r) => {
        if (run !== searchRun || r.status !== 'exact' && r.status !== 'section') return;
        const c = r.candidates[0];
        const group = resultGroup('Go to');
        const a = document.createElement('a');
        a.setAttribute('role', 'option');
        a.href = c.url;
        const strong = document.createElement('strong');
        strong.textContent = title;
        const small = document.createElement('small');
        small.textContent = note;
        a.append(strong, small);
        group.append(a);
        root.prepend(group);
        $('searchHint').textContent = '';
        resultsList?.refresh();
      })
      .catch(() => {});
  }
  // basic works the library does not have yet, so a search for one says so plainly instead of offering unrelated books (ml-52)
  const MISSING_WORKS = [
    ['Sifra', 'ספרא'],
    ['Sifrei', 'Sifre', 'Sifrei Bamidbar', 'Sifrei Devarim', 'ספרי'],
    ['Mekhilta deRabbi Yishmael', 'Mechilta deRabbi Yishmael', "Mekhilta d'Rabbi Yishmael", 'Mechilta Rabbi Yishmael', 'מכילתא דרבי ישמעאל'],
    ['Zohar', 'Zohar HaKadosh', 'זוהר', 'זהר'],
    ['Moreh Nevukhim', 'Moreh Nevuchim', 'Moreh Nevuchim', 'Guide for the Perplexed', 'Guide of the Perplexed', 'מורה נבוכים'],
    ['Emunot veDeot', 'Emunos vDeos', 'Emunot vDeot', 'Emunos veDeos', 'אמונות ודעות'],
    ['Chovot HaLevavot', 'Chovos HaLevavos', 'Chovos Halevovos', 'Duties of the Heart', 'חובות הלבבות'],
    ['Pirkei DeRabbi Eliezer', "Pirkei D'Rabbi Eliezer", 'Pirkei de Rabbi Eliezer', 'פרקי דרבי אליעזר'],
    ['Sefer HaIkkarim', 'Ikkarim', 'Sefer Ikkarim', 'ספר העיקרים', 'ספר העקרים'],
    ['Minchas Chinuch', 'Minchat Chinuch', 'מנחת חינוך'],
    ['Ketzos HaChoshen', 'Ketzot HaChoshen', 'Ketzos', 'קצות החושן', 'קצות החשן'],
    ['Nesivos HaMishpat', 'Netivot HaMishpat', 'נתיבות המשפט'],
    ["Shev Shma'atta", 'Shev Shmatta', 'Shev Shmaatsa', 'Shev Shemateta', 'שב שמעתתא'],
    ['Chayei Adam', 'Chayyei Adam', 'חיי אדם'],
    ['Ben Ish Chai', 'Ben Ish Hai', 'בן איש חי'],
    ['Kaf HaChaim', 'Kaf HaChayim', 'כף החיים'],
    ['Chazon Ish', 'חזון איש'],
    ['Igros Moshe', 'Igrot Moshe', 'Iggerot Moshe', 'Iggros Moshe', 'אגרות משה'],
    ['Kehillos Yaakov', 'Kehilot Yaakov', 'קהילות יעקב', 'קהלות יעקב'],
    // these are on the menus but their editions may not be shared, so the public build leaves them out
    ['Shulchan Arukh, Orach Chayim', 'Orach Chayim', 'Orach Chaim', 'Shulchan Aruch Orach Chaim', 'Shulchan Aruch OC', 'אורח חיים', 'שולחן ערוך אורח חיים'],
    ["Shulchan Arukh, Yoreh De'ah", 'Yoreh Deah', 'Shulchan Aruch Yoreh Deah', 'Shulchan Aruch YD', 'יורה דעה', 'שולחן ערוך יורה דעה'],
    ['Shulchan Arukh, Even HaEzer', 'Even HaEzer', 'Shulchan Aruch Even HaEzer', 'Shulchan Aruch EH', 'אבן העזר', 'שולחן ערוך אבן העזר'],
    ['Mishnah Berurah', 'Mishna Berura', 'משנה ברורה'],
    ['Chafetz Chaim', 'Chofetz Chaim', 'Chofetz Chayim', 'Sefer Chafetz Chaim', 'חפץ חיים', 'ספר חפץ חיים'],
  ];
  function missingWork(raw) {
    const key = looseKey(raw);
    if (!key) return null;
    const w = MISSING_WORKS.find((names) => names.some((n) => looseKey(n) === key));
    return w && !entries.some((x) => x.name === w[0]) ? w[0] : null;
  }
  function renderSearch() {
    const raw = $('searchInput').value.trim(),
      root = $('searchResults'),
      run = ++searchRun;
    talmudResult?.cancel(); // the old talmud search stops reading files as soon as the query changes
    talmudResult = null;
    versesResult?.cancel();
    versesResult = null;
    root.replaceChildren();
    // starts the minisearch load in the background, results fall back to substring matching until it is ready
    loadSearchIndex();
    if (!raw) {
      $('searchHint').textContent = '';
      resultsList?.reset();
      return;
    }
    // one letter is in nearly every title, so it lists nothing yet
    if (raw.length < 2) {
      $('searchHint').textContent = 'Type at least two letters.';
      resultsList?.reset();
      return;
    }
    const scope = $('homeSearchScope').value;
    let hits = scope==='talmud' ? [] : commentaryOn(raw).concat(findBooks(raw));
    const missing = scope==='talmud' ? null : missingWork(raw);
    if (missing) {
      // only books that are about that work stay (a commentary on it, tikkunei zohar), the rest were loose matches
      const key = looseKey(missing);
      hits = hits.filter((x) => looseKey(x.name).includes(key));
      const group = resultGroup('Not in the library');
      const p = document.createElement('p');
      p.className = 'search-missing';
      p.textContent = showTitle(missing) + ' is not in the library yet.';
      group.append(p);
      root.append(group);
    }
    // "berachos 46a", "ברכות מו ע״א" and the like go straight to the daf, this is the bavli (daf numbering), so it says so, and the other brachot books still show under books
    const jump = scope==='talmud' ? null : citeJump(raw);
    if (jump) root.append(jump.group);
    else if (scope !== 'talmud' && !parashaJump(raw, run, root)) bookSectionJump(raw, run, root);
    // shekalim has no Bavli; the Yerushalmi in its place is cut by chapter, so a daf cannot be pointed to
    if (hits.length && /^(shekalim|sh'?kalim|שקלים)\s+(דף\s+)?\S+$/i.test(raw) && !jump && !/:\d|^\S+\s+\d+$/.test(raw)) {
      const p = document.createElement('p');
      p.className = 'site-search-wait';
      p.textContent = 'Shekalim is only in the Yerushalmi. It is arranged here by chapter, not by daf.';
      const go = resultGroup('Go to');
      go.append(p, bookHitLink({ cat: 'Talmud Yerushalmi', group: 'Moed', name: 'Shekalim' }, true, false));
      root.prepend(go);
    }
    $('searchHint').textContent =
      scope==='talmud' || hits.length || jump || missing ? '' : scope==='books' ? 'No sefer matches. Try another spelling.' : 'No book matches. Try another spelling, or search the text below.';
    if (hits.length) {
      const books = resultGroup('Books');
      // several books can share a name (brachot is a mishnah, a talmud, a tosefta and a yerushalmi), so say which one in the title
      const seen = {};
      hits.forEach((x) => (seen[x.name] = (seen[x.name] || 0) + 1));
      // the group is only added when the category alone still leaves two hits looking the same
      const sameCat = {};
      hits.forEach((x) => (sameCat[x.name + '|' + x.cat] = (sameCat[x.name + '|' + x.cat] || 0) + 1));
      hits.forEach((x) => books.append(bookHitLink(x, seen[x.name] > 1, sameCat[x.name + '|' + x.cat] > 1)));
      root.append(books);
    }
    if(scope==='books'){resultsList?.reset();return;}
    const hebrew = /[\u05D0-\u05EA].*[\u05D0-\u05EA]/.test(raw);
    const talmud = resultGroup('Talmud');
    if (hebrew) {
      if (scope !== 'talmud') {
        const verses = resultGroup('Tanach and Mishnah');
        root.append(verses);
        searchVerses(raw, run, verses);
      }
      const waiting = document.createElement('p');
      waiting.className = 'site-search-wait';
      waiting.textContent = 'Searching every tractate…';
      talmud.append(waiting);
      searchTalmud(raw, run, talmud, waiting);
    } else if (raw.length >= 3 && /^[\x20-\x7e]+$/.test(raw)) {
      // english letters: a well known word ("shema", "rabbi akiva") is searched as its hebrew, anything else in the english translations, a query that names a book ("genesis") is left to the book list unless it has several words
      loadDafSearch()
        .then((S) => {
          if (run !== searchRun) return;
          // a known hebrew-spelling word is always searched; other english is searched in the translations unless it names a book (one word with a book match) such as "genesis"
          if (hits.length && !S.transliterate(raw) && !/\s/.test(raw.trim())) return;
          // a typed citation that already has a Go to ("berachos 2a") is a place, not words to find in the translations
          if (jump && jump.found) return;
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
  // daf-search.js and its index only load once someone searches the text here, b/c a page that is only browsed never needs them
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
      // an english-letter query that is a known word was searched as hebrew; link and mark with the hebrew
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
  // the words of a verse or a mishnah, each match opens the book on its own line
  let versesResult = null;
  async function searchVerses(raw, run, group) {
    const say = document.createElement('p');
    say.className = 'site-search-wait';
    say.textContent = 'Searching Tanach and Mishnah…';
    group.append(say);
    try {
      const S = await loadDafSearch();
      if (!S.queryWords(raw).length) {
        if (run === searchRun) say.textContent = 'Type a word of at least two letters.';
        return;
      }
      const [result] = await Promise.all([S.searchBooks(raw), window.IYUN_LIB.load()]);
      if (run !== searchRun) return;
      versesResult = result;
      let found = 0;
      const more = async (n) => {
        const hits = await result.more(n, { budget: 400 });
        if (run !== searchRun) return;
        found += hits.length;
        const links = hits.map((h) => verseHitLink(h));
        group.append(...links);
        say.textContent = !result.done ? (found ? '' : 'No matches in the first ' + result.scanned + ' places.') : found ? '' : 'No matches in Tanach or Mishnah.';
        say.hidden = !say.textContent;
        if (!result.done) {
          const next = document.createElement('button');
          next.type = 'button';
          next.className = 'verse-more';
          next.setAttribute('role', 'option');
          next.textContent = found ? 'Show more matches' : 'Keep searching';
          next.onclick = () => {
            next.disabled = true;
            more(20).then(() => {
              next.remove();
              resultsList?.refresh();
            }, () => {
              if (run !== searchRun) return;
              next.disabled = false;
              say.hidden = false;
              say.textContent = 'The next matches could not be loaded. Check your connection and try again.';
              group.append(say, next);
            });
          };
          group.append(next);
        }
        resultsList?.refresh();
      };
      await more(6);
    } catch {
      if (run === searchRun) say.textContent = 'The Tanach and Mishnah search index is not available here.';
    }
  }
  function verseHitLink(h) {
    const [chapter, line] = h.daf.split(':'), at = window.IYUN_LIB.catalogPlace(h.tractate) || { category: h.kind, group: '', name: h.tractate };
    const a = document.createElement('a');
    a.setAttribute('role', 'option');
    a.className = 'verse-hit';
    a.href = bookTarget(at.name, at.category, chapter, at.group) + '&seg=' + line;
    const strong = document.createElement('strong');
    strong.textContent = (h.kind === 'Mishnah' && !/^(Mishnah|Pirkei) /.test(at.name) ? 'Mishnah ' : '') + showTitle(at.name) + ' ' + h.daf;
    const snip = document.createElement('span');
    snip.className = 'talmud-snip';
    snip.lang = 'he';
    snip.dir = 'rtl';
    const mark = document.createElement('mark');
    mark.textContent = h.snippet.match;
    snip.append(h.snippet.before, mark, h.snippet.after);
    const small = document.createElement('small');
    small.textContent = h.kind + (h.source === 'WRITTEN' ? ', as it is written' : '') + (h.edition ? ' · ' + h.edition : '');
    a.append(strong, snip, small);
    return a;
  }
  function talmudHitLink(S, h, raw) {
    const a = document.createElement('a');
    a.setAttribute('role', 'option');
    a.className = 'talmud-hit';
    a.href = S.href(h, raw);
    const strong = document.createElement('strong');
    strong.textContent = showTitle(h.tractate) + ' ' + h.daf;
    const snip = document.createElement('span');
    snip.className = 'talmud-snip';
    snip.lang = h.lang === 'en' ? 'en' : 'he';
    snip.dir = h.lang === 'en' ? 'ltr' : 'rtl';
    const mark = document.createElement('mark');
    mark.textContent = h.snippet.match;
    snip.append(h.snippet.before, mark, h.snippet.after);
    const small = document.createElement('small');
    small.textContent =
      (h.source === 'TOSAFOT' ? 'Tosafos' : h.source.charAt(0) + h.source.slice(1).toLowerCase()) + (h.lang === 'en' ? ' (English)' : '');
    a.append(strong, snip, small);
    return a;
  }
  function bookHitLink(x, shared, sameCat) {
    const a = document.createElement('a');
    a.setAttribute('role', 'option');
    a.href = bookTarget(x.name, x.cat, null, x.group);
    const strong = document.createElement('strong');
    // the same name can sit in two groups of one category (ramban on tanach and ramban on the talmud), the group then tells them apart
    strong.textContent = shared ? showTitle(x.name) + ' (' + x.cat + (sameCat && x.group ? ', ' + showGroup(x.cat, x.group) : '') + ')' : showTitle(x.name);
    const small = document.createElement('small');
    small.textContent = shared ? x.he || '' : (x.parent ? showTitle(x.parent) : x.cat) + (x.he ? ' · ' + x.he : '');
    a.append(strong, small);
    return a;
  }
  // every match opens in the daf readers search (set to all tractates) so it is always offered last
  function gemaraSearchLink(raw) {
    const daf = document.createElement('a');
    daf.setAttribute('role', 'option');
    daf.href = 'gemara.html?search=' + encodeURIComponent(raw) + '&scope=all';
    const strong = document.createElement('strong');
    strong.textContent = 'Search the whole Talmud for “' + raw + '”';
    const small = document.createElement('small');
    small.textContent = 'Gemara, Rashi, Tosafos';
    daf.append(strong, small);
    return daf;
  }
  $('searchInput').addEventListener('input', renderSearch);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      // one press closes the one panel on top, or leaving the library would take the page away under an open search
      if (!$('siteSearch').hidden) closeSearch();
      else if (!$('accountDialog').hidden) closeAccount();
      else leaveLibrary();
    }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      openSearch();
    }
  });
  // interface language (hebrew/english) is handled by i18n.js; refresh the labels this script builds when it changes
  function relabel() {
    const I = window.IYUN_I18N;
    if (!I) return;
    const he = I.lang() === 'he';
    if (!$('library').hidden) {
      renderTabs();
      if (!selected) renderGroups();
    }
  }
  window.addEventListener('iyun:lang', relabel);
  relabel();
  let accountMode = 'signin';
  let accountOpener = null;
  $('accountShowPw').addEventListener('change', () => {
    $('accountPassword').type = $('accountShowPw').checked ? 'text' : 'password';
  });
  function openAccount(kind) {
    // switching between sign in and sign up inside the dialog keeps the first opener, so focus goes back to it on close
    if ($('accountDialog').hidden) accountOpener = document.activeElement;
    accountMode = kind;
    $('accountShowPw').checked = false;
    $('accountPassword').type = 'password';
    $('accountDialog').hidden = false;
    $('accountTitle').textContent = kind === 'signup' ? 'Sign up' : 'Sign in';
    $('accountSubmit').textContent = kind === 'signup' ? 'Create account' : 'Sign in';
    $('accountName').parentElement.hidden = kind !== 'signup';
    $('accountName').required = kind === 'signup';
    $('accountAgeRow').hidden = kind !== 'signup';
    $('accountAge').required = kind === 'signup';
    $('accountPassword').autocomplete = kind === 'signup' ? 'new-password' : 'current-password';
    $('accountIntro').textContent = 'Your notes and marks sync when you sign in on another device.';
    $('accountRoleRow').hidden = kind !== 'signup';
    $('accountForgot').hidden = kind === 'signup';
    $('accountForgotNote').hidden = true;
    // a link that opened this dialog (#signin) should not stay in the address, or a reload would open it again
    if (/^#sign(in|up)$/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search);
    $('accountStatus').textContent = '';
    ['accountNameErr', 'accountEmailErr', 'accountPasswordErr', 'accountAgeErr'].forEach((id) => {
      $(id).hidden = true;
      $(id).textContent = '';
    });
    // the way to the other form from inside the dialog: a new visitor who tapped sign in had no way to sign up from here
    $('accountSwitch').textContent =
      kind === 'signup' ? 'Already have an account? Sign in' : 'No account yet? Sign up';
    document.body.style.overflow = 'hidden';
    // the first field gets the focus: name when signing up, email when signing in
    ($('accountName').parentElement.hidden ? $('accountEmail') : $('accountName')).focus();
  }
  $('accountSwitch').onclick = () => openAccount(accountMode === 'signup' ? 'signin' : 'signup');
  $('accountForgot').onclick = () => {
    $('accountForgotNote').hidden = !$('accountForgotNote').hidden;
  };
  // where the sign-in was asked for, only the chavruta page sends one and only its own address is followed
  function signInNext() {
    const next = new URLSearchParams(location.search).get('next') || '';
    return /^chavruta(\.html)?(\?[\w=&%.-]*)?$/.test(next) ? next : '';
  }
  function closeAccount() {
    // leaving the dialog forgets it, so a later sign-in from the home page stays there
    const here = new URL(location.href);
    if (here.searchParams.has('next')) {
      here.searchParams.delete('next');
      history.replaceState(null, '', here);
    }
    const wasOpen = !$('accountDialog').hidden;
    $('accountDialog').hidden = true;
    document.body.style.overflow = '';
    // focus goes back to the button that opened the dialog, so a keyboard user is not dropped at the top of the page
    if (wasOpen && accountOpener && document.contains(accountOpener)) accountOpener.focus();
    accountOpener = null;
  }
  // the header's button is part of the shared shell; on this page it opens the dialog instead of navigating
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href="index.html#signin"], a[href="index.html#library"], a[href="./#signin"], a[href="./#library"]');
    if (!a) return;
    e.preventDefault();
    if (a.getAttribute('href').endsWith('#library')) openLibrary();
    else openAccount('signin');
  });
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
    // the account service answers a moment after the page opens; wait for it rather than turning the person away
    if (cloud?.ready) await cloud.ready.catch(() => {});
    if (!cloud?.available) {
      $('accountStatus').textContent = 'Accounts are not available right now. Please try again in a moment.';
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
      if (accountMode === 'signup') {
        // the choice is kept with the rest of the account's settings, so it follows the person to other devices
        const role = (document.querySelector('input[name=accountRole]:checked') || {}).value;
        try {
          if (role) localStorage.setItem('iyun.profile.role', JSON.stringify(role));
        } catch {}
      }
      $('accountStatus').textContent = 'Signed in. Your study data is syncing.';
      // leave the dialog and the address clean, then reload so the page shows the account
      const next = signInNext();
      closeAccount();
      history.replaceState(null, '', location.pathname + location.search);
      setTimeout(() => (next ? location.assign(next) : location.reload()), 300);
    } catch (err) {
      $('accountStatus').textContent = err.message;
    } finally {
      $('accountSubmit').disabled = false;
    }
  });
  // the shared header links here with a hash; on this page that opens the matching panel
  window.addEventListener('hashchange', () => {
    if (/^#library/.test(location.hash)) openLibrary(decodeURIComponent(location.hash.split('=')[1] || '') || undefined);
    if (location.hash === '#search') openSearch();
    if (location.hash === '#signin') openAccount('signin');
    if (location.hash === '#signup') openAccount('signup');
  });
  if (location.hash === '#signin') openAccount('signin');
  if (location.hash === '#signup') openAccount('signup');
  if (location.hash === '#search') openSearch();
  if (/^#library/.test(location.hash)) openLibrary(decodeURIComponent(location.hash.split('=')[1] || '') || undefined);

})();
