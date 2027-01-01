// only presentation is stored here (panel width and side, reading width, line spacing, pinned tools with their shortcuts, saved layouts), never the text or an annotation, and every value is clamped to a range that keeps the reader usable whatever is typed or imported
(function () {
  'use strict';
  // The guided reader uses its own temporary exercises, never the ordinary saved tools.
  if (new URLSearchParams(location.search).get('tour') === '1' && /\/gemara(\.html)?$/.test(location.pathname)) return;
  var panel = document.getElementById('controlCenter') || document.getElementById('controls');
  var apps = document.getElementById('appsList');
  if (!panel || !apps) return;

  var KEY = 'iyun.workspace.reader.v1';
  var TOOLS = {
    markup: 'Markup',
    flowcharts: 'Flowcharts',
    sync: 'Audio sync',
    punctuate: 'Punctuation',
    writer: 'Writer',
    chipus: 'Search',
    touchquiz: 'TouchQuiz',
    collections: 'Collections',
    media: 'Media',
    chavruta: 'Chavruta',
    live: 'Live',
    networks: 'Chaburahs',
  };
  var MAX_PINS = 4,
    MAX_LAYOUTS = 8,
    MIN_W = 280,
    MAX_W = 560;
  var DEFAULTS = { width: 340, reading: 'standard', leading: 'normal', side: 'right', translation: 'parallel', pins: [], shortcuts: {} };

  function clean(v) {
    v = v && typeof v === 'object' ? v : {};
    var w = Number(v.width);
    var pins = Array.isArray(v.pins)
      ? v.pins.filter(function (id, i, a) {
          return TOOLS[id] && a.indexOf(id) === i;
        }).slice(0, MAX_PINS)
      : [];
    var shortcuts = {};
    var used = {};
    if (v.shortcuts && typeof v.shortcuts === 'object')
      Object.keys(v.shortcuts).forEach(function (id) {
        var k = String(v.shortcuts[id] || '').toLowerCase();
        // one letter or digit, one tool per key
        if (TOOLS[id] && /^[a-z0-9]$/.test(k) && !used[k]) {
          shortcuts[id] = k;
          used[k] = true;
        }
      });
    return {
      width: Number.isFinite(w) ? Math.min(MAX_W, Math.max(MIN_W, Math.round(w))) : DEFAULTS.width,
      reading: ['narrow', 'standard', 'wide'].indexOf(v.reading) >= 0 ? v.reading : 'standard',
      leading: ['normal', 'relaxed', 'compact'].indexOf(v.leading) >= 0 ? v.leading : 'normal',
      side: v.side === 'left' ? 'left' : 'right',
      translation: v.translation === 'stacked' ? 'stacked' : 'parallel',
      pins: pins,
      shortcuts: shortcuts,
    };
  }
  var raw = {};
  try {
    raw = JSON.parse(localStorage.getItem(KEY) || '{}') || {};
  } catch (e) {
    raw = {};
  }
  var prefs = clean(raw);
  var layouts = (Array.isArray(raw.layouts) ? raw.layouts : [])
    .filter(function (x) {
      return x && typeof x.name === 'string' && x.name.length <= 40;
    })
    .slice(0, MAX_LAYOUTS)
    .map(function (x) {
      return { name: x.name, settings: clean(x.settings) };
    });

  var root = document.documentElement;
  var isBook = !!document.getElementById('bookText');

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  var section = el('section', 'reader-workspace-settings ctl-block');
  // one heading level for all three parts, the one the parts above use in this reader
  function heading(text) {
    section.append(el(isBook ? 'h3' : 'h2', 'ctl-title', text));
  }
  heading('Workspace');
  var status = el('p', 'ws-status');
  status.setAttribute('role', 'status');
  var fields = {};

  // a setting row: label, the control, and a small button that puts just this one back to its default
  function row(name, labelText, control) {
    var l = el('label', 'ws-setting', labelText);
    l.append(control);
    var reset = el('button', 'ws-reset', 'Reset');
    reset.type = 'button';
    reset.setAttribute('aria-label', 'Reset ' + labelText.toLowerCase());
    reset.onclick = function () {
      prefs[name] = DEFAULTS[name];
      apply(true);
      status.textContent = labelText + ' reset.';
    };
    var wrap = el('div', 'ws-setting-row');
    wrap.append(l, reset);
    section.append(wrap);
    fields[name] = control;
  }
  function select(name, labelText, options) {
    var s = el('select');
    options.forEach(function (o) {
      var op = el('option', null, o[1]);
      op.value = o[0];
      s.append(op);
    });
    s.onchange = function () {
      prefs[name] = s.value;
      apply(true);
    };
    row(name, labelText, s);
  }
  var width = el('input');
  width.type = 'range';
  width.min = MIN_W;
  width.max = MAX_W;
  width.step = 10;
  width.oninput = function () {
    prefs.width = Number(width.value);
    apply(true);
  };
  row('width', 'Tool panel width', width);
  select('side', 'Tool panel side', [['right', 'Right'], ['left', 'Left']]);
  select('reading', 'Reading width', [['narrow', 'Narrow'], ['standard', 'Standard'], ['wide', 'Wide']]);
  select('leading', 'Line spacing', [['compact', 'Compact'], ['normal', 'Normal'], ['relaxed', 'Relaxed']]);
  if (isBook) select('translation', 'Translation layout', [['parallel', 'Side by side'], ['stacked', 'Below the text']]);

  // pinned tools: shown above the tool list, in this order, each with an optional alt+key
  heading('Pinned tools (up to ' + MAX_PINS + ')');
  var pinBox = el('div', 'workspace-pin-options');
  var checks = {};
  Object.keys(TOOLS).forEach(function (id) {
    var l = el('label'),
      c = el('input');
    c.type = 'checkbox';
    c.onchange = function () {
      prefs.pins = c.checked ? prefs.pins.concat(id).slice(0, MAX_PINS) : prefs.pins.filter(function (x) { return x !== id; });
      apply(true);
    };
    l.append(c, document.createTextNode(' ' + TOOLS[id]));
    pinBox.append(l);
    checks[id] = c;
  });
  section.append(pinBox);
  var pinOrder = el('div', 'workspace-pin-order');
  section.append(pinOrder);
  function renderOrder() {
    pinOrder.replaceChildren();
    prefs.pins.forEach(function (id, i) {
      var r = el('div', 'ws-row');
      r.append(el('span', null, TOOLS[id]));
      var box = el('div', 'ws-toolbar');
      var key = el('input', 'ws-field ws-key');
      key.type = 'text';
      key.maxLength = 1;
      key.value = prefs.shortcuts[id] || '';
      key.setAttribute('aria-label', 'Shortcut key for ' + TOOLS[id] + ', used with Alt');
      key.placeholder = 'key';
      key.onchange = function () {
        var k = key.value.toLowerCase();
        if (!k) {
          delete prefs.shortcuts[id];
        } else if (!/^[a-z0-9]$/.test(k)) {
          status.textContent = 'A shortcut is one letter or digit, used with Alt.';
          key.value = prefs.shortcuts[id] || '';
          return;
        } else if (Object.keys(prefs.shortcuts).some(function (o) { return o !== id && prefs.shortcuts[o] === k; })) {
          status.textContent = 'Alt+' + k.toUpperCase() + ' is already used by another tool.';
          key.value = prefs.shortcuts[id] || '';
          return;
        } else prefs.shortcuts[id] = k;
        apply(true);
      };
      [['↑', -1, 'earlier'], ['↓', 1, 'later']].forEach(function (m) {
        var b = el('button', 'nav-btn', m[0]);
        b.type = 'button';
        b.setAttribute('aria-label', 'Move ' + TOOLS[id] + ' ' + m[2]);
        b.disabled = i + m[1] < 0 || i + m[1] >= prefs.pins.length;
        b.onclick = function () {
          var j = i + m[1],
            t = prefs.pins[i];
          prefs.pins[i] = prefs.pins[j];
          prefs.pins[j] = t;
          apply(true);
        };
        box.append(b);
      });
      box.prepend(key);
      r.append(box);
      pinOrder.append(r);
    });
  }

  heading('Saved workspaces');
  var list = el('select');
  list.setAttribute('aria-label', 'Saved workspace');
  section.append(list);
  var nameBox = el('input');
  nameBox.type = 'text';
  nameBox.maxLength = 40;
  nameBox.placeholder = 'Layout name';
  nameBox.setAttribute('aria-label', 'Layout name');
  section.append(nameBox);
  function showLayouts() {
    var current = list.value;
    list.replaceChildren();
    var blank = el('option', null, 'Choose a layout');
    blank.value = '';
    list.append(blank);
    layouts.forEach(function (x) {
      var o = el('option', null, x.name);
      o.value = x.name;
      list.append(o);
    });
    list.value = layouts.some(function (x) { return x.name === current; }) ? current : '';
  }
  function button(text, fn) {
    var b = el('button', 'nav-btn', text);
    b.type = 'button';
    b.onclick = fn;
    actions.append(b);
    return b;
  }
  var actions = el('div', 'ws-actions');
  section.append(actions);
  button('Save layout', function () {
    var n = nameBox.value.trim();
    if (!n) {
      status.textContent = 'Give the layout a name first.';
      return;
    }
    layouts = layouts.filter(function (x) { return x.name !== n; });
    if (layouts.length >= MAX_LAYOUTS) {
      status.textContent = 'Remove a layout first (up to ' + MAX_LAYOUTS + ').';
      return;
    }
    layouts.push({ name: n, settings: clean(prefs) });
    showLayouts();
    list.value = n;
    apply(true);
    status.textContent = 'Layout saved.';
  });
  button('Load layout', function () {
    var x = layouts.filter(function (l) { return l.name === list.value; })[0];
    if (!x) return;
    prefs = clean(x.settings);
    apply(true);
    status.textContent = 'Layout loaded.';
  });
  button('Delete layout', function () {
    var n = list.value;
    if (!n) {
      status.textContent = 'Choose a layout to delete first.';
      return;
    }
    if (!window.confirm('Delete the layout “' + n + '”? This cannot be undone.')) return;
    layouts = layouts.filter(function (x) { return x.name !== n; });
    showLayouts();
    nameBox.value = '';
    status.textContent = 'Layout deleted.';
    apply(true); // last, so a browser that would not save says so
  });
  button('Export layout', function () {
    var url = URL.createObjectURL(new Blob([JSON.stringify({ app: 'iyun-workspace', version: 1, settings: clean(prefs) }, null, 2)], { type: 'application/json' }));
    var a = el('a');
    a.href = url;
    a.download = 'iyun-layout.json';
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  });
  // the file box keeps its place in the tab order, only its look is replaced by the button around it
  var importer = el('input', 'visually-hidden');
  importer.type = 'file';
  importer.accept = '.json,application/json';
  importer.setAttribute('aria-label', 'Import workspace layout');
  importer.onchange = async function () {
    try {
      var file = importer.files[0];
      if (!file || file.size > 20000) throw new Error('Choose a layout file under 20 KB.');
      var data = JSON.parse(await file.text());
      if (!data || data.app !== 'iyun-workspace' || data.version !== 1 || !data.settings || typeof data.settings !== 'object') throw new Error('That is not an Iyun layout file.');
      prefs = clean(data.settings);
      apply(true);
      status.textContent = 'Layout imported.';
    } catch (e) {
      status.textContent = e.message || 'That file could not be read.';
    }
    importer.value = '';
  };
  var il = el('label', 'nav-btn ws-import', 'Import layout');
  il.append(importer);
  actions.append(il);
  button('Reset workspace', function () {
    prefs = clean(DEFAULTS);
    apply(true);
    status.textContent = 'Workspace reset.';
  });
  section.append(status);
  // the daf reader's settings card does not carry these, the book reader's panel does
  var onDaf = !!document.getElementById('dafGrid');
  if (!onDaf) panel.append(section);

  // pinned tool bar above the tool list
  var pinned = el('nav', 'workspace-pinned');
  pinned.setAttribute('aria-label', 'Pinned study tools');
  // the daf reader has no pinned tools row, every tool is in the apps grid
  if (!onDaf) apps.before(pinned);
  function launch(id) {
    var b = apps.querySelector('[data-workspace-tool="' + id + '"]');
    if (b) b.click();
  }
  function renderPins() {
    pinned.replaceChildren();
    pinned.hidden = onDaf || !prefs.pins.length;
    if (onDaf) return; // the saved pins stay for the book reader
    prefs.pins.forEach(function (id) {
      var b = el('button', null, TOOLS[id] + (prefs.shortcuts[id] ? ' (Alt+' + prefs.shortcuts[id].toUpperCase() + ')' : ''));
      b.type = 'button';
      b.onclick = function () {
        launch(id);
      };
      pinned.append(b);
    });
  }
  // alt+<key> opens the tool, ignored while typing in a field, and never steals the browser's own alt+ combos with ctrl/meta
  document.addEventListener('keydown', function (e) {
    if (onDaf || !e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.repeat) return;
    var t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    var k = String(e.key || '').toLowerCase();
    var id = Object.keys(prefs.shortcuts).filter(function (x) { return prefs.shortcuts[x] === k && prefs.pins.indexOf(x) >= 0; })[0];
    if (!id) return;
    e.preventDefault();
    launch(id);
  });

  function apply(save) {
    root.style.setProperty('--workspace-tool-width', prefs.width + 'px');
    root.dataset.workspaceSide = prefs.side;
    root.dataset.workspaceReading = prefs.reading;
    root.dataset.workspaceLeading = prefs.leading;
    root.dataset.workspaceTranslation = prefs.translation;
    Object.keys(fields).forEach(function (k) {
      fields[k].value = prefs[k];
    });
    Object.keys(checks).forEach(function (id) {
      var on = prefs.pins.indexOf(id) >= 0;
      checks[id].checked = on;
      checks[id].disabled = prefs.pins.length >= MAX_PINS && !on;
    });
    renderPins();
    renderOrder();
    if (save) {
      try {
        localStorage.setItem(KEY, JSON.stringify(Object.assign({}, prefs, { layouts: layouts })));
      } catch (e) {
        status.textContent = 'This browser would not save the layout; it stays for this visit.';
      }
    }
  }

  // drag or key the divider to resize the tool panel
  var toolPanel = document.getElementById('toolPanel');
  if (toolPanel) {
    var grip = el('button', 'workspace-resize');
    grip.type = 'button';
    grip.setAttribute('aria-label', 'Resize the tool panel: drag, or use the left and right arrow keys');
    toolPanel.append(grip);
    var start = null;
    var clamp = function (w) {
      return Math.max(MIN_W, Math.min(MAX_W, w));
    };
    grip.onpointerdown = function (e) {
      if (e.button !== 0) return;
      start = { x: e.clientX, width: prefs.width };
      grip.setPointerCapture(e.pointerId);
    };
    grip.onpointermove = function (e) {
      if (!start) return;
      prefs.width = clamp(start.width + (e.clientX - start.x) * (prefs.side === 'left' ? 1 : -1));
      root.style.setProperty('--workspace-tool-width', prefs.width + 'px');
      fields.width.value = prefs.width;
    };
    grip.onpointerup = grip.onpointercancel = function () {
      if (start) {
        start = null;
        apply(true);
      }
    };
    grip.onkeydown = function (e) {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      prefs.width = clamp(prefs.width + (e.key === 'ArrowRight' ? 10 : -10) * (prefs.side === 'left' ? 1 : -1));
      apply(true);
    };
  }

  showLayouts();
  apply(false);
  // another tab or a synced device changed the saved layout
  window.addEventListener('storage', function (e) {
    if (e.key !== KEY) return;
    try {
      var r = JSON.parse(e.newValue || '{}') || {};
      prefs = clean(r);
      layouts = (Array.isArray(r.layouts) ? r.layouts : []).filter(function (x) { return x && typeof x.name === 'string'; }).slice(0, MAX_LAYOUTS).map(function (x) { return { name: x.name, settings: clean(x.settings) }; });
      showLayouts();
      apply(false);
    } catch (err) {
      /* keep what is on screen */
    }
  });
})();
