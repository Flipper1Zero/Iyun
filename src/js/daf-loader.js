// loads the daf data for the requested tractate, then starts the reader (gemara.js), berakhot ships with the hand-built data in daf-data.js, every other bavli tractate is read from texts/daf/<id>.json
(function () {
  'use strict';
  var params = new URLSearchParams(window.location.search),
    want = params.get('tractate');
  // the daf as a person writes it in a link: 5 is 5a, 3A is 3a, 5. and 5: are its two sides. The address is put right before anything reads it; what is not a daf at all is left for the notice
  (function () {
    var m = /^\s*0*([1-9]\d{0,2})\s*([ab.:])?\s*$/i.exec(params.get('daf') || '');
    if (!m) return;
    var side = (m[2] || 'a').toLowerCase(),
      daf = m[1] + (side === ':' || side === 'b' ? 'b' : 'a');
    if (daf === params.get('daf')) return;
    var url = new URL(window.location.href);
    url.searchParams.set('daf', daf);
    window.history.replaceState(window.history.state, '', url);
    params.set('daf', daf);
  })();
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
    sync: ['audio-sync.js', 'IYUN_AUDIO_SYNC', ['shiur-match.js', 'shiur-sync.js']],
    media: ['media-manager.js', 'IYUN_MEDIA'],
    chipus: ['chipus-log.js', 'IYUN_CHIPUS'],
    ask: ['chipus-log.js', 'IYUN_CHIPUS'],
    rashitos: ['comment-compare.js', 'IYUN_COMMENT_COMPARE']
  }, studyRequests = new Map();
  window.IYUN_LOAD_STUDY_MODULE = function (id) {
    var spec = studyModules[id];
    if (!spec || window[spec[1]]) return Promise.resolve();
    if (!studyRequests.has(id)) {
      var pending = (spec[2] || []).reduce(function (before, file) {
        return before.then(function () { return load(file); });
      }, Promise.resolve()).then(function () { return load(spec[0]); }).then(function () {
        if (!window[spec[1]]) throw Error('Study tool did not initialize');
      }).catch(function (error) {
        studyRequests.delete(id);
        throw error;
      });
      studyRequests.set(id, pending);
    }
    return studyRequests.get(id);
  };
  // retry: offer to load the page again, for a failure a second try can mend
  function fail(msg, retry) {
    document.body.removeAttribute('data-reader-loading');
    document.body.classList.remove('loading-bar-closed');
    var grid = document.getElementById('dafGrid');
    if (grid) {
      grid.textContent = '';
      var p = document.createElement('p');
      p.style.cssText = 'padding:40px;text-align:center';
      p.textContent = msg;
      // the message is english, the page around it runs right to left
      p.dir = 'ltr';
      p.lang = 'en';
      p.setAttribute('role', 'alert');
      grid.appendChild(p);
      if (retry) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'daf-retry';
        b.dir = 'ltr';
        b.lang = 'en';
        b.textContent = 'Try again';
        b.addEventListener('click', function () { location.reload(); });
        grid.appendChild(b);
      }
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
      o.textContent = window.IYUN_DISPLAY?.title(t) || t;
      if (t === current) o.selected = true;
      sel.appendChild(o);
    });
    sel.addEventListener('change', function () {
      window.location.search = '?tractate=' + encodeURIComponent(sel.value);
    });
  }
  async function fillBerakhotEnglish(names, dapim) {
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
    (dapim || window.IYUN_DAFS || []).forEach(function (daf) {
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
  // Keep complete records for the reader; the index supplies navigation only.
  async function makeDafStore(slug, prefix, legacy) {
    if (!/^[a-z0-9_-]+$/i.test(slug) || !window.crypto?.subtle) throw Error('Daf shards unavailable');
    var base = 'texts/daf-shards/' + slug + '/', index = await json(base + 'index.json');
    if (index.schema !== 1 || !Array.isArray(index.records) || !index.records.length) throw Error('Invalid daf index');
    var records = index.records.slice(), seen = new Set(), loaded = new Set(), pending = new Map(), full = null;
    records.forEach(function (record) {
      if (!record || !/^\d+[ab]$/.test(record.dafEn) || record.id !== prefix + record.dafEn ||
          !/^[a-f0-9]{64}$/.test(record.sha256) || seen.has(record.id)) throw Error('Invalid daf index record');
      seen.add(record.id);
    });
    var store = { records: records, metadata: index.metadata, prepare: function () {},
      isLoaded: function (i) { return loaded.has(i); }, allLoaded: function () { return loaded.size === records.length; } };
    async function checked(i, text) {
      var expected = index.records[i], bytes = new TextEncoder().encode(text);
      var digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), function (v) { return v.toString(16).padStart(2, '0'); }).join('');
      if (bytes.length !== expected.bytes || digest !== expected.sha256) throw Error('Daf checksum mismatch');
      var data = JSON.parse(text);
      if (data.id !== expected.id || data.dafEn !== expected.dafEn) throw Error('Daf identity mismatch');
      if (!Array.isArray(data.translations)) data.translations = [];
      return data;
    }
    function install(i, data) {
      if (!loaded.has(i)) { store.prepare(data); records[i] = data; loaded.add(i); }
      return records[i];
    }
    store.all = function () {
      if (store.allLoaded()) return Promise.resolve(records);
      if (!full) full = Promise.resolve().then(legacy).then(async function (data) {
        if (!Array.isArray(data) || data.length !== records.length) throw Error('Full daf source does not match index');
        // Validate before installing fallback records; never mix releases.
        var checkedData = await Promise.all(data.map(function (d, i) { return checked(i, JSON.stringify(d)); }));
        checkedData.forEach(function (d, i) { install(i, d); });
        return records;
      }).catch(function (error) { full = null; throw error; });
      return full;
    };
    store.ensure = function (i) {
      if (loaded.has(i)) return Promise.resolve(records[i]);
      if (!pending.has(i)) {
        var record = index.records[i];
        var request = fetch(base + record.sha256 + '.json').then(function (response) {
          if (!response.ok) throw Error('Daf is unavailable');
          return response.text();
        }).then(function (text) { return checked(i, text); }).then(function (data) { return install(i, data); })
          .catch(function () { return store.all().then(function () { return records[i]; }); })
          .finally(function () { pending.delete(i); });
        pending.set(i, request);
      }
      return pending.get(i);
    };
    var saved = null;
    try { if (params.get('tour') !== '1') saved = JSON.parse(localStorage.getItem('iyun.daf.prefs.v4') || 'null'); } catch (e) {}
    var target = params.get('daf') ? prefix + params.get('daf') : saved?.curDaf;
    var first = records.findIndex(function (d) { return d.id === target; });
    await store.ensure(Math.max(0, first));
    return store;
  }
  async function legacyBerakhot(names) {
    var oldDafs = window.IYUN_DAFS, oldPalette = window.IYUN_PALETTE, oldMarks = window.IYUN_DEFAULT_MARKS, data;
    try { await load('daf-data.js'); data = window.IYUN_DAFS; }
    finally { window.IYUN_DAFS = oldDafs; window.IYUN_PALETTE = oldPalette; window.IYUN_DEFAULT_MARKS = oldMarks; }
    await fillBerakhotEnglish(names, data);
    return data;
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
      'search-text.js',
      'study-tools.js',
    ].forEach(warm);
    // these fetches do not depend on each other, so they start together to save a round trip
    var pNames = json('texts/names.json').catch(function () {
      return null; // without the built library only berakhot is available
    });
    // a built site lists the annotation files it really has, so a tractate without one is never requested (no 404 per daf); a source checkout has no list (the page carries no meta tag) and asks as before
    var pPublished = document.querySelector('meta[name="iyun-annotation-manifest"]')
      ? json('annotations/published.json').catch(function () {
          return null;
        })
      : Promise.resolve(null);
    var annotationFile = function (slug) {
      return pPublished.then(function (m) {
        if (m && Array.isArray(m.tractates) && m.tractates.indexOf(slug) < 0) return null;
        return json('annotations/' + slug + '.json').catch(function () {
          return null; // most tractates have no annotated daf yet
        });
      });
    };
    var pChecks = json('annotations/review-state.json').catch(function () {
      return null; // no checks recorded
    });
    var pAnnotations = isBerakhot(want)
      ? annotationFile('berakhot')
      : null;
    // berakhot's own data file also carries the palette; every other tractate only needs the palette, which is a small file of its own
    var hasBerakhot = isBerakhot(want), mode = params.get('dafShards');
    var pilot = mode === '1' || (mode !== '0' &&
      !!document.querySelector('meta[name="iyun-daf-shards"][content="all"]'));
    if (hasBerakhot && !pilot) await load('daf-data.js');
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
      if (pilot) {
        try {
          window.IYUN_DAF_STORE = await makeDafStore('berakhot', '', function () { return legacyBerakhot(names); });
          window.IYUN_DAFS = window.IYUN_DAF_STORE.records;
        } catch (e) { /* old builds still use the original reader */ }
      }
      if (!window.IYUN_DAF_STORE && (!hasBerakhot || pilot)) await load('daf-data.js');
      if (!pAnnotations)
        pAnnotations = annotationFile('berakhot');
      if (!window.IYUN_DAF_STORE) await fillBerakhotEnglish(names);
    } else {
      if (!names) {
        fail('This tractate’s text could not be loaded. Check your connection and try again.', true);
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
      pAnnotations = annotationFile(file);
      try {
        var doc;
        if (pilot) {
          try {
            window.IYUN_DAF_STORE = await makeDafStore(file, file + ':', function () {
              return json('texts/daf/' + file + '.json').then(function (full) { return full.dapim; });
            });
            doc = Object.assign({}, window.IYUN_DAF_STORE.metadata, { dapim: window.IYUN_DAF_STORE.records });
          } catch (e) { /* full tractate fallback */ }
        }
        if (!doc) doc = await json('texts/daf/' + file + '.json');
        // a daf whose english layer is withheld (rights gate) has no translations list at all, the reader always expects one
        (doc.dapim || []).forEach(function (d) {
          if (!window.IYUN_DAF_STORE && !Array.isArray(d.translations)) d.translations = [];
        });
        window.IYUN_DAFS = doc.dapim;
        window.IYUN_TRACTATE = title;
        window.IYUN_DAF_PREFIX = file + ':';
        window.IYUN_DAF_SOURCES = doc.sources;
        document.title = (window.IYUN_DISPLAY?.title(title) || title) + ' · Iyun'; // the reader adds the daf when it draws one
        var si = document.getElementById('searchInput');
        if (si) si.placeholder = 'Search ' + (window.IYUN_DISPLAY?.title(title) || title) + ' — Gemara, Rashi, Tosafos…';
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
        console.warn('daf load failed:', e.message);
        fail(
          navigator.onLine === false
            ? 'This tractate could not be loaded because you are offline and it is not saved on this device. When you are back online, open it and use Save for offline in the Control Center.'
            : 'This tractate’s text could not be loaded. Check your connection and try again.',
          true
        );
        return;
      }
    }
    await load('annotation-data.js');
    await load('argument-cues.js');
    var annotations = pAnnotations ? await pAnnotations : null;
    // machine-assisted drafts come in a separate folder of a built site and fill only the dapim that have no reviewed record, they keep status draft so every daf shows the unreviewed badge
    var unreviewed = null;
    if (document.querySelector('meta[name="iyun-unreviewed-manifest"]')) {
      var uSlug = isBerakhot(window.IYUN_TRACTATE) ? 'berakhot' : file;
      var uList = await json('annotations/unreviewed/published.json').catch(function () { return null; });
      if (uSlug && uList && Array.isArray(uList.tractates) && uList.tractates.indexOf(uSlug) >= 0)
        unreviewed = await json('annotations/unreviewed/' + uSlug + '.json').catch(function () { return null; });
      if (unreviewed && (unreviewed.schema !== 1 || !unreviewed.dapim)) unreviewed = null;
    }
    if ((annotations && annotations.schema === 1) || unreviewed) window.IYUN_ANNOTATION_STATUS = {};
    window.IYUN_AI_CHECK = {};
    var checks = await pChecks, mine = checks && checks[window.IYUN_TRACTATE] || {};
    function prepareDaf(daf) {
      var record = annotations && annotations.schema === 1 && annotations.dapim && annotations.dapim[daf.dafEn];
      if (!record && unreviewed) record = unreviewed.dapim[daf.dafEn];
      if (!record) return;
      var check = window.IYUN_ANNOTATION.validate(daf, record);
      if (check.errors.length) {
        console.warn('Ignoring invalid annotation for ' + daf.id, check.errors);
        return;
      }
      window.IYUN_DEFAULT_MARKS[daf.id] = record;
      window.IYUN_ANNOTATION_STATUS[daf.id] = record.status;
      if (mine[daf.dafEn] && record.status === 'draft') window.IYUN_AI_CHECK[daf.id] = mine[daf.dafEn];
    }
    var store = window.IYUN_DAF_STORE;
    if (store) store.prepare = prepareDaf;
    (window.IYUN_DAFS || []).forEach(function (daf, i) {
      if (!store || store.isLoaded(i)) prepareDaf(daf);
    });
    fillPicker(names, window.IYUN_TRACTATE);
    // the jump box suggests a daf of the tractate being read, not always shabbat
    var jumpBox = document.getElementById('dafJump');
    if (jumpBox && window.IYUN_TRACTATE) jumpBox.placeholder = window.IYUN_TRACTATE + ' 10a';
    // the save for offline control in the control center (offline-packs.js)
    var packSlot = document.getElementById('packSlot');
    if (packSlot && window.IYUN_PACKS)
      packSlot.appendChild(window.IYUN_PACKS.control(window.IYUN_TRACTATE));
    await load('text-layers.js');
    await load('daf-gilyon.js');
    await load('daf-ein-mishpat.js');
    await load('gemara.js');
    await load('reading-progress.js');
    // the reader only makes cards, the review page loads the full scheduler when its needed
    await load('chazarah.js');
    await load('search-text.js');
    await load('study-tools.js');
    window.dispatchEvent(new Event('iyun:tour-ready'));
  }
  main().catch(function (e) {
    // offline and a script was never saved: say so instead of naming a file
    if (navigator.onLine === false)
      fail('You are offline, and this reader has not been saved on this device yet. Reconnect and open it once, then it will open without a connection.', true);
    else {
      console.warn('daf load failed:', e);
      fail('The reader could not be loaded. Check your connection and try again.', true);
    }
    window.dispatchEvent(new Event('iyun:tour-ready'));
  });
})();
