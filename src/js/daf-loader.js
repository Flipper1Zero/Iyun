// loads the daf data for the requested tractate, then starts the reader (gemara.js), berakhot ships with the hand-built data in daf-data.js, every other bavli tractate is read from texts/daf/<id>.json
(function () {
  'use strict';
  var params = new URLSearchParams(window.location.search),
    want = params.get('tractate');
  function isBerakhot(n) {
    return !n || /^(Berakhot|Brachot)$/i.test(n);
  }
  function load(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src;
      s.onload = resolve;
      s.onerror = function () {
        reject(new Error('Could not load ' + src));
      };
      document.body.appendChild(s);
    });
  }
  // Load optional tools on first use; they remain in the offline shell cache.
  var studyModules = {
    flowcharts: ['personal-flow.js', 'IYUN_PERSONAL_FLOW'],
    sync: ['audio-sync.js', 'IYUN_AUDIO_SYNC'],
    media: ['media-manager.js', 'IYUN_MEDIA'],
    golem: ['golem-log.js', 'IYUN_GOLEM']
  }, studyRequests = new Map();
  window.IYUN_LOAD_STUDY_MODULE = function (id) {
    var spec = studyModules[id];
    if (!spec || window[spec[1]]) return Promise.resolve();
    if (!studyRequests.has(id)) {
      var pending = load(spec[0]).then(function () {
        if (!window[spec[1]]) throw Error('Study tool did not initialize');
      }).catch(function (error) {
        studyRequests.delete(id);
        throw error;
      });
      studyRequests.set(id, pending);
    }
    return studyRequests.get(id);
  };
  function fail(msg) {
    document.body.removeAttribute('data-reader-loading');
    document.body.classList.remove('loading-bar-closed');
    var grid = document.getElementById('dafGrid');
    if (grid) {
      grid.textContent = '';
      var p = document.createElement('p');
      p.style.cssText = 'padding:40px;text-align:center';
      p.textContent = msg;
      grid.appendChild(p);
    }
  }
  function json(url) {
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error('missing ' + url);
      return r.json();
    });
  }
  function setHint(text) {
    var h = document.getElementById('dafHint');
    if (h) h.textContent = text;
  }
  function fillPicker(names, current) {
    var sel = document.getElementById('tractatePicker');
    if (!sel) return;
    var titles = ['Berakhot'].concat(Object.keys((names && names.dafs) || {}));
    titles.forEach(function (t) {
      var o = document.createElement('option');
      o.value = t;
      o.textContent = t;
      if (t === current) o.selected = true;
      sel.appendChild(o);
    });
    sel.addEventListener('change', function () {
      window.location.search = '?tractate=' + encodeURIComponent(sel.value);
    });
  }
  async function fillBerakhotEnglish(names) {
    var slug = names && names.books && names.books.Berakhot;
    if (!slug) return;
    var book;
    try {
      book = await json('texts/b/' + slug + '.json');
    } catch (e) {
      return;
    }
    if (!Array.isArray(book.en) || !Array.isArray(book.he)) return;
    var credit = book.enV && book.enV.title + ' · ' + (book.enV.license || 'license not stated');
    (window.IYUN_DAFS || []).forEach(function (daf) {
      if (daf.translations && daf.translations.length) return;
      var match = /^(\d+)([ab])$/.exec(daf.dafEn);
      if (!match) return;
      var index = (+match[1] - 1) * 2 + (match[2] === 'b' ? 1 : 0);
      var english = book.en[index],
        hebrew = book.he[index];
      if (!Array.isArray(english) || !Array.isArray(hebrew)) return;
      daf.translations = english
        .map(function (line, i) {
          return {
            label: 'GEMARA',
            en: String(line || ''),
            he: String(hebrew[i] || ''),
            credit: credit,
          };
        })
        .filter(function (line) {
          return line.en.trim();
        });
    });
  }
  // the files below are fetched in parallel by warm(), so a slow connection does not queue them one behind another, and they still run in the order listed
  function warm(src) {
    var l = document.createElement('link');
    l.rel = 'preload';
    l.as = 'script';
    l.href = src;
    document.head.appendChild(l);
  }
  async function main() {
    window.IYUN_TRACTATE = 'Berakhot';
    [
      'annotation-data.js',
      'argument-cues.js',
      'gemara.js',
      'reading-progress.js',
      'chazarah.js',
      'study-tools.js',
    ].forEach(warm);
    // these fetches do not depend on each other, so they start together to save a round trip
    var pNames = json('texts/names.json').catch(function () {
      return null; // without the built library only berakhot is available
    });
    var pChecks = json('annotations/review-state.json').catch(function () {
      return null; // no checks recorded
    });
    var pAnnotations = isBerakhot(want)
      ? json('annotations/berakhot.json').catch(function () {
          return null;
        })
      : null;
    // berakhot's own data file also carries the palette; every other tractate only needs the palette, which is a small file of its own
    var hasBerakhot = isBerakhot(want);
    if (hasBerakhot) await load('daf-data.js');
    else await load('daf-palette.js');
    var names = await pNames;
    // a link with another spelling (berachos, shabbos, succah) opens the same daf, and the address bar says the real name
    var canon = want && window.IYUN_DAF_JUMP ? window.IYUN_DAF_JUMP.resolveTractate(want) : null;
    if (canon && canon !== want && (canon === 'Berakhot' || !names || !names.names[want])) {
      want = canon;
      params.set('tractate', canon);
      try {
        history.replaceState(null, '', '?' + params.toString() + window.location.hash);
      } catch (e) {
        /* the daf still opens, the url just keeps the typed spelling */
      }
    }
    if (isBerakhot(want)) {
      // another spelling (berachos) is only known to be berakhot after the name check above, and then its data file is still to load
      if (!hasBerakhot) await load('daf-data.js');
      if (!pAnnotations)
        pAnnotations = json('annotations/berakhot.json').catch(function () {
          return null;
        });
      await fillBerakhotEnglish(names);
    } else {
      if (!names) {
        fail('This tractate’s text could not be loaded. Please try again in a moment.');
        return;
      }
      var hit = names.names[want],
        title = (hit && hit.title) || want,
        file = names.dafs && names.dafs[title];
      if (!file) {
        // no vilna daf data (for example shekalim, which the bavli lacks): use the plain reader
        window.location.replace(
          'book.html?name=' +
            encodeURIComponent(want) +
            '&category=Talmud' +
            (params.get('daf') ? '&ref=' + encodeURIComponent(params.get('daf')) : '')
        );
        return;
      }
      // the annotations do not depend on the tractate text, so they are requested at the same time
      pAnnotations = json('annotations/' + file + '.json').catch(function () {
        return null; // most tractates have no annotated daf yet
      });
      try {
        var doc = await json('texts/daf/' + file + '.json');
        // a daf whose english layer is withheld (rights gate) has no translations list at all, the reader always expects one
        (doc.dapim || []).forEach(function (d) {
          if (!Array.isArray(d.translations)) d.translations = [];
        });
        window.IYUN_DAFS = doc.dapim;
        window.IYUN_TRACTATE = title;
        window.IYUN_DAF_PREFIX = file + ':';
        window.IYUN_DAF_SOURCES = doc.sources;
        document.title = 'Iyun · ' + title + ' · Daf';
        var si = document.getElementById('searchInput');
        if (si) si.placeholder = 'Search ' + title + ' — Gemara, Rashi, Tosafot…';
        setHint(
          title +
            ' — Gemara: ' +
            doc.sources.gemara +
            (doc.sources.rashi
              ? '. Rashi and Tosafot: Vilna edition (public domain).'
              : '. Rashi and Tosafot are not available for this tractate.') +
            (doc.sources.english
              ? ' English: ' + doc.sources.english + '.'
              : ' No English translation is available for this tractate.') +
            ' Shakla v’Tarya coverage is shown per daf; you can mark any daf.'
        );
      } catch (e) {
        fail(
          navigator.onLine === false
            ? 'This tractate could not be loaded because you are offline and it is not saved on this device. When you are back online, open it and use Save for offline in the Control Center.'
            : 'This tractate could not be loaded: ' + e.message
        );
        return;
      }
    }
    await load('annotation-data.js');
    await load('argument-cues.js');
    var annotations = pAnnotations ? await pAnnotations : null;
    if (annotations && annotations.schema === 1) {
      window.IYUN_ANNOTATION_STATUS = {};
      (window.IYUN_DAFS || []).forEach(function (daf) {
        var record = annotations.dapim && annotations.dapim[daf.dafEn];
        if (!record) return;
        var check = window.IYUN_ANNOTATION.validate(daf, record);
        if (check.errors.length) {
          console.warn('Ignoring invalid annotation for ' + daf.id, check.errors);
          return;
        }
        window.IYUN_DEFAULT_MARKS[daf.id] = record;
        window.IYUN_ANNOTATION_STATUS[daf.id] = record.status;
      });
    }
    // ai checks that still apply (optional), so the reader can tell "ai checked" apart from "a person reviewed it"
    window.IYUN_AI_CHECK = {};
    var checks = await pChecks;
    if (checks) {
      var mine = checks[window.IYUN_TRACTATE] || {};
      (window.IYUN_DAFS || []).forEach(function (daf) {
        if (
          mine[daf.dafEn] &&
          window.IYUN_ANNOTATION_STATUS &&
          window.IYUN_ANNOTATION_STATUS[daf.id] === 'draft'
        )
          window.IYUN_AI_CHECK[daf.id] = mine[daf.dafEn];
      });
    }
    fillPicker(names, window.IYUN_TRACTATE);
    // the jump box suggests a daf of the tractate being read, not always shabbat
    var jumpBox = document.getElementById('dafJump');
    if (jumpBox && window.IYUN_TRACTATE) jumpBox.placeholder = window.IYUN_TRACTATE + ' 10a';
    // the save for offline control in the control center (offline-packs.js)
    var packSlot = document.getElementById('packSlot');
    if (packSlot && window.IYUN_PACKS)
      packSlot.appendChild(window.IYUN_PACKS.control(window.IYUN_TRACTATE));
    await load('text-layers.js');
    await load('gemara.js');
    await load('reading-progress.js');
    // the reader only makes cards, the review page loads the full scheduler when its needed
    await load('chazarah.js');
    await load('study-tools.js');
    window.dispatchEvent(new Event('iyun:tour-ready'));
  }
  main().catch(function (e) {
    fail(String(e.message || e));
    window.dispatchEvent(new Event('iyun:tour-ready'));
  });
})();
