// block editor for source sheets: blocks, slash menu, drag and alt+arrows, undo and redo, autosave in this browser, share by link, save and open a file
(function () {
  'use strict';
  var KEY = 'iyun.write.doc';
  var BACKUP = 'iyun.write.backup';
  var MAX_BLOCKS = 300;
  var TYPES = [
    ['p', 'Text', 'Plain paragraph'],
    ['h1', 'Heading 1', 'Large heading'],
    ['h2', 'Heading 2', 'Smaller heading'],
    ['bullet', 'Bulleted list', 'A list item'],
    ['quote', 'Quote', 'Set apart a quotation'],
    ['divider', 'Divider', 'A line between parts'],
  ];
  var PLACEHOLDER = {
    p: "Write something, or type '/' for blocks",
    h1: 'Heading',
    h2: 'Heading',
    bullet: 'List item',
    quote: 'Quote',
  };
  var $ = function (id) {
    return document.getElementById(id);
  };
  var store = (function () {
    try {
      return window.localStorage;
    } catch (e) {
      return null;
    }
  })();
  var doc = { title: '', blocks: [] };
  var uid = 0;
  function newId() {
    uid += 1;
    return 'b' + Date.now().toString(36) + uid;
  }
  function blankBlock(type, text) {
    return { id: newId(), type: type || 'p', text: text || '' };
  }
  function clean(d) {
    var out = { title: '', blocks: [] };
    if (!d || typeof d !== 'object') d = {};
    out.title = String(d.title || '').slice(0, 160);
    (Array.isArray(d.blocks) ? d.blocks : []).slice(0, MAX_BLOCKS).forEach(function (b) {
      if (!b || typeof b !== 'object') return;
      var type = String(b.type || 'p');
      if (type === 'passage') {
        if (!b.ref && !b.he && !b.en) return;
        out.blocks.push({
          id: newId(),
          type: 'passage',
          ref: String(b.ref || '').slice(0, 160),
          he: String(b.he || '').slice(0, 4000),
          en: String(b.en || '').slice(0, 4000),
          // a passage may only link to our own reader pages, the same rule the server keeps for published sheets
          url: /^(book|gemara)\.html\?/.test(String(b.url || '')) ? String(b.url).slice(0, 400) : '',
          license: String(b.license || '').slice(0, 240),
        });
        return;
      }
      if (!TYPES.some(function (t) { return t[0] === type; })) type = 'p';
      out.blocks.push({ id: newId(), type: type, text: String(b.text || '').slice(0, 8000) });
    });
    if (!out.blocks.length) out.blocks.push(blankBlock('p'));
    return out;
  }

  // history: snapshots of the whole document, pushed once typing pauses
  var past = [];
  var future = [];
  var lastSnap = '';
  var snapTimer = null;
  function snapshot() {
    return JSON.stringify(doc);
  }
  function commit(now) {
    clearTimeout(snapTimer);
    var run = function () {
      var s = snapshot();
      if (s === lastSnap) return;
      past.push(lastSnap);
      if (past.length > 100) past.shift();
      future = [];
      lastSnap = s;
      persist();
      updateButtons();
    };
    if (now) run();
    else snapTimer = setTimeout(run, 500);
  }
  function restore(snap) {
    doc = JSON.parse(snap);
    lastSnap = snap;
    render();
    persist();
    updateButtons();
  }
  function undo() {
    commit(true);
    if (!past.length) return;
    future.push(lastSnap);
    var back = past.pop();
    restore(back);
  }
  function redo() {
    if (!future.length) return;
    past.push(lastSnap);
    restore(future.pop());
  }
  function updateButtons() {
    $('wrUndo').disabled = !past.length;
    $('wrRedo').disabled = !future.length;
  }

  var statusTimer = null;
  function status(msg) {
    $('wrStatus').textContent = msg;
    clearTimeout(statusTimer);
    statusTimer = setTimeout(function () {
      $('wrStatus').textContent = '';
    }, 2500);
  }
  // what this tab last read or saved, anything else found in storage came from another tab
  var seenRaw = null;
  function banner(text, label) {
    $('wrBanner').firstChild.nodeValue = text + ' ';
    $('wrRestore').textContent = label;
    $('wrBanner').hidden = false;
  }
  // another tab saved the sheet: with nothing unsaved here this tab shows it (undo goes back), otherwise the next save keeps both
  function fromOtherTab() {
    var raw = store && store.getItem(KEY);
    if (!raw || raw === seenRaw || snapshot() !== lastSnap) return;
    try {
      doc = clean(JSON.parse(raw));
    } catch (e) {
      return;
    }
    seenRaw = raw;
    past.push(lastSnap);
    future = [];
    lastSnap = snapshot();
    render();
    updateButtons();
    status('Updated from another tab');
  }
  window.addEventListener('storage', function (e) {
    if (e.key === KEY) fromOtherTab();
  });
  window.addEventListener('pageshow', function (e) {
    if (e.persisted) fromOtherTab();
  });
  function persist() {
    if (!store) return;
    try {
      var now = snapshot(),
        there = store.getItem(KEY);
      if (there && there !== seenRaw && there !== now) {
        store.setItem(BACKUP, there);
        banner('This sheet was also changed in another tab. That version is kept.', 'Open that version');
      }
      store.setItem(KEY, now);
      seenRaw = now;
      status('Saved in this browser');
    } catch (e) {
      status('Could not save in this browser (storage is full or blocked). Use Save file.');
    }
  }

  // rendering
  var docEl = $('wrDoc');
  function blockIndex(id) {
    for (var i = 0; i < doc.blocks.length; i++) if (doc.blocks[i].id === id) return i;
    return -1;
  }
  function focusBlock(id, atEnd) {
    var t = docEl.querySelector('[data-id="' + id + '"] .wr-text');
    if (!t) return;
    t.focus();
    var sel = window.getSelection();
    var r = document.createRange();
    r.selectNodeContents(t);
    r.collapse(!atEnd);
    sel.removeAllRanges();
    sel.addRange(r);
  }
  function render(focusId) {
    docEl.replaceChildren();
    doc.blocks.forEach(function (b) {
      docEl.appendChild(blockNode(b));
    });
    $('wrTitle').value = doc.title;
    if (focusId) focusBlock(focusId, true);
  }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function blockNode(b) {
    var row = el('div', 'wr-block');
    row.dataset.id = b.id;
    row.dataset.type = b.type;
    var h = el('button', 'wr-handle', '⠿');
    h.type = 'button';
    h.draggable = true;
    h.setAttribute('aria-label', 'Move block (drag, or Alt with the arrow keys)');
    h.addEventListener('dragstart', function (e) {
      dragId = b.id;
      e.dataTransfer.effectAllowed = 'move';
      try {
        e.dataTransfer.setData('text/plain', b.id);
      } catch (x) {
        /* some browsers refuse */
      }
    });
    h.addEventListener('dragend', clearDrop);
    h.addEventListener('keydown', function (e) {
      if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
        e.preventDefault();
        moveBlock(b.id, e.key === 'ArrowUp' ? -1 : 1, true);
      }
    });
    row.appendChild(h);
    if (b.type === 'divider') {
      row.appendChild(document.createElement('hr'));
      var del = el('button', 'wr-handle', '✕');
      del.type = 'button';
      del.setAttribute('aria-label', 'Remove divider');
      del.addEventListener('click', function () {
        removeBlock(b.id);
      });
      row.appendChild(del);
    } else if (b.type === 'passage') {
      var box = el('div', 'wr-passage');
      var refLine = el('div', 'ref');
      if (b.url) {
        var go = el('a', null, b.ref);
        go.href = b.url;
        refLine.appendChild(go);
      } else refLine.textContent = b.ref;
      box.appendChild(refLine);
      if (b.he) {
        var he = el('div', 'he', b.he);
        he.lang = 'he';
        box.appendChild(he);
      }
      if (b.en) box.appendChild(el('div', 'en', b.en));
      if (b.license) box.appendChild(el('div', 'lic', b.license));
      if (b.ref) addCheck(box, b);
      row.appendChild(box);
      var rm = el('button', 'wr-handle', '✕');
      rm.type = 'button';
      rm.setAttribute('aria-label', 'Remove passage ' + b.ref);
      rm.addEventListener('click', function () {
        removeBlock(b.id);
      });
      row.appendChild(rm);
    } else {
      var t = el('div', 'wr-text');
      t.contentEditable = 'true';
      t.setAttribute('role', 'textbox');
      t.setAttribute('aria-multiline', 'false');
      t.setAttribute('aria-label', 'Sheet block, ' + b.type);
      t.dataset.ph = PLACEHOLDER[b.type] || '';
      t.textContent = b.text;
      t.addEventListener('input', function () {
        b.text = t.textContent.replace(/\n/g, ' ');
        if (b.type === 'p' && b.text === '/') openMenu(b.id, t);
        else if (menuFor === b.id) filterMenu(b.text);
        commit();
      });
      t.addEventListener('keydown', function (e) {
        onKey(e, b, t);
      });
      t.addEventListener('paste', function (e) {
        e.preventDefault();
        var text = (e.clipboardData || window.clipboardData).getData('text');
        document.execCommand('insertText', false, String(text).replace(/\s*\n\s*/g, ' '));
      });
      row.appendChild(t);
    }
    row.addEventListener('dragover', function (e) {
      if (!dragId) return;
      e.preventDefault();
      var r = row.getBoundingClientRect();
      clearDrop();
      row.classList.add(e.clientY < r.top + r.height / 2 ? 'drop-before' : 'drop-after');
    });
    row.addEventListener('drop', function (e) {
      if (!dragId) return;
      e.preventDefault();
      var before = row.classList.contains('drop-before');
      var from = blockIndex(dragId);
      var to = blockIndex(b.id);
      clearDrop();
      if (from < 0 || to < 0 || from === to) return;
      var moved = doc.blocks.splice(from, 1)[0];
      to = blockIndex(b.id);
      doc.blocks.splice(before ? to : to + 1, 0, moved);
      dragId = null;
      render();
      commit(true);
    });
    return row;
  }
  var dragId = null;
  function clearDrop() {
    Array.prototype.forEach.call(docEl.querySelectorAll('.drop-before,.drop-after'), function (n) {
      n.classList.remove('drop-before', 'drop-after');
    });
  }

  function moveBlock(id, step, keepFocusOnHandle) {
    var i = blockIndex(id);
    var j = i + step;
    if (i < 0 || j < 0 || j >= doc.blocks.length) return;
    var b = doc.blocks.splice(i, 1)[0];
    doc.blocks.splice(j, 0, b);
    render();
    if (keepFocusOnHandle) {
      var h = docEl.querySelector('[data-id="' + id + '"] .wr-handle');
      if (h) h.focus();
    } else focusBlock(id, true);
    commit(true);
  }
  function removeBlock(id) {
    var i = blockIndex(id);
    if (i < 0) return;
    doc.blocks.splice(i, 1);
    if (!doc.blocks.length) doc.blocks.push(blankBlock('p'));
    var next = doc.blocks[Math.min(i, doc.blocks.length - 1)];
    render(next.type === 'p' || next.text != null ? next.id : null);
    commit(true);
  }
  function insertAfter(id, block) {
    var i = blockIndex(id);
    doc.blocks.splice(i + 1, 0, block);
    render(block.id);
    commit(true);
  }
  function caretAt(t) {
    var sel = window.getSelection();
    if (!sel.rangeCount) return { start: true, end: true };
    var r = sel.getRangeAt(0);
    var pre = document.createRange();
    pre.selectNodeContents(t);
    pre.setEnd(r.startContainer, r.startOffset);
    var len = pre.toString().length;
    return { start: len === 0 && r.collapsed, end: len === t.textContent.length && r.collapsed };
  }
  function onKey(e, b, t) {
    var i = blockIndex(b.id);
    if (menuFor === b.id && menuKey(e)) return;
    var mod = e.ctrlKey || e.metaKey;
    if (mod && !e.shiftKey && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      undo();
      return;
    }
    if (mod && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) {
      e.preventDefault();
      redo();
      return;
    }
    if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault();
      moveBlock(b.id, e.key === 'ArrowUp' ? -1 : 1);
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      if (b.type === 'bullet' && !b.text) {
        b.type = 'p';
        render(b.id);
        commit(true);
        return;
      }
      var carry = b.type === 'bullet' ? 'bullet' : 'p';
      insertAfter(b.id, blankBlock(carry));
      return;
    }
    if (e.key === 'Backspace' && !b.text) {
      e.preventDefault();
      if (b.type !== 'p') {
        b.type = 'p';
        render(b.id);
        commit(true);
      } else if (doc.blocks.length > 1) {
        var prev = doc.blocks[Math.max(0, i - 1)];
        doc.blocks.splice(i, 1);
        render(prev.id === b.id ? doc.blocks[0].id : prev.id);
        commit(true);
      }
      return;
    }
    if (e.key === 'ArrowUp' && !e.altKey && caretAt(t).start && i > 0) {
      e.preventDefault();
      focusPrev(i, -1);
    } else if (e.key === 'ArrowDown' && !e.altKey && caretAt(t).end && i < doc.blocks.length - 1) {
      e.preventDefault();
      focusPrev(i, 1);
    }
  }
  function focusPrev(i, step) {
    for (var j = i + step; j >= 0 && j < doc.blocks.length; j += step) {
      if (docEl.querySelector('[data-id="' + doc.blocks[j].id + '"] .wr-text')) {
        focusBlock(doc.blocks[j].id, step < 0);
        return;
      }
    }
  }

  // the "/" menu
  var menu = $('wrMenu');
  var menuFor = null, // the block's id
    menuLine = null; // and the line it was opened on
  var menuItems = [];
  var menuSel = 0;
  function openMenu(id, t) {
    menuFor = id;
    menuLine = t;
    menu.hidden = false;
    filterMenu('/');
    t.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    placeMenu(t);
  }
  // just under the caret, or just over it when there is no room below, and always inside the window. it is measured while shown, a hidden menu has no parent to measure from
  function placeMenu(t) {
    if (menu.hidden) return;
    var line = t.getBoundingClientRect(),
      sel = window.getSelection(),
      caret = sel.rangeCount && t.contains(sel.anchorNode) ? sel.getRangeAt(0).getBoundingClientRect() : null;
    if (!caret || !caret.height) caret = { left: line.left, top: line.top, bottom: line.bottom };
    menu.style.maxHeight = '';
    menu.style.left = menu.style.top = '0px';
    var zero = menu.getBoundingClientRect(),
      below = window.innerHeight - caret.bottom - 12,
      above = caret.top - 12,
      over = zero.height > below && above > below,
      height = Math.min(zero.height, Math.max(over ? above : below, 120));
    menu.style.maxHeight = height + 'px';
    var left = Math.max(8, Math.min(caret.left, document.documentElement.clientWidth - zero.width - 8));
    menu.style.left = left - zero.left + 'px';
    menu.style.top = (over ? caret.top - 4 - height : caret.bottom + 4) - zero.top + 'px';
  }
  // the browser may scroll the line into view after the key press, and a phone's keyboard changes the height
  ['scroll', 'resize'].forEach(function (n) {
    window.addEventListener(
      n,
      function (e) {
        if (!menu.hidden && menuLine && menuLine.isConnected && e.target !== menu) placeMenu(menuLine);
      },
      { passive: true, capture: true }
    );
  });
  function closeMenu() {
    menuFor = null;
    menu.hidden = true;
  }
  function filterMenu(text) {
    var q = String(text || '/').replace(/^\//, '').toLowerCase();
    menuItems = TYPES.filter(function (t) {
      return !q || t[1].toLowerCase().indexOf(q) >= 0 || t[0].indexOf(q) >= 0;
    });
    if (!menuItems.length) {
      closeMenu();
      return;
    }
    menuSel = 0;
    menu.replaceChildren();
    menuItems.forEach(function (t, k) {
      var b = el('button', '', t[1] + ' — ' + t[2]);
      b.type = 'button';
      b.setAttribute('role', 'option');
      b.setAttribute('aria-selected', k === menuSel ? 'true' : 'false');
      b.addEventListener('mousedown', function (e) {
        e.preventDefault();
        chooseType(t[0]);
      });
      menu.appendChild(b);
    });
  }
  function paintMenu() {
    Array.prototype.forEach.call(menu.children, function (b, k) {
      b.setAttribute('aria-selected', k === menuSel ? 'true' : 'false');
    });
  }
  function menuKey(e) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      menuSel = (menuSel + (e.key === 'ArrowDown' ? 1 : -1) + menuItems.length) % menuItems.length;
      paintMenu();
      return true;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      chooseType(menuItems[menuSel][0]);
      return true;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      closeMenu();
      return true;
    }
    return false;
  }
  function chooseType(type) {
    var id = menuFor;
    var i = blockIndex(id);
    closeMenu();
    if (i < 0) return;
    var b = doc.blocks[i];
    b.text = '';
    if (type === 'divider') {
      b.type = 'divider';
      delete b.text;
      var after = blankBlock('p');
      doc.blocks.splice(i + 1, 0, after);
      render(after.id);
    } else {
      b.type = type;
      render(b.id);
    }
    commit(true);
  }
  document.addEventListener('click', function (e) {
    if (!menu.hidden && !menu.contains(e.target)) closeMenu();
  });

  // title
  $('wrTitle').addEventListener('input', function () {
    doc.title = this.value.slice(0, 160);
    commit();
  });
  $('wrTitle').addEventListener('keydown', function (e) {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (doc.blocks[0]) focusBlock(doc.blocks[0].id, false);
    }
  });

  // toolbar
  $('wrUndo').addEventListener('click', undo);
  $('wrRedo').addEventListener('click', redo);
  $('wrPrint').addEventListener('click', function () {
    window.print();
  });
  $('wrNew').addEventListener('click', function () {
    commit(true);
    if (store) {
      try {
        store.setItem(BACKUP, snapshot());
      } catch (e) {
        /* nothing more to do */
      }
    }
    doc = clean({});
    render(doc.blocks[0].id);
    commit(true);
    status('Started a new sheet. Undo brings the old one back.');
  });
  $('wrPassages').addEventListener('click', function () {
    var draft = window.IYUN_SHEET_DRAFT ? window.IYUN_SHEET_DRAFT.read() : [];
    var passages = draft.filter(function (b) {
      return b && b.type === 'passage';
    });
    if (!passages.length) {
      status('No collected passages yet. Use + Sheet while reading, or add a source by its reference above.');
      return;
    }
    var have = doc.blocks.filter(function (b) {
      return b.type === 'passage';
    });
    var added = 0;
    passages.forEach(function (p) {
      var dup = have.some(function (b) {
        return b.ref === p.ref && b.he === p.he && b.en === p.en;
      });
      if (dup || doc.blocks.length >= MAX_BLOCKS) return;
      var last = doc.blocks[doc.blocks.length - 1];
      var nb = clean({ blocks: [p] }).blocks[0];
      if (nb.type !== 'passage') return;
      if (last && last.type === 'p' && !last.text) doc.blocks.splice(doc.blocks.length - 1, 0, nb);
      else doc.blocks.push(nb);
      added += 1;
    });
    render();
    commit(true);
    status(added ? 'Added ' + added + ' passage' + (added === 1 ? '' : 's') : 'Already in the sheet');
  });

  // a source typed by its reference, the parsers and the library load on first use so the editor stays light, only an exact match adds text, anything less says why and adds nothing
  var citeLoad = null;
  function loadCiteTools() {
    if (window.IYUN_REF && window.IYUN_LIB) return Promise.resolve();
    if (citeLoad) return citeLoad;
    var files = ['catalog.js', 'catalog-directories.js', 'daf-jump.js', 'book-cite.js', 'library.js', 'ref-resolver.js'];
    citeLoad = files.reduce(function (p, src) {
      return p.then(function () {
        return new Promise(function (ok, fail) {
          var s = document.createElement('script');
          s.src = src;
          s.onload = ok;
          s.onerror = function () {
            fail(new Error(src));
          };
          document.head.appendChild(s);
        });
      });
    }, Promise.resolve());
    citeLoad.catch(function () {
      citeLoad = null;
    });
    return citeLoad;
  }
  function plain(html) {
    var d = new DOMParser().parseFromString('<body>' + String(html || '') + '</body>', 'text/html');
    // footnotes stay with the reader, the sheet keeps the line itself
    d.body.querySelectorAll('.footnote, .footnote-marker, sup').forEach(function (n) {
      n.remove();
    });
    return (d.body.textContent || '').replace(/\s+/g, ' ').trim();
  }
  // span is the lines of a halachah of the yerushalmi, seg one line, neither is the whole section
  function lines(list, seg, span) {
    var picked = span ? list.slice(span[0], span[1]) : seg ? [list[seg - 1]] : list;
    return picked.map(plain).filter(Boolean).join(' ');
  }
  async function citeText(c) {
    // a daf is laid out by the gemara page, so only its reference is added here
    if (!c.edition) return { he: '', en: '', license: '' };
    var lib = window.IYUN_LIB,
      record = await lib.book(c.edition),
      item = (record.outline || []).find(function (o) {
        return String(o.id) === c.section;
      });
    if (!item) return { he: '', en: '', license: '' };
    var s = await lib.section(record, item),
      he = lines(s.he || [], c.segment, c.lines),
      en = lines(s.en || [], c.segment, c.lines),
      license = [he && record.heV ? 'Hebrew: ' + lib.licenseText(record.heV) : '', en && record.enV ? 'English: ' + lib.licenseText(record.enV) : '']
        .filter(Boolean)
        .join('. ');
    return { he: he, en: en, license: license,
      incomplete: !!((he && !record.heV?.title?.trim()) || (en && !record.enV?.title?.trim())) };
  }
  function addCheck(box, block) {
    var check = el('button', 'btn secondary', 'Check source');
    check.type = 'button';
    check.setAttribute('aria-label', 'Check source ' + block.ref);
    var report = el('p', 'small');
    report.setAttribute('role', 'status');
    var controls = el('div', 'wr-check');
    controls.append(check, report);
    box.append(controls);
    check.onclick = async function () {
      check.disabled = true;
      report.textContent = 'Checking the reference…';
      try {
        await loadCiteTools();
        var result = await window.IYUN_REF.verify(block.ref);
        if (result.status !== 'exact' || result.candidates.length !== 1) {
          report.textContent = 'Could not establish one exact reference. Check the source in the reader.';
          return;
        }
        var candidate = result.candidates[0];
        var words = candidate.verified && candidate.edition && candidate.url === block.url
          ? await citeText(candidate) : null;
        report.textContent = window.IYUN_SHEET_DRAFT.checkPassage(block, candidate, words);
        if (words && candidate.edition) report.append(' ', el('bdi', null, candidate.edition));
      } catch (e) {
        report.textContent = 'The source could not be checked. Try again when the edition is available.';
      } finally {
        check.disabled = false;
      }
    };
  }
  var citeBusy = false;
  $('wrCite').addEventListener('submit', async function (e) {
    e.preventDefault();
    var input = $('wrCiteInput'),
      note = $('wrCiteNote'),
      text = input.value.trim();
    if (!text) {
      note.textContent = 'Type a reference first, like Bereishit 1:1 or Berakhot 2a.';
      input.focus();
      return;
    }
    if (citeBusy) return;
    var target = doc;
    function changed() {
      if (target === doc && text === input.value.trim()) return false;
      note.textContent = 'The reference or sheet changed. Nothing was added. Try again.';
      return true;
    }
    citeBusy = true;
    note.textContent = 'Looking it up…';
    try {
      await loadCiteTools();
      var R = window.IYUN_REF,
        r = R.resolve(text);
      if (r.status === 'unverified' || r.status === 'unavailable') r = await R.verify(text);
      if (changed()) return;
      if (r.status !== 'exact') {
        note.textContent =
          r.status === 'ambiguous'
            ? 'More than one text matches. Add the book or tractate name.'
            : r.status === 'section'
              ? 'Add a daf with its side, or a chapter and verse, to pick one passage.'
              : 'Nothing was added. ' + (r.message || 'It does not match a text in the library.');
        return;
      }
      var c = r.candidates[0];
      if (doc.blocks.length >= MAX_BLOCKS) {
        note.textContent = 'This sheet is full.';
        return;
      }
      var words = await citeText(c);
      if (changed()) return;
      if (doc.blocks.length >= MAX_BLOCKS) {
        note.textContent = 'This sheet is full.';
        return;
      }
      var problem = window.IYUN_SHEET_DRAFT.passageError({
        ref: c.ref, url: c.url, license: words.license, he: words.he, en: words.en,
      });
      if (problem || words.incomplete) {
        note.textContent = problem || 'The source is missing an edition credit. Nothing was added.';
        return;
      }
      if (c.edition && !words.he && !words.en) {
        note.textContent = 'No text was available at that location. Nothing was added.';
        return;
      }
      var dup = doc.blocks.some(function (b) {
        return b.type === 'passage' && b.ref === c.ref && b.he === words.he && b.en === words.en;
      });
      if (dup) {
        note.textContent = c.ref + ' is already in the sheet.';
        return;
      }
      var last = doc.blocks[doc.blocks.length - 1];
      var nb = clean({ blocks: [{ type: 'passage', ref: c.ref, he: words.he, en: words.en, url: c.url, license: words.license }] }).blocks[0];
      if (last && last.type === 'p' && !last.text) doc.blocks.splice(doc.blocks.length - 1, 0, nb);
      else doc.blocks.push(nb);
      render();
      commit(true);
      input.value = '';
      note.textContent =
        words.he || words.en
          ? 'Added ' + c.ref + '.'
          : 'Added the reference ' + c.ref + '. To bring its words, select them on the daf and choose Add to sheet.';
    } catch (err) {
      note.textContent = 'The library could not be reached. Try again when you are online.';
    } finally {
      citeBusy = false;
    }
  });

  // publishing a public link happens on the notes page, so the editor hands its blocks to that draft, added after what is already there so nothing collected earlier is lost
  var NOTE_TEXT = { h1: '', h2: '', bullet: '• ', quote: '“' };
  function draftBlocks() {
    var out = [];
    doc.blocks.forEach(function (b) {
      if (b.type === 'passage') {
        if (b.he || b.en) out.push({ type: 'passage', ref: b.ref, he: b.he, en: b.en, url: b.url || '', license: b.license || '' });
        else if (b.ref) out.push({ type: 'note', text: b.ref });
        return;
      }
      var text = String(b.text || '').trim();
      if (!text || b.type === 'divider') return;
      out.push({ type: 'note', text: ((NOTE_TEXT[b.type] || '') + text + (b.type === 'quote' ? '”' : '')).slice(0, 4000) });
    });
    return out;
  }
  $('wrPublish').addEventListener('click', function () {
    var D = window.IYUN_SHEET_DRAFT;
    if (!D) return status('Publishing is not available on this page.');
    var mine = draftBlocks();
    if (!mine.length) return status('Write something or add a source first.');
    var st = D.readStatus();
    if (!st.ok) return status('The publish draft on the Notes page is damaged. Open Notes to recover it first.');
    var have = st.blocks;
    var fresh = mine.filter(function (b) {
      return !have.some(function (h) {
        return h.type === b.type && (b.type === 'note' ? h.text === b.text : h.ref === b.ref && h.he === b.he && h.en === b.en);
      });
    });
    if (have.length + fresh.length > D.maxBlocks)
      return status('A published sheet holds up to ' + D.maxBlocks + ' blocks. This sheet and the Notes draft together have ' + (have.length + fresh.length) + '.');
    if (fresh.length && !D.write(have.concat(fresh))) return status('Could not save to the publish draft.');
    try {
      if (doc.title && store && !JSON.parse(store.getItem('iyun.sheet.title') || '""')) store.setItem('iyun.sheet.title', JSON.stringify(doc.title));
    } catch (e) {
      /* the title can still be typed on the notes page */
    }
    commit(true);
    location.href = 'notes.html#sheet';
  });

  // save and open files
  function download(name, mime, text) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: mime }));
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () {
      URL.revokeObjectURL(a.href);
    }, 1000);
  }
  $('wrSave').addEventListener('click', function () {
    var name = (doc.title || 'sheet').replace(/[^\w\-]+/g, '-').replace(/^-+|-+$/g, '') || 'sheet';
    download(name + '.iyun-sheet.json', 'application/json', JSON.stringify({ iyunSheet: 1, doc: doc }, null, 2));
    status('File saved');
  });
  $('wrOpen').addEventListener('click', function () {
    $('wrFile').click();
  });
  $('wrFile').addEventListener('change', function () {
    var f = this.files && this.files[0];
    this.value = '';
    if (!f) return;
    if (f.size > 2000000) {
      status('That file is too large to be a sheet.');
      return;
    }
    f.text().then(function (txt) {
      try {
        var data = JSON.parse(txt);
        var d = data && data.iyunSheet ? data.doc : null;
        if (!d) throw new Error('not a sheet');
        commit(true);
        doc = clean(d);
        render();
        commit(true);
        status('Opened ' + (doc.title || 'the sheet'));
      } catch (e) {
        status('That file is not an Iyun sheet.');
      }
    });
  });

  // share by link: the whole sheet goes inside the address after the #, so nothing is uploaded
  function b64u(bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function unb64u(str) {
    var s = str.replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    var bin = atob(s);
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function pipe(bytes, stream) {
    return new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer().then(function (b) {
      return new Uint8Array(b);
    });
  }
  function encodeDoc() {
    var bytes = new TextEncoder().encode(JSON.stringify({ t: doc.title, b: doc.blocks.map(strip) }));
    if (typeof CompressionStream === 'function') {
      return pipe(bytes, new CompressionStream('deflate-raw')).then(function (z) {
        return 'z' + b64u(z);
      });
    }
    return Promise.resolve('p' + b64u(bytes));
  }
  function strip(b) {
    var o = { y: b.type };
    if (b.type === 'passage') {
      o.r = b.ref;
      o.h = b.he;
      o.e = b.en;
    } else if (b.type !== 'divider') o.x = b.text;
    return o;
  }
  function decodeDoc(code) {
    var kind = code.charAt(0);
    var raw = unb64u(code.slice(1));
    var p =
      kind === 'z' && typeof DecompressionStream === 'function'
        ? pipe(raw, new DecompressionStream('deflate-raw'))
        : kind === 'p'
          ? Promise.resolve(raw)
          : Promise.reject(new Error('unsupported'));
    return p.then(function (bytes) {
      var j = JSON.parse(new TextDecoder().decode(bytes));
      return clean({
        title: j.t,
        blocks: (j.b || []).map(function (o) {
          return { type: o.y, text: o.x, ref: o.r, he: o.h, en: o.e };
        }),
      });
    });
  }
  $('wrShare').addEventListener('click', function () {
    encodeDoc().then(function (code) {
      var url = location.origin + '/write.html#d=' + code;
      if (url.length > 8000) {
        status('This sheet is too long for a link. Use Save file and send the file.');
        return;
      }
      var done = function () {
        status('Link copied. Anyone with it can open a copy of this sheet.');
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(done, function () {
          window.prompt('Copy this link', url);
        });
      } else window.prompt('Copy this link', url);
    });
  });
  $('wrRestore').addEventListener('click', function () {
    var back = store && store.getItem(BACKUP);
    history.replaceState(null, '', location.pathname);
    $('wrBanner').hidden = true;
    if (back) {
      doc = clean(JSON.parse(back));
      render();
      commit(true);
    }
  });

  // start
  function start() {
    var saved = null;
    try {
      seenRaw = store && store.getItem(KEY);
      saved = store && JSON.parse(seenRaw);
    } catch (e) {
      saved = null;
    }
    doc = clean(saved);
    lastSnap = snapshot();
    var m = /^#d=([zp][A-Za-z0-9_-]+)$/.exec(location.hash);
    if (m) {
      decodeDoc(m[1]).then(
        function (shared) {
          if (store && saved && (saved.title || (saved.blocks || []).some(function (b) { return b.text || b.ref; }))) {
            try {
              store.setItem(BACKUP, JSON.stringify(saved));
              banner('This sheet was opened from a link.', 'Back to my own sheet');
            } catch (e) {
              /* the banner stays hidden when the old sheet could not be kept */
            }
          }
          doc = shared;
          render();
          commit(true);
        },
        function () {
          render();
          status('That link could not be opened.');
        }
      );
    } else render();
    updateButtons();
  }
  start();
})();
