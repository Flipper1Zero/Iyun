
(function () {
  'use strict';
  // scrolling jumps instead of gliding when the reader asked for less motion
  function smoothScroll() {
    return window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches
      ? 'auto'
      : 'smooth';
  }
  var DAFS = window.IYUN_DAFS, dafStore = window.IYUN_DAF_STORE, navigationGeneration = 0;
  var PAL = window.IYUN_PALETTE;
  var DEFMARKS = window.IYUN_DEFAULT_MARKS || {};
  var NIKUD_RE = /[֑-ׇ]/g;
  var LS_PREF = 'iyun.daf.prefs.v4';
  var LS_MARK = 'iyun.daf.marks.v4';

  // reader preferences, merged over whatever was saved last time
  var prefs = Object.assign(
    {
      curDaf: '2a',
      showRashi: true,
      showTosafot: true,
      showMargins: false,
      nikud: false,
      punct: true,
      suggested: false,
      mainSize: 23,
      commSize: 20,
      theme: 'light',
      translationSize: 16,
      translationLang: 'en',
      navMode: 'phrases',
      rashiFont: true,
      dafView: 'daf',
      readingMode: null, // 'on', 'off', or null to pick by screen width
      readingOffNarrow: false, // 'off' was chosen on a narrow screen, so it holds there too
      controlHidden: true,
      mode: 'single',
      activeCat: null,
      barOpen: true, // the phrase translation strip
      markbarOpen: false, // the markup toolbar: it starts folded away, the round A button opens it
      xi: 0,
      searchScope: 'here', // 'here' = open tractate, 'all' = every tractate
    },
    readStored(LS_PREF)
  );  // day, sepia or night picked on any page of the site is what the daf opens in
  prefs.theme = window.IYUN_SHELL?.readerTheme() || prefs.theme;

  prefs.activeCat = null; // a saved marking color shouldn't be active on reload
  // cx-04: the map button now turns the argument colours off as well as the toolbar, so someone who already made their own marks keeps seeing them the first time
  if (prefs.svtToggle !== 1) {
    var ownMarks = readStored(LS_MARK) || {};
    if (Object.keys(ownMarks).some(function (k) {
      var e = ownMarks[k];
      return e && !e.__seeded && Object.keys(e).length;
    }))
      prefs.markbarOpen = true;
    prefs.svtToggle = 1;
  }
  // on a phone the panel covers the whole page, so never bring it back open on load
  if (window.innerWidth <= 900) prefs.controlHidden = true;
  var LS_HL = 'iyun.daf.highlights.v1';
  var allHl = readStored(LS_HL) || {}; // { dafId: { wordKey: colorIdx } }, own layer so it never mixes w/ the shakla marks
  var HL_COLORS = ['yellow', 'green', 'blue', 'pink'];
  var activeHl = null; // like activeCat, not saved across reloads
  var allMarks = readStored(LS_MARK) || {}; // { dafId: { wordKey: catId } }
  var requestedDaf = new URLSearchParams(window.location.search).get('daf');
  if (requestedDaf && window.IYUN_DAF_PREFIX) requestedDaf = window.IYUN_DAF_PREFIX + requestedDaf;
  // without a daf in the link, open this tractate where it was left (reader-keep-place.js keeps it per tractate)
  var placeId = 'daf:' + (window.IYUN_TRACTATE || 'Berakhot');
  var savedPlace = !requestedDaf && window.IYUN_PLACE ? window.IYUN_PLACE.get(placeId) : null;
  var wantDaf = requestedDaf || (savedPlace ? (window.IYUN_DAF_PREFIX || '') + savedPlace.ref : prefs.curDaf);
  var curIdx = 0;
  for (var _i = 0; _i < DAFS.length; _i++) {
    if (DAFS[_i].id === wantDaf) {
      curIdx = _i;
      break;
    }
  }
  var D = DAFS[curIdx]; // the daf on screen
  // a link to a daf this edition doesn't have used to open another daf w/o saying so
  if (requestedDaf && D.id !== requestedDaf) {
    var missingDaf = requestedDaf.replace(/^.*:/, '');
    setTimeout(function () {
      showToast('Daf ' + missingDaf + ' is not in this edition. Showing ' + D.id.replace(/^.*:/, '') + ' instead.');
    }, 400);
    // a toast was gone in 2.6s so a reader could miss that the page was a different one, this stays until dismissed
    var dafEl = document.getElementById('daf');
    if (dafEl && dafEl.parentNode) {
      var note = document.createElement('div');
      note.className = 'daf-missing-note';
      note.id = 'dafMissingNote';
      note.setAttribute('role', 'status');
      note.lang = 'en';
      note.dir = 'ltr';
      var msg = document.createElement('span');
      msg.textContent =
        'Daf ' +
        missingDaf +
        ' is not in this edition. You are reading ' +
        D.id.replace(/^.*:/, '') +
        ' instead.';
      var x = document.createElement('button');
      x.type = 'button';
      x.textContent = 'Dismiss';
      x.addEventListener('click', function () {
        note.remove();
      });
      note.appendChild(msg);
      note.appendChild(x);
      dafEl.parentNode.insertBefore(note, dafEl);
    }
  }
  // other tractates use ids like "shabbat-59b49f:2a", berakhot just uses "2a"
  function dafLabel(id) {
    var i = id.indexOf(':');
    if (i < 0) return 'Berakhot ' + id;
    var name = id
      .slice(0, i)
      .replace(/-[0-9a-f]{6}$/, '')
      .replace(/-/g, ' ')
      .replace(/\b[a-z]/g, function (c) {
        return c.toUpperCase();
      });
    return name + ' ' + id.slice(i + 1);
  }
  // the same with the tractate named as on the rest of the page (Shabbos, Berachos); the plain label stays the one that is saved
  function shownLabel(id) {
    var m = /^(.*) (\S+)$/.exec(dafLabel(id));
    return m && window.IYUN_DISPLAY ? window.IYUN_DISPLAY.title(m[1]) + ' ' + m[2] : dafLabel(id);
  }
  window.IYUN_DAF_LABEL = dafLabel;
  window.IYUN_DAF_NOW = function () {
    return { name: D.masechetEn === 'Berachot' ? 'Berakhot' : D.masechetEn, daf: D.dafEn };
  };
  function currentMarks() {
    if (!allMarks[D.id]) allMarks[D.id] = {};
    return allMarks[D.id];
  }

  function readStored(k) {
    if (new URLSearchParams(location.search).get('tour') === '1') return null;
    try {
      return JSON.parse(localStorage.getItem(k)) || null;
    } catch (e) {
      return null;
    }
  }
  // storage can throw (private mode, quota), and the reader works fine without it
  var unstored = {}; // keys whose last write failed, what is in memory is then the newest copy
  function writeStored(k, v) {
    if (new URLSearchParams(location.search).get('tour') === '1') return;
    try {
      // save also covers another tab saving in the same instant (item-merge.js)
      if (window.IYUN_ITEMS) window.IYUN_ITEMS.save(k, JSON.stringify(v));
      else localStorage.setItem(k, JSON.stringify(v));
      delete unstored[k];
    } catch (e) {
      unstored[k] = true;
    }
  }
  // what is stored right now, so a change here is added to what another tab saved instead of replacing it with this tab's older copy
  function freshStored(k, mem) {
    return (!unstored[k] && readStored(k)) || mem;
  }
  function savePrefs() {
    writeStored(LS_PREF, prefs);
  }
  // reading mode = gemara at a readable size w/ rashi + tosafot under it, instead of shrinking the whole folio to fit on by default on narrow screens
  function isReadingMode() {
    if (prefs.readingMode === 'on') return true;
    // the page view chosen on a wide screen does not follow the reader to a phone, where its type is about 7px high
    if (prefs.readingMode === 'off' && (window.innerWidth > 900 || prefs.readingOffNarrow)) return false;
    if (twTablet()) return false;
    return window.innerWidth <= 900; // phones + tablets
  }
  // the opt-in traditional layout shows a tablet the whole page (on a narrower sheet, so the type stays readable), a phone keeps the one-column reading layout
  function twTablet() {
    return window.innerWidth <= 900 && window.innerWidth >= 700 && Math.min(screen.width, screen.height) >= 600 && traditionalOn();
  }
  function saveMarks() {
    writeStored(LS_MARK, allMarks);
    offerExport();
  }
  // the draft download is for a reader who has marked this daf; for anyone else it only led to a message about unmarked words
  function offerExport() {
    var b = $('exportMarkup'),
      mk = currentMarks(),
      seeded = mk.__seeded || {};
    if (b)
      b.hidden = !Object.keys(mk).some(function (k) {
        return k.slice(0, 2) !== '__' && mk[k] !== seeded[k];
      });
  }
  function $(id) {
    return document.getElementById(id);
  }
  function el(t, c, txt) {
    var e = document.createElement(t);
    if (c) e.className = c;
    if (txt != null) e.textContent = txt;
    return e;
  }
  function strip(s) {
    return s.replace(NIKUD_RE, '');
  }
  function catById(id) {
    return PAL.categories.filter(function (c) {
      return c.id === id;
    })[0];
  }

  var R = {
    grid: $('dafGrid'),
    headDaf: $('headDaf'),
    headRunning: $('headRunning'),
    headAmud: $('headAmud'),
    colMasoret: $('colMasoret'),
    colRashi: $('colRashi'),
    colMain: $('colMain'),
    colTosafot: $('colTosafot'),
    colEin: $('colEin'),
    dafBottom: $('dafBottom'),
    dafTop: $('dafTop'),
    topRashi: $('topRashi'),
    topTosafot: $('topTosafot'),
    railPrev: $('railPrev'),
    railNext: $('railNext'),
    railDaf: $('railDaf'),
    mobilePrev: $('mobilePrev'),
    mobileNext: $('mobileNext'),
    mobileAmudLabel: $('mobileAmudLabel'),
    dafJump: $('dafJump'),
    dafJumpGo: $('dafJumpGo'),
    dafPicker: $('dafPicker'),
    navPrev: $('navPrev'),
    navNext: $('navNext'),
    showRashi: $('showRashi'),
    showTosafot: $('showTosafot'),
    showMarkbar: $('showMarkbar'),
    showMargins: $('showMargins'),
    nikud: $('nikud'),
    punct: $('punct'),
    suggest: $('suggest'),
    suggestRow: $('suggestRow'),
    punctPartsRow: $('punctPartsRow'),
    partCommas: $('partCommas'),
    partEnds: $('partEnds'),
    partQuotes: $('partQuotes'),
    nikudLayerRow: $('nikudLayerRow'),
    nikudLayer: $('nikudLayer'),
    nikudLayerName: $('nikudLayerName'),
    abbrevHelp: $('abbrevHelp'),
    mainSize: $('mainSize'),
    commSize: $('commSize'),
    theme: $('theme'),
    controlToggle: $('controlToggle'),
    mbModes: $('mbModes'),
    mbCats: $('mbCats'),
    mbName: $('mbName'),
    mbClose: $('mbClose'),
    markbar: $('markbar'),
    xlation: $('xlation'),
    xlText: $('xlText'),
    xlExpand: $('xlExpand'),
    xlPrev: $('xlPrev'),
    xlNext: $('xlNext'),
    fabAnnotate: $('fabAnnotate'),
  };

  var tokens = []; // all words in reading order, each {key, h, seg}
  var hebrewCueByKey = {};
  var rangeByKey = {}; // word key -> index of the preset range it belongs to
  var excludedKeys = {}; // words a preset range leaves out of the displayed text
  var activeRangeId = null;
  var selectedRangeIds = [];
  function tokensOf(d) {
    var list = [];
    var m = (d.mishnah || '').trim() ? d.mishnah.trim().split(/\s+/) : [];
    var fw = d.perekFirstWord ? strip(d.perekFirstWord) : null;
    if (fw && m.length && strip(m[0]).replace(/[.?,:]/g, '') === fw) m = m.slice(1); // the ornament already shows this word
    m.forEach(function (w, i) {
      list.push({ key: 'm' + i, h: w, seg: 'm' });
    });
    d.gemara
      .trim()
      .split(/\s+/)
      .forEach(function (w, i) {
        list.push({ key: 'g' + i, h: w, seg: 'g' });
      });
    return list;
  }
  function tokenize() {
    tokens = tokensOf(D);
  }

  function buildRangeLookup() {
    rangeByKey = {};
    excludedKeys = {};
    var defaults = DEFMARKS[D.id];
    if (!defaults || !defaults.ranges) return;
    var keys = tokens.map(function (tk) {
      return tk.key;
    });
    defaults.ranges.forEach(function (range, ri) {
      (range.exclude || []).forEach(function (key) {
        excludedKeys[key] = true;
      });
      var start = keys.indexOf(range.start);
      var end = keys.indexOf(range.end);
      if (start < 0 || end < start) return;
      for (var k = start; k <= end; k++) {
        if (!range.exclude || range.exclude.indexOf(keys[k]) < 0) rangeByKey[keys[k]] = ri;
      }
    });
  }

  function seedDefaultMarks() {
    var defaults = DEFMARKS[D.id];
    allMarks = freshStored(LS_MARK, allMarks);
    var mk = currentMarks();
    if (!defaults) {
      if (!mk.__seeded && !Object.prototype.hasOwnProperty.call(mk, '__seedVersion')) return;
      Object.keys(mk.__seeded || {}).forEach(function (key) {
        if (mk[key] === mk.__seeded[key]) delete mk[key];
      });
      delete mk.__seeded;
      delete mk.__seedVersion;
      saveMarks();
      return;
    }
    if (mk.__seedVersion === defaults.version) return;
    var suggested = {};
    tokens.forEach(function (tk) {
      var ri = rangeByKey[tk.key];
      if (ri !== undefined) suggested[tk.key] = defaults.ranges[ri].cat;
    });
    Object.keys(mk.__seeded || {}).forEach(function (key) {
      if (mk[key] === mk.__seeded[key]) delete mk[key];
    });
    Object.keys(suggested).forEach(function (key) {
      if (!Object.prototype.hasOwnProperty.call(mk, key)) mk[key] = suggested[key];
    });
    mk.__seeded = suggested;
    mk.__seedVersion = defaults.version;
    saveMarks();
  }

  function renderHead() {
    R.headDaf.textContent = D.daf + (/a$/.test(D.dafEn || '') ? '.' : /b$/.test(D.dafEn || '') ? ':' : '');
    R.headRunning.textContent = prefs.nikud ? D.runningHead : strip(D.runningHead);
    R.headAmud.textContent = D.dafEn.toUpperCase();
  }

  function ornament() {
    var wrap = el('div', 'perek');
    var frame = el('div', 'pk-frame');
    frame.innerHTML =
      '<svg viewBox="0 0 440 156" aria-hidden="true">' +
      '<g fill="none" stroke="currentColor" stroke-width="1.15">' +
      '<path d="M8 8 H66 L38 36 L38 120 L66 148 H8 V8 Z M432 8 H374 L402 36 L402 120 L374 148 H432 V8 Z"/>' +
      '<path d="M14 14 H55 L31 38 V118 L55 142 H14 V14 Z M426 14 H385 L409 38 V118 L385 142 H426 V14 Z"/>' +
      '<path d="M70 8 H370 L430 78 L370 148 H70 L10 78 Z"/>' +
      '<path d="M77 15 H363 L420 78 L363 141 H77 L20 78 Z"/>' +
      '<path d="M84 22 H356 L411 78 L356 134 H84 L29 78 Z"/>' +
      '<path d="M93 28 H347 L401 78 L347 128 H93 L39 78 Z"/>' +
      '</g>' +
      '<g fill="none" stroke="currentColor" stroke-width=".75" stroke-dasharray="1 4" opacity=".8">' +
      '<path d="M81 18 H359 L416 78 L359 138 H81 L24 78 Z"/>' +
      '<path d="M18 18 H47 L25 40 V116 L47 138 H18 Z M422 18 H393 L415 40 V116 L393 138 H422 Z"/>' +
      '</g>' +
      '</svg>';
    var word = el('span', 'pk-word');
    var opener = el('span', 'pk-opener', prefs.nikud ? D.perekFirstWord : strip(D.perekFirstWord));
    // the opener belongs to the first reviewed range when there is one, its role comes from that range and is never assumed
    var defaults = DEFMARKS[D.id];
    if (defaults && defaults.ranges && defaults.ranges.length) {
      opener.dataset.range = '0';
      var openerCat = catById(defaults.ranges[0].cat);
      if (openerCat) opener.title = openerCat.label;
    }
    var pkHl = allHl[D.id] && allHl[D.id].pk;
    if (pkHl) opener.dataset.hl = pkHl;
    word.appendChild(opener);
    frame.appendChild(word);
    wrap.appendChild(frame);
    return wrap;
  }

  // machine-suggested punctuation, one file per tractate in punctuation/, a file only reaches the site once a person has reviewed it, so the switch stays hidden when the index lists none
  var suggestIndex = null;
  var suggestData = {};
  function suggestSlug(d) {
    return String(d.masechetEn || '').toLowerCase().replace(/\s+/g, '-');
  }
  function suggestedFor(d) {
    var f = suggestData[suggestSlug(d)];
    return prefs.suggested && f && typeof f === 'object' && f.dafim && f.dafim[d.dafEn] ? f.dafim[d.dafEn] : null;
  }
  // display layers (text-layers.js): device-only preferences, an alternate vocalized edition that only shows once a reviewer-signed, license-cleared layer shipped, and independent punctuation parts, b/c none of it may touch the canonical words, notes, dictionary choices or markup, which are all keyed by the word key
  var LAYERS = window.IYUN_LAYERS || null;
  var layerPrefs = LAYERS ? LAYERS.loadPrefs() : { nikud: false, commas: true, ends: true, quotes: true, abbreviations: false };
  var nikudIndex = null;
  var nikudData = {};
  function nikudFor(d) {
    var f = nikudData[suggestSlug(d)];
    return layerPrefs.nikud && f && typeof f === 'object' && f.dafim && f.dafim[d.dafEn] ? f : null;
  }
  function loadNikudLayer() {
    if (!LAYERS) return;
    var slug = suggestSlug(D);
    if (!nikudIndex)
      nikudIndex = getJson('nikud/index.json').catch(function () {
        return { tractates: [] };
      });
    nikudIndex.then(function (ix) {
      var has = ix.tractates.indexOf(slug) >= 0;
      if (R.nikudLayerRow) R.nikudLayerRow.hidden = !has;
      if (!has || !layerPrefs.nikud || nikudData[slug]) return;
      nikudData[slug] = 'loading';
      getJson('nikud/' + slug + '.json')
        .then(function (f) {
          nikudData[slug] = f;
          if (R.nikudLayerName && f.edition) R.nikudLayerName.textContent = f.edition.name;
          if (suggestSlug(D) === slug) redrawMain();
        })
        .catch(function () {
          delete nikudData[slug];
        });
    });
  }
  function getJson(url) {
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error(url);
      return r.json();
    });
  }
  function loadSuggested() {
    var slug = suggestSlug(D);
    if (!suggestIndex)
      suggestIndex = getJson('punctuation/index.json').catch(function () {
        return { tractates: [] };
      });
    suggestIndex.then(function (ix) {
      var has = ix.tractates.indexOf(slug) >= 0;
      if (R.suggestRow) R.suggestRow.hidden = !has;
      if (!has || !prefs.suggested || suggestData[slug]) return;
      suggestData[slug] = 'loading';
      getJson('punctuation/' + slug + '.json')
        .then(function (f) {
          suggestData[slug] = f;
          if (R.suggestRow) R.suggestRow.title = f.source || '';
          if (suggestSlug(D) === slug) redrawMain();
        })
        .catch(function () {
          delete suggestData[slug];
        });
    });
  }

  // the nikud switch works only on a text that has nikud, on any other it would turn on and change nothing
  function syncNikud() {
    var has = tokens.some(function (tk) {
      return /[\u05B0-\u05BC\u05C1\u05C2\u05C7]/.test(tk.h);
    });
    R.nikud.disabled = !has;
    R.nikud.checked = has && prefs.nikud;
    $('nikudNone').hidden = has;
    $('qsVowels').hidden = !has;
  }
  function describeLayers(abbreviations, skipped) {
    var notice = $('nikudSkipped'), panel = $('abbrevPanel'), list = $('abbrevList');
    if (notice) {
      notice.hidden = !skipped;
      notice.textContent = skipped ? 'Vocalization skipped at ' + skipped +
        (skipped === 1 ? ' word' : ' words') + ' where the layer did not match. The original text is shown there.' : '';
    }
    if (!panel || !list) return;
    panel.hidden = !layerPrefs.abbreviations;
    list.replaceChildren();
    if (panel.hidden) {
      panel.open = false;
      return;
    }
    $('abbrevCount').textContent = 'Abbreviations on this page (' + abbreviations.size + ')';
    abbreviations.forEach(function (entry, word) {
      var row = el('li'), form = el('bdi', null, word), expansion = el('bdi', null, entry.expansion);
      form.dir = expansion.dir = 'rtl';
      row.append(form, ' — ', expansion, ' · ' + entry.count);
      list.append(row);
    });
  }
  function renderMain() {
    var c = R.colMain;
    c.innerHTML = '';
    syncNikud();
    if (D.perekFirstWord) c.appendChild(ornament());
    var mk = currentMarks();
    var suggested = suggestedFor(D);
    var layer = nikudFor(D);
    var layerApplied = 0, skipped = 0, abbreviations = new Map();
    var hasMishnah = tokens.length && tokens[0].seg === 'm';
    var seg = el('div', 'seg');
    tokens.forEach(function (tk) {
      if (excludedKeys[tk.key]) return; // inline verse references, not part of the text we show
      if (tk.key === 'g0' && hasMishnah) {
        seg.appendChild(el('span', 'lead', 'גְּמָ׳ '));
      }
      var w = el('span', 'w');
      w.dataset.key = tk.key;
      // a chapter the source does not mark (perekOpening) keeps its first word in the word keys, so it is styled as the opener instead of being taken out
      if (D.perekOpening && tk.key === (D.perekOpeningKey || 'm0')) w.classList.add('pk-kept');
      if (rangeByKey[tk.key] !== undefined) w.dataset.range = rangeByKey[tk.key];
      var displayHebrew = prefs.nikud ? tk.h : strip(tk.h);
      if (layer && layer.dafim[D.dafEn]) {
        // the alternate vocalized edition replaces the drawn text only where its word fits this exact canonical word, anything else is shown as it is
        var lw = LAYERS.nikudFor(layer.dafim[D.dafEn][tk.key], tk.h);
        if (lw) {
          displayHebrew = lw;
          layerApplied++;
        } else if (layer.dafim[D.dafEn][tk.key]) skipped++;
      }
      if (suggested)
        displayHebrew = (LAYERS ? LAYERS.filterMarks(suggested.p[tk.key], layerPrefs) : suggested.p[tk.key] || '') + displayHebrew + (LAYERS ? LAYERS.filterMarks(suggested.s[tk.key], layerPrefs) : suggested.s[tk.key] || '');
      w.textContent = displayHebrew;
      if (
        prefs.punct !== false &&
        window.IYUN_PUNCTUATION &&
        window.IYUN_PUNCTUATION[D.id] &&
        window.IYUN_PUNCTUATION[D.id][tk.key]
      ) {
        w.textContent += window.IYUN_PUNCTUATION[D.id][tk.key];
      }
      var cat = mk[tk.key];
      if (cat && catById(cat)) {
        w.dataset.cat = cat;
        w.style.setProperty('--c', catById(cat).color);
        w.style.setProperty('--fill', catById(cat).fill || catById(cat).color);
        w.title = catById(cat).label;
      } else if (hebrewCueByKey[tk.key]) {
        var cue = hebrewCueByKey[tk.key];
        w.dataset.cue = cue.role || 'source';
        w.title = 'Discourse cue: ' + cue.meaning + '. Only this formula is identified.';
      }
      var hl = allHl[D.id] && allHl[D.id][tk.key];
      if (hl) w.dataset.hl = hl;
      if (LAYERS && layerPrefs.abbreviations) {
        var ab = LAYERS.expandAbbreviation(tk.h);
        if (ab) {
          w.title = (w.title ? w.title + ' · ' : '') + 'Abbreviation: ' + ab;
          if (!abbreviations.has(tk.h)) abbreviations.set(tk.h, { expansion: ab, count: 0 });
          abbreviations.get(tk.h).count++;
        }
      }
      w.appendChild(document.createTextNode(' '));
      seg.appendChild(w);
    });
    c.appendChild(seg);
    describeLayers(abbreviations, skipped);
    if (layer && layerApplied && layer.edition) {
      var credit = el('div', 'layer-credit', LAYERS.attribution(layer.edition));
      credit.setAttribute('role', 'note');
      c.appendChild(credit);
    }
    markEdges();
    applyMode();
    if (window.IYUN_PN) window.IYUN_PN.decorate(D.id);
  }
  // the gemara column on its own, on a page already laid out: the frame of a mid-amud chapter and the room it has taken beside it go back where they were
  function redrawMain() {
    renderMain();
    if (D.perekFirstWord || twWanted()) placePerek();
    gemaraWide.forEach(drawWide);
  }
  // a marker band runs through the spaces inside one range and is rounded only where the range really starts and ends, a neighbour in the same range keeps its edge square, a different range or an unmarked word makes a rounded end so adjacent ranges stay apart
  function markEdges() {
    var ws = Array.prototype.slice.call(R.colMain.querySelectorAll('.w'));
    ws.forEach(function (w, i) {
      delete w.dataset.edge;
      if (!w.dataset.cat) return;
      var same = function (n) {
        return !!n && !!n.dataset.cat && n.dataset.range === w.dataset.range && n.dataset.cat === w.dataset.cat;
      };
      var before = same(ws[i - 1]),
        after = same(ws[i + 1]);
      w.dataset.edge = before && after ? 'mid' : before ? 'end' : after ? 'start' : 'both';
    });
  }

  // commentary is split into one span per word so it can wrap around the columns
  function buildWordNodes(items, src) {
    var nodes = [];
    items.forEach(function (it, ci) {
      function add(cls, w) {
        var s = el('span', cls, w + ' ');
        s.dataset.src = src;
        s.dataset.ci = ci;
        if (it.en) s.dataset.hasEn = '1';
        nodes.push(s);
      }
      it.dh.split(/\s+/).forEach(function (w) {
        if (w) add('cw dh', w);
      });
      (it.text || '')
        .trim()
        .split(/\s+/)
        .forEach(function (w) {
          if (w) add('cw', w);
        });
    });
    return nodes;
  }
  // height of the commentary band across the top: a few lines of the commentary size (the page wraps the commentary around the gemara, which starts below it)
  var TOP_LINES = 5;
  function topBandHeight() {
    var cs = window.getComputedStyle(R.colRashi),
      lh = parseFloat(cs.lineHeight);
    if (!lh || isNaN(lh)) lh = (parseFloat(cs.fontSize) || 20) * 1.35;
    return Math.round(lh * TOP_LINES) + 2;
  }
  // add nodes to a column until it reaches maxH and hand back whatever didn't fit
  function fillColumn(colEl, nodes, maxH) {
    var keep = colEl.querySelector('.tw-spacer'); // the wrapped layout keeps its spacer float at the start of the column
    colEl.innerHTML = '';
    if (keep) colEl.appendChild(keep);
    for (var i = 0; i < nodes.length; i++) colEl.appendChild(nodes[i]);
    if (!(maxH > 0) || colEl.offsetHeight <= maxH) return [];
    // the column only gets taller as words are added, so bisect on how many fit, measuring one word at a time forced a full layout per word (about 2 secs on a long daf)
    var shown = nodes.length;
    function show(count) {
      for (; shown > count; shown--) colEl.removeChild(nodes[shown - 1]);
      for (; shown < count; shown++) colEl.appendChild(nodes[shown]);
    }
    var fit = 0,
      over = nodes.length;
    while (over - fit > 1) {
      var mid = (fit + over) >> 1;
      show(mid);
      if (colEl.offsetHeight <= maxH) fit = mid;
      else over = mid;
    }
    show(fit);
    return nodes.slice(fit);
  }
  // opt-in labs switch for the traditional daf layout, it is off for everyone until it is asked for with ?traditional=1 (remembered on this device) and ?traditional=0 turns it off again, nothing in the settings panel shows it yet
  var LS_TRAD = 'iyun.labs.traditionalDaf';
  function traditionalOn() {
    try {
      var q = new URLSearchParams(location.search).get('traditional');
      if (q === '1') localStorage.setItem(LS_TRAD, '1');
      else if (q === '0') localStorage.removeItem(LS_TRAD);
      return localStorage.getItem(LS_TRAD) === '1';
    } catch (e) {
      return false;
    }
  }
  // like the printed vilna page, rashi and tosafot that run longer than the gemara continue in a full-width band at the bottom
  function renderBand(rOver, tOver) {
    if (!R.dafBottom) return;
    R.dafBottom.innerHTML = '';
    R.dafBottom.classList.remove('trad');
    var trad = traditionalOn(); // read first so ?traditional=1 or =0 is applied on every daf, not only the ones that need two columns
    if (!rOver.length && !tOver.length) {
      R.dafBottom.style.display = 'none';
      return;
    }
    R.dafBottom.style.display = '';
    if (rOver.length && tOver.length && trad) return renderBandTraditional(rOver, tOver);
    rOver.forEach(function (n) {
      R.dafBottom.appendChild(n);
    });
    if (rOver.length && tOver.length) R.dafBottom.appendChild(el('span', 'band-gap'));
    tOver.forEach(function (n) {
      R.dafBottom.appendChild(n);
    });
  }
  // the printed page keeps rashi and tosafot side by side under the gemara, each on its own side of the page, and only when the shorter one ends does the longer one run across the full width
  function renderBandTraditional(rOver, tOver) {
    var amudB = /b$/.test(D.dafEn || '');
    R.dafBottom.classList.add('trad');
    var cols = el('div', 'band-cols');
    var rCol = el('div', 'band-col'),
      tCol = el('div', 'band-col');
    // the band is right to left, so the first column sits on the right: rashi toward the binding (right on amud a, left on amud b)
    (amudB ? [tCol, rCol] : [rCol, tCol]).forEach(function (c) {
      cols.appendChild(c);
    });
    R.dafBottom.appendChild(cols);
    rOver.forEach(function (n) {
      rCol.appendChild(n);
    });
    tOver.forEach(function (n) {
      tCol.appendChild(n);
    });
    var shorter = Math.min(rCol.offsetHeight, tCol.offsetHeight);
    var longerIsR = rCol.offsetHeight > tCol.offsetHeight;
    var tail = fillColumn(longerIsR ? rCol : tCol, longerIsR ? rOver : tOver, shorter);
    if (tail.length) {
      var rest = el('div', 'band-tail');
      tail.forEach(function (n) {
        rest.appendChild(n);
      });
      R.dafBottom.appendChild(rest);
    }
  }
  // where a commentary ends before the gemara does, the gemara widens into its place, as the printer did: its text reaches over the empty column and an empty float keeps the lines beside the commentary as they were
  var gemaraWide = [];
  function drawWide(w) {
    var seg = R.colMain.querySelector('.seg'),
      margin = 'margin-' + w.side,
      height = w.height;
    seg.style[margin] = -w.by + 'px';
    R.colMain.classList.add('tw-wide');
    var frame = R.colMain.querySelector(':scope > .perek');
    if (frame && height < 12) frame.style[margin] = -w.by + 'px'; // nothing beside the frame either: it stands over the middle of the wider text
    height -= seg.offsetTop - (seg.offsetParent === R.colMain ? 0 : R.colMain.offsetTop); // the opening-word frame may stand above the text
    if (height <= 0) return;
    var f = el('span', 'tw-ext');
    f.setAttribute('aria-hidden', 'true');
    f.style.cssText = 'float:' + w.side + ';width:' + w.by + 'px;height:' + height + 'px';
    seg.insertBefore(f, seg.firstChild);
  }
  function widenGemara(side, by, height) {
    var w = { side: side, by: by, height: height };
    gemaraWide.push(w);
    drawWide(w);
  }
  function narrowGemara() {
    gemaraWide = [];
    R.colMain.querySelectorAll('.tw-ext').forEach(function (f) {
      f.remove();
    });
    R.colMain.querySelectorAll('.seg, :scope > .perek').forEach(function (e) {
      e.style.margin = '';
    });
    R.colMain.classList.remove('tw-wide');
  }
  // the usual page: the columns are filled beside the gemara, and each one that ends early gives its place to the gemara. the gemara gets shorter each time, so the other column is filled again to its new height. -> what is left for the band below
  function fillBeside(sides) {
    var line = parseFloat(window.getComputedStyle(R.colMain).lineHeight) || 28;
    var room = !document.body.classList.contains('show-margins') && !document.body.classList.contains('full-daf-view') && R.colMain.querySelector('.seg');
    var grid = window.getComputedStyle(R.grid),
      by = (parseFloat(grid.gridTemplateColumns) || 0) + (parseFloat(grid.columnGap) || 0);
    if (room) {
      // each column keeps its own place when a commentary is switched off
      R.colMain.style.gridArea = '1 / 2';
      sides.forEach(function (c) {
        c.col.style.gridArea = c.side === 'right' ? '1 / 1' : '1 / 3';
      });
    }
    for (;;) {
      var maxH = R.colMain.offsetHeight,
        early = null;
      sides.forEach(function (c) {
        c.over = fillColumn(c.col, c.nodes, maxH);
        c.end = c.col.offsetHeight;
        if (room && !c.wide && !c.over.length && maxH - c.end >= 2 * line && (!early || c.end < early.end)) early = c;
      });
      if (!early) return;
      early.wide = true;
      widenGemara(early.side, by, early.end ? early.end + 6 : 0);
    }
  }
  // an amud with no Rashi or no Tosafos says so where it would stand. the words are drawn by the style sheet from the label, so they are never part of the text that is searched, copied or printed
  function absentNote(key, words) {
    var n = el('div', 'comm-absent');
    n.setAttribute('role', 'note');
    n.dataset.i18nTitle = key;
    n.dataset.i18nOrigTitle = words;
    n.setAttribute('aria-label', window.IYUN_I18N && window.IYUN_I18N.lang() === 'he' ? window.IYUN_I18N.t(key, words) : words);
    return n;
  }
  // wrapped traditional layout (labs): the gemara sits in the middle with rashi and tosafot running beside it and then widening underneath it, like the printed vilna page, the words stay the live nodes (same keys, same handlers) so only where they sit changes
  // share of the page width the gemara takes: about a third, and more only on a page whose gemara would otherwise run on far below both commentaries
  var TW_SHARES = [0.345, 0.42, 0.5, 0.58];
  var TW_SHARES_ONE = [0.46, 0.56, 0.66]; // a page with only one commentary has two columns, not three
  var TW_SHARE_ALONE = 0.72; // no commentary at all (most of Tamid)
  var TW_SHEET = 1080;
  var TW_SHEET_TABLET = 860;
  var TW_GAP = 29;
  var TW_TOP_LINES = 4;
  var TW_MAIN_SCALE = 0.95; // the printed type is small against the page width and the gemara is about 1.5x the commentary, so the wrapped layout sets both a little under the chosen sizes, the commentary more
  var TW_COMM_SCALE = 0.78;
  var TW_MARGIN = 0.115; // the printed outer margin columns are about 11% of the page width
  var TW_MARGIN_SHORT = 0.09;
  var gilyon = { key: '', items: null };
  // the Gilyon HaShas notes for this amud, [] while they load (the layout is drawn again when they arrive) and when there are none
  function twMarginNotes() {
    var name = D.masechetEn === 'Berachot' ? 'Berakhot' : D.masechetEn;
    var key = name + ' ' + D.dafEn;
    if (gilyon.key === key) return window.ccOff && window.ccOff.gilyon ? [] : gilyon.items || [];
    gilyon.key = key;
    gilyon.items = null;
    if (window.IYUN_GILYON)
      window.IYUN_GILYON.load(name, D.dafEn).then(function (items) {
        if (gilyon.key !== key) return;
        gilyon.items = items;
        if (items.length && twWanted()) renderDaf();
      });
    return [];
  }
  window.ccRedraw = function () { renderDaf(); };
  window.ccDafList = function () { return DAFS.map(function (d) { return d.dafEn || d.id; }); };
  window.ccGoIdx = function (i) { loadDaf(i); };
  window.ccCurIdx = function () { return curIdx; };
  var rish = { key: '', items: [] };
  // Rabbeinu Chananel and Rav Nissim Gaon for this amud (the printed margin beside Ein Mishpat), [] while they load (the layout is drawn again when they arrive) and when there are none
  function twRishonim() {
    var name = D.masechetEn === 'Berachot' ? 'Berakhot' : D.masechetEn;
    var key = name + ' ' + D.dafEn;
    if (rish.key === key) return window.ccOff && window.ccOff.rish ? [] : rish.items;
    rish.key = key;
    rish.items = [];
    if (window.IYUN_GILYON && window.IYUN_GILYON.loadRishonim)
      window.IYUN_GILYON.loadRishonim(name, D.dafEn).then(function (items) {
        if (rish.key !== key || !items.length) return;
        rish.items = items;
        if (twWanted()) renderDaf();
      });
    return [];
  }
  var ein = { key: '', data: null };
  // the Ein Mishpat notes and their markers for this amud, null while they load (the layout is drawn again when they arrive) and when there are none
  function twEin() {
    var name = D.masechetEn === 'Berachot' ? 'Berakhot' : D.masechetEn;
    var key = name + ' ' + D.dafEn;
    if (ein.key === key) return window.ccOff && window.ccOff.ein ? null : ein.data;
    ein.key = key;
    ein.data = null;
    if (window.IYUN_EIN_MISHPAT)
      window.IYUN_EIN_MISHPAT.load(name, D.dafEn).then(function (data) {
        if (ein.key !== key || !data) return;
        ein.data = data;
        if (twWanted()) renderDaf();
      });
    return null;
  }
  // the small lettered marker goes just before its word as a sibling, so the word's own text and key stay exactly as they are
  function twMarkers(data) {
    var drawn = [];
    if (!data) return drawn;
    data.refs.forEach(function (r) {
      var w = R.colMain.querySelector('.w[data-key="' + r.k + '"]');
      if (!w || !data.notes[r.m]) return;
      var sup = el('sup', 'tw-ref', r.m);
      sup.dataset.ref = r.m;
      sup.tabIndex = 0;
      sup.setAttribute('role', 'button');
      sup.setAttribute('aria-label', 'Ein Mishpat Ner Mitzvah, note ' + r.m);
      w.parentNode.insertBefore(sup, w);
      drawn.push(r.m);
    });
    return drawn;
  }
  // hover, focus or a tap on a marker lights its note in the margin (and the other way round), the link between the word and the note
  function twLink(letter, on) {
    R.grid.querySelectorAll('[data-ref="' + letter + '"]').forEach(function (n) {
      n.classList.toggle('tw-hot', on);
    });
  }
  function twLinkHandlers() {
    if (R.grid.dataset.twLinks) return;
    R.grid.dataset.twLinks = '1';
    function target(e) {
      var t = e.target && e.target.closest ? e.target.closest('[data-ref]') : null;
      return t && R.grid.contains(t) ? t : null;
    }
    ['mouseover', 'focusin'].forEach(function (n) {
      R.grid.addEventListener(n, function (e) {
        var t = target(e);
        if (t) twLink(t.dataset.ref, true);
      });
    });
    ['mouseout', 'focusout'].forEach(function (n) {
      R.grid.addEventListener(n, function (e) {
        var t = target(e);
        if (t) twLink(t.dataset.ref, false);
      });
    });
    R.grid.addEventListener('click', function (e) {
      var t = target(e);
      if (!t) return;
      var note = R.grid.querySelector('.tw-margin-ein p[data-ref="' + t.dataset.ref + '"]');
      if (note && note.scrollIntoView) note.scrollIntoView({ block: 'nearest' });
      twLink(t.dataset.ref, true);
    });
    R.grid.addEventListener('keydown', function (e) {
      var t = target(e);
      if ((e.key === 'Enter' || e.key === ' ') && t && t.classList.contains('tw-ref')) {
        e.preventDefault();
        t.click();
      }
    });
  }
  // the printed page ends with the first word of the next amud under its last line, drawn here from the next amud's own text, display only: it is not a word of this daf, has no word key and the screen reader skips it
  function twCatchword() {
    var old = document.querySelector('.tw-catchword');
    if (old) old.remove();
    var idx = curIdx,
      me = D;
    var next = DAFS[idx + 1];
    if (!next || next.masechetEn !== D.masechetEn) return;
    function put() {
      if (D !== me || !R.grid.classList.contains('tw') || document.querySelector('.tw-catchword')) return;
      var text = (next.mishnah || '').trim() || (next.gemara || '').trim();
      var first = text.split(/\s+/)[0] || '';
      first = first.replace(/[.,:;?!]+$/, '');
      if (!first) return;
      var c = el('div', 'tw-catchword', first);
      c.setAttribute('aria-hidden', 'true');
      c.lang = 'he';
      c.dir = 'rtl';
      R.dafBottom.parentNode.insertBefore(c, R.dafBottom.nextSibling);
    }
    if (!dafStore || dafStore.isLoaded(idx + 1)) put();
    else dafStore.ensure(idx + 1).then(put, function () {});
  }
  function twReset() {
    var oldCatch = document.querySelector('.tw-catchword');
    if (oldCatch) oldCatch.remove();
    var oldFoot = document.querySelector('#daf > .tw-foot');
    if (oldFoot) oldFoot.remove();
    R.grid.classList.remove('tw');
    R.grid.style.paddingLeft = R.grid.style.paddingRight = '';
    R.grid.querySelectorAll('.tw-margin').forEach(function (m) {
      m.remove();
    });
    R.grid.style.minHeight = '';
    R.grid.style.gridTemplateColumns = '';
    narrowGemara();
    R.colMain.style.gridArea = '';
    [R.colRashi, R.colTosafot].forEach(function (c) {
      c.style.gridArea = '';
      c.classList.remove('tw-runs-on');
    });
    R.dafBottom.style.fontSize = '';
    var sheet = $('daf');
    sheet.classList.remove('tw-page', 'tw-b', 'tw-narrow');
    // only the position is cleared, the text size the reader chose stays
    ['width', 'left', 'top', 'insetInlineStart'].forEach(function (k) {
      R.colMain.style[k] = '';
    });
    applyTextSizes();
    [R.colRashi, R.colTosafot].forEach(function (c) {
      var sp = c.querySelector('.tw-spacer');
      if (sp) sp.remove();
    });
    R.dafBottom.classList.remove('tw-tail');
  }
  function twWanted() {
    if (!traditionalOn() || isReadingMode()) return false;
    return !document.body.classList.contains('show-margins') && !document.body.classList.contains('full-daf-view');
  }
  // a chapter that opens in the middle of the amud is announced there, as in print: the closing line of the chapter before stands on its own line and the opening word goes in the frame. the words are the live nodes, only moved into a wrapper, so their order, keys and handlers stay
  function placePerek() {
    var opener = D.perekFirstWord || D.perekOpening;
    if (!opener) return;
    var ws = Array.prototype.slice.call(R.colMain.querySelectorAll('.w'));
    function bare(t) {
      return strip(t)
        .replace(/[.?,:;'"׳״]/g, '')
        .trim();
    }
    var want = bare(opener).split(/\s+/);
    function opensAt(i) {
      return want.every(function (word, n) {
        return ws[i + n] && bare(ws[i + n].textContent) === word;
      });
    }
    var at = -1,
      close = -1;
    if (D.perekOpening) {
      at = ws.findIndex(function (w) {
        return w.dataset.key === (D.perekOpeningKey || 'm0');
      });
      want = want.slice(0, 1);
    }
    ws.forEach(function (w, i) {
      if (bare(w.textContent) === 'הדרן') close = i;
    });
    if (at < 0 && close >= 0)
      for (var i = close + 2; i < close + 14 && at < 0; i++) if (ws[i] && bare(ws[i].textContent) === 'מתני' && opensAt(i + 1)) at = i + 1;
    // the source gives some openings as two words, which the word keys keep in the text
    if (at < 0 && want.length > 1 && opensAt(0)) at = 0;
    if (at < 0) return; // the opening word is already in the frame at the top
    var top = R.colMain.querySelector('.perek');
    if (top) top.remove();
    var box = ornament(),
      first = ws[at];
    var word = box.querySelector('.pk-word'),
      hold = el('span', 'tw-opener');
    word.innerHTML = '';
    word.appendChild(hold);
    first.parentNode.insertBefore(box, first);
    if (close >= 0 && close < at) {
      var line = el('div', 'tw-hadran');
      box.parentNode.insertBefore(line, box);
      ws.slice(close, at).forEach(function (w) {
        if (bare(w.textContent) === 'מתני') w.classList.add('tw-matni');
        line.appendChild(w);
      });
    }
    ws.slice(at, at + want.length).forEach(function (w) {
      hold.appendChild(w);
    });
  }
  // paper does not scroll: what does not fit in the margin is marked here, and printed under the daf in small columns instead, where the printed page puts its long Rishonim too. on screen the margin is as before and the foot is not drawn
  function twFoot(margin) {
    if (margin.scrollHeight <= margin.clientHeight + 2) return;
    var limit = margin.getBoundingClientRect().bottom - 2;
    var foot = el('div', 'tw-foot');
    foot.lang = 'he';
    foot.dir = 'rtl';
    Array.prototype.slice.call(margin.children).forEach(function (n) {
      if (n.getBoundingClientRect().bottom <= limit) return;
      var text = n.textContent,
        cut = 0;
      if (n.tagName === 'P' && !n.dataset.ref && n.firstChild) {
        var range = document.createRange(),
          over = text.length;
        range.setStart(n.firstChild, 0);
        while (over - cut > 1) {
          var mid = (cut + over) >> 1;
          range.setEnd(n.firstChild, mid);
          if (range.getBoundingClientRect().bottom <= limit) cut = mid;
          else over = mid;
        }
        cut = text.lastIndexOf(' ', cut) + 1;
      }
      foot.appendChild(el(n.tagName, n.className, text.slice(cut)));
      if (!cut) return n.classList.add('tw-over');
      n.textContent = text.slice(0, cut);
      n.appendChild(el('span', 'tw-over', text.slice(cut)));
    });
    $('daf').appendChild(foot);
  }
  function renderWrapped(rNodes, tNodes) {
    R.colMain.style.fontSize = Math.round(prefs.mainSize * TW_MAIN_SCALE) + 'px';
    R.colRashi.style.fontSize = R.colTosafot.style.fontSize = Math.round(prefs.commSize * TW_COMM_SCALE) + 'px';
    var amudB = /b$/.test(D.dafEn || '');
    var notes = twMarginNotes();
    var einData = twEin();
    placePerek();
    // the printed Tosafos opens each comment with its first word set large
    var lastCi = null;
    tNodes.forEach(function (n) {
      if (n.dataset.ci !== lastCi && n.classList.contains('dh')) n.classList.add('dh1');
      lastCi = n.dataset.ci;
    });
    // a note whose marker could not be placed is not shown, it would point at nothing
    var einDrawn = twMarkers(einData);
    if (!einDrawn.length) einData = null;
    var rishItems = twRishonim();
    twLinkHandlers();
    var W0 = R.grid.clientWidth;
    var mW = Math.round(W0 * TW_MARGIN);
    // Gilyon HaShas sits on the outer edge, right on amud a and left on amud b, Ein Mishpat on the other edge, as on the printed page
    var mSide = amudB ? 'left' : 'right';
    var eW = einData || rishItems.length ? mW : 0;
    // a few short Gilyon notes take a narrower column when both margins are filled, the daf between them would be squeezed into a strip
    var gW = !notes.length ? 0 : eW && notes.join('').length <= 500 ? Math.round(W0 * TW_MARGIN_SHORT) : mW;
    var padL = mSide === 'left' ? gW : eW,
      padR = mSide === 'left' ? eW : gW;
    if (padL) R.grid.style.paddingLeft = padL + 'px';
    if (padR) R.grid.style.paddingRight = padR + 'px';
    var W = W0 - padL - padR;
    var lineOf = function (e) {
      var cs = window.getComputedStyle(e);
      return parseFloat(cs.lineHeight) || (parseFloat(cs.fontSize) || 20) * 1.35;
    };
    var sheet = $('daf');
    sheet.classList.add('tw-page');
    sheet.classList.toggle('tw-b', amudB);
    R.grid.classList.add('tw');
    var lh = lineOf(R.colRashi),
      gl = lineOf(R.colMain);
    // the gemara comes first in the source order (what a screen reader and the tab key follow), the grid puts the columns where the printed page has them: rashi toward the binding, right on amud a and left on amud b
    R.grid.insertBefore(R.colTosafot, R.grid.firstChild);
    R.grid.insertBefore(R.colRashi, R.colTosafot);
    R.grid.insertBefore(R.colMain, R.colRashi);
    R.colRashi.style.gridColumn = amudB ? '2' : '1';
    R.colTosafot.style.gridColumn = amudB ? '1' : '2';
    var sides = [
      { col: R.colRashi, nodes: prefs.showRashi ? rNodes : [], side: amudB ? 'left' : 'right' },
      { col: R.colTosafot, nodes: prefs.showTosafot ? tNodes : [], side: amudB ? 'right' : 'left' }
    ].filter(function (c) {
      c.col.innerHTML = '';
      if (!c.nodes.length) c.col.style.display = 'none';
      return c.nodes.length > 0;
    });
    var one = sides.length === 1;
    if (one) {
      R.grid.style.gridTemplateColumns = 'minmax(0, 1fr)';
      sides[0].col.style.gridColumn = '1';
    }
    sides.forEach(function (c) {
      var sp = (c.spacer = el('span', 'tw-spacer'));
      sp.setAttribute('aria-hidden', 'true');
      sp.style.cssText = 'float:' + (c.side === 'right' ? 'left' : 'right') + ';width:0;height:0';
      c.col.appendChild(sp);
      c.nodes.forEach(function (n) {
        c.col.appendChild(n);
      });
    });
    // where the text of a column really ends (its box also holds the spacer)
    function textEnd(c) {
      var n = c.nodes[c.nodes.length - 1];
      var y = n.offsetTop - (n.offsetParent === c.col ? 0 : c.col.offsetTop);
      return Math.ceil(y + (n.offsetHeight + lh) / 2);
    }
    // the lines across the top, fewer when one of the commentaries has only a line or two, so nothing is left open above the gemara
    var lines = TW_TOP_LINES;
    sides.forEach(function (c) {
      lines = Math.min(lines, Math.max(1, Math.round(textEnd(c) / lh)));
    });
    var top = sides.length ? Math.round(lh * lines) + 8 : 0;
    var gemBottom = 0;
    // set the page with the gemara at this share of the width. where a commentary ends before the gemara does, the gemara widens into its place, as the printer did. -> how far the gemara runs on below both of them
    function setPage(share) {
      var gemW = Math.round(W * share),
        free = one ? W - gemW : Math.round((W - gemW) / 2);
      narrowGemara();
      R.colMain.style.width = gemW + 'px';
      R.colMain.style.left = padL + (one ? (sides[0].side === 'right' ? 0 : W - gemW) : Math.round((W - gemW) / 2)) + 'px';
      R.colMain.style.top = top + 'px';
      gemBottom = top + R.colMain.offsetHeight;
      var spacerW = one ? gemW + TW_GAP : Math.round((gemW + TW_GAP) / 2);
      function space(c, h) {
        c.spacer.style.width = spacerW + 'px';
        c.spacer.style.height = h + 'px';
        c.spacer.style.shapeOutside = 'inset(' + Math.round(lh * (lines + 0.4)) + 'px 0 0 0)';
      }
      sides.forEach(function (c) {
        space(c, gemBottom + 6);
      });
      sides.forEach(function (c) {
        c.end = textEnd(c);
        c.short = false;
      });
      var run = 0;
      sides
        .slice()
        .sort(function (x, y) {
          return x.end - y.end;
        })
        .forEach(function (c) {
          if (gemBottom - c.end < gl) return;
          widenGemara(c.side, free, Math.max(0, c.end + 6 - top));
          c.short = true;
          gemBottom = top + R.colMain.offsetHeight;
          run = gemBottom - c.end;
        });
      sides.forEach(function (c) {
        space(c, c.short ? Math.min(c.end, gemBottom) : gemBottom + 6);
      });
      return sides.length &&
        sides.every(function (c) {
          return c.short;
        })
        ? run / gemBottom
        : 0;
    }
    if (!sides.length) setPage(TW_SHARE_ALONE);
    else
      (one ? TW_SHARES_ONE : TW_SHARES).some(function (share) {
        return setPage(share) <= 0.3;
      });
    R.grid.style.minHeight = gemBottom + 'px';
    // once the shorter commentary has ended the longer one runs on across the full width, as on the printed page
    if (sides.length === 2) {
      var ends = sides.map(textEnd);
      var longer = sides[ends[0] > ends[1] ? 0 : 1];
      var stop = Math.max(gemBottom + 6, Math.min(ends[0], ends[1]));
      if (Math.max(ends[0], ends[1]) - stop >= lh * 1.5) {
        var tail = fillColumn(longer.col, longer.nodes, stop + 1);
        if (tail.length) {
          longer.col.classList.add('tw-runs-on');
          R.dafBottom.classList.add('tw-tail');
          R.dafBottom.style.display = '';
          R.dafBottom.style.fontSize = longer.col.style.fontSize;
          tail.forEach(function (n) {
            R.dafBottom.appendChild(n);
          });
        }
      }
    }
    if (gW) {
      var m = el('aside', 'tw-margin');
      m.lang = 'he';
      m.dir = 'rtl';
      m.setAttribute('aria-label', 'Gilyon HaShas');
      m.style[mSide] = '0';
      m.style.width = gW - 12 + 'px';
      m.appendChild(el('div', 'tw-margin-h', 'גליון הש"ס'));
      notes.forEach(function (t) {
        m.appendChild(el('p', null, t));
      });
      R.grid.appendChild(m);
      if (m.offsetHeight > R.grid.offsetHeight) R.grid.style.minHeight = m.offsetHeight + 'px';
    }
    if (eW) {
      var em = el('aside', 'tw-margin tw-margin-ein');
      em.lang = 'he';
      em.dir = 'rtl';
      em.setAttribute(
        'aria-label',
        [einData ? 'Ein Mishpat Ner Mitzvah' : ''].concat(rishItems.map(function (x) { return x.he; })).filter(Boolean).join(', ')
      );
      em.style[mSide === 'left' ? 'right' : 'left'] = '0';
      em.style.width = mW - 12 + 'px';
      if (einData) {
        em.appendChild(el('div', 'tw-margin-h', 'עין משפט נר מצוה'));
        einData.refs.forEach(function (r) {
          if (einDrawn.indexOf(r.m) < 0) return;
          var p = el('p', null);
          p.dataset.ref = r.m;
          p.appendChild(el('b', 'tw-ref-n', r.m + ' '));
          p.appendChild(document.createTextNode(einData.notes[r.m]));
          em.appendChild(p);
        });
      }
      rishItems.forEach(function (sec) {
        em.appendChild(el('div', 'tw-margin-h', sec.he));
        sec.notes.forEach(function (t) {
          em.appendChild(el('p', null, t));
        });
      });
      // the long Rishonim texts stay inside the height of the page, the margin scrolls (a labelled region the keyboard can reach) instead of making the page taller than the printed one
      var pageH = Math.max(R.grid.offsetHeight, 420);
      em.style.maxHeight = pageH + 'px';
      R.grid.appendChild(em);
      if (rishItems.length) twFoot(em);
      if (rishItems.length) {
        em.style.overflowY = 'auto';
        em.tabIndex = 0;
        em.setAttribute('role', 'region');
      }
      if (!rishItems.length && em.offsetHeight > R.grid.offsetHeight) R.grid.style.minHeight = em.offsetHeight + 'px';
    }
    twCatchword();
  }
  // a font is only fetched when something on screen uses it (the commentary is hidden in reading mode), so a page measured before it came is laid out once more
  var firstFonts = false,
    fontRedraw = false;
  function redrawForFonts() {
    if (!firstFonts || fontRedraw || !document.fonts || document.fonts.status !== 'loading') return;
    fontRedraw = true;
    document.fonts.ready.then(function () {
      fontRedraw = false;
      renderDaf();
    });
  }
  function renderDaf() {
    layoutColumns();
    twReset();
    $('daf').classList.toggle('tw-narrow', twWanted() && twTablet());
    renderMain(); // the gemara column sets the height
    if (twWanted()) {
      R.dafTop.hidden = true;
      R.topRashi.innerHTML = '';
      R.topTosafot.innerHTML = '';
      renderBand([], []);
      renderWrapped(buildWordNodes(D.rashi, 'rashi'), buildWordNodes(D.tosafot, 'tosafot'));
      renderMargins();
      var nw = (D.translations || []).length;
      if (nw) highlightSegment(((prefs.xi % nw) + nw) % nw, false);
      if (hitQuery) applySearchHits(hitQuery, true);
      return;
    }
    // a chapter the source marks as opening in the middle of the amud is framed there, not above the end of the chapter before
    if (D.perekFirstWord) placePerek();
    // rashi + tosafot have to stop here, in reading mode they sit under the gemara so nothing gets cut off
    var rNodes = buildWordNodes(D.rashi, 'rashi'),
      tNodes = buildWordNodes(D.tosafot, 'tosafot');
    // the first lines of each commentary go in a band across the top, above the gemara, and the rest continues beside it: the printed daf wraps the commentary around the gemara
    var topH = isReadingMode() ? 0 : topBandHeight();
    R.dafTop.hidden = !topH || !(prefs.showRashi || prefs.showTosafot);
    R.topRashi.innerHTML = '';
    R.topTosafot.innerHTML = '';
    if (topH && prefs.showRashi) rNodes = fillColumn(R.topRashi, rNodes, topH);
    if (topH && prefs.showTosafot) tNodes = fillColumn(R.topTosafot, tNodes, topH);
    var amudB = /b$/.test(D.dafEn || '');
    var rashi = { col: R.colRashi, nodes: prefs.showRashi ? rNodes : [], over: [], side: amudB ? 'left' : 'right' },
      tosafot = { col: R.colTosafot, nodes: prefs.showTosafot ? tNodes : [], over: [], side: amudB ? 'right' : 'left' };
    if (isReadingMode())
      [rashi, tosafot].forEach(function (c) {
        fillColumn(c.col, c.nodes, 0);
      });
    else fillBeside([rashi, tosafot]);
    renderBand(rashi.over, tosafot.over);
    if (prefs.showRashi && !D.rashi.length) (topH ? R.topRashi : R.colRashi).appendChild(absentNote('daf.noRashi', 'This text has no Rashi on this amud.'));
    if (prefs.showTosafot && !D.tosafot.length) (topH ? R.topTosafot : R.colTosafot).appendChild(absentNote('daf.noTosafos', 'This text has no Tosafos on this amud.'));
    renderMargins();
    var n = (D.translations || []).length;
    if (n) highlightSegment(((prefs.xi % n) + n) % n, false);
    // a redraw (fonts loading, resize) wipes the search marks, so put them back w/o scrolling again
    if (hitQuery) applySearchHits(hitQuery, true);
    redrawForFonts();
  }
  function renderMargins() {
    R.colEin.innerHTML = '';
    (D.einMishpat || []).forEach(function (e) {
      var d = el('div', 'item');
      d.appendChild(el('span', 'ot', e.ot));
      if (e.url && /^(book|gemara)\.html\?/.test(e.url)) {
        var a = el('a', null, e.text);
        a.href = e.url;
        d.appendChild(a);
      } else d.appendChild(document.createTextNode(e.text));
      R.colEin.appendChild(d);
    });
    R.colMasoret.innerHTML = '';
    (D.masoret || []).forEach(function (m) {
      var row = el('div', 'mitem');
      if (m && typeof m === 'object' && m.url && /^(book|gemara)\.html\?/.test(m.url)) {
        var link = el('a', null, m.text || '');
        link.href = m.url;
        row.appendChild(link);
      } else row.textContent = typeof m === 'string' ? m : m && m.text ? m.text : '';
      R.colMasoret.appendChild(row);
    });
  }

  // no tractate has ein mishpat or masoret data yet, so the switch stays hidden until a daf in the open tractate has some (the drawing code stays for then)
  var marginsAvailable = DAFS.some(function (d) {
    return d.hasMargins || (d.einMishpat && d.einMishpat.length) || (d.masoret && d.masoret.length);
  });
  if ($('showMarginsRow')) $('showMarginsRow').hidden = !marginsAvailable;

  // rashi sits on the inner side, tosafot on the outer side, in reading mode the columns are stacked so dom order is gemara, rashi, tosafot matches the screen (and what a screen reader or tab goes through)
  function layoutColumns() {
    // the printed page puts rashi toward the binding: on amud a that is the right, on amud b the left; tosafot is on the outer side the grid runs right to left, so the first node is on the right
    var amudB = /b$/.test(D.dafEn || '');
    var order = isReadingMode()
      ? [R.colMain, R.colRashi, R.colTosafot, R.colEin, R.colMasoret]
      : amudB
        ? [R.colEin, R.colTosafot, R.colMain, R.colRashi, R.colMasoret]
        : [R.colEin, R.colRashi, R.colMain, R.colTosafot, R.colMasoret];
    order.forEach(function (n) {
      R.grid.appendChild(n);
    });
    (amudB ? [R.topTosafot, R.topRashi] : [R.topRashi, R.topTosafot]).forEach(function (n) {
      R.dafTop.appendChild(n);
    });
    R.colRashi.style.display = prefs.showRashi ? '' : 'none';
    R.colTosafot.style.display = prefs.showTosafot ? '' : 'none';
    document.body.classList.toggle('show-margins', prefs.showMargins && marginsAvailable);
  }

  var readingCats = [];
  function selectReadingRange(ri) {
    activeRangeId = ri === undefined ? null : ri;
    if (activeRangeId !== null) {
      if (prefs.mode === 'multiple') {
        if (selectedRangeIds.indexOf(activeRangeId) < 0) selectedRangeIds.push(activeRangeId);
      } else selectedRangeIds = [activeRangeId];
    }
    var defaults = DEFMARKS[D.id];
    var range = defaults && defaults.ranges && defaults.ranges[activeRangeId];
    showReadingCategories(range ? [catById(range.cat)] : []);
  }
  function showReadingCategories(categories) {
    readingCats = categories.map(function (cat) {
      return cat.id;
    });
    Array.prototype.forEach.call(R.mbCats.querySelectorAll('.mb-cat'), function (b) {
      var current = readingCats.indexOf(b.dataset.cat) >= 0;
      b.classList.toggle('is-current', current);
      if (current) b.setAttribute('aria-current', 'true');
      else b.removeAttribute('aria-current');
    });
    applyMode();
  }
  function renderCats() {
    R.mbCats.innerHTML = '';
    PAL.categories.forEach(function (cat) {
      var b = el('button', 'mb-cat');
      b.type = 'button';
      b.dataset.cat = cat.id;
      b.style.setProperty('--c', cat.color);
      b.classList.toggle('is-current', readingCats.indexOf(cat.id) >= 0);
      b.setAttribute('aria-pressed', document.body.dataset.roleFocus === cat.id ? 'true' : 'false');
      if (readingCats.indexOf(cat.id) >= 0) b.setAttribute('aria-current', 'true');
      b.title = 'Show only ' + cat.label + ' on this daf';
      b.appendChild(el('span', 'chip'));
      b.appendChild(document.createTextNode(cat.label));
      b.addEventListener('click', function () {
        // tapping the chip thats already armed turns marking off
        if (window.ccRoleFocus) window.ccRoleFocus(cat.id);
      });
      R.mbCats.appendChild(b);
    });
    updateMarkingPill();
    R.mbName.textContent = PAL.name; // the draft / reviewed state is the steady badge in review-chip.js
  }
  function setActiveCat(id) {
    if (id && activeHl) setActiveHl(null);
    prefs.activeCat = null;
    savePrefs();
    renderCats();
  }
  // while a chip is armed word taps mark words instead of showing the translation (easy to miss) so a pill above the bottom bars says whats being marked + has a stop button
  function updateMarkingPill() {
    var pill = $('markingPill'),
      cat = prefs.activeCat && catById(prefs.activeCat);
    document.body.classList.toggle('is-marking', !!cat);
    if (!pill) return;
    pill.hidden = !cat;
    if (!cat) return;
    $('markingName').textContent = cat.label;
    $('markingChip').style.background = cat.color;
    placeAmudBar();
  }
  if ($('markingStop'))
    $('markingStop').addEventListener('click', function () {
      setActiveCat(null);
    });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && activeHl) setActiveHl(null);
    else if (e.key === 'Escape' && prefs.activeCat) setActiveCat(null);
  });
  function applyMode() {
    document.body.classList.remove('mode-all', 'mode-single', 'mode-multiple');
    document.body.classList.add('mode-' + prefs.mode);
    // the modes only choose among ranges that came with the daf, an amud without any gets one honest line instead of buttons that do nothing
    var hasMap = !!(DEFMARKS[D.id] && DEFMARKS[D.id].ranges && DEFMARKS[D.id].ranges.length);
    R.mbModes.hidden = !hasMap;
    $('mbEmpty').hidden = hasMap;
    Array.prototype.forEach.call(R.mbModes.querySelectorAll('button'), function (b) {
      var on = b.dataset.mode === prefs.mode;
      b.classList.toggle('active', on);
      b.setAttribute('aria-checked', on ? 'true' : 'false');
      b.tabIndex = on ? 0 : -1;
    });
    $('mbClear').hidden = !hasMap || prefs.mode !== 'multiple';
    var visible = prefs.mode === 'single' ? [activeRangeId] : selectedRangeIds;
    Array.prototype.forEach.call(R.colMain.querySelectorAll('.w'), function (w) {
      if (w.dataset.cat && visible.indexOf(+w.dataset.range) >= 0) w.dataset.catActive = '1';
      else delete w.dataset.catActive;
    });
    pkSync();
  }
  // personal highlighter (4 colors), tap a word to color it and tap again w/ the same color to clear
  function highlightWord(w) {
    allHl = freshStored(LS_HL, allHl);
    var d = (allHl[D.id] = allHl[D.id] || {}),
      key = w.dataset.key;
    if (d[key] === activeHl) {
      delete d[key];
      delete w.dataset.hl;
    } else {
      d[key] = activeHl;
      w.dataset.hl = activeHl;
    }
    writeStored(LS_HL, allHl);
  }
  function setActiveHl(color) {
    activeHl = color || null;
    if (activeHl && prefs.activeCat) setActiveCat(null); // one marker at a time
    document.body.classList.toggle('is-highlighting', !!activeHl);
    Array.prototype.forEach.call(document.querySelectorAll('#hlBar .hl-btn'), function (b) {
      b.setAttribute('aria-pressed', b.dataset.hl === activeHl ? 'true' : 'false');
    });
  }
  Array.prototype.forEach.call(document.querySelectorAll('#hlBar .hl-btn'), function (b) {
    b.addEventListener('click', function () {
      setActiveHl(activeHl === b.dataset.hl ? null : b.dataset.hl);
    });
  });
  if ($('hlClear'))
    $('hlClear').addEventListener('click', function () {
      if (!allHl[D.id] || !window.confirm('Clear all highlights on this daf?')) return;
      allHl = freshStored(LS_HL, allHl);
      delete allHl[D.id];
      writeStored(LS_HL, allHl);
      Array.prototype.forEach.call(R.colMain.querySelectorAll('.w[data-hl]'), function (w) {
        delete w.dataset.hl;
      });
    });
  function markWord(w) {
    var key = w.dataset.key;
    if (!prefs.activeCat) return;
    allMarks = freshStored(LS_MARK, allMarks);
    var mk = currentMarks();
    if (mk[key] === prefs.activeCat) {
      mk[key] = null;
      delete w.dataset.cat;
      w.style.removeProperty('--c');
      w.removeAttribute('title');
    } else {
      mk[key] = prefs.activeCat;
      w.dataset.cat = prefs.activeCat;
      w.style.setProperty('--c', catById(prefs.activeCat).color);
      w.title = catById(prefs.activeCat).label;
    }
    saveMarks();
    markEdges();
    if (curView.type === 'gemara') {
      focusedWord = key;
      renderXlation(false);
    } else applyMode();
  }
  // joins neighbouring words with the same mark (and the same preset range) into ranges, words without a mark are collected so the export can refuse to go ahead
  function marksToRanges() {
    var ranges = [],
      previous = null,
      missing = [];
    var marks = currentMarks();
    tokens.forEach(function (tk) {
      var cat = marks[tk.key];
      if (!catById(cat)) {
        missing.push(tk.key);
        previous = null;
        return;
      }
      var original = rangeByKey[tk.key];
      if (previous && previous.cat === cat && previous._original === original)
        previous.end = tk.key;
      else {
        previous = { cat: cat, start: tk.key, end: tk.key, _original: original };
        ranges.push(previous);
      }
    });
    return { ranges: ranges, missing: missing };
  }
  function downloadJSON(filename, data) {
    var url = URL.createObjectURL(
      new Blob([JSON.stringify(data, null, 2) + '\n'], { type: 'application/json' })
    );
    var link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 1000);
  }
  // a word as it is printed, for messages; its key means nothing to a reader
  function wordText(key) {
    var w = R.colMain.querySelector('.w[data-key="' + key + '"]');
    return w ? '“' + w.textContent.trim() + '”' : 'in the chapter heading';
  }
  // downloads the reader's own marking as a draft annotation file for review
  function exportMarkup() {
    var collected = marksToRanges(),
      ranges = collected.ranges,
      missing = collected.missing;
    if (missing.length) {
      $('annotationHint').textContent =
        'Mark every word before exporting a complete draft. Missing: ' +
        missing.length +
        ' words. The first is ' +
        wordText(missing[0]) +
        '.';
      return;
    }
    var defaults = DEFMARKS[D.id];
    ranges.forEach(function (range) {
      var old = defaults && defaults.ranges && defaults.ranges[range._original];
      if (
        old &&
        old.cat === range.cat &&
        old.start === range.start &&
        old.end === range.end &&
        old.en
      )
        range.en = old.en;
      delete range._original;
    });
    var record = {
      version: (defaults ? defaults.version : 0) + 1,
      status: 'draft',
      source: 'Reader markup export; awaiting editorial review',
      textHash: window.IYUN_ANNOTATION.textHash(D),
      ranges: ranges,
    };
    var check = window.IYUN_ANNOTATION.validate(D, record);
    if (check.errors.length) {
      $('annotationHint').textContent = 'Markup export failed validation: ' + check.errors[0];
      return;
    }
    var documentData = {
      schema: 1,
      tractate: D.masechetEn === 'Berachot' ? 'Berakhot' : D.masechetEn,
      dapim: {},
    };
    documentData.dapim[D.dafEn] = record;
    downloadJSON('shakla-' + D.dafEn + '-draft.json', documentData);
    $('annotationHint').textContent =
      'Downloaded a complete draft for ' + D.dafEn + '. Review it before import.';
  }
  var exportButton = $('exportMarkup');
  if (exportButton) exportButton.addEventListener('click', exportMarkup);
  // index of the translation segment whose gemara words include token idx, or -1
  function translationIndexAt(idx) {
    for (var s = 0; s < D.translations.length; s++) {
      var r = D.translations[s]._range;
      if (r && idx >= r[0] && idx <= r[1]) return s;
    }
    return -1;
  }
  R.colMain.addEventListener('click', function (e) {
    var w = e.target.closest ? e.target.closest('.w') : null;
    if (!w) return;
    var key = w.dataset.key;
    if (window.IYUN_PUNCTUATE_CHAR !== undefined) {
      window.dispatchEvent(new CustomEvent('iyun:punctuate', { detail: { key: key } }));
      return;
    }
    if (window.IYUN_POINTER && window.IYUN_POINTER.picking()) {
      window.IYUN_POINTER.pick(w);
      return;
    }
    if (window.IYUN_PN && window.IYUN_PN.active()) {
      window.IYUN_PN.pick(w);
      return;
    }
    if (activeHl) {
      highlightWord(w);
      return;
    }
    if (prefs.activeCat) {
      markWord(w);
      return;
    }
    // no dictionary card pops up in the daf reader any more: the translation strip below already says what the phrase means
    // no marker is picked, so show the translation of the phrase this word is in
    var idx = tokens.findIndex(function (tk) {
      return tk.key === key;
    });
    if (idx < 0) return;
    activeRangeId = rangeByKey[key] === undefined ? null : rangeByKey[key];
    if (prefs.navMode === 'words') {
      wordIdx = idx;
      renderWordView(false);
      return;
    }
    var hasCue = activeRangeId !== null || hebrewCueByKey[key];
    if (!D.translations.length && hasCue) {
      focusedWord = key;
      renderXlation(false);
      if (activeRangeId !== null) syncPhraseUrl(activeRangeId + 1);
      return;
    }
    var segment = translationIndexAt(idx);
    if (segment >= 0) {
      prefs.xi = segment;
      focusedWord = key;
      savePrefs();
      renderXlation(false);
      syncPhraseUrl(segment + 1);
    } else if (hasCue) {
      focusedWord = key;
      renderXlation(false);
    }
  });
  // words are not tab stops (a daf has hundreds), so in words mode the arrows pick the word and enter does what a tap on it does: mark it, highlight it or show its phrase
  R.colMain.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' || e.target !== R.colMain || prefs.navMode !== 'words') return;
    var w = R.colMain.querySelector('.w.xl-active');
    if (!w) return;
    e.preventDefault();
    w.click();
  });
  function chooseMode(mode) {
    prefs.mode = mode;
    savePrefs();
    if (activeRangeId !== null) selectedRangeIds = [activeRangeId];
    applyMode();
  }
  Array.prototype.forEach.call(R.mbModes.querySelectorAll('button'), function (b) {
    if (!b.dataset.mode) return;
    b.addEventListener('click', function () {
      chooseMode(b.dataset.mode);
    });
  });
  // a radio group moves with the arrow keys and keeps one tab stop
  R.mbModes.addEventListener('keydown', function (e) {
    var keys = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
    if (!keys[e.key]) return;
    var list = Array.prototype.slice.call(R.mbModes.querySelectorAll('button[data-mode]')),
      at = list.findIndex(function (b) {
        return b.dataset.mode === prefs.mode;
      }),
      next = list[(at + keys[e.key] + list.length) % list.length];
    e.preventDefault();
    chooseMode(next.dataset.mode);
    next.focus();
  });
  $('mbClear').addEventListener('click', function () {
    selectedRangeIds = activeRangeId === null ? [] : [activeRangeId];
    applyMode();
  });
  R.mbClose.addEventListener('click', function () {
    toggleMarkbar(false);
  });
  var mbMore = document.getElementById('mbMore');
  if (mbMore)
    mbMore.addEventListener('click', function () {
      var on = !document.body.classList.contains('mb-expanded');
      document.body.classList.toggle('mb-expanded', on);
      mbMore.setAttribute('aria-expanded', on ? 'true' : 'false');
      fitMarkbar();
    });
  // the opened bar on a phone wraps to however many rows the legend needs, so its real height goes into --mb-h for the strip and page padding that sit above it
  function fitMarkbar() {
    var body = document.body;
    body.style.removeProperty('--mb-h');
    if (!body.classList.contains('mb-expanded') || body.classList.contains('mb-collapsed') || !window.matchMedia('(max-width: 600px)').matches) return;
    var bar = document.querySelector('.markbar');
    if (bar && bar.offsetHeight) body.style.setProperty('--mb-h', bar.offsetHeight + 'px');
  }
  window.addEventListener('resize', fitMarkbar);
  R.fabAnnotate.addEventListener('click', function () {
    toggleMarkbar(!prefs.markbarOpen);
  });
  function dafHasTranslation() {
    if (D.translations && D.translations.length) return true;
    // draft ranges carry their own english so the strip still has something to show
    if (DEFMARKS[D.id] && DEFMARKS[D.id].ranges && DEFMARKS[D.id].ranges.length) return true;
    var has = function (c) {
      return c.en;
    };
    return (D.rashi && D.rashi.some(has)) || (D.tosafot && D.tosafot.some(has));
  }
  // the markup toolbar and the translation strip used to open and close together, and both started open: on a short screen they covered a third of the text, now the strip stays (it is the phrase translation) and only the toolbar starts folded away
  function toggleMarkbar(open, say) {
    prefs.markbarOpen = open;
    savePrefs();
    applyBars();
    // the keyboard shortcut leaves focus where it was, so the new state is said out loud
    var t = say && document.getElementById('toast');
    if (t) {
      t.textContent = open ? 'Argument map on' : 'Argument map off';
      t.classList.add('show');
      setTimeout(function () {
        t.classList.remove('show');
      }, 2000);
    }
  }
  function applyBars() {
    R.markbar.style.display = ''; // shown or folded by the mb-collapsed class on the body (it starts folded, so there is no flash of the open toolbar)
    R.xlation.style.display = prefs.barOpen && dafHasTranslation() ? '' : 'none';
    R.fabAnnotate.setAttribute('aria-pressed', prefs.markbarOpen ? 'true' : 'false');
    document.body.classList.toggle('mb-collapsed', !prefs.markbarOpen);
    // off means off: no toolbar and no argument colour on the daf, the button, the bar's close button and the settings switch all do the same
    document.body.classList.toggle('svt-off', !prefs.markbarOpen);
    R.showMarkbar.checked = prefs.markbarOpen; // the toolbar's own close button and this switch stay in step
    fitStrip();
    fitMarkbar();
  }
  R.showMarkbar.addEventListener('change', function () {
    toggleMarkbar(R.showMarkbar.checked);
  });

  // work out which run of tokens each translation segment covers, so the matching gemara phrase can be highlighted when its segment is shown
  function mapSegments() {
    var aligned = window.IYUN_ARGUMENT_CUES.align(tokens, D.translations || []);
    (D.translations || []).forEach(function (seg, i) {
      seg._range = aligned[i].range;
      seg._alignment = aligned[i].score;
    });
  }
  function clearXlHighlight() {
    [R.colMain, R.colRashi, R.colTosafot, R.dafBottom, R.topRashi, R.topTosafot].forEach(
      function (col) {
        if (col)
          Array.prototype.forEach.call(col.querySelectorAll('.xl-active, .xl-arg'), function (w) {
            w.classList.remove('xl-active');
            w.classList.remove('xl-arg');
          });
      }
    );
  }
  function renderStrip(label, he, en, countText, noTransMsg, categories, credit, kind) {
    R.xlText.innerHTML = '';
    R.xlation.classList.remove('xlation-expanded');
    R.xlExpand.hidden = true;
    R.xlExpand.setAttribute('aria-expanded', 'false');
    R.xlExpand.textContent = 'More';
    var meta = el('div', 'xl-meta');
    meta.appendChild(el('span', 'xl-label', label));
    if (countText) meta.appendChild(el('span', 'xl-count', countText));
    (categories || []).forEach(function (cat) {
      var badge = el('span', 'xl-category', cat.label);
      badge.style.setProperty('--c', cat.color);
      meta.appendChild(badge);
    });
    R.xlText.appendChild(meta);
    if (he) {
      var hebrewLine = el('div', 'xl-he', he);
      hebrewLine.lang = 'he'; // so a screen reader doesnt read it in an english voice
      R.xlText.appendChild(hebrewLine);
    }
    if (en || noTransMsg) {
      var english = el('div', 'xl-en' + (noTransMsg ? ' xl-note' : ''));
      if (noTransMsg) english.textContent = noTransMsg;
      else if (window.IYUN_EN_TYPO) {
        var parts = window.IYUN_EN_TYPO.splitEnDisplay(en, { kind: kind });
        if (parts.literal) {
          var lit = el('span', 'xl-literal', parts.literal);
          english.appendChild(lit);
          english.appendChild(document.createTextNode(' '));
          var plain = el('span', 'xl-plain', parts.rest);
          english.appendChild(plain);
        } else english.textContent = en;
      } else english.textContent = en;
      R.xlText.appendChild(english);
    }
    R.xlText.scrollTop = 0;
    fitStrip();
  }
  // the strip shows three lines, More opens the rest, so a long passage never covers the daf
  function fitStrip() {
    if (R.xlation.classList.contains('xlation-expanded')) return;
    R.xlExpand.textContent = moreLabel();
    R.xlExpand.hidden = !R.xlText.querySelector('.text-drawings') && R.xlText.scrollHeight <= R.xlText.clientHeight + 2;
  }
  // a drawing can be taller than the daf, so it waits behind the button
  function moreLabel() {
    return R.xlText.querySelector('.text-drawings') ? 'Drawing' : 'More';
  }
  // a phrase can begin in one line and go on in the next, so it has the drawings of every line it touches
  function drawingsOfStrip(i) {
    return D.translations.reduce(function (all, t, s) {
      var mine = t.pics && (s === i || (activeRangeId !== null && t._range && tokens.slice(t._range[0], t._range[1] + 1).some(function (tk) { return rangeByKey[tk.key] === activeRangeId; })));
      return mine ? all.concat(t.pics) : all;
    }, []);
  }
  function addDrawings(pics) {
    if (!pics || !pics.length || !window.IYUN_LIB) return;
    R.xlText.appendChild(window.IYUN_LIB.pictures(pics));
    fitStrip();
  }
  window.addEventListener('resize', fitStrip);
  // says where the english under the strip comes from, so a draft line is never mistaken for a reviewed one: the preset markup's own wording follows that daf's review status, the open translation names its edition
  function addProvenance(en, rangeId, credit) {
    var meta = R.xlText.querySelector('.xl-meta');
    if (!meta) return;
    var text, title, cls;
    var rec = DEFMARKS[D.id];
    var range = rec && rec.ranges && rangeId !== null && rec.ranges[rangeId];
    if (prefs.translationLang === 'he') {
      text = 'Hebrew text';
      title = 'The Hebrew of the daf itself, not a translation.';
      cls = 'xl-prov';
    } else if (!en) {
      text = 'No English for this phrase';
      title = 'Nothing is shown because no open English translation covers it.';
      cls = 'xl-prov xl-prov-none';
    } else if (range && range.en) {
      var st = window.IYUN_REVIEW_CHIP && window.IYUN_REVIEW_CHIP.state();
      if (st && st.key === 'reviewed') {
        text = 'Translation reviewed by a person';
        title = 'This wording was signed off with the rest of the markup on this daf.';
        cls = 'xl-prov xl-prov-ok';
      } else {
        text = 'Draft translation · not reviewed';
        title =
          'Machine-assisted wording that goes with the markup. Nobody has checked it against the Hebrew yet.';
        cls = 'xl-prov xl-prov-draft';
      }
    } else {
      // the edition credit lives on the about page and in the daf footer, the strip only says what the wording is
      return;
    }
    var b = el('span', cls, text);
    b.title = title;
    meta.appendChild(b);
  }
  function appendHebrewCue() {
    var cue = focusedWord && hebrewCueByKey[focusedWord];
    if (!cue) return;
    var badge = el('span', 'xl-cue', cue.meaning + ' · Hebrew cue');
    badge.style.setProperty(
      '--c',
      cue.role && catById(cue.role) ? catById(cue.role).color : '#9a7527'
    );
    badge.title =
      'Only the printed discourse formula is identified; the full argument span still needs review.';
    R.xlText.querySelector('.xl-meta').appendChild(badge);
  }
  // the phrases of the same argument as the one being read get a lighter tint, only where a reviewed preset names the argument (optional arg on its ranges), so nothing is guessed
  function tintArgument() {
    tintArgumentOnly();
    pkSync();
  }
  function pkSync() {
    var o = R.colMain.querySelector('.pk-opener'), f = R.colMain.querySelector('.w');
    if (!o || !f) return;
    var same = !o.dataset.range || o.dataset.range === f.dataset.range;
    o.classList.toggle('xl-active', f.classList.contains('xl-active'));
    o.classList.toggle('xl-arg', f.classList.contains('xl-arg'));
    if (same && f.dataset.cat) o.dataset.cat = f.dataset.cat; else delete o.dataset.cat;
    if (same && f.dataset.catActive) o.dataset.catActive = '1'; else delete o.dataset.catActive;
  }
  function tintArgumentOnly() {
    var defaults = DEFMARKS[D.id];
    var ranges = defaults && defaults.ranges;
    var cur = ranges && activeRangeId !== null ? ranges[activeRangeId] : null;
    if (!cur || cur.arg === undefined || cur.arg === null) return;
    ranges.forEach(function (range, ri) {
      if (range.arg !== cur.arg) return;
      Array.prototype.forEach.call(
        R.colMain.querySelectorAll('.w[data-range="' + ri + '"]'),
        function (w) {
          if (!w.classList.contains('xl-active')) w.classList.add('xl-arg');
        }
      );
    });
  }
  function highlightSegment(i, scroll) {
    clearXlHighlight();
    if (DEFMARKS[D.id] && activeRangeId !== null) {
      var firstRangeWord = R.colMain.querySelector('.w[data-range="' + activeRangeId + '"]');
      if (firstRangeWord && scroll)
        firstRangeWord.scrollIntoView({ block: 'center', behavior: smoothScroll() });
      // the strip shows this range, so the strong highlight covers exactly its words (not only the first one), whatever the map is doing
      var litRange = DEFMARKS[D.id].ranges && DEFMARKS[D.id].ranges[activeRangeId];
      var litFrom = litRange
          ? tokens.findIndex(function (tk) {
              return tk.key === litRange.start;
            })
          : -1,
        litTo = litRange
          ? tokens.findIndex(function (tk) {
              return tk.key === litRange.end;
            })
          : -1;
      if (litFrom >= 0 && litTo >= litFrom) {
        for (var lk = litFrom; lk <= litTo; lk++) {
          if (excludedKeys[tokens[lk].key]) continue;
          var litW = R.colMain.querySelector('.w[data-key="' + tokens[lk].key + '"]');
          if (litW) litW.classList.add('xl-active');
        }
      } else {
        var offSeg = D.translations[i];
        if (offSeg && offSeg._range) {
          var offW = R.colMain.querySelector('.w[data-key="' + tokens[offSeg._range[0]].key + '"]');
          if (offW) offW.classList.add('xl-active');
        }
      }
      tintArgument();
      return;
    }
    var seg = D.translations[i];
    if (!seg || !seg._range) return;
    if (i === 0 && D.perekFirstWord) {
      var opener = R.colMain.querySelector('.pk-opener');
      if (opener) opener.classList.add('xl-active');
    }
    var first = null;
    for (var k = seg._range[0]; k <= seg._range[1]; k++) {
      var w = R.colMain.querySelector('.w[data-key="' + tokens[k].key + '"]');
      if (w) {
        w.classList.add('xl-active');
        if (!first) first = w;
      }
    }
    if (first && scroll) first.scrollIntoView({ block: 'center', behavior: smoothScroll() });
    tintArgument();
  }
  // tracks what the strip shows, so the arrow buttons step through the right list
  var curView = { type: 'gemara', idx: 0 };
  var focusedWord = null;
  var wordIdx = 0;
  function segmentCategories(segment) {
    if (!segment._range) return [];
    var mk = currentMarks(),
      ids = [];
    for (var k = segment._range[0]; k <= segment._range[1]; k++) {
      var cat = mk[tokens[k].key];
      if (cat && ids.indexOf(cat) < 0) ids.push(cat);
    }
    if (focusedWord && mk[focusedWord] && ids.indexOf(mk[focusedWord]) >= 0)
      ids = [mk[focusedWord]];
    return ids.map(catById).filter(Boolean);
  }
  function rangeTranslation(ri, lang) {
    var defaults = DEFMARKS[D.id];
    var range = defaults && defaults.ranges && defaults.ranges[ri];
    if (!range) return null;
    var start = tokens.findIndex(function (tk) {
      return tk.key === range.start;
    });
    var end = tokens.findIndex(function (tk) {
      return tk.key === range.end;
    });
    if (start < 0 || end < start) return null;
    if (lang === 'he')
      return tokens
        .slice(start, end + 1)
        .filter(function (tk) {
          return !excludedKeys[tk.key];
        })
        .map(function (tk) {
          return tk.h;
        })
        .join(' ');
    if (range.en) return range.en;
    return D.translations
      .filter(function (seg) {
        return seg._range && seg._range[0] <= end && seg._range[1] >= start;
      })
      .map(function (seg) {
        return seg.en || '';
      })
      .filter(Boolean)
      .join(' ');
  }
  function renderXlation(scroll) {
    var n = D.translations.length;
    if (!n) {
      var annotated = DEFMARKS[D.id];
      if (annotated && annotated.ranges && annotated.ranges.length) {
        if (activeRangeId === null) activeRangeId = 0;
        var current = annotated.ranges[activeRangeId];
        curView = { type: 'gemara', idx: activeRangeId };
        selectReadingRange(activeRangeId);
        renderStrip(
          current.start.charAt(0) === 'm' ? 'MISHNAH' : 'GEMARA',
          '',
          rangeTranslation(activeRangeId, prefs.translationLang),
          activeRangeId + 1 + ' / ' + annotated.ranges.length,
          null,
          readingCats.map(catById).filter(Boolean)
        );
        addProvenance(rangeTranslation(activeRangeId, prefs.translationLang), activeRangeId, null);
        appendHebrewCue();
        highlightSegment(0, scroll);
        if (scroll) syncPhraseUrl(activeRangeId + 1);
        return;
      }
      showReadingCategories([]);
      clearXlHighlight();
      curView = { type: 'none', idx: 0 };
      renderStrip(
        'Translation',
        '',
        '',
        null,
        'Tap a Rashi or Tosafot comment to see its translation.'
      );
      appendHebrewCue();
      return;
    }
    var i = ((prefs.xi % n) + n) % n;
    R.xlPrev.disabled = false;
    R.xlNext.disabled = false;
    curView = { type: 'gemara', idx: i };
    var t = D.translations[i];
    var firstKey = t._range && tokens[t._range[0]] && tokens[t._range[0]].key;
    selectReadingRange(focusedWord ? rangeByKey[focusedWord] : rangeByKey[firstKey]);
    var categories = readingCats.map(catById).filter(Boolean);
    var rangeText = rangeTranslation(activeRangeId, prefs.translationLang);
    var activeDefaults = DEFMARKS[D.id];
    var cue =
      !activeDefaults &&
      t._alignment >= 0.8 &&
      t._range &&
      window.IYUN_ARGUMENT_CUES &&
      window.IYUN_ARGUMENT_CUES.classify(t.en);
    // the text shown is the tapped range's own translation when there is one, so label it by that range (not by whichever translation segment happens to be selected, that read rashi over a gemara phrase)
    var rangeDef = activeDefaults && activeRangeId !== null && activeDefaults.ranges[activeRangeId];
    var stripLabel =
      rangeText && rangeDef ? (rangeDef.start.charAt(0) === 'm' ? 'MISHNAH' : 'GEMARA') : t.label;
    renderStrip(
      stripLabel,
      '',
      rangeText || (prefs.translationLang === 'he' ? t.he || '' : t.en),
      activeDefaults && activeRangeId !== null
        ? activeRangeId + 1 + ' / ' + activeDefaults.ranges.length
        : i + 1 + ' / ' + n,
      null,
      categories,
      rangeText ? null : prefs.translationLang === 'en' ? t.credit || null : null
    );
    addProvenance(
      rangeText || (prefs.translationLang === 'he' ? t.he || '' : t.en),
      activeDefaults && activeRangeId !== null ? activeRangeId : null,
      t.credit || null
    );
    if (cue) {
      var cueBadge = el('span', 'xl-cue', catById(cue).label + ' · English cue');
      cueBadge.style.setProperty('--c', catById(cue).color);
      cueBadge.title =
        'The opening of this translated line suggests this role. It is not a reviewed Hebrew word annotation.';
      R.xlText.querySelector('.xl-meta').appendChild(cueBadge);
    }
    appendHebrewCue();
    addDrawings(drawingsOfStrip(i));
    highlightSegment(i, scroll);
    if (scroll) syncPhraseUrl(i + 1);
    window.dispatchEvent(
      new CustomEvent('iyun:segmentchange', { detail: { daf: D.id, segment: i } })
    );
  }
  function renderWordView(scroll) {
    if (!tokens.length) return;
    R.xlPrev.disabled = false;
    R.xlNext.disabled = false;
    wordIdx = ((wordIdx % tokens.length) + tokens.length) % tokens.length;
    var tk = tokens[wordIdx],
      cat = catById(currentMarks()[tk.key]);
    focusedWord = tk.key;
    curView = { type: 'word', idx: wordIdx };
    selectReadingRange(rangeByKey[tk.key]);
    renderStrip(
      'WORD',
      prefs.nikud ? tk.h : strip(tk.h),
      '',
      wordIdx + 1 + ' / ' + tokens.length,
      null,
      cat ? [cat] : []
    );
    clearXlHighlight();
    var w = R.colMain.querySelector('.w[data-key="' + tk.key + '"]');
    if (w) {
      w.classList.add('xl-active');
      if (scroll) w.scrollIntoView({ block: 'center', behavior: smoothScroll() });
    }
    tintArgument();
  }
  // show the translation for a rashi or tosafot comment and highlight it
  function showComment(src, ci, scroll) {
    focusedWord = null;
    R.xlPrev.disabled = false;
    R.xlNext.disabled = false;
    showReadingCategories([]);
    var list = src === 'rashi' ? D.rashi : D.tosafot;
    if (!list || !list.length) return;
    ci = ((ci % list.length) + list.length) % list.length;
    var c = list[ci];
    if (!c) return;
    curView = { type: src, idx: ci };
    clearXlHighlight();
    var sel = '[data-src="' + src + '"][data-ci="' + ci + '"]';
    var first = null;
    [R.colRashi, R.colTosafot, R.dafBottom, R.topRashi, R.topTosafot].forEach(function (col) {
      if (!col) return;
      Array.prototype.forEach.call(col.querySelectorAll(sel), function (w) {
        w.classList.add('xl-active');
        if (!first) first = w;
      });
    });
    renderStrip(
      src === 'rashi' ? D.rashiName || 'RASHI' : 'TOSAFOT',
      '',
      prefs.translationLang === 'he' ? c.dh : c.en || '',
      ci + 1 + ' / ' + list.length,
      c.en ? null : 'No open translation for this comment yet.',
      [],
      prefs.translationLang === 'en' ? c.enCredit : null,
      'commentary'
    );
    addDrawings(c.pics);
    if (prefs.barOpen) R.xlation.style.display = '';
    if (first && scroll !== false)
      first.scrollIntoView({ block: 'center', behavior: smoothScroll() });
  }
  // move to the previous or next item in whatever the strip is showing
  function stepStrip(dir) {
    focusedWord = null;
    if (curView.type === 'rashi' || curView.type === 'tosafot') {
      showComment(curView.type, curView.idx + dir, true);
    } else if (prefs.navMode === 'words') {
      wordIdx += dir;
      renderWordView(true);
    } else if (DEFMARKS[D.id] && DEFMARKS[D.id].ranges) {
      goRange((activeRangeId === null ? 0 : activeRangeId) + dir);
    } else {
      var n = D.translations.length;
      if (!n) return;
      do {
        prefs.xi = (((prefs.xi + dir) % n) + n) % n;
      } while (
        prefs.navMode === 'markup' &&
        segmentCategories(D.translations[prefs.xi]).length === 0 &&
        prefs.xi !== curView.idx
      );
      savePrefs();
      renderXlation(true);
    }
  }
  function goRange(ri) {
    var defaults = DEFMARKS[D.id];
    if (!defaults || !defaults.ranges || !defaults.ranges.length) return;
    ri = ((ri % defaults.ranges.length) + defaults.ranges.length) % defaults.ranges.length;
    var key = defaults.ranges[ri].start;
    var index = tokens.findIndex(function (tk) {
      return tk.key === key;
    });
    if (index < 0) return;
    var segment = translationIndexAt(index);
    if (segment >= 0) prefs.xi = segment;
    focusedWord = key;
    // renderXlation reads this one, so w/o it next/prev never moves on dapim that only have ranges
    activeRangeId = ri;
    savePrefs();
    renderXlation(true);
  }
  function commentaryClick(e) {
    var w = e.target.closest ? e.target.closest('.cw') : null;
    if (!w || !w.dataset.src) return;
    showComment(w.dataset.src, +w.dataset.ci, false);
  }
  if (R.colRashi) R.colRashi.addEventListener('click', commentaryClick);
  if (R.colTosafot) R.colTosafot.addEventListener('click', commentaryClick);
  if (R.dafBottom) R.dafBottom.addEventListener('click', commentaryClick);
  if (R.topRashi) R.topRashi.addEventListener('click', commentaryClick);
  if (R.topTosafot) R.topTosafot.addEventListener('click', commentaryClick);
  R.xlPrev.addEventListener('click', function () {
    stepStrip(-1);
  });
  R.xlNext.addEventListener('click', function () {
    stepStrip(1);
  });
  R.xlExpand.addEventListener('click', function () {
    var expanded = R.xlation.classList.toggle('xlation-expanded');
    R.xlExpand.setAttribute('aria-expanded', String(expanded));
    R.xlExpand.textContent = expanded ? 'Less' : moreLabel();
  });

  function updateNav() {
    offerExport();
    if (R.railDaf) R.railDaf.textContent = D.dafEn;
    if (R.mobileAmudLabel) R.mobileAmudLabel.textContent = D.dafEn;
    var shown = window.IYUN_DISPLAY?.title(currentTractate()) || currentTractate();
    if ($('topDafName')) $('topDafName').textContent = shown;
    document.title = shown + ' ' + D.dafEn + ' · Iyun';
    window.ccDaf = { t: D.masechetEn === 'Berachot' ? 'Berakhot' : D.masechetEn, d: D.dafEn, rashi: !!(D.rashi && D.rashi.length), tosafot: !!(D.tosafot && D.tosafot.length), vilna: traditionalOn() && !isReadingMode() };
    document.dispatchEvent(new CustomEvent('cc:daf', { detail: window.ccDaf }));
    if (R.dafPicker) R.dafPicker.value = D.id;
    var first = curIdx === 0,
      last = curIdx === DAFS.length - 1;
    [R.railPrev, R.navPrev, R.mobilePrev].forEach(function (b) {
      if (b) b.disabled = first;
    });
    [R.railNext, R.navNext, R.mobileNext].forEach(function (b) {
      if (b) b.disabled = last;
    });
  }
  // the note under the markup bar says how much of this daf has a preset
  function updateAnnotationHint(status) {
    var hint = $('annotationHint');
    if (!hint) return;
    var ai = window.IYUN_AI_CHECK && window.IYUN_AI_CHECK[D.id];
    hint.textContent =
      status === 'draft'
        ? ai
          ? 'Shakla v’Tarya: draft for this daf. ' +
            ai.actor +
            (ai.verdict === 'agrees'
              ? ' checked it and agreed'
              : ' checked it and flagged problems') +
            ', but no person has reviewed it yet.'
          : 'Shakla v’Tarya: complete draft for this daf; labels await editorial review.'
        : status === 'reviewed'
          ? 'Shakla v’Tarya: reviewed preset for this daf.'
          : 'Shakla v’Tarya: no preset for this daf yet. Manual marking is available.';
    if (status) return;
    var cues = D.translations.filter(function (t) {
      return t._range && t._alignment >= 0.8 && window.IYUN_ARGUMENT_CUES.classify(t.en);
    }).length;
    if (cues)
      hint.textContent =
        'Shakla v’Tarya: no complete preset. ' +
        cues +
        ' aligned English argument cues appear in the translation strip; these identify only the opening move of a line and need Hebrew review.';
    if (Object.keys(hebrewCueByKey).length)
      hint.textContent +=
        ' Dotted Hebrew terms show literal discourse cues, not full argument ranges.';
  }
  // keeps the address bar on the amud we are showing (reload used to land on the old one), b/c the first load rewrites the entry and every step after that adds one, so back returns to the amud you came from
  var urlMode = 'replace';
  // the address bar carries the phrase the reader picked (?phrase=3 is the 3rd range), so the link can be shared and a reload keeps it, and the number is the one in the strip's "3 / 14" counter
  function syncPhraseUrl(num) {
    if (!window.history || !history.replaceState || urlMode === 'none' || !(num > 0)) return;
    var u = new URL(window.location.href);
    // a daf with a draft map has two numberings: the phrase is the translation segment (what everyone gets), the range is the draft map's own range, kept so a reload lights the same words
    var rangeNum = DEFMARKS[D.id] && activeRangeId !== null ? String(activeRangeId + 1) : null;
    if (
      u.searchParams.get('phrase') === String(num) &&
      u.searchParams.get('range') === rangeNum
    )
      return;
    u.searchParams.set('phrase', String(num));
    if (rangeNum) u.searchParams.set('range', rangeNum);
    else u.searchParams.delete('range');
    history.replaceState(null, '', u);
  }
  function syncUrl() {
    if (!window.history || !history.replaceState || urlMode === 'none') return;
    var now = window.IYUN_DAF_NOW(),
      u = new URL(window.location.href);
    if (u.searchParams.get('tractate') === now.name && u.searchParams.get('daf') === now.daf)
      return;
    u.searchParams.set('tractate', now.name);
    u.searchParams.set('daf', now.daf);
    u.searchParams.delete('phrase'); // a phrase number only means something on its own daf
    u.searchParams.delete('range');
    if (urlMode === 'push') history.pushState(null, '', u);
    else history.replaceState(null, '', u);
  }
  // back / forward land on the amud in the address bar
  window.addEventListener('popstate', function () {
    var want = new URLSearchParams(window.location.search).get('daf');
    if (!want) return;
    var id = (window.IYUN_DAF_PREFIX || '') + want;
    for (var i = 0; i < DAFS.length; i++) {
      if (DAFS[i].id !== id) continue;
      if (i !== curIdx) loadDaf(i, 'none');
      else navigationGeneration++;
      return;
    }
  });
  function loadDaf(idx, mode) {
    idx = Math.max(0, Math.min(DAFS.length - 1, idx));
    var generation = ++navigationGeneration, requestedMode = mode || urlMode;
    function render() {
      if (generation !== navigationGeneration) return false;
      var previousMode = urlMode;
      urlMode = requestedMode;
      try { renderLoadedDaf(idx); } finally { urlMode = previousMode; }
      return true;
    }
    if (!dafStore || dafStore.isLoaded(idx)) return Promise.resolve(render());
    return dafStore.ensure(idx).then(render, function () {
      if (generation !== navigationGeneration) return false;
      if (R.dafPicker) R.dafPicker.value = D.id;
      if (requestedMode === 'none') {
        var previousMode = urlMode;
        urlMode = 'replace';
        try { syncUrl(); } finally { urlMode = previousMode; }
      }
      showToast('This daf could not be loaded. Try again when connected.');
      return false;
    });
  }
  function renderLoadedDaf(idx) {
    focusedWord = null;
    curIdx = Math.max(0, Math.min(DAFS.length - 1, idx));
    D = DAFS[curIdx];
    prefs.curDaf = D.id;
    prefs.xi = 0;
    savePrefs();
    var status = window.IYUN_ANNOTATION_STATUS && window.IYUN_ANNOTATION_STATUS[D.id];
    renderCats();
    tokenize();
    mapSegments();
    buildRangeLookup();
    seedDefaultMarks();
    hebrewCueByKey = DEFMARKS[D.id] ? {} : window.IYUN_ARGUMENT_CUES.hebrewMarkers(tokens);
    loadSuggested();
    loadNikudLayer();
    updateAnnotationHint(status);
    activeRangeId = DEFMARKS[D.id] && DEFMARKS[D.id].ranges ? 0 : null;
    selectedRangeIds = activeRangeId === null ? [] : [activeRangeId];
    renderHead();
    renderDaf();
    renderXlation(false);
    updateQuickSettings();
    if (prefs.navMode === 'words') {
      wordIdx = 0;
      renderWordView(false);
    }
    applyBars();
    updateNav();
    syncUrl();
    placeAmudBar();
    clearSearchHits();
    loadNotes();
    updateBookmarkBtn();
    R.reader = R.reader || document.querySelector('.reader');
    if (R.reader) R.reader.scrollTop = 0;
    // on a phone (and in reading mode) the whole window scrolls, not .reader, so a new amud has to go back to the top there too or it opens halfway down
    var page = document.scrollingElement || document.documentElement;
    if (isReadingMode() || page.scrollTop) window.scrollTo(0, 0);
    // reading-progress.js listens for this to save the resume spot + time the amud
    window.dispatchEvent(new CustomEvent('iyun:daf', { detail: { id: D.id, daf: D.dafEn } }));
  }

  function applyPrefs() {
    document.documentElement.setAttribute('data-theme', prefs.theme);
    document.body.classList.toggle('control-hidden', prefs.controlHidden);
    applyTextSizes();
    syncNikud();
    if (R.punct) R.punct.checked = prefs.punct !== false;
    if (R.suggest) R.suggest.checked = !!prefs.suggested;
    if (R.punctPartsRow) R.punctPartsRow.hidden = !prefs.suggested;
    if (R.partCommas) R.partCommas.checked = layerPrefs.commas;
    if (R.partEnds) R.partEnds.checked = layerPrefs.ends;
    if (R.partQuotes) R.partQuotes.checked = layerPrefs.quotes;
    if (R.nikudLayer) R.nikudLayer.checked = layerPrefs.nikud;
    if (R.abbrevHelp) R.abbrevHelp.checked = layerPrefs.abbreviations;
    R.showRashi.checked = prefs.showRashi;
    R.showTosafot.checked = prefs.showTosafot;
    if (R.showMargins) R.showMargins.checked = prefs.showMargins;
    R.mainSize.value = prefs.mainSize;
    R.commSize.value = prefs.commSize;
    R.theme.value = prefs.theme;
    R.controlToggle.setAttribute('aria-expanded', prefs.controlHidden ? 'false' : 'true');
    document.body.classList.toggle('square-commentary', !prefs.rashiFont);
    document.body.classList.toggle('full-daf-view', prefs.dafView === 'full');
    R.xlText.style.setProperty('--translation-size', prefs.translationSize + 'px');
  }
  // the folio is scaled down to fit, so its sizes are printed page sizes reading mode isnt scaled, thats why it uses a bit less + never goes under 18px/16px
  function applyTextSizes() {
    var reading = isReadingMode();
    document.body.classList.toggle('reading-mode', reading);
    var readBtn = $('readModeBtn');
    if (readBtn) readBtn.setAttribute('aria-pressed', reading ? 'true' : 'false');
    var main = reading ? Math.max(18, prefs.mainSize - 2) : prefs.mainSize;
    var comm = reading ? Math.max(16, prefs.commSize - 3) : prefs.commSize;
    R.colMain.style.fontSize = main + 'px';
    R.colRashi.style.fontSize = comm + 'px';
    R.colTosafot.style.fontSize = comm + 'px';
    R.topRashi.style.fontSize = comm + 'px';
    R.topTosafot.style.fontSize = comm + 'px';
  }
  function setReadingMode(on) {
    prefs.readingMode = on ? 'on' : 'off';
    prefs.readingOffNarrow = !on && window.innerWidth <= 900;
    savePrefs();
    applyTextSizes();
    updateDafScale();
    updateQuickSettings();
    renderDaf();
    placeAmudBar();
  }

  // small settings panel, same as the bottom tray on the public reader
  var quick = $('quickSettings'),
    quickToggle = $('quickToggle');
  function updateQuickSettings() {
    [
      ['qsDafView', !isReadingMode() && prefs.dafView === 'daf'],
      ['qsFullView', !isReadingMode() && prefs.dafView === 'full'],
      ['qsReading', isReadingMode()],
      ['qsEnglish', prefs.translationLang === 'en'],
      ['qsHebrew', prefs.translationLang === 'he'],
      ['qsWords', prefs.navMode === 'words'],
      ['qsPhrases', prefs.navMode === 'phrases'],
      ['qsMarkup', prefs.navMode === 'markup'],
      ['qsRashi', prefs.rashiFont],
      ['qsVowels', prefs.nikud],
    ].forEach(function (item) {
      $(item[0]).classList.toggle('active', item[1]);
      $(item[0]).setAttribute('aria-pressed', item[1] ? 'true' : 'false'); // so screen readers get the state too
    });
  }
  quickToggle.addEventListener('click', function () {
    var open = quick.hidden;
    quick.hidden = !open;
    document.body.classList.toggle('quick-open', open);
    quickToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
  });
  function changePageSize(delta) {
    prefs.mainSize = Math.max(18, Math.min(34, prefs.mainSize + delta));
    prefs.commSize = Math.max(12, Math.min(22, prefs.commSize + delta));
    savePrefs();
    applyPrefs();
    renderDaf();
  }
  $('qsSmaller').addEventListener('click', function () {
    changePageSize(-1);
  });
  $('qsLarger').addEventListener('click', function () {
    changePageSize(1);
  });
  [
    ['qsDafView', 'daf'],
    ['qsFullView', 'full'],
  ].forEach(function (item) {
    $(item[0]).addEventListener('click', function () {
      prefs.dafView = item[1];
      prefs.readingMode = 'off';
      prefs.readingOffNarrow = window.innerWidth <= 900;
      savePrefs();
      applyPrefs();
      updateDafScale();
      updateQuickSettings();
      renderDaf();
      placeAmudBar();
    });
  });
  $('qsReading').addEventListener('click', function () {
    setReadingMode(true);
  });
  if ($('readModeBtn'))
    $('readModeBtn').addEventListener('click', function () {
      setReadingMode(!isReadingMode());
    });
  [
    ['qsTextSmaller', -1],
    ['qsTextLarger', 1],
  ].forEach(function (item) {
    $(item[0]).addEventListener('click', function () {
      prefs.translationSize = Math.max(12, Math.min(24, prefs.translationSize + item[1]));
      savePrefs();
      applyPrefs();
    });
  });
  [
    ['qsEnglish', 'en'],
    ['qsHebrew', 'he'],
  ].forEach(function (item) {
    $(item[0]).addEventListener('click', function () {
      prefs.translationLang = item[1];
      savePrefs();
      updateQuickSettings();
      if (curView.type === 'rashi' || curView.type === 'tosafot')
        showComment(curView.type, curView.idx, false);
      else if (prefs.navMode === 'words') renderWordView(false);
      else renderXlation(false);
    });
  });
  [
    ['qsWords', 'words'],
    ['qsPhrases', 'phrases'],
    ['qsMarkup', 'markup'],
  ].forEach(function (item) {
    $(item[0]).addEventListener('click', function () {
      prefs.navMode = item[1];
      savePrefs();
      updateQuickSettings();
      if (prefs.navMode === 'words') renderWordView(false);
      else {
        focusedWord = null;
        renderXlation(false);
      }
    });
  });
  $('qsRashi').addEventListener('click', function () {
    prefs.rashiFont = !prefs.rashiFont;
    savePrefs();
    applyPrefs();
    updateQuickSettings();
    renderDaf();
  });
  $('qsVowels').addEventListener('click', function () {
    prefs.nikud = !prefs.nikud;
    savePrefs();
    applyPrefs();
    updateQuickSettings();
    renderHead();
    renderDaf();
  });

  if (R.dafPicker) {
    DAFS.forEach(function (d) {
      // a daf that opens a chapter says so, from the daf's own perek data (not every tractate has it filled in yet)
      var opens = d.perekFirstWord || d.perekOpening ? ' · new chapter: ' + strip(d.perekFirstWord || d.perekOpening) : '';
      var o = el('option', null, D.masechetEn + ' ' + d.dafEn + opens);
      o.value = d.id;
      R.dafPicker.appendChild(o);
    });
    R.dafPicker.addEventListener('change', function () {
      for (var k = 0; k < DAFS.length; k++) {
        if (DAFS[k].id === R.dafPicker.value) {
          loadDaf(k);
          break;
        }
      }
    });
  }
  if (R.navPrev)
    R.navPrev.addEventListener('click', function () {
      loadDaf(curIdx - 1);
    });
  if (R.navNext)
    R.navNext.addEventListener('click', function () {
      loadDaf(curIdx + 1);
    });
  if (R.railPrev)
    R.railPrev.addEventListener('click', function () {
      loadDaf(curIdx - 1);
    });
  if (R.railNext)
    R.railNext.addEventListener('click', function () {
      loadDaf(curIdx + 1);
    });
  if (R.mobilePrev)
    R.mobilePrev.addEventListener('click', function () {
      loadDaf(curIdx - 1);
    });
  if (R.mobileNext)
    R.mobileNext.addEventListener('click', function () {
      loadDaf(curIdx + 1);
    });
  function currentTractate() {
    return window.IYUN_TRACTATE || 'Berakhot';
  }
  function tractateNamesForJump() {
    var names = ['Berakhot'],
      picker = $('tractatePicker');
    if (picker)
      Array.prototype.forEach.call(picker.options, function (o) {
        if (names.indexOf(o.value) < 0) names.push(o.value);
      });
    return names;
  }
  // errors only go in the line under the box (its aria-live), not in a browser bubble too
  function jumpMessage(text) {
    var msg = $('dafJumpMsg');
    if (msg) msg.textContent = text || '';
    if (text) R.dafJump.setAttribute('aria-invalid', 'true');
    else R.dafJump.removeAttribute('aria-invalid');
  }
  // a daf in the open tractate loads in place, any other tractate is a new page load b/c dafs only holds the tractate thats open (why "Berakhot 2a" used to open shabbat 2a)
  function runDafJump() {
    if (!R.dafJump || !window.IYUN_DAF_JUMP) return;
    var parsed = window.IYUN_DAF_JUMP.parseDafJump(R.dafJump.value, {
      tractates: tractateNamesForJump(),
      current: currentTractate(),
    });
    if (!parsed) return jumpMessage('Try a cite like Shabbat 10a, Berakhot 2b or שבת י.');
    if (parsed.error) return jumpMessage(parsed.error);
    jumpMessage('');
    if (parsed.tractate !== currentTractate()) {
      if (window.innerWidth <= 900) {
        prefs.controlHidden = true; // so the new page doesnt open under the panel on a phone
        savePrefs();
      }
      window.location.href =
        'gemara.html?tractate=' +
        encodeURIComponent(parsed.tractate) +
        '&daf=' +
        encodeURIComponent(parsed.daf);
      return;
    }
    for (var i = 0; i < DAFS.length; i++) {
      if (DAFS[i].dafEn === parsed.daf) {
        if (i !== curIdx) loadDaf(i);
        R.dafJump.blur();
        // phone: the control center covers the page so close it to show the daf
        if (window.innerWidth <= 900 && !prefs.controlHidden) R.controlToggle.click();
        return;
      }
    }
    jumpMessage(parsed.tractate + ' ' + parsed.daf + ' is missing from this edition.');
  }
  // opens the control center if it is closed, then puts the cursor in the jump box
  function openDafJump() {
    if ($('readerMenuToggle')) return $('readerMenuToggle').click(); // the j key opens the library, as the daf button does
    if (!R.dafJump) return;
    if (prefs.controlHidden) R.controlToggle.click();
    R.dafJump.focus();
    R.dafJump.select();
  }
  if ($('jumpBtn'))
    $('jumpBtn').addEventListener('click', function () {
      // phone: the gear is hidden so the same button closes the panel again
      if (window.innerWidth <= 900 && !prefs.controlHidden) R.controlToggle.click();
      else openDafJump();
    });
  if (R.dafJump)
    R.dafJump.addEventListener('input', function () {
      jumpMessage('');
    });
  if (R.dafJumpGo) R.dafJumpGo.addEventListener('click', runDafJump);
  if (R.dafJump)
    R.dafJump.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        runDafJump();
      }
    });
  R.showRashi.addEventListener('change', function () {
    prefs.showRashi = R.showRashi.checked;
    savePrefs();
    renderDaf();
  });
  R.showTosafot.addEventListener('change', function () {
    prefs.showTosafot = R.showTosafot.checked;
    savePrefs();
    renderDaf();
  });
  if (R.showMargins)
    R.showMargins.addEventListener('change', function () {
      prefs.showMargins = R.showMargins.checked;
      savePrefs();
      renderDaf();
    });
  R.nikud.addEventListener('change', function () {
    prefs.nikud = R.nikud.checked;
    savePrefs();
    renderHead();
    renderDaf();
  });
  // punctuation is just added commas/periods on top of the plain text so let ppl turn it off
  if (R.punct)
    R.punct.addEventListener('change', function () {
      prefs.punct = R.punct.checked;
      savePrefs();
      renderDaf();
    });
  if (R.suggest)
    R.suggest.addEventListener('change', function () {
      prefs.suggested = R.suggest.checked;
      if (R.punctPartsRow) R.punctPartsRow.hidden = !prefs.suggested;
      savePrefs();
      loadSuggested();
      renderDaf();
    });
  // layers: each switch is independent and remembered on this device
  [['partCommas', 'commas'], ['partEnds', 'ends'], ['partQuotes', 'quotes'], ['nikudLayer', 'nikud'], ['abbrevHelp', 'abbreviations']].forEach(function (pair) {
    var box = R[pair[0]];
    if (!box || !LAYERS) return;
    box.addEventListener('change', function () {
      layerPrefs[pair[1]] = box.checked;
      LAYERS.savePrefs(layerPrefs);
      if (pair[1] === 'nikud') loadNikudLayer();
      renderDaf();
    });
  });
  R.mainSize.addEventListener('input', function () {
    prefs.mainSize = +R.mainSize.value;
    applyTextSizes();
    savePrefs();
  });
  R.mainSize.addEventListener('change', function () {
    renderDaf();
  });
  R.commSize.addEventListener('input', function () {
    prefs.commSize = +R.commSize.value;
    applyTextSizes();
    savePrefs();
  });
  R.commSize.addEventListener('change', function () {
    renderDaf();
  });
  R.theme.addEventListener('change', function () {
    prefs.theme = R.theme.value;
    window.IYUN_SHELL?.pickReaderTheme(prefs.theme);
    document.documentElement.setAttribute('data-theme', prefs.theme);
    savePrefs();
  });
  R.controlToggle.addEventListener('click', function () {
    prefs.controlHidden = !prefs.controlHidden;
    document.body.classList.toggle('control-hidden', prefs.controlHidden);
    R.controlToggle.setAttribute('aria-expanded', prefs.controlHidden ? 'false' : 'true');
    updateDafScale();
    renderDaf();
    savePrefs();
  });
  $('qsControl').addEventListener('click', function () {
    R.controlToggle.click();
  });
  // phone only, the panel is full screen so it needs its own way out
  function closeControls() {
    if (!prefs.controlHidden) R.controlToggle.click();
    var back = $('jumpBtn');
    if (back && back.offsetParent) back.focus();
    else if (quickToggle && quickToggle.offsetParent) quickToggle.focus();
    else R.controlToggle.focus();
  }
  if ($('controlClose')) $('controlClose').addEventListener('click', closeControls);
  $('qsBookmark').addEventListener('click', function () {
    $('bookmarkBtn').click();
  });

  var LS_BM = 'iyun.daf.bm',
    LS_NOTES = 'iyun.daf.notes';
  var bookmarks = readStored(LS_BM) || [];
  var noteField = null;
  var sEl = {
    btn: $('searchBtn'),
    overlay: $('searchOverlay'),
    input: $('searchInput'),
    close: $('searchClose'),
    results: $('searchResults'),
    bmBtn: $('bookmarkBtn'),
    bmList: $('bmList'),
    notes: $('notes'),
  };
  function normHeb(s) {
    return (s || '').replace(NIKUD_RE, '').replace(/["'׳״]/g, '');
  }

  // the text without vowels but with the marks of its abbreviations (א"ר), and where each letter of normHeb() of it stands, so a match is cut from the text as printed
  function shownHeb(s) {
    var shown = (s || '').replace(NIKUD_RE, ''),
      norm = '',
      map = [];
    for (var i = 0; i < shown.length; i++)
      if (!/["'׳״]/.test(shown[i])) {
        norm += shown[i];
        map.push(i);
      }
    map.push(shown.length);
    return { shown: shown, norm: norm, map: map };
  }

  // search covers the open tractate (from data already loaded) or every tractate (prebuilt index in daf-search.js, only loads the first time it is used), and the results are a listbox that works w/ arrows + enter (search-list.js)
  var searchList = $('searchList'),
    searchStatus = $('searchStatus'),
    scopeAll = prefs.searchScope === 'all',
    searchRun = 0, // bumped on every search so a slow answer for an old query gets ignored
    allResult = null;
  var listbox =
    window.IYUN_SEARCH_LIST && sEl.input && searchList
      ? window.IYUN_SEARCH_LIST.attach(sEl.input, searchList, { label: 'Search results' })
      : null;
  function openSearch() {
    if (!sEl.overlay) return;
    sEl.overlay.hidden = false;
    updateScope();
    sEl.input.focus();
    sEl.input.select();
    if (!sEl.input.value.trim()) showSearchHint();
  }
  function closeSearch() {
    if (!sEl.overlay || sEl.overlay.hidden) return;
    sEl.overlay.hidden = true;
    if ($('searchBtn')) $('searchBtn').focus(); // otherwise focus falls back to the top of the page
  }
  function showSearchHint() {
    searchList.innerHTML = '';
    searchStatus.textContent = scopeAll
      ? 'Type Hebrew to search every tractate. Whole words match, with or without letters like ו or ב in front.'
      : 'Type Hebrew to search the whole tractate.';
    if (listbox) listbox.reset();
  }
  var herePlaceholder = null;
  function updateScope() {
    var here = $('scopeHere'),
      all = $('scopeAll');
    // daf-loader.js names the tractate in the placeholder, so keep that for "this tractate"
    if (herePlaceholder === null) herePlaceholder = sEl.input.placeholder;
    sEl.input.placeholder = scopeAll
      ? 'Search every tractate: Gemara, Rashi, Tosafos…'
      : herePlaceholder;
    if (here) here.setAttribute('aria-pressed', scopeAll ? 'false' : 'true');
    if (all) all.setAttribute('aria-pressed', scopeAll ? 'true' : 'false');
  }
  function setScope(toAll) {
    scopeAll = toAll;
    prefs.searchScope = toAll ? 'all' : 'here';
    savePrefs();
    updateScope();
    runSearch();
    sEl.input.focus();
  }
  // daf-search.js only loads once someone searches every tractate
  var dafSearchLoading = null;
  function loadDafSearch() {
    if (window.IYUN_DAF_SEARCH) return Promise.resolve(window.IYUN_DAF_SEARCH);
    if (!dafSearchLoading)
      dafSearchLoading = new Promise(function (resolve, reject) {
        var tag = document.createElement('script');
        tag.src = 'daf-search.js';
        tag.onload = function () {
          resolve(window.IYUN_DAF_SEARCH);
        };
        tag.onerror = function () {
          dafSearchLoading = null;
          reject(new Error('Could not load the search index.'));
        };
        document.head.appendChild(tag);
      });
    return dafSearchLoading;
  }
  var searchTimer;
  var HERE_PAGE = 80;
  function runSearch(from) {
    // from: how many matches are on the list already, for "Show more results"
    from = Number(from) || 0;
    var raw = sEl.input.value.trim(),
      run = ++searchRun;
    if (allResult) allResult.cancel(); // stop the old search's file loop right away
    allResult = null;
    if (normHeb(raw).length < 2) return showSearchHint();
    if (scopeAll) return runSearchAll(raw, run);
    if (dafStore && !dafStore.allLoaded()) {
      searchStatus.textContent = 'Loading tractate for search…';
      searchList.innerHTML = '';
      dafStore.all().then(function () { if (run === searchRun) runSearch(); }, function () {
        if (run === searchRun) searchStatus.textContent = 'Tractate search could not load. Try again when connected.';
      });
      return;
    }
    var q = normHeb(raw);
    var hits = [],
      MAX = from + HERE_PAGE + 1; // one more than is shown tells whether there are more
    for (var i = window.ccScopeDaf ? curIdx : 0; i < (window.ccScopeDaf ? curIdx + 1 : DAFS.length) && hits.length < MAX; i++) {
      var d = DAFS[i];
      var fields = [['GEMARA', (d.mishnah ? d.mishnah + ' ' : '') + d.gemara]];
      d.rashi.forEach(function (c) {
        fields.push(['RASHI', c.dh + ' ' + c.text]);
      });
      d.tosafot.forEach(function (c) {
        fields.push(['TOSAFOT', c.dh + ' ' + c.text]);
      });
      for (var f = 0; f < fields.length && hits.length < MAX; f++) {
        var idx = normHeb(fields[f][1]).indexOf(q);
        if (idx >= 0) hits.push({ dafIdx: i, id: d.id, src: fields[f][0], text: fields[f][1], idx: idx });
      }
    }
    var more = hits.length === MAX;
    if (more) hits.pop();
    renderResults(hits, q, from, more);
  }
  function renderResults(hits, q, from, more) {
    if (!from) searchList.innerHTML = '';
    else if (searchList.querySelector('.sr-more')) searchList.querySelector('.sr-more').remove();
    searchStatus.textContent = hits.length
      ? hits.length + (more ? '+' : '') + ' match' + (hits.length > 1 ? 'es' : '')
      : /[A-Za-z]/.test(searchBoxText()) && !/[\u0590-\u05FF]/.test(searchBoxText())
        ? 'No matches. This search reads the Hebrew text (Gemara, Rashi, Tosafos), so try Hebrew letters. The search on the home page also reads the English.'
        : 'No matches.';
    var frag = document.createDocumentFragment();
    hits.slice(from).forEach(function (h) {
      var t = shownHeb(h.text),
        at = t.map[h.idx],
        end = t.map[h.idx + q.length - 1] + 1,
        s = t.map[Math.max(0, h.idx - 28)],
        e = t.map[Math.min(t.norm.length, h.idx + q.length + 34)];
      var item = resultItem(shownLabel(h.id), h.src, {
        before: (s > 0 ? '…' : '') + t.shown.slice(s, at),
        match: t.shown.slice(at, end),
        after: t.shown.slice(end, e) + (e < t.shown.length ? '…' : ''),
      });
      item.addEventListener('click', function () {
        closeSearch();
        loadDaf(h.dafIdx).then(function (ok) {
          if (ok) setTimeout(function () { if (D.id === h.id) applySearchHits(q); }, 60);
        });
      });
      frag.appendChild(item);
    });
    if (more) {
      var next = el('div', 'sr-item sr-more', 'Show more results');
      next.setAttribute('role', 'option');
      next.addEventListener('click', function () {
        runSearch(hits.length);
      });
      frag.appendChild(next);
    }
    searchList.appendChild(frag);
    if (listbox) {
      if (from) listbox.refresh();
      else listbox.reset();
    }
  }
  // one hit in the list, text goes in w/ textContent so nothing in the data can turn into markup
  function resultItem(label, source, snip, lang) {
    var item = el('div', 'sr-item');
    item.setAttribute('role', 'option');
    var head = el('div', 'sr-head');
    head.appendChild(el('span', 'sr-daf', label));
    head.appendChild(el('span', 'sr-src', source.replace('TOSAFOT', 'TOSAFOS'))); // named as over the column
    item.appendChild(head);
    var text = el('div', 'sr-snip');
    if (lang === 'en') text.dir = 'ltr';
    text.lang = lang || 'he';
    text.appendChild(document.createTextNode(snip.before));
    text.appendChild(el('mark', null, snip.match));
    text.appendChild(document.createTextNode(snip.after));
    item.appendChild(text);
    return item;
  }
  function runSearchAll(raw, run) {
    searchList.innerHTML = '';
    searchStatus.textContent = 'Searching every tractate…';
    loadDafSearch()
      .then(function (S) {
        return S.search(raw);
      })
      .then(function (result) {
        if (run !== searchRun) return;
        allResult = result;
        // an english-letter query that is a known word was searched as hebrew; mark and link with the hebrew
        allAsked = result.asked || '';
        return showMoreAll(result.query || raw, run, true);
      })
      .catch(function () {
        if (run !== searchRun) return;
        searchStatus.textContent =
          'The search index for all tractates is not available. Searching this tractate works without it.';
      });
  }
  // each step checks at most ALL_BUDGET places, so a phrase w/ few hits stops + asks before it reads much more of the index
  var ALL_PAGE = 30,
    ALL_BUDGET = 600;
  var allAsked = '';
  function searchBoxText() {
    return ($('searchInput') && $('searchInput').value.trim()) || '';
  }
  function countText(result, shown) {
    var text = shown
      ? shown + (result.done ? '' : '+') + ' match' + (shown > 1 ? 'es' : '') + ' across the Talmud'
      : result.done
        ? 'No matches in any tractate.'
        : 'No matches yet';
    if (!result.done)
      text += '. Searched ' + result.scanned + ' of ' + result.candidates + ' places.';
    if (allAsked) text = 'Searching for ' + result.query + ' (“' + allAsked + '”). ' + text;
    else if (!shown && result.done && /^[\x20-\x7e]+$/.test(searchBoxText()))
      text +=
        ' The Talmud text is Hebrew, so search in Hebrew letters, or try a well known word such as “shema” or “shabbat”.';
    return text;
  }
  function showMoreAll(raw, run, first) {
    var result = allResult;
    return result
      .more(ALL_PAGE, {
        budget: ALL_BUDGET,
        onProgress: function (scanned, total) {
          if (run === searchRun)
            searchStatus.textContent = 'Searching… ' + scanned + ' of ' + total + ' places';
        },
      })
      .then(function (hits) {
        if (run !== searchRun) return;
        var oldMore = searchList.querySelector('.sr-more');
        if (oldMore) oldMore.remove();
        hits.forEach(function (h) {
          var item = resultItem(
            (window.IYUN_DISPLAY ? window.IYUN_DISPLAY.title(h.tractate) : h.tractate) + ' ' + h.daf,
            h.source + (h.lang === 'en' ? ' (English)' : ''),
            h.snippet,
            h.lang
          );
          item.addEventListener('click', function () {
            openAllHit(h, raw);
          });
          searchList.appendChild(item);
        });
        var shown = searchList.querySelectorAll('.sr-item').length;
        searchStatus.textContent = countText(result, shown);
        if (!result.done) {
          // a full page = probably more hits, a short one = the budget ran out first
          var more = el(
            'div',
            'sr-item sr-more',
            hits.length >= ALL_PAGE ? 'Show more results' : 'Keep searching'
          );
          more.setAttribute('role', 'option');
          more.addEventListener('click', function () {
            more.textContent = 'Loading…';
            showMoreAll(raw, run, false);
          });
          searchList.appendChild(more);
        }
        if (listbox) {
          if (first) listbox.reset();
          else listbox.refresh();
        }
      });
  }
  // a hit in the open tractate loads in place, anything else opens that tractate at the daf
  function openAllHit(h, raw) {
    if (h.tractate === currentTractate()) {
      for (var i = 0; i < DAFS.length; i++) {
        if (DAFS[i].dafEn === h.daf) {
          closeSearch();
          loadDaf(i).then(function (ok) {
            if (ok) setTimeout(function () { if (D.dafEn === h.daf) applySearchHits(normHeb(raw)); }, 60);
          });
          return;
        }
      }
    }
    window.location.href = window.IYUN_DAF_SEARCH.href(h, raw);
  }
  var hitQuery = ''; // the phrase thats currently marked on the page
  function clearSearchHits() {
    hitQuery = '';
    Array.prototype.forEach.call(document.querySelectorAll('.search-hit'), function (w) {
      w.classList.remove('search-hit');
    });
  }
  function applySearchHits(q, keepScroll) {
    clearSearchHits();
    if (!q) return;
    hitQuery = q;
    var qw = q.split(/\s+/).filter(function (x) {
      return x.length >= 2;
    });
    var first = null;
    [R.colMain, R.colRashi, R.colTosafot, R.dafBottom, R.topRashi, R.topTosafot].forEach(
      function (col) {
        if (!col) return;
        Array.prototype.forEach.call(col.querySelectorAll('.w, .cw'), function (w) {
          var t = normHeb(w.textContent);
          if (
            t &&
            qw.some(function (x) {
              return t.indexOf(x) >= 0;
            })
          ) {
            w.classList.add('search-hit');
            if (!first) first = w;
          }
        });
      }
    );
    if (first && !keepScroll) first.scrollIntoView({ block: 'center', behavior: smoothScroll() });
  }

  function syncBookmarks() {
    var s = readStored(LS_BM);
    if (Array.isArray(s)) bookmarks = s;
  }
  function showStoredBookmarks() {
    syncBookmarks();
    renderBookmarks();
    updateBookmarkBtn();
  }
  window.addEventListener('storage', function (ev) {
    if (ev.key === LS_BM) showStoredBookmarks();
    // highlights and marks made in another tab show here too
    else if (ev.key === LS_HL) {
      allHl = readStored(LS_HL) || {};
      paintHighlights();
    } else if (ev.key === LS_MARK) {
      allMarks = readStored(LS_MARK) || {};
      paintMarks();
    }
  });
  // a page brought back by the back button got no storage events while it was away
  window.addEventListener('pageshow', function (ev) {
    if (!ev.persisted) return;
    allHl = readStored(LS_HL) || {};
    allMarks = readStored(LS_MARK) || {};
    showStoredBookmarks();
    paintHighlights();
    paintMarks();
  });
  function paintHighlights() {
    var d = allHl[D.id] || {};
    Array.prototype.forEach.call(R.colMain.querySelectorAll('.w'), function (w) {
      if (d[w.dataset.key]) w.dataset.hl = d[w.dataset.key];
      else delete w.dataset.hl;
    });
  }
  // recolours the words on screen, nothing is redrawn so the reader stays where they are and an open note stays open
  function paintMarks() {
    var mk = currentMarks();
    Array.prototype.forEach.call(R.colMain.querySelectorAll('.w'), function (w) {
      var cat = catById(mk[w.dataset.key]);
      if (cat) {
        w.dataset.cat = mk[w.dataset.key];
        w.style.setProperty('--c', cat.color);
        w.style.setProperty('--fill', cat.fill || cat.color);
        w.title = cat.label;
      } else if (w.dataset.cat) {
        delete w.dataset.cat;
        w.style.removeProperty('--c');
        w.style.removeProperty('--fill');
        w.removeAttribute('title');
      }
    });
    markEdges();
    applyMode();
  }
  function isBookmarked() {
    return bookmarks.indexOf(D.id) >= 0;
  }
  function updateBookmarkBtn() {
    var on = isBookmarked();
    // the pressed state is what a screen reader says, the title is what a mouse shows
    if (sEl.bmBtn) {
      sEl.bmBtn.classList.toggle('on', on);
      sEl.bmBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
      sEl.bmBtn.setAttribute('aria-label', on ? 'Bookmarked' : 'Bookmark');
      sEl.bmBtn.title = on ? 'Bookmarked. Press to remove the bookmark' : 'Bookmark this daf';
    }
    $('qsBookmark').classList.toggle('active', on);
    $('qsBookmark').setAttribute('aria-pressed', on ? 'true' : 'false');
    $('qsBookmark').textContent = on ? 'Bookmarked' : 'Bookmark';
  }
  function toggleBookmark() {
    // other tabs may have added bookmarks since this one loaded, so merge from storage first
    syncBookmarks();
    var i = bookmarks.indexOf(D.id);
    if (i >= 0) bookmarks.splice(i, 1);
    else bookmarks.push(D.id);
    writeStored(LS_BM, bookmarks);
    // the sync record remembers removals too, so another device does not bring this bookmark back
    if (window.IYUN_PROGRESS && window.IYUN_PROGRESS.noteBookmark)
      window.IYUN_PROGRESS.noteBookmark(localStorage, 'daf', D.id, i < 0);
    renderBookmarks();
    updateBookmarkBtn();
  }
  function jumpToId(id) {
    for (var k = 0; k < DAFS.length; k++) {
      if (DAFS[k].id === id) {
        loadDaf(k);
        return;
      }
    }
    var i = id.indexOf(':'); // this bookmark is in another tractate, so switch to it
    if (i > 0) {
      var label = dafLabel(id),
        cut = label.lastIndexOf(' ');
      window.location.href =
        'gemara.html?tractate=' +
        encodeURIComponent(label.slice(0, cut)) +
        '&daf=' +
        encodeURIComponent(id.slice(i + 1));
    } else if (window.IYUN_DAF_PREFIX)
      window.location.href = 'gemara.html?tractate=Berakhot&daf=' + encodeURIComponent(id);
  }
  function renderBookmarks() {
    if (!sEl.bmList) return;
    sEl.bmList.innerHTML = '';
    if (!bookmarks.length) {
      sEl.bmList.appendChild(
        el('div', 'bm-empty', 'No bookmarks. Click the flag to add this daf.')
      );
      return;
    }
    bookmarks.forEach(function (id) {
      var row = el('div', 'bm-row');
      var go = el('button', 'bm-go', shownLabel(id));
      go.addEventListener('click', function () {
        jumpToId(id);
      });
      var del = el('button', 'bm-del', '✕');
      del.addEventListener('click', function (ev) {
        ev.stopPropagation();
        syncBookmarks();
        var i = bookmarks.indexOf(id);
        if (i >= 0) {
          bookmarks.splice(i, 1);
          writeStored(LS_BM, bookmarks);
          if (window.IYUN_PROGRESS && window.IYUN_PROGRESS.noteBookmark)
            window.IYUN_PROGRESS.noteBookmark(localStorage, 'daf', id, false);
          renderBookmarks();
          updateBookmarkBtn();
        }
      });
      row.appendChild(go);
      row.appendChild(del);
      sEl.bmList.appendChild(row);
    });
  }

  function loadNotes() {
    if (noteField) noteField.load();
  }

  if ($('scopeHere'))
    $('scopeHere').addEventListener('click', function () {
      setScope(false);
    });
  if ($('scopeAll'))
    $('scopeAll').addEventListener('click', function () {
      setScope(true);
    });
  if (sEl.btn) sEl.btn.addEventListener('click', openSearch);
  if (sEl.close) sEl.close.addEventListener('click', closeSearch);
  if (sEl.overlay)
    sEl.overlay.addEventListener('click', function (e) {
      if (e.target === sEl.overlay) closeSearch();
    });
  if (sEl.input)
    sEl.input.addEventListener('input', function () {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(function () { runSearch(); }, 120);
    });
  if (sEl.bmBtn) sEl.bmBtn.addEventListener('click', toggleBookmark);
  if (sEl.notes)
    // the stored notes are read again before every write, another tab may have written since, and the box follows this daf's note when it changes in another tab (item-merge.js)
    noteField = window.IYUN_ITEMS.field(sEl.notes, {
      key: function () { return LS_NOTES; },
      get: function () { return (readStored(LS_NOTES) || {})[D.id] || ''; },
      set: function (text) {
        var all = readStored(LS_NOTES) || {};
        all[D.id] = text;
        writeStored(LS_NOTES, all);
      },
    });

  document.addEventListener('keydown', function (e) {
    var typing = /input|textarea|select/i.test(e.target.tagName || '') || e.target.isContentEditable;
    if ((e.key === 'k' || e.key === 'K') && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      openSearch();
      return;
    }
    if (sEl.overlay && !sEl.overlay.hidden) {
      if (e.key === 'Escape') closeSearch();
      return;
    }
    if (e.key === 'Escape') {
      // phone: the full screen panel sits on top of everything so it goes first, b/c on a wide screen the panel sits beside the text, so escape closes it only when focus is inside it
      if (
        !prefs.controlHidden &&
        (window.innerWidth <= 900 || $('controlCenter').contains(document.activeElement))
      ) {
        closeControls();
        return;
      }
      if (!quick.hidden) {
        quickToggle.click();
        quickToggle.focus();
        return;
      }
    }
    // alt+left is the browser's back, ctrl+b its bookmarks and so on, so a held modifier is never a reader key, and nothing behind an open modal dialog moves
    if (typing || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.target.closest && e.target.closest('dialog[open], [aria-modal="true"]')) return;
    if (e.key === 'j' || e.key === 'J') {
      if (R.dafJump) {
        e.preventDefault();
        openDafJump();
      }
      return;
    }
    if (e.key === '/') {
      e.preventDefault();
      openSearch();
    } else if (e.key === 'ArrowRight') stepStrip(1);
    else if (e.key === 'ArrowLeft') stepStrip(-1);
    else if (e.key === ']') loadDaf(curIdx + 1);
    else if (e.key === '[') loadDaf(curIdx - 1);
    else if (e.key === 'b' || e.key === 'B') toggleBookmark();
    else if (e.key === 's' || e.key === 'S') {
      e.preventDefault();
      toggleMarkbar(!prefs.markbarOpen, true);
    }
  });

  function updateDafScale() {
    var readerWidth = R.reader
      ? R.reader.clientWidth
      : document.querySelector('.reader').clientWidth;
    // beside the daf on a wide screen stand the Map button (left) and the amud arrows (right): with the control center open the daf used to run under both
    var gutters = window.innerWidth > 900 ? 120 : 32;
    document.documentElement.style.setProperty(
      '--daf-scale',
      isReadingMode()
        ? 1
        : Math.min(1.25, Math.max(0.2, Math.min(window.innerWidth * (twTablet() ? 1 : 0.882), readerWidth - gutters) / (twWanted() && twTablet() ? TW_SHEET_TABLET : TW_SHEET)))
    );
  }
  applyPrefs();
  updateDafScale();
  updateQuickSettings();
  renderCats();
  renderBookmarks();
  loadDaf(curIdx);
  document.body.removeAttribute('data-reader-loading');
  document.body.classList.remove('loading-bar-closed');
  urlMode = 'push'; // from here on each amud step adds a history entry
  var params = new URLSearchParams(window.location.search),
    sharedPhrase = Number(params.get('phrase')),
    requestedSearch = params.get('search'),
    requestedFind = params.get('find');
  if (sharedPhrase > 0) {
    var phraseCount =
      D.translations.length ||
      (DEFMARKS[D.id] && DEFMARKS[D.id].ranges ? DEFMARKS[D.id].ranges.length : 0);
    if (sharedPhrase <= phraseCount) {
      var sharedRange = Number(params.get('range')),
        draftRanges = DEFMARKS[D.id] && DEFMARKS[D.id].ranges;
      if (D.translations.length) {
        prefs.xi = sharedPhrase - 1;
        if (draftRanges && sharedRange > 0 && sharedRange <= draftRanges.length) {
          activeRangeId = sharedRange - 1;
          selectedRangeIds = [activeRangeId];
          focusedWord = draftRanges[activeRangeId].start;
        }
      } else {
        activeRangeId = sharedPhrase - 1;
        selectedRangeIds = [activeRangeId];
      }
      renderXlation(true);
    } else showToast('This daf has no phrase ' + sharedPhrase + '.');
  }
  if (requestedSearch) {
    if (params.get('scope') === 'all') scopeAll = true;
    else if (params.get('scope') === 'here') scopeAll = false;
    openSearch();
    sEl.input.value = requestedSearch;
    runSearch();
  } else if (requestedFind) {
    // link from a search result: open the daf w/ the phrase already highlighted, and the page gets drawn again once the fonts load so the highlight goes on again after that
    var applyFind = function () {
      applySearchHits(normHeb(requestedFind));
    };
    setTimeout(applyFind, 120);
    if (document.fonts && document.fonts.ready)
      document.fonts.ready.then(function () {
        setTimeout(applyFind, 60);
      });
  }
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function () {
      firstFonts = true;
      renderDaf();
    });
  }
  if (window.IYUN_PLACE) {
    window.IYUN_PLACE.track(function () {
      return { id: placeId, ref: D.dafEn, seg: prefs.xi };
    });
    var back =
      savedPlace && savedPlace.ref === D.dafEn && !(sharedPhrase > 0) && !requestedSearch && !requestedFind
        ? savedPlace
        : null;
    if (back && back.seg > 0 && back.seg < D.translations.length) {
      prefs.xi = back.seg;
      renderXlation(!back.word);
    }
    window.IYUN_PLACE.settle(back && back.word);
    window.addEventListener('iyun:daf', window.IYUN_PLACE.changed);
    R.xlation.addEventListener('click', window.IYUN_PLACE.changed);
    R.colMain.addEventListener('click', window.IYUN_PLACE.changed);
    document.addEventListener('keydown', window.IYUN_PLACE.changed);
  }
  window.IYUN_READER = {
    daf: function () {
      return D;
    },
    segment: function () {
      return prefs.xi;
    },
    range: function () {
      return activeRangeId;
    },
    goRange: goRange,
    token: function (key) {
      return (
        tokens.filter(function (tk) {
          return tk.key === key;
        })[0] || null
      );
    },
    // the words of the amud on screen, in the order translations count them (_range)
    tokens: function () {
      return tokens;
    },
    // every amud in this tractate, and the words of one of them whether or not it is the one on screen
    dapim: function () {
      return DAFS.map(function (d) {
        return d.dafEn;
      });
    },
    words: function (dafEn) {
      var n = DAFS.findIndex(function (d) {
        return d.dafEn === dafEn;
      });
      if (n < 0) return Promise.reject(new Error('No such daf'));
      return Promise.resolve(dafStore ? dafStore.ensure(n) : null).then(function () {
        return tokensOf(DAFS[n]);
      });
    },
    // the phrase a word belongs to, -1 when it has none
    phraseOf: function (key) {
      return translationIndexAt(
        tokens.findIndex(function (tk) {
          return tk.key === key;
        })
      );
    },
    // resolves true after opening the daf; false when missing or superseded
    openDaf: function (dafEn) {
      for (var n = 0; n < DAFS.length; n++)
        if (DAFS[n].dafEn === dafEn) {
          if (n !== curIdx) return loadDaf(n);
          navigationGeneration++;
          return Promise.resolve(true);
        }
      return Promise.resolve(false);
    },
    goSegment: function (i) {
      if (!D.translations.length) return;
      prefs.navMode = 'phrases';
      prefs.xi = Math.max(0, Math.min(D.translations.length - 1, i));
      focusedWord = null;
      savePrefs();
      updateQuickSettings();
      renderXlation(true);
    },
    // the gemara column again, without moving the reader or closing what is open
    redraw: function () {
      redrawMain();
    },
    refresh: function () {
      renderDaf();
      if (prefs.navMode === 'words') renderWordView(false);
      else renderXlation(false);
    },
    disarm: function () {
      prefs.activeCat = null;
      savePrefs();
      renderCats();
    },
  };
  window.addEventListener('resize', function () {
    applyTextSizes();
    updateDafScale();
    updateQuickSettings();
    renderDaf();
  });

  // phone: the amud buttons float just above whatever bottom bar is showing, and the strip grows + shrinks w/ each phrase, so this watches its real size instead of a fixed offset
  function placeAmudBar() {
    var bar = $('mobileAmud'),
      top = window.innerHeight,
      rootStyle = document.documentElement.style;
    [R.xlation, R.markbar].forEach(function (n) {
      if (!n || n.style.display === 'none' || getComputedStyle(n).visibility === 'hidden') return;
      var r = n.getBoundingClientRect();
      if (r.height) top = Math.min(top, r.top);
    });
    var free = Math.max(8, Math.round(window.innerHeight - top + 8));
    if (bar && getComputedStyle(bar).display !== 'none') {
      rootStyle.setProperty('--amud-bar-bottom', free + 'px');
      free += bar.offsetHeight;
    }
    // the marking pill goes above all of them, so it covers neither the heading nor the tabs
    rootStyle.setProperty('--pill-bottom', free + 'px');
  }
  if (window.ResizeObserver) {
    var barWatch = new ResizeObserver(placeAmudBar);
    barWatch.observe(R.xlation);
    // an open tool panel makes the strip narrower. in the next frame, since showing More changes the width being watched
    new ResizeObserver(function () {
      requestAnimationFrame(fitStrip);
    }).observe(R.xlText);
    barWatch.observe(R.markbar);
    new ResizeObserver(function () {
      if (R.markbar.offsetHeight) document.documentElement.style.setProperty('--mb-now', R.markbar.offsetHeight + 'px');
    }).observe(R.markbar, { box: 'border-box' });
  }
  window.addEventListener('resize', placeAmudBar);
  placeAmudBar();

  // swipe left or right to change the amud, b/c a 2nd finger means pinch zoom, so tracking stops right away and that can never flip the page; slow drags (ppl reading or scrolling) dont count either
  (function () {
    var SWIPE_MIN = 72,
      SWIPE_MAX_MS = 600;
    var startX = 0,
      startY = 0,
      startT = 0,
      tracking = false;
    var readerEl = document.querySelector('.reader');
    if (!readerEl) return;
    function stop() {
      tracking = false;
    }
    readerEl.addEventListener(
      'touchstart',
      function (e) {
        if (e.touches.length !== 1) return stop();
        var t = e.touches[0];
        startX = t.clientX;
        startY = t.clientY;
        startT = Date.now();
        tracking = true;
      },
      { passive: true }
    );
    readerEl.addEventListener(
      'touchmove',
      function (e) {
        if (e.touches.length > 1) stop();
      },
      { passive: true }
    );
    readerEl.addEventListener('touchcancel', stop, { passive: true });
    readerEl.addEventListener(
      'touchend',
      function (e) {
        if (!tracking || !e.changedTouches.length) return;
        tracking = false;
        // another finger is still down, so this was part of a pinch
        if (e.touches && e.touches.length) return;
        if (Date.now() - startT > SWIPE_MAX_MS) return;
        if (window.visualViewport && window.visualViewport.scale > 1.01) return;
        var sel = window.getSelection && window.getSelection();
        if (sel && !sel.isCollapsed) return;
        var t = e.changedTouches[0];
        var dx = t.clientX - startX;
        var dy = t.clientY - startY;
        if (Math.abs(dx) < SWIPE_MIN || Math.abs(dx) < Math.abs(dy) * 1.4) return;
        if (dx < 0) loadDaf(curIdx + 1);
        else loadDaf(curIdx - 1);
      },
      { passive: true }
    );
  })();

  var sheetMenu = null;
  function closeSheetMenu() {
    if (sheetMenu) {
      sheetMenu.remove();
      sheetMenu = null;
    }
  }
  function gemaraUrlForHere() {
    var name = D.masechetEn === 'Berachot' ? 'Berakhot' : D.masechetEn;
    return (
      'gemara.html?tractate=' + encodeURIComponent(name) + '&daf=' + encodeURIComponent(D.dafEn)
    );
  }
  var dafArea = R.grid.parentElement;
  function passageFromSelection() {
    var sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return null;
    var range = sel.getRangeAt(0);
    // the first lines of rashi and tosafot and the tail under the page are printed outside the grid
    if (!dafArea.contains(range.commonAncestorContainer)) return null;
    var nodes = Array.prototype.filter.call(dafArea.querySelectorAll('.w, .cw'), function (n) {
      return range.intersectsNode(n);
    });
    if (!nodes.length) return null;
    // a selection from the top lines of rashi down into its column also crosses tosafot in the page, only the commentary it starts and ends in is meant
    var only = nodes[0].dataset.src;
    if (only && nodes[nodes.length - 1].dataset.src === only)
      nodes = nodes.filter(function (n) {
        return n.dataset.src === only;
      });
    var heParts = [],
      enParts = [],
      seen = {},
      segOrder = [],
      segPicked = {},
      seenComment = {},
      credits = [];
    // every english that ends up in the copy names its own source, a comment is often by another translator than the gemara
    function credit(text) {
      if (text && credits.indexOf(text) < 0) credits.push(text);
    }
    var tokenIndex = {};
    tokens.forEach(function (tk, i) {
      tokenIndex[tk.key] = i;
    });
    nodes.forEach(function (node) {
      // a gemara word has a key of its own; a comment's words have none, and a word said twice is copied twice
      if (node.dataset.key) {
        if (seen[node.dataset.key]) return;
        seen[node.dataset.key] = true;
      }
      heParts.push((node.textContent || '').trim());
      if (node.classList.contains('w')) {
        // gemara words use the english of the translation segment each word falls in
        var segIdx =
          tokenIndex[node.dataset.key] === undefined
            ? -1
            : translationIndexAt(tokenIndex[node.dataset.key]);
        var seg = segIdx >= 0 ? D.translations[segIdx] : null;
        if (seg && seg.en) {
          if (!segPicked[segIdx]) {
            segPicked[segIdx] = 0;
            segOrder.push(segIdx);
            credit(seg.credit);
            enParts.push(null); // filled in below once we know how much was selected
          }
          segPicked[segIdx]++;
        }
      } else if (node.dataset.hasEn === '1' && node.dataset.ci != null) {
        var commentKey = node.dataset.src + ':' + node.dataset.ci;
        if (seenComment[commentKey]) return;
        seenComment[commentKey] = true;
        var list = node.dataset.src === 'rashi' ? D.rashi : D.tosafot;
        var c = list[+node.dataset.ci];
        if (c && c.en) {
          enParts.push(c.en);
          credit(c.enCredit);
        }
      }
    });
    if (!heParts.length) return null;
    // a segment can run a whole paragraph, if only part of it is selected keep the start of its english instead of pasting all of it under a few words
    var si = 0;
    enParts = enParts.map(function (part) {
      if (part !== null) return part;
      var idx = segOrder[si++],
        seg = D.translations[idx],
        r = seg._range,
        size = r ? r[1] - r[0] + 1 : 0;
      return segPicked[idx] < size ? shortEnglish(seg.en, 300) : seg.en;
    });
    return {
      type: 'passage',
      ref: dafLabel(D.id),
      he: heParts.join(' '),
      en: enParts.join(' '),
      url: gemaraUrlForHere(),
      license: credits.join('; '),
    };
  }
  // cuts english to about max chars at a word break + adds an ellipsis
  function shortEnglish(text, max) {
    text = String(text || '').trim();
    if (text.length <= max) return text;
    var cut = text.slice(0, max);
    var space = cut.lastIndexOf(' ');
    if (space > max * 0.6) cut = cut.slice(0, space);
    return cut.replace(/[\s,;:.\-\u2013\u2014]+$/, '') + '…';
  }
  function showToast(text) {
    var t = $('toast');
    if (!t) return;
    t.textContent = text;
    t.classList.add('show');
    setTimeout(function () {
      t.classList.remove('show');
    }, 2600);
  }
  // what goes on the clipboard or into a share: the words asked for and always where they come from (the daf and a link), and the credit of the english when it is included
  function quoteText(block, which) {
    var parts = [];
    if (which !== 'en') parts.push(block.he);
    if (which !== 'he' && block.en) parts.push(block.en);
    var tail = '— ' + block.ref + ' (' + window.IYUN_ADDRESS.clean(new URL(block.url, location.href).href) + ')';
    if (which !== 'he' && block.en && block.license) tail += '\nEnglish: ' + block.license;
    return parts.join('\n') + '\n' + tail;
  }
  function copyQuote(text, done) {
    function fallback() {
      var ta = el('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;left:-9999px';
      document.body.appendChild(ta);
      ta.select();
      var okCopy = false;
      try {
        okCopy = document.execCommand('copy');
      } catch (e) {
        okCopy = false;
      }
      ta.remove();
      showToast(okCopy ? done : 'Copy failed. Select the text and copy it by hand.');
    }
    if (navigator.clipboard && navigator.clipboard.writeText)
      navigator.clipboard.writeText(text).then(function () {
        showToast(done);
      }, fallback);
    else fallback();
  }
  // the selected gemara words take the first highlighter colour; if every one of them already has it, it comes off again
  function highlightSelection(hlColor, given) {
    var words = given && given.length ? given : null;
    if (!words) {
      var sel = window.getSelection();
      if (!sel || !sel.rangeCount) return 0;
      var range = sel.getRangeAt(0);
      words = Array.prototype.filter.call(R.colMain.querySelectorAll('.w'), function (w) {
        return range.intersectsNode(w);
      });
    }
    if (!words.length) return 0;
    allHl = freshStored(LS_HL, allHl);
    var d = (allHl[D.id] = allHl[D.id] || {}),
      color = HL_COLORS.indexOf(hlColor) >= 0 ? hlColor : HL_COLORS[0],
      allOn = words.every(function (w) {
        return d[w.dataset.key] === color;
      });
    words.forEach(function (w) {
      if (allOn) {
        delete d[w.dataset.key];
        delete w.dataset.hl;
      } else {
        d[w.dataset.key] = color;
        w.dataset.hl = color;
      }
    });
    writeStored(LS_HL, allHl);
    return allOn ? -words.length : words.length;
  }
  // the selected words lose any highlight of theirs, the clear on the select-words menu
  function clearSelectionHl(given) {
    var sel = window.getSelection(), n = 0;
    var range = sel && sel.rangeCount ? sel.getRangeAt(0) : null;
    if (!range && !(given && given.length)) return 0;
    allHl = freshStored(LS_HL, allHl);
    var d = (allHl[D.id] = allHl[D.id] || {});
    Array.prototype.forEach.call(R.colMain.querySelectorAll('.w'), function (w) {
      if (!d[w.dataset.key] || !(given && given.length ? given.indexOf(w) >= 0 : range.intersectsNode(w))) return;
      delete d[w.dataset.key];
      delete w.dataset.hl;
      n++;
    });
    writeStored(LS_HL, allHl);
    return -n;
  }
  // the passage gets read when the menu opens and not when a button is pressed, b/c on some phones tapping a menu button clears the selection before the click fires; the menu is a small dark toolbar over the selection that copies it (hebrew, english or both, each with where it is from), shares it, adds it to the sheet draft or highlights it
  function openSheetMenu(rect, block, focusMenu) {
    closeSheetMenu();
    sheetMenu = el('div', 'sheet-menu');
    sheetMenu.setAttribute('role', 'toolbar');
    sheetMenu.setAttribute('aria-label', 'What to do with the selected text');
    var buttons = [];
    function tool(label, fn) {
      var b = el('button', null);
      b.innerHTML = window.ccSmIcon ? window.ccSmIcon(label) : '';
      b.appendChild(el('span', 'sm-label', window.ccSmShort ? window.ccSmShort(label) : label));
      b.setAttribute('aria-label', label);
      b.title = label;
      b.type = 'button';
      b.addEventListener('click', function () {
        closeSheetMenu();
        fn();
      });
      sheetMenu.appendChild(b);
      buttons.push(b);
      return b;
    }
    tool('Copy selection', function () {
      copyQuote(quoteText(block, 'he'), 'Copied the Hebrew with its source');
    });
    // the english of the open edition, only where there is some for these words
    if (block.en) {
      tool('Copy translation', function () {
        copyQuote(quoteText(block, 'en'), 'Copied the translation with its source');
      });
      tool('Copy both', function () {
        copyQuote(
          quoteText(block, 'both'),
          'Copied the Hebrew and the translation with their source'
        );
      });
    }
    tool('Share', function () {
      var data = {
        title: block.ref,
        text: (block.en ? block.he + '\n' + block.en : block.he) + '\n— ' + block.ref + (block.en && block.license ? '\nEnglish: ' + block.license : ''),
        url: window.IYUN_ADDRESS.clean(new URL(block.url, location.href).href),
      };
      if (navigator.share)
        navigator.share(data).catch(function (err) {
          // closing the sheet is not an error; anything else falls back to copying
          if (!err || err.name !== 'AbortError')
            copyQuote(quoteText(block, 'both'), 'Copied with its source');
        });
      else
        copyQuote(
          quoteText(block, 'both'),
          'Copied with its source (this browser has no share sheet)'
        );
    });
    tool('Add to sheet', function () {
      if (!block || !window.IYUN_SHEET_DRAFT) return;
      var result = window.IYUN_SHEET_DRAFT.addPassage(block);
      showToast(
        result.ok
          ? 'Added to your sheet draft (' + result.count + '). Open Notes to arrange and publish.'
          : result.message || (result.error === 'duplicate'
            ? 'That passage is already in your sheet draft.'
            : result.error === 'full'
              ? 'The sheet draft is full. Open Notes to publish or clear it.'
              : 'Could not save the draft.')
      );
      window.getSelection().removeAllRanges();
    });
    // a word or a short phrase goes to the learner's own list, as it stands on the page
    if (window.IYUN_WORDS && window.IYUN_WORDS.picked(block.he))
      tool('Save word', function () {
        showToast(window.IYUN_WORDS.savePicked(block.he, { url: block.url, label: block.ref }));
        window.getSelection().removeAllRanges();
      });
    // the words are collected now, b/c some phones clear the selection before the click lands
    var noteWords = [],
      selNow = window.getSelection();
    if (selNow && selNow.rangeCount && R.colMain) {
      var selRange = selNow.getRangeAt(0);
      noteWords = Array.prototype.filter.call(R.colMain.querySelectorAll('.w'), function (w) {
        return selRange.intersectsNode(w);
      });
      var pkEl = R.colMain.querySelector('.pk-opener');
      var withOpener = !!(pkEl && selRange.intersectsNode(pkEl));
    }
    if (noteWords.length && window.IYUN_PN)
      tool('Make a note', function () {
        window.IYUN_PN.fromWords(noteWords);
        window.getSelection().removeAllRanges();
      });
    tool('Highlight', function () {
      var n = highlightSelection();
      showToast(
        n > 0 ? 'Highlighted' : n < 0 ? 'Highlight removed' : 'Select Gemara words to highlight'
      );
      window.getSelection().removeAllRanges();
    });
    if (window.ccSmDots) window.ccSmDots(sheetMenu, buttons, function (c) {
      closeSheetMenu();
      // the page may have been drawn again since the menu opened (closing the settings card does that), so the words are found again by their keys
      var live = noteWords.map(function (w) { return R.colMain.querySelector('.w[data-key="' + w.dataset.key + '"]'); }).filter(Boolean);
      var n = c === 'clear' ? clearSelectionHl(live) : highlightSelection(c, live);
      if (withOpener) {
        var op = R.colMain.querySelector('.pk-opener');
        allHl = freshStored(LS_HL, allHl);
        var dd = (allHl[D.id] = allHl[D.id] || {});
        if (c === 'clear' || n < 0) { delete dd.pk; if (op) delete op.dataset.hl; if (!n) n = -1; }
        else { dd.pk = c; if (op) op.dataset.hl = c; if (!n) n = 1; }
        writeStored(LS_HL, allHl);
      }
      showToast(n > 0 ? 'Highlighted' : n < 0 ? 'Highlight removed' : 'Select Gemara words to highlight');
      window.getSelection().removeAllRanges();
    });
    // arrow keys move along the toolbar
    sheetMenu.addEventListener('keydown', function (e) {
      var i = buttons.indexOf(document.activeElement);
      if (i < 0) return;
      var step =
        e.key === 'ArrowRight' || e.key === 'ArrowDown'
          ? 1
          : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
            ? -1
            : 0;
      if (!step) return;
      e.preventDefault();
      buttons[(i + step + buttons.length) % buttons.length].focus();
    });
    document.body.appendChild(sheetMenu);
    // menu goes above the first selected line so it doesnt cover the selection, or under the last line if theres no room (header takes the top 58px)
    var menuH = sheetMenu.offsetHeight || 52,
      menuW = sheetMenu.offsetWidth || 190;
    var top = rect.first.top - menuH - 12, side = 'above';
    if (top < 58) { top = rect.last.bottom + 12; side = 'below'; }
    top = Math.min(top, window.innerHeight - menuH - 8);
    var left = rect.box.left + rect.box.width / 2 - menuW / 2;
    var placedLeft = Math.max(8, Math.min(window.innerWidth - menuW - 8, left));
    sheetMenu.style.left = placedLeft + 'px';
    sheetMenu.dataset.side = side;
    sheetMenu.style.setProperty('--arrow-x', Math.max(14, Math.min(menuW - 14, rect.box.left + rect.box.width / 2 - placedLeft)) + 'px');
    sheetMenu.style.top = Math.max(58, top) + 'px';
    if (focusMenu) buttons[0].focus();
  }
  // whole box of the selection + its first and last line, used to place the menu
  function selectionRect() {
    var sel = window.getSelection();
    if (!sel || !sel.rangeCount) return null;
    var range = sel.getRangeAt(0),
      box = range.getBoundingClientRect();
    if (!box || !(box.width || box.height)) return null;
    var lines = Array.prototype.filter.call(range.getClientRects(), function (r) {
      return r.width && r.height;
    });
    if (!lines.length) lines = [box];
    lines.sort(function (a, b) {
      return a.top - b.top;
    });
    return { box: box, first: lines[0], last: lines[lines.length - 1] };
  }
  function offerSheet(focusMenu) {
    var block = passageFromSelection(),
      rect = block && selectionRect();
    if (block && rect) openSheetMenu(rect, block, focusMenu);
  }
  var mouseDown = false,
    selTimer = null;
  dafArea.addEventListener('mousedown', function () {
    mouseDown = true;
  });
  document.addEventListener('mouseup', function () {
    mouseDown = false;
  });
  dafArea.addEventListener('mouseup', function (e) {
    if (e.button !== 0) return;
    setTimeout(function () {
      offerSheet(true);
    }, 10);
  });
  // touch screens select w/ a long press + drag handles, which never fire mouseup on the grid so the menu also opens once the selection stops changing
  document.addEventListener('selectionchange', function () {
    clearTimeout(selTimer);
    if (mouseDown) return;
    selTimer = setTimeout(function () {
      var sel = window.getSelection();
      if (!sel || sel.isCollapsed) return;
      if (sheetMenu && document.activeElement && sheetMenu.contains(document.activeElement)) return;
      offerSheet(false);
    }, 450);
  });
  dafArea.addEventListener(
    'touchend',
    function () {
      clearTimeout(selTimer);
      selTimer = setTimeout(function () {
        offerSheet(false);
      }, 450);
    },
    { passive: true }
  );
  function closeIfOutside(e) {
    if (sheetMenu && !sheetMenu.contains(e.target)) closeSheetMenu();
  }
  document.addEventListener('mousedown', closeIfOutside);
  document.addEventListener('touchstart', closeIfOutside, { passive: true });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeSheetMenu();
  });
})();
