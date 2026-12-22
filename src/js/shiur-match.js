// matches the words a recogniser heard in a shiur to the words of the text, by sound, so it works whether the recogniser wrote them in Hebrew letters or spelled them in English ones; no page access, so it runs in a worker, in the page and in tests
(function (root) {
  'use strict';
  // consonant classes: vowels and silent letters are the least reliable part of a recogniser's spelling, so they are left out
  var HEB = { ב: 'b', ג: 'g', ד: 'd', ז: 'z', ח: 'k', ט: 't', כ: 'k', ך: 'k', ל: 'l', מ: 'm', ם: 'm', נ: 'n', ן: 'n', ס: 's', פ: 'p', ף: 'p', צ: 'c', ץ: 'c', ק: 'k', ר: 'r', ש: 's', ת: 'x' };
  // how a shiur reads the common abbreviations aloud
  var SAID = {
    "ר'": 'רבי', 'א"ר': 'אמר רבי', 'ת"ר': 'תנו רבנן', 'ת"ש': 'תא שמע', 'א"ל': 'אמר ליה', 'ק"ש': 'קריאת שמע', 'ש"מ': 'שמע מינה',
    'ה"ק': 'הכי קאמר', 'ה"נ': 'הכי נמי', 'מ"ט': 'מאי טעמא', 'א"כ': 'אם כן', 'ס"ד': 'סלקא דעתך', 'ב"ש': 'בית שמאי', 'ב"ה': 'בית הלל',
    'ד"ה': 'דברי הכל', 'נ"מ': 'נפקא מינה', 'מ"מ': 'מכל מקום', 'אע"ג': 'אף על גב', 'אע"פ': 'אף על פי', 'ר"י': 'רבי יהודה', 'ר"מ': 'רבי מאיר',
    'ר"ש': 'רבי שמעון', 'קמ"ל': 'קא משמע לן', 'ב"ד': 'בית דין', 'בד"א': 'במה דברים אמורים', 'אפי\'': 'אפילו', 'אמרי\'': 'אמרינן', "וגו'": 'וגומר',
    "וכו'": 'וכולי', 'בהמ"ז': 'ברכת המזון', 'חש"ו': 'חרש שוטה וקטן', 'ע"ה': 'עם הארץ', 'י"ל': 'יש לומר', 'ק"ו': 'קל וחומר',
  };
  // everyday English carries no evidence about the text; spellings that are also Hebrew or Aramaic words (me, he, la, lo) stay
  var ENGLISH = {};
  ('a about after again all also always an and another any are aren\'t as ask asking at back be because been before being but by call called came can can\'t come comes could did didn\'t do does doesn\'t doing done don\'t down each even ever every everyone everything exactly first fine for from gave get gets give gives go goes going good got great had has have having hear heard hello here him himself his how i i\'ll i\'m if in into is isn\'t it it\'s its just keep know known last learn learning learns let let\'s like listen little long look made make makes many may maybe mean meaning means might mishnah more most much must my name need never next no none not nothing now number of off oh okay ok on one ones only or other our out over page people person place point put question read reading reads really reason right said same say saying says second see seems should show so some somebody someone something sometimes sorry speak speaking start still take talk talking tell telling than thank that that\'s the their them then there therefore there\'s these they they\'re thing things think this those three through time to told too two understand until up us use very want wants was wasn\'t way we well we\'re went were what what\'s when where which while who whole why will with without word words would wouldn\'t yeah yes you your you\'re').split(' ').forEach(function (w) { ENGLISH[w] = 1; });

  var said = Object.create(null);
  Object.keys(SAID).forEach(function (k) { said[k] = SAID[k]; });
  function clean(w) {
    return String(w).replace(/<[^>]*>/g, '').replace(/[\u0591-\u05C7]/g, '').replace(/[״”“]/g, '"').replace(/[׳’‘`]/g, "'").replace(/[.,:;?!()[\]{}]/g, '');
  }
  function hebrew(w) {
    var full = said[w], lead = '';
    if (!full && /^[ודלבכמשה]/.test(w) && said[w.slice(1)]) { full = said[w.slice(1)]; lead = w[0]; }
    if (full) return full.split(' ').map(function (x, i) { return hebrew(i ? x : lead + x); }).join('');
    var out = '';
    for (var i = 0; i < w.length; i++) out += w[i] === 'ו' ? (i ? '' : 'v') : HEB[w[i]] || '';
    return out;
  }
  function latin(w) {
    w = w.toLowerCase();
    if (ENGLISH[w.replace(/[^a-z']/g, '')]) return '';
    return w.replace(/[^a-z]/g, '').replace(/tch|kh|ch|ck/g, 'k').replace(/sch|sh/g, 's').replace(/tz|ts|zz/g, 'C').replace(/th/g, 'X').replace(/ph|f/g, 'p')
      .replace(/c(?=[eiy])/g, 's').replace(/[cqx]/g, 'k').replace(/j/g, 'g').replace(/[aeiouyhw]/g, '').toLowerCase().replace(/(.)\1+/g, '$1');
  }
  function phones(word) {
    var w = clean(word);
    return /[\u05D0-\u05EA]/.test(w) ? hebrew(w) : latin(w);
  }
  var NEAR = { dt: 0.6, tx: 1, sx: 0.8, dx: 0.5, cs: 0.7, ct: 0.3, cz: 0.5, sz: 0.6, gk: 0.4, bp: 0.5, bv: 0.9, pv: 0.4, mn: 0.3, bm: 0.1 };
  var LETTERS = 'bgdzktlmnspcrxv';
  function like(a, b) { return a === b ? 1 : NEAR[a < b ? a + b : b + a] || -1; }

  function stream(words) {
    var p = [], w = [];
    words.forEach(function (x, i) { var s = phones(x); for (var k = 0; k < s.length; k++) { p.push(s[k]); w.push(i); } });
    return { p: p, w: w };
  }
  // one pass over a stretch of the recording: at each moment the teacher is either away from the text (idle) or reading somewhere in it; starting to read at phone j costs cost(i, j)
  function pass(A, lo, hi, T, cost, o) {
    var n = hi - lo, m = T.p.length, i, j;
    var prev = new Float32Array(m).fill(-1e9), cur = new Float32Array(m), idle = 0;
    var back = new Uint8Array(n * m), left = new Int32Array(n + 1).fill(-1), table = {};
    for (i = 0; i < LETTERS.length; i++) {
      table[LETTERS[i]] = new Float32Array(m);
      for (j = 0; j < m; j++) table[LETTERS[i]][j] = like(LETTERS[i], T.p[j]);
    }
    for (i = 0; i < n; i++) {
      var s = table[A.p[lo + i]], best = idle, at = -1, was = idle, row = i * m;
      for (j = 0; j < m; j++) {
        var v = was - cost(lo + i, j) + s[j], b = 1;
        if (j && prev[j - 1] + s[j] > v) { v = prev[j - 1] + s[j]; b = 2; }
        if (prev[j] - o.gap > v) { v = prev[j] - o.gap; b = 3; }
        if (j && cur[j - 1] - o.gap > v) { v = cur[j - 1] - o.gap; b = 4; }
        cur[j] = v;
        back[row + j] = b;
        if (v - o.exit > best) { best = v - o.exit; at = j; }
      }
      idle = best;
      left[i + 1] = at;
      var t = prev; prev = cur; cur = t;
    }
    var runs = [], run = null;
    i = n; j = -1;
    while (i > 0) {
      if (j < 0) { if (left[i] < 0) { i--; continue; } j = left[i]; run = []; }
      b = back[(i - 1) * m + j];
      if (b === 1 || b === 2) {
        run.push([lo + i - 1, j, like(A.p[lo + i - 1], T.p[j])]);
        i--;
        if (b === 1) { runs.push(run.reverse()); j = -1; } else j--;
      } else if (b === 3) i--; else j--;
    }
    return runs.reverse();
  }
  function weigh(run) {
    var a = run[run.length - 1][0] - run[0][0] + 1, b = run[run.length - 1][1] - run[0][1] + 1, hit = 0;
    run.forEach(function (x) { hit += x[2]; });
    return { hit: hit, share: hit / Math.max(a, b) };
  }
  // long recordings go in stretches, so memory follows the stretch and not the whole shiur; a stretch ends at the longest pause near its limit
  function stretches(A, heard, size) {
    var out = [], lo = 0, n = A.p.length;
    while (n - lo > size) {
      var cut = lo + size, best = -1;
      for (var i = lo + (size >> 1); i < lo + size; i++) {
        var gap = A.w[i] === A.w[i - 1] ? -1 : heard[A.w[i]].start - heard[A.w[i - 1]].end;
        if (gap > best) { best = gap; cut = i; }
      }
      out.push([lo, cut]);
      lo = cut;
    }
    if (n > lo) out.push([lo, n]);
    return out;
  }

  // heard: [{word, start, end}], text: [word]; gives back the moments a word of the text was read: [{w, start, end, sure}]
  function align(heard, text, options) {
    var o = Object.assign({ gap: 1.2, exit: 2, first: 6, second: 3.5, keep: 10, share: 0.6, size: 3500, progress: null }, options);
    var A = stream(heard.map(function (x) { return x.word; })), T = stream(text), parts = stretches(A, heard, o.size), done = 0;
    if (!A.p.length || !T.p.length) return { words: [], runs: [] };
    function sweep(cost) {
      var all = [];
      parts.forEach(function (s) {
        all = all.concat(pass(A, s[0], s[1], T, cost, o));
        if (o.progress) o.progress(++done / (parts.length * 2));
      });
      return all;
    }
    // first pass: anywhere in the text, keeping only strong evidence
    var strong = sweep(function () { return o.first; }).map(function (r) { return { r: r, k: weigh(r) }; }).filter(function (x) { return x.k.hit >= o.keep + 1 && x.k.share >= o.share; });
    // a shiur mostly moves forward, so the heaviest forward chain gives the expected place at each moment
    var end = -1;
    strong.forEach(function (x, k) {
      x.best = x.k.hit; x.from = -1;
      for (var q = 0; q < k; q++) {
        var y = strong[q], jump = x.r[0][1] - y.r[y.r.length - 1][1];
        if (jump < -(x.r.length + 15)) continue;
        var v = y.best + x.k.hit - Math.min(12, Math.max(0, jump - 80) / 40);
        if (v > x.best) { x.best = v; x.from = q; }
      }
      if (end < 0 || x.best > strong[end].best) end = k;
    });
    if (end < 0) return { words: [], runs: [] };
    var pts = [];
    for (var k = end; k >= 0; k = strong[k].from) { var r = strong[k].r; pts.push(r[r.length - 1], r[0]); }
    pts.reverse();
    var expect = new Float32Array(A.p.length), q = 0;
    for (var i = 0; i < expect.length; i++) {
      while (q + 1 < pts.length && pts[q + 1][0] <= i) q++;
      var a = pts[q], b = pts[q + 1];
      expect[i] = i <= a[0] || !b ? a[1] : a[1] + ((b[1] - a[1]) * (i - a[0])) / Math.max(1, b[0] - a[0]);
    }
    // second pass: near the expected place a short quotation is enough, far from it much more is needed
    var runs = sweep(function (i, j) { var d = Math.abs(j - expect[i]); return o.second + (d < 70 ? d / 70 : 1 + Math.min(9, (d - 70) / 40)); })
      .map(function (r) { return { r: r, k: weigh(r) }; })
      .filter(function (x) { var d = Math.abs(x.r[0][1] - expect[x.r[0][0]]); return x.k.share >= o.share && x.k.hit >= (d < 120 ? o.keep - 2.5 : o.keep + 4); });
    var words = [], shape = [];
    runs.forEach(function (x) {
      var by = {}, order = [];
      x.r.forEach(function (c) {
        var w = T.w[c[1]];
        if (!by[w]) { by[w] = { hit: 0, a: [] }; order.push(w); }
        by[w].hit += Math.max(0, c[2]);
        by[w].a.push(A.w[c[0]]);
      });
      order.forEach(function (w) {
        var sure = by[w].hit / phones(text[w]).length;
        if (sure < 0.5) return;
        var h = by[w].a.map(function (n) { return heard[n]; });
        words.push({ w: w, start: h[0].start, end: h[h.length - 1].end, sure: Math.round(sure * 100) / 100, run: shape.length });
      });
      shape.push({ start: heard[A.w[x.r[0][0]]].start, end: heard[A.w[x.r[x.r.length - 1][0]]].end, from: T.w[x.r[0][1]], to: T.w[x.r[x.r.length - 1][1]], hit: x.k.hit, share: x.k.share });
    });
    return { words: words, runs: shape };
  }

  // what plays when: every matched word with its time, the words between two matched ones filled in evenly, the learner's own corrections winning over the automatic match
  function timeline(result, heard, own) {
    var fixes = (own && own.fixes) || [], runs = result.runs.map(function () { return []; });
    result.words.forEach(function (x) { runs[x.run].push({ t: x.start, w: x.w }); });
    fixes.forEach(function (f) {
      runs = runs.filter(function (r) {
        if (!r.length || f.t < r[0].t - 1 || f.t > r[r.length - 1].t + 3) return true;
        var near = r.reduce(function (a, b) { return Math.abs(b.w - f.w) < Math.abs(a.w - f.w) ? b : a; });
        if (Math.abs(near.w - f.w) > 3 || Math.abs(near.t - f.t) > 12) return false; // the match was at the wrong place
        var by = f.t - near.t;
        r.forEach(function (x) { x.t += by; }); // right place, a little early or late
        return true;
      });
    });
    var out = [];
    runs.forEach(function (r, n) {
      r.sort(function (a, b) { return a.t - b.t || a.w - b.w; });
      r.forEach(function (x, i) {
        out.push({ t: x.t, w: x.w, line: n });
        var y = r[i + 1];
        if (y && y.w - x.w > 1 && y.w - x.w <= 12) for (var k = 1; k < y.w - x.w; k++) out.push({ t: x.t + ((y.t - x.t) * k) / (y.w - x.w), w: x.w + k, line: n });
      });
    });
    fixes.forEach(function (f, i) { out.push({ t: f.t, w: f.w, line: 'f' + i }); });
    return out.sort(function (a, b) { return a.t - b.t || a.w - b.w; });
  }
  // stretches with nobody speaking words: silence, shuffling, a truck outside; a little is left on each side so speech is not clipped
  function pauses(heard, duration, own, shortest) {
    var out = [], last = 0, pad = 0.35;
    shortest = shortest || 2;
    heard.concat(duration ? [{ start: duration, end: duration }] : []).forEach(function (x) {
      if (x.start - last >= shortest) out.push({ from: last ? last + pad : 0, to: x.start === duration ? duration : x.start - pad, kind: 'pause' });
      last = Math.max(last, x.end);
    });
    var keep = (own && own.keeps) || [];
    out = out.filter(function (s) { return !keep.some(function (k) { return k.from < s.to && k.to > s.from; }); });
    return out.concat(((own && own.skips) || []).map(function (s) { return { from: s.from, to: s.to, kind: 'own' }; })).sort(function (a, b) { return a.from - b.from; });
  }

  function spread(textLine, from, to) {
    var w = String(textLine).replace(/<[^>]*>/g, ' ').split(/\s+/).filter(Boolean), size = w.join('').length || 1, at = from;
    return w.map(function (x) { var d = ((to - from) * x.length) / size, r = { word: x, start: at, end: at + d }; at += d; return r; });
  }
  function clock(s) { return s.replace(',', '.').split(':').reduce(function (a, b) { return a * 60 + Number(b); }, 0); }
  // a transcript with times from any program: SRT, WebVTT, or the JSON the Whisper family writes
  function readTranscript(raw) {
    var out = [], d = null;
    try { d = JSON.parse(raw); } catch (e) {}
    function add(x) {
      if (Array.isArray(x)) x = { word: x[0], start: x[1], end: x[2] };
      var a = Number(x.start), b = Number(x.end), w = String(x.word == null ? x.text || '' : x.word).trim();
      if (w && isFinite(a) && a >= 0) out.push({ word: w, start: a, end: isFinite(b) && b >= a ? b : a + 0.3 });
    }
    if (d && typeof d === 'object') {
      if (Array.isArray(d.words)) d.words.forEach(add);
      else (Array.isArray(d) ? d : d.segments || []).forEach(function (s) {
        if (s && Array.isArray(s.words) && s.words.length) s.words.forEach(add);
        else if (s && s.text != null && isFinite(s.start) && isFinite(s.end)) out = out.concat(spread(s.text, Number(s.start), Number(s.end)));
        else if (s) add(s);
      });
    } else {
      String(raw).replace(/\r/g, '').split(/\n\s*\n/).forEach(function (b) {
        var m = /((?:\d+:)?\d+:\d+[.,]\d+)\s*-->\s*((?:\d+:)?\d+:\d+[.,]\d+)[^\n]*\n([\s\S]*)/.exec(b);
        if (m) out = out.concat(spread(m[3], clock(m[1]), clock(m[2])));
      });
    }
    return out.sort(function (a, b) { return a.start - b.start; });
  }

  var api = { align: align, phones: phones, timeline: timeline, pauses: pauses, readTranscript: readTranscript };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.IYUN_SHIUR_MATCH = api;
  // the same file is the worker: one job in, progress and one answer out
  if (typeof WorkerGlobalScope !== 'undefined' && root instanceof WorkerGlobalScope)
    root.onmessage = function (e) {
      try {
        root.postMessage({ done: align(e.data.heard, e.data.text, { progress: function (p) { root.postMessage({ progress: p }); } }) });
      } catch (x) { root.postMessage({ error: String((x && x.message) || x) }); }
    };
})(typeof self !== 'undefined' ? self : this);
