// notes page, lists every note kept in this browser (book notes, daf notes and writer drafts) with search, edit, delete and export or import, it also holds the source-sheet draft, which can be published through /api/sheets when the server is running, user text is always written with textContent, never innerHTML, so a note cannot inject markup
(function () {
  'use strict';
  // scrolling jumps instead of gliding when the reader asked for less motion
  function smoothScroll() {
    return window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches
      ? 'auto'
      : 'smooth';
  }
  var $ = function (id) {
    return document.getElementById(id);
  };
  // each book note has its own key, daf notes share one object, keyed by daf id
  var BOOK_NOTE_KEY = /^iyun\.book\.(.+)\.([^.]+)\.(notes|writer)$/,
    DAF_NOTES_KEY = 'iyun.daf.notes',
    PNOTES_KEY = 'iyun.daf.pnotes.v1',
    SHEET_DRAFT_KEY = 'iyun.sheet.draft',
    SHEET_TITLE_KEY = 'iyun.sheet.title',
    // same limit the readers use when they add to the draft (sheet-draft.js)
    MAX_DRAFT_BLOCKS = (window.IYUN_SHEET_DRAFT && window.IYUN_SHEET_DRAFT.maxBlocks) || 60,
    IMPORT_DIVIDER = '\n\n— imported —\n';

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function plural(n, word) {
    return n + ' ' + word + (n === 1 ? '' : 's');
  }
  // a missing or corrupt value falls back to the given default
  function read(key, fallback) {
    try {
      var v = JSON.parse(localStorage.getItem(key));
      return v == null ? fallback : v;
    } catch (e) {
      return fallback;
    }
  }
  // returns false when the browser refuses the write, usually b/c storage is full
  function write(key, value) {
    if (key === SHEET_DRAFT_KEY && window.IYUN_SHEET_DRAFT) {
      if (window.IYUN_SHEET_DRAFT.write(value)) return true;
      toast('Could not save the draft. Check its size or recover damaged draft data below.');
      return false;
    }
    try {
      if (window.IYUN_ITEMS) window.IYUN_ITEMS.save(key, JSON.stringify(value));
      else localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      toast('Could not save (storage is full or blocked).');
      return false;
    }
  }
  var toastTimer;
  function toast(msg) {
    var t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      t.classList.remove('show');
    }, 2600);
  }
  function download(name, mime, text) {
    var a = el('a');
    a.href = URL.createObjectURL(new Blob([text], { type: mime }));
    a.download = name;
    document.body.appendChild(a);
    a.click();
    // revoking straight away can cancel the download in some browsers
    setTimeout(function () {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 500);
  }
  // daf ids look like "2a" for berakhot (the first tractate) or "shabbat-59b49f:3a" for the others, the six hex characters are an id suffix, so they are left out of the display name
  function dafLabel(id) {
    var colon = id.indexOf(':');
    if (colon < 0) return { name: 'Berakhot', daf: id };
    return {
      name: id
        .slice(0, colon)
        .replace(/-[0-9a-f]{6}$/, '')
        .replace(/-/g, ' ')
        .replace(/\b[a-z]/g, function (c) {
          return c.toUpperCase();
        }),
      daf: id.slice(colon + 1),
    };
  }

  // names shown are the site's own spellings, addresses keep the stored ones
  function shownTitle(t) {
    return window.IYUN_DISPLAY ? window.IYUN_DISPLAY.title(t) : t;
  }
  function dafPlace(id) {
    var d = dafLabel(id);
    return {
      name: d.name,
      label: shownTitle(d.name) + ' ' + d.daf,
      href: 'gemara.html?tractate=' + encodeURIComponent(d.name) + '&daf=' + encodeURIComponent(d.daf),
    };
  }
  // where a section of a book is, from the full title and section id the reader stores: the name to show, and the address the library's own menu uses for it
  function bookPlace(title, section) {
    var place = window.IYUN_LIB && window.IYUN_LIB.catalogPlace(title),
      kind = /^(Mishnah|Tosefta) (?!Berurah)/.exec(title);
    if (!place)
      place = {
        name: title,
        group: '',
        // before the library list has loaded, or for a title that is on no menu
        category: / on /.test(title) ? 'Commentaries' : kind ? kind[1] : /^Jerusalem Talmud /.test(title) ? 'Talmud Yerushalmi' : 'Library',
      };
    // some works number their chapters "Text, 1", and the Yerushalmi and the minor tractates 1a, 1b, 2a: the reader calls these chapters
    var chapter = /^Text, (\d+)$/.exec(section),
      n = chapter ? chapter[1] : window.IYUN_LIB && /^(Jerusalem Talmud|Tractate|Avot D)/.test(title) ? window.IYUN_LIB.chapterOf(title, ['1a', section], section) : 0;
    return {
      name: title,
      label: shownTitle(title) + (section ? ' ' + (n || section) : ''),
      href:
        'book.html?name=' + encodeURIComponent(place.name) +
        '&category=' + encodeURIComponent(place.category) +
        (place.group ? '&group=' + encodeURIComponent(place.group) : '') +
        (section ? '&ref=' + encodeURIComponent(section) : ''),
    };
  }

  // the collections list (notes-collections.js) names places the same way
  window.IYUN_NOTES_PLACE = { daf: dafPlace, book: bookPlace };

  // book notes come from localStorage, one key per note, blank notes are skipped
  function collectBookNotes() {
    var out = [];
    try {
      var count = localStorage.length;
    } catch (e) {
      return out; // storage blocked, so there are no local book notes to list
    }
    for (var i = 0; i < count; i++) {
      var key = localStorage.key(i),
        m = BOOK_NOTE_KEY.exec(key || '');
      if (!m) continue;
      var text = read(key, '');
      if (typeof text !== 'string' || !text.trim()) continue;
      var at = bookPlace(m[1], m[2]);
      out.push({
        kind: m[3] === 'writer' ? 'Draft' : 'Note',
        key: key,
        label: at.label,
        book: at.name,
        text: text,
        href: at.href,
      });
    }
    return out;
  }
  // daf notes all live in one object, so each one becomes its own entry, marked with its dafId
  function collectDafNotes() {
    var out = [],
      dafNotes = read(DAF_NOTES_KEY, {});
    Object.keys(dafNotes).forEach(function (id) {
      if (typeof dafNotes[id] !== 'string' || !dafNotes[id].trim()) return;
      var d = dafPlace(id);
      out.push({
        kind: 'Note',
        key: DAF_NOTES_KEY + '#' + id,
        dafId: id,
        label: d.label,
        book: d.name,
        text: dafNotes[id],
        href: d.href,
      });
    });
    return out;
  }
  // notes on a phrase of the daf live in their own store (phrase-notes.js), they are listed here too so every note is in one place
  function collectPhraseNotes() {
    var out = [],
      all = read(PNOTES_KEY, {});
    if (!all || typeof all !== 'object' || Array.isArray(all)) return out;
    Object.keys(all).forEach(function (id) {
      if (!Array.isArray(all[id])) return;
      var d = dafPlace(id);
      all[id].forEach(function (n) {
        if (!n || typeof n.id !== 'string' || typeof n.text !== 'string' || !n.text.trim()) return;
        var quote = typeof n.quote === 'string' ? n.quote.trim() : '';
        out.push({
          kind: 'Phrase note',
          key: PNOTES_KEY + '#' + n.id,
          dafId: id,
          phraseId: n.id,
          label: d.label + (quote ? ': ' + (quote.length > 60 ? quote.slice(0, 60) + '…' : quote) : ''),
          book: d.name,
          title: d.label,
          quote: quote,
          created: n.created,
          updated: n.updated,
          text: n.text,
          href: d.href,
        });
      });
    });
    return out;
  }
  function findPhrase(all, note) {
    var list = Array.isArray(all[note.dafId]) ? all[note.dafId] : [];
    for (var i = 0; i < list.length; i++) if (list[i] && list[i].id === note.phraseId) return { list: list, index: i };
    return null;
  }
  function collectNotes() {
    return collectBookNotes()
      .concat(collectDafNotes())
      .concat(collectPhraseNotes())
      .sort(function (a, b) {
        return a.label.localeCompare(b.label, undefined, { numeric: true });
      });
  }
  function saveNote(note, text) {
    if (note.phraseId) {
      var all = read(PNOTES_KEY, {}),
        at = findPhrase(all, note);
      if (!at) return;
      at.list[at.index].text = text.slice(0, 2000);
      at.list[at.index].updated = Date.now();
      return write(PNOTES_KEY, all);
    }
    if (note.dafId) {
      var dafNotes = read(DAF_NOTES_KEY, {});
      dafNotes[note.dafId] = text;
      write(DAF_NOTES_KEY, dafNotes);
    } else write(note.key, text);
  }
  // where a note is stored and what is stored there now, another tab may have changed it
  function storageKey(note) {
    return note.phraseId ? PNOTES_KEY : note.dafId ? DAF_NOTES_KEY : note.key;
  }
  function storedText(note) {
    if (note.phraseId) {
      var at = findPhrase(read(PNOTES_KEY, {}), note);
      return at ? String(at.list[at.index].text || '') : '';
    }
    return String((note.dafId ? read(DAF_NOTES_KEY, {})[note.dafId] : read(note.key, '')) || '');
  }
  function removeNote(note) {
    if (note.phraseId) {
      var all = read(PNOTES_KEY, {}),
        at = findPhrase(all, note);
      if (!at) return true;
      at.list.splice(at.index, 1);
      if (!at.list.length) delete all[note.dafId];
      return write(PNOTES_KEY, all);
    }
    if (note.dafId) {
      var dafNotes = read(DAF_NOTES_KEY, {});
      delete dafNotes[note.dafId];
      return write(DAF_NOTES_KEY, dafNotes);
    }
    // A missing key is invisible to push(); an empty note is an explicit synced value.
    return write(note.key, '');
  }

  // the loaded notes, and which of them are ticked for the sheet draft (keyed by note key)
  var notes = [],
    selected = {};

  // A compact overview sits above the existing workspace. It reads the same
  // stores as the editors and never creates a second copy of learner data.
  function renderWorkspaceOverview() {
    var nav = document.querySelector('.study-workspace-nav');
    if (!nav) return;
    var overview = document.getElementById('notesOverview');
    if (!overview) {
      overview = el('section', 'notes-overview');
      overview.id = 'notesOverview';
      overview.setAttribute('aria-label', 'Study workspace overview');
      var heading = el('div', 'notes-overview-heading');
      var copy = el('div');
      copy.append(el('h2', null, 'Your learning workspace'));
      copy.append(el('p', 'small muted', 'Your notes, saved places and source-sheet work, together.'));
      heading.append(copy);
      var actions = el('div', 'notes-overview-actions');
      [['Find a note', '#notesH'], ['Build a source sheet', '#sheet'], ['Practise words', 'wordlab.html']].forEach(function (item) {
        var link = el('a', 'btn secondary', item[0]);
        link.href = item[1];
        actions.append(link);
      });
      heading.append(actions);
      var metrics = el('div', 'notes-overview-metrics');
      [['notesOverviewNotes', 'Notes'], ['notesOverviewBookmarks', 'Bookmarks'], ['notesOverviewBlocks', 'Sheet blocks']].forEach(function (item) {
        var card = el('div', 'notes-overview-metric');
        var value = el('strong', null, '0');
        value.id = item[0];
        var label = el('span', null, item[1]);
        card.append(value, label);
        metrics.append(card);
      });
      overview.append(heading, metrics);
      nav.insertAdjacentElement('afterend', overview);
    }
    var noteValue = document.getElementById('notesOverviewNotes');
    var bookmarkValue = document.getElementById('notesOverviewBookmarks');
    var blockValue = document.getElementById('notesOverviewBlocks');
    if (noteValue) noteValue.textContent = String(notes.length);
    if (bookmarkValue) {
      var dafMarks = read(BOOKMARKS.daf, []);
      var bookMarks = read(BOOKMARKS.book, []);
      bookmarkValue.textContent = String((Array.isArray(dafMarks) ? dafMarks.length : 0) + (Array.isArray(bookMarks) ? bookMarks.length : 0));
    }
    if (blockValue) {
      var draft = window.IYUN_SHEET_DRAFT ? window.IYUN_SHEET_DRAFT.read() : [];
      blockValue.textContent = String(Array.isArray(draft) ? draft.length : 0);
    }
  }

  var ORGANIZE_KEY='iyun.notes.organize.v1';
  function organization(){
    var v=read(ORGANIZE_KEY,{});
    return v && typeof v==='object' && !Array.isArray(v) ? v : {};
  }
  function metadata(note){
    var v=organization()[note.key];
    return {folder:typeof v?.folder==='string'?v.folder:'',tags:Array.isArray(v?.tags)?v.tags.filter(t=>typeof t==='string'):[]};
  }
  function storeMeta(note,folder,tags){
    var data=organization();
    Object.defineProperty(data,note.key,{value:{folder:folder.trim().slice(0,60),tags:[...new Set(tags.split(',').map(t=>t.trim().slice(0,40)).filter(Boolean))].slice(0,12)},writable:true,enumerable:true,configurable:true});
    write(ORGANIZE_KEY,data);
  }
  function updateNoteFilters(){
    var folder=$('noteFolder'),tag=$('noteTag'),fv=folder.value,tv=tag.value;
    function options(select,values,label,value){
      select.replaceChildren();var all=el('option',null,label);all.value='';select.append(all);
      [...new Set(values)].filter(Boolean).sort().forEach(v=>{var o=el('option',null,v);o.value=v;select.append(o);});
      if([...select.options].some(o=>o.value===value))select.value=value;
    }
    options(folder,notes.map(n=>metadata(n).folder),'All folders',fv);
    options(tag,notes.flatMap(n=>metadata(n).tags),'All tags',tv);
  }
  function noteCard(note) {
    var card = el('div', 'card'),
      head = el('div', 'row');
    var pick = el('input');
    pick.type = 'checkbox';
    pick.checked = !!selected[note.key];
    pick.setAttribute('aria-label', 'Select ' + note.label);
    pick.addEventListener('change', function () {
      selected[note.key] = pick.checked;
    });
    var title = el('a', 'grow');
    title.href = note.href;
    title.textContent = note.label + (note.kind === 'Draft' ? ' (draft)' : note.kind === 'Phrase note' ? ' (phrase note)' : '');
    title.style.fontWeight = '600';
    var del = el('button', 'btn secondary', 'Delete');
    del.type = 'button';
    del.addEventListener('click', function () {
      if (confirm('Delete this note?')) {
        if (!removeNote(note)) return;
        var data=organization();delete data[note.key];write(ORGANIZE_KEY,data);
        delete selected[note.key];renderNotes();
      }
    });
    head.append(pick, title, del);
    var area = el('textarea');
    area.rows = Math.min(10, Math.max(3, note.text.split('\n').length + 1));
    area.setAttribute('aria-label', 'Note for ' + note.label);
    area.style.marginTop = '8px';
    // saves on every keystroke, so closing the tab never loses text
    window.IYUN_ITEMS.field(area, {
      key: function () { return storageKey(note); },
      get: function () { return storedText(note); },
      set: function (text) { saveNote(note, text); },
    });
    area.addEventListener('blur', function () {
      if (listStale) renderNotes();
    });
    var meta=metadata(note), details=el('details','note-organization'), summary=el('summary',null,[meta.folder,...meta.tags].filter(Boolean).join(' · ')||'Organize note');
    var folder=el('input'),tags=el('input');folder.value=meta.folder;folder.maxLength=60;folder.placeholder='Folder';folder.setAttribute('aria-label','Folder for '+note.label);tags.value=meta.tags.join(', ');tags.maxLength=500;tags.placeholder='Tags separated by commas';tags.setAttribute('aria-label','Tags for '+note.label);
    var save=el('button','btn secondary','Save organization');save.type='button';save.onclick=function(){storeMeta(note,folder.value,tags.value);renderNotes();};details.append(summary,folder,tags,save);
    card.append(head, area, details);
    return card;
  }
  // the search is a plain case-insensitive match on the label, the book's other spellings or the text
  function matchesQuery(note, query) {
    return (
      !query ||
      note.label.toLowerCase().indexOf(query) >= 0 ||
      (window.IYUN_DISPLAY && window.IYUN_DISPLAY.terms(note.book).toLowerCase().indexOf(query) >= 0) ||
      note.text.toLowerCase().indexOf(query) >= 0
    );
  }
  var listStale = false;
  function renderNotes() {
    listStale = false;
    notes = collectNotes();
    var query = $('q').value.trim().toLowerCase(),
      list = $('list');
    list.replaceChildren();updateNoteFilters();
    var shown = notes.filter(function (n) {
      var m=metadata(n);return matchesQuery(n,query)&&(!$('noteFolder').value||m.folder===$('noteFolder').value)&&(!$('noteTag').value||m.tags.includes($('noteTag').value));
    });
    $('count').textContent = notes.length
      ? (shown.length!==notes.length ? shown.length + ' of ' : '') + plural(notes.length, 'note')
      : '';
    $('empty').hidden = notes.length > 0;
    // nothing to add to a sheet until there is a note (ml-64)
    $('addSelected').parentElement.hidden = !notes.length;
    shown.forEach(function (n) {
      list.appendChild(noteCard(n));
    });
    renderWorkspaceOverview();
  }
  // bookmarks from both readers, the daf's first and the newest first in each, a removal is remembered for the other devices the way the readers do it (progress.js)
  var BOOKMARKS = { daf: 'iyun.daf.bm', book: 'iyun.book.bookmarks' };
  // the book reader stores "Genesis.1", or "Siddur Ashkenaz, Weekday" where the parts have names, and a title can hold either mark, so the longest title the library knows is the book
  function bookmarkPlace(id) {
    var books = (window.IYUN_LIB && window.IYUN_LIB.names && window.IYUN_LIB.names.books) || {},
      cut = 0;
    if (Object.prototype.hasOwnProperty.call(books, id)) return bookPlace(id, '');
    for (var i = id.length - 1; i > 0 && !cut; i--)
      if ((id[i] === '.' || (id[i] === ',' && id[i + 1] === ' ')) && Object.prototype.hasOwnProperty.call(books, id.slice(0, i))) cut = i;
    if (!cut) cut = id.lastIndexOf('.') > 0 ? id.lastIndexOf('.') : id.indexOf(', ');
    if (cut < 1) return bookPlace(id, '');
    return bookPlace(id.slice(0, cut), id.slice(cut + (id[cut] === ',' ? 2 : 1)));
  }
  function renderBookmarks() {
    var list = $('bookmarkList'),
      rows = [];
    Object.keys(BOOKMARKS).forEach(function (kind) {
      var ids = read(BOOKMARKS[kind], []);
      (Array.isArray(ids) ? ids : []).slice().reverse().forEach(function (id) {
        if (typeof id === 'string' && id) rows.push({ kind: kind, id: id, place: kind === 'daf' ? dafPlace(id) : bookmarkPlace(id) });
      });
    });
    list.replaceChildren();
    $('bookmarkEmpty').hidden = rows.length > 0;
    rows.forEach(function (b, i) {
      var li = el('li', 'row'),
        a = el('a', 'grow', b.place.label),
        rm = el('button', 'btn secondary', 'Remove');
      a.href = b.place.href;
      rm.type = 'button';
      rm.setAttribute('aria-label', 'Remove the bookmark on ' + b.place.label);
      rm.addEventListener('click', function () {
        // read again, another tab may have added one since
        var now = read(BOOKMARKS[b.kind], []);
        if (!write(BOOKMARKS[b.kind], now.filter(function (id) { return id !== b.id; }))) return;
        if (window.IYUN_PROGRESS && window.IYUN_PROGRESS.noteBookmark) window.IYUN_PROGRESS.noteBookmark(localStorage, b.kind, b.id, false);
        renderBookmarks();
        var next = list.querySelectorAll('button');
        (next[Math.min(i, next.length - 1)] || $('bookmarks')).focus();
      });
      li.append(a, rm);
      list.append(li);
    });
    renderWorkspaceOverview();
  }
  $('q').addEventListener('input', renderNotes);
  $('noteFolder').onchange=$('noteTag').onchange=renderNotes;

  // the json export carries a marker so that import only accepts files this site wrote
  function snapshot() {
    return {
      app: 'torah-study-notes',
      version: 1,
      exported: new Date().toISOString(),
      notes: collectNotes().map(function (n) {
        return { kind: n.kind, label: n.label, key: n.key, text: n.text, organization:metadata(n) };
      }),
      bookmarks: { book: read('iyun.book.bookmarks', []), daf: read('iyun.daf.bm', []) },
      sheetDraft: read(SHEET_DRAFT_KEY, []),
      phraseNotes: read(PNOTES_KEY, {}),
      words: window.IYUN_WORDS ? window.IYUN_WORDS.list() : [],
    };
  }
  $('exportJson').addEventListener('click', function () {
    download('torah-study-notes.json', 'application/json', JSON.stringify(snapshot(), null, 2));
  });
  $('exportMd').addEventListener('click', function () {
    var md =
      '# My study notes\n\n' +
      collectNotes()
        .map(function (n) {
          return '## ' + n.label + (n.kind === 'Draft' ? ' (draft)' : '') + '\n\n' + n.text + '\n';
        })
        .join('\n');
    download('torah-study-notes.md', 'text/markdown', md);
  });

  // the same notes, and the argument maps drawn in the flowchart page, in the open format other annotation tools read
  $('exportOpen').addEventListener('click', function () {
    var F = window.IYUN_FLOWCHART,
      saved = read(F.KEY, {}),
      maps = F.list(localStorage).map(function (m) {
        return { ref: m.ref, title: m.title, href: window.IYUN_ADDRESS.clean(F.openUrl(m.ref) || 'flowchart.html?ref=' + encodeURIComponent(m.ref)), outline: F.outlineText(saved[m.ref]) };
      }),
      notes = collectNotes().map(function (n) {
        var filed = metadata(n);
        return Object.assign({}, n, { href: window.IYUN_ADDRESS.clean(n.href), folder: filed.folder, tags: filed.tags });
      });
    if (!notes.length && !maps.length) return toast('There are no notes or argument maps to export yet.');
    download('iyun-annotations.jsonld', 'application/ld+json', JSON.stringify(window.IYUN_OPEN_EXPORT.page(notes, maps, location.href, Date.now()), null, 2));
    toast('Downloaded ' + plural(notes.length, 'note') + ' and ' + plural(maps.length, 'argument map') + '.');
  });

  // returns 'added' for a new note, 'merged' when it was appended to different existing text, or null when nothing changed, existing text is never overwritten: imported text goes after a divider, so nothing is lost
  function importNote(n) {
    var hash = n.key.indexOf('#'),
      prefix = n.key.slice(0, hash > 0 ? hash : 0);
    if (hash > 0 && prefix === DAF_NOTES_KEY) {
      var id = n.key.slice(hash + 1),
        dafNotes = read(DAF_NOTES_KEY, {}),
        result = null;
      if (!dafNotes[id]) {
        dafNotes[id] = n.text;
        result = 'added';
      } else if (dafNotes[id] !== n.text) {
        dafNotes[id] += IMPORT_DIVIDER + n.text;
        result = 'merged';
      }
      write(DAF_NOTES_KEY, dafNotes);
      return result;
    }
    if (BOOK_NOTE_KEY.test(n.key)) {
      var current = read(n.key, '');
      if (!current) {
        write(n.key, n.text);
        return 'added';
      }
      if (current !== n.text) {
        write(n.key, current + IMPORT_DIVIDER + n.text);
        return 'merged';
      }
    }
    return null;
  }
  // true when a note with this key is already in this browser (its text may differ from the imported one)
  function hasNote(key) {
    var hash = key.indexOf('#');
    if (hash > 0 && key.slice(0, hash) === DAF_NOTES_KEY) return !!read(DAF_NOTES_KEY, {})[key.slice(hash + 1)];
    return BOOK_NOTE_KEY.test(key) && !!read(key, '');
  }
  // merges a parsed export into this browser, returns how many notes were added and how many were merged, throws if the data is not an export from this site
  function importExport(data) {
    if (!data || data.app !== 'torah-study-notes' || !Array.isArray(data.notes))
      throw new Error('This is not a notes export from this site.');
    var added = 0,
      merged = 0;
    data.notes.forEach(function (n) {
      if (typeof n.text !== 'string' || typeof n.key !== 'string' || !n.text.trim()) return;
      var result = importNote(n);
      if (result === 'added') added++;
      else if (result === 'merged') merged++;
      // the folder and tags come across whenever the note is here afterwards, including when the text was already identical and nothing needed adding (an export carried to a second device that has the same notes)
      if((result||hasNote(n.key)) && n.organization && typeof n.organization.folder==='string' && Array.isArray(n.organization.tags) && !organization()[n.key])storeMeta(n,n.organization.folder,n.organization.tags.filter(x=>typeof x==='string').join(','));
    });
    // only take the imported sheet draft if there is none here yet, so an import never replaces work in progress
    if (Array.isArray(data.sheetDraft) && !readDraft().length)
      write(SHEET_DRAFT_KEY, data.sheetDraft.slice(0, MAX_DRAFT_BLOCKS));
    // phrase notes merge by id (a note already here is kept as is), so an import never overwrites or duplicates
    if (data.phraseNotes && typeof data.phraseNotes === 'object') {
      var pn = read(PNOTES_KEY, {});
      Object.keys(data.phraseNotes).forEach(function (d) {
        if (!Array.isArray(data.phraseNotes[d])) return;
        var have = (pn[d] = pn[d] || []);
        data.phraseNotes[d].forEach(function (n) {
          if (!n || typeof n.id !== 'string' || typeof n.text !== 'string' || !n.text.trim())
            return;
          if (
            have.some(function (h) {
              return h.id === n.id;
            })
          )
            return;
          have.push({
            id: n.id,
            dafId: d,
            start: String(n.start || ''),
            end: String(n.end || ''),
            quote: String(n.quote || ''),
            text: n.text.slice(0, 2000),
            created: +n.created || Date.now(),
            updated: +n.updated || Date.now(),
          });
          added++;
        });
      });
      write(PNOTES_KEY, pn);
    }
    return { added: added, merged: merged };
  }
  $('importFile').addEventListener('change', function () {
    var file = this.files[0];
    if (!file) return;
    file
      .text()
      .then(function (txt) {
        var counts = importExport(JSON.parse(txt));
        toast(
          'Imported ' +
            plural(counts.added, 'new note') +
            (counts.merged ? ' and merged ' + counts.merged : '') +
            '.'
        );
        renderNotes();
        renderDraft();
      })
      .catch(function (e) {
        toast(e.message || 'Could not read that file.');
      });
    // clearing the value lets the same file be picked again later
    this.value = '';
  });

  // the draft is a list of blocks (passages or free text) kept in localStorage until it is published
  function readDraft() {
    return window.IYUN_SHEET_DRAFT.read();
  }
  // the draft as the cards on screen show it, another tab may add blocks meanwhile, a write from here then keeps them
  var shown = [],
    draftStale = false;
  function writeBlocks(blocks) {
    if (window.IYUN_SHEET_DRAFT.write(blocks, shown)) shown = JSON.parse(JSON.stringify(blocks));
    else toast('Could not save the draft. Check its size or recover damaged draft data below.');
  }
  // step is -1 to move a block up, or 1 to move it down
  function moveButton(blocks, index, step) {
    var btn = el('button', 'btn secondary', step < 0 ? '↑' : '↓');
    btn.type = 'button';
    btn.setAttribute('aria-label', step < 0 ? 'Move up' : 'Move down');
    btn.disabled = (step < 0 && index === 0) || (step > 0 && index === blocks.length - 1);
    btn.addEventListener('click', function () {
      var moved = blocks[index];
      blocks[index] = blocks[index + step];
      blocks[index + step] = moved;
      writeBlocks(blocks);
      renderDraft();
    });
    return btn;
  }
  function appendPassage(card, block) {
    if (block.he) {
      var he = el('div', 'he-text', block.he);
      he.lang = 'he';
      card.appendChild(he);
    }
    if (block.en) card.appendChild(el('p', null, block.en));
    if (block.license) card.appendChild(el('p', 'small muted', block.license));
  }
  function textBlockArea(blocks, index, block) {
    var area = el('textarea');
    area.value = block.text;
    area.rows = 4;
    area.setAttribute('aria-label', 'Text block');
    area.addEventListener('input', function () {
      blocks[index].text = area.value;
      writeBlocks(blocks);
    });
    area.addEventListener('blur', function () {
      if (draftStale) renderDraft();
    });
    return area;
  }
  function draftBlockCard(blocks, index) {
    var block = blocks[index],
      card = el('div', 'card'),
      row = el('div', 'row');
    var drag=el('button','sheet-drag','↕');drag.type='button';drag.draggable=true;drag.setAttribute('aria-label','Drag block '+(index+1)+' to reorder; arrow buttons also available');
    drag.ondragstart=e=>{e.dataTransfer.setData('application/x-iyun-sheet-index',String(index));e.dataTransfer.effectAllowed='move';};
    card.ondragover=e=>{if(e.dataTransfer.types.includes('application/x-iyun-sheet-index'))e.preventDefault();};
    card.ondrop=e=>{if(!e.dataTransfer.types.includes('application/x-iyun-sheet-index'))return;e.preventDefault();var raw=e.dataTransfer.getData('application/x-iyun-sheet-index'),from=Number(raw);if(!raw||!Number.isInteger(from)||from<0||from>=blocks.length||from===index)return;blocks.splice(index,0,blocks.splice(from,1)[0]);writeBlocks(blocks);renderDraft();};
    row.append(drag,el('strong', 'grow', block.type === 'passage' ? block.ref : 'Text'));
    row.appendChild(moveButton(blocks, index, -1));
    row.appendChild(moveButton(blocks, index, 1));
    var remove = el('button', 'btn secondary', '✕');
    remove.type = 'button';
    remove.setAttribute('aria-label', 'Remove block');
    remove.addEventListener('click', function () {
      blocks.splice(index, 1);
      writeBlocks(blocks);
      renderDraft();
    });
    row.appendChild(remove);
    card.appendChild(row);
    if (block.type === 'passage') appendPassage(card, block);
    else card.appendChild(textBlockArea(blocks, index, block));
    return card;
  }
  function renderDraft() {
    var box = $('blocks'),
      blocks = readDraft();
    shown = readDraft();
    draftStale = false;
    box.replaceChildren();$('sheetDraftPreview').replaceChildren();
    $('sheetTitle').value = read(SHEET_TITLE_KEY, '');
    var status = window.IYUN_SHEET_DRAFT.readStatus();
    if (!status.ok) {
      box.appendChild(el('p', 'muted small', status.raw == null ? 'Browser storage is unavailable.' : 'The saved draft is damaged. It has not been overwritten. Download the recovery data before clearing the draft.'));
      if (status.raw != null) {
        var recovery = el('button', 'btn secondary', 'Download draft recovery data');
        recovery.type = 'button';
        recovery.onclick = function () {
          var url = URL.createObjectURL(new Blob([status.raw], { type: 'text/plain' }));
          var a = el('a'); a.href = url; a.download = 'iyun-draft-recovery.txt';
          a.click(); setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
        };
        box.appendChild(recovery);
      }
      return;
    }
    if (!blocks.length)
      box.appendChild(
        el(
          'p',
          'muted small',
          'The draft is empty. Add passages with + Sheet in the reader (or select text and choose Add to sheet), or add notes and text blocks here.'
        )
      );
    blocks.forEach(function (b, i) {
      box.appendChild(draftBlockCard(blocks, i));
      var preview=$('sheetDraftPreview');if(i===0)preview.replaceChildren();var article=el('article','sheet-preview-block');if(b.type==='passage')appendPassage(article,b);else article.append(el('p',null,b.text||''));preview.append(article);
    });
    renderWorkspaceOverview();
  }
  $('refreshSheetPreview').onclick=renderDraft;
  $('sheetTitle').addEventListener('input', function () {
    write(SHEET_TITLE_KEY, $('sheetTitle').value);
  });
  // starting points for a sheet: a list of prompts to fill in, each as a text block, they are study prompts to write under, not content about any text, so the author fills in every answer
  var TEMPLATES = {
    hevruta: {
      title: 'Chavruta worksheet',
      blocks: [
        'Before you read: Which passage are you learning? What do you already know about the topic?',
        'First read: Read the Hebrew or Aramaic aloud together. Mark the words you do not know.',
        'Translate: Put each sentence in your own words. Where are you not sure?',
        'The question: What question is the text answering? Write it as one sentence.',
        'The answer or the proof: What answer does the text give, and what source or reasoning does it use?',
        'Challenge: What could someone object? Is there a better question?',
        'Summary: In two sentences, what did you learn today?',
        'For next time: Write one question you want to bring to your next session.',
      ],
    },
    shiur: {
      title: 'Shiur outline',
      blocks: [
        'Opening question: What question will draw the class in?',
        'First source: Add the passage above, then write what you want students to notice.',
        'Second source: Add the passage above, then write how it connects to the first.',
        'Questions for discussion: Write two or three questions with more than one reasonable answer.',
        'Summary: What should every student take away?',
        'Check at the end: One short question to see whether it landed.',
      ],
    },
  };
  $('addTemplate').addEventListener('click', function () {
    var t = TEMPLATES[$('sheetTemplate').value];
    if (!t) {
      toast('Choose a template first.');
      return;
    }
    var blocks = readDraft();
    if (blocks.length + t.blocks.length > 60) {
      toast('The sheet has no room for this template. Remove some blocks first.');
      return;
    }
    t.blocks.forEach(function (text) {
      blocks.push({ type: 'note', text: text + '\n' });
    });
    if (!write(SHEET_DRAFT_KEY, blocks)) return;
    if (!read(SHEET_TITLE_KEY, '')) write(SHEET_TITLE_KEY, t.title);
    renderDraft();
    toast('Added ' + t.blocks.length + ' prompts to your sheet.');
  });
  $('addText').addEventListener('click', function () {
    var blocks = readDraft();
    if (blocks.length >= MAX_DRAFT_BLOCKS) return toast('The sheet draft is full. Remove a block first.');
    blocks.push({ type: 'note', text: '' });
    if (!write(SHEET_DRAFT_KEY, blocks)) return;
    renderDraft();
  });
  // clearing also resets the title, since the title belongs to the draft
  $('clearDraft').addEventListener('click', function () {
    var status = window.IYUN_SHEET_DRAFT.readStatus();
    if (!status.ok) {
      if (status.raw == null || !confirm('Clear the damaged draft? Download its recovery data first.')) return;
      if (!window.IYUN_SHEET_DRAFT.clearDamaged(status.raw)) return toast('Could not clear the damaged draft.');
    } else {
      if (status.blocks.length && !confirm('Clear the whole draft?')) return;
      if (!write(SHEET_DRAFT_KEY, [])) return;
    }
    write(SHEET_TITLE_KEY, '');
    renderDraft();
  });
  $('addSelected').addEventListener('click', function () {
    var picks = notes.filter(function (n) {
      return selected[n.key];
    });
    if (!picks.length) {
      toast('Tick the notes you want first.');
      return;
    }
    var blocks = readDraft();
    picks.forEach(function (n) {
      blocks.push({ type: 'note', text: n.label + '\n' + n.text });
    });
    if (blocks.length > MAX_DRAFT_BLOCKS) return toast('The selected notes do not fit in the draft. Remove a block or select fewer notes.');
    if (!write(SHEET_DRAFT_KEY, blocks)) return;
    selected = {};
    renderNotes();
    renderDraft();
    toast('Added ' + plural(picks.length, 'note') + ' to the draft.');
    $('sheet').scrollIntoView({ behavior: smoothScroll() });
  });

  // published sheets are stored on the server, so this part needs the sync server and a signed-in account
  var cloud = window.IYUN_CLOUD;
  function publishedSheetCard(sheet) {
    var card = el('div', 'card'),
      row = el('div', 'row'),
      link = el('a', 'grow');
    link.href = '/s/' + sheet.id;
    link.textContent = sheet.title;
    row.appendChild(link);
    if (sheet.hidden) row.appendChild(el('span', 'small', 'hidden after reports'));
    if (sheet.room_id) row.appendChild(el('span', 'small', 'class only'));
    var del = el('button', 'btn secondary', 'Delete');
    del.type = 'button';
    del.addEventListener('click', function () {
      if (!confirm('Delete this published sheet? Its link will stop working.')) return;
      cloud
        .request('sheets/' + sheet.id, { method: 'DELETE' })
        .then(renderPublishedSheets)
        .catch(function (e) {
          toast(e.message);
        });
    });
    row.appendChild(del);
    card.appendChild(row);
    card.appendChild(el('p', 'small muted', new Date(sheet.created_at).toLocaleString()));
    return card;
  }
  function renderPublishedSheets() {
    var box = $('mySheets');
    cloud
      .request('sheets')
      .then(function (res) {
        box.replaceChildren();
        if (!res.sheets.length) {
          box.appendChild(el('p', 'muted small', 'You have not published any sheets yet.'));
          return;
        }
        res.sheets.forEach(function (s) {
          box.appendChild(publishedSheetCard(s));
        });
      })
      .catch(function (e) {
        box.textContent = e.message;
      });
  }
  function showPublishedLink(msg, url) {
    var link = window.IYUN_ADDRESS.clean(location.origin + url);
    msg.replaceChildren(document.createTextNode('Published: '));
    var a = el('a', null, link);
    a.href = url;
    msg.appendChild(a);
    var copy = el('button', 'btn secondary', 'Copy link');
    copy.type = 'button';
    copy.style.marginLeft = '8px';
    copy.addEventListener('click', function () {
      // without clipboard access, show the link in the toast so it can be copied by hand
      (navigator.clipboard ? navigator.clipboard.writeText(link) : Promise.reject()).then(
        function () {
          toast('Link copied');
        },
        function () {
          toast(link);
        }
      );
    });
    msg.appendChild(copy);
  }
  // returns the message to show when the draft cannot be published yet, or '' when it can
  function publishProblem(title, blocks) {
    if (!cloud || !cloud.available)
      return 'Publishing is not available right now. Please try again in a moment.';
    if (!cloud.user) return 'Sign in from the home page to publish a sheet.';
    if (!title) return 'Give the sheet a title.';
    if (!blocks.length) return 'The draft is empty.';
    return '';
  }
  // the classes the signed-in author belongs to can be chosen as the only audience of a sheet
  function loadAudiences() {
    var sel = $('sheetAudience');
    if (!cloud || !cloud.user || sel.options.length > 1) return;
    cloud
      .request('rooms')
      .then(function (r) {
        (r.rooms || []).forEach(function (room) {
          var o = document.createElement('option');
          o.value = room.id;
          o.textContent = 'Only members of ' + room.name;
          sel.appendChild(o);
        });
      })
      .catch(function () {});
  }
  $('sheetAudience').addEventListener('change', function () {
    $('sheetAudienceNote').textContent = this.value
      ? 'Only people signed in to that class (and you) can open the link. It is not shown in search or to anyone else.'
      : 'Anyone who has the link can read it.';
  });
  // the questions option only appears where the site has switched questions on
  if (cloud)
    cloud.ready.then(function (c) {
      $('sheetAskRow').hidden = !c.sheetQuestions;
    });
  if (cloud) cloud.ready.then(loadAudiences);
  $('publish').addEventListener('click', function () {
    var msg = $('publishMsg'),
      blocks = readDraft(),
      title = $('sheetTitle').value.trim();
    var problem = publishProblem(title, blocks);
    if (problem) {
      msg.textContent = problem;
      return;
    }
    msg.textContent = 'Publishing…';
    cloud
      .request('sheets', {
        method: 'POST',
        body: JSON.stringify({
          title: title,
          blocks: blocks,
          dedication: $('sheetDedication').value.trim(),
          roomId: $('sheetAudience').value || undefined,
          allowQuestions: $('sheetAllowQuestions').checked,
        }),
      })
      .then(function (r) {
        showPublishedLink(msg, r.url);
        renderPublishedSheets();
      })
      .catch(function (e) {
        msg.textContent = e.message;
      });
  });
  // without a server there is nothing to list, so say why instead of loading the list
  if (cloud)
    cloud.ready.then(function (c) {
      if (!c.available) {
        $('mySheets').textContent = '';
        $('mySheets').appendChild(
          el(
            'p',
            'muted small',
            'Sheets are not available right now. You can still collect notes and passages.'
          )
        );
        return;
      }
      if (c.user) renderPublishedSheets();
      else $('mySheets').replaceChildren(el('p', 'muted small', 'Sign in to publish and manage sheets.'));
    });
  window.addEventListener('iyun:lang', renderNotes);
  // work done in another tab shows here, what is being typed in is redrawn once the reader leaves it (note boxes follow by themselves)
  function fromOtherTab(key) {
    if (key === null || key === SHEET_DRAFT_KEY || key === SHEET_TITLE_KEY) {
      if ($('blocks').contains(document.activeElement) && document.activeElement.tagName === 'TEXTAREA') draftStale = true;
      else if (document.activeElement !== $('sheetTitle')) renderDraft();
    }
    if (key === null || key === DAF_NOTES_KEY || key === PNOTES_KEY || key === ORGANIZE_KEY || BOOK_NOTE_KEY.test(key)) {
      if ($('list').contains(document.activeElement) && /^(TEXTAREA|INPUT)$/.test(document.activeElement.tagName)) listStale = true;
      else renderNotes();
    }
    if (key === null || key === BOOKMARKS.daf || key === BOOKMARKS.book) renderBookmarks();
  }
  window.addEventListener('storage', function (e) { fromOtherTab(e.key); });
  window.addEventListener('pageshow', function (e) { if (e.persisted) fromOtherTab(null); });
  renderNotes();
  renderBookmarks();
  renderDraft();
  // the library list says where each book is on the menus
  if (window.IYUN_LIB)
    window.IYUN_LIB.load().then(function () {
      fromOtherTab(DAF_NOTES_KEY);
      renderBookmarks();
    }).catch(function () {});
})();
