// tells the voices in a recording apart, on the learner's own device: a small speaker model gives each two seconds of speech a "voice print", prints that are alike are one person. Nothing is sent anywhere. Runs as a worker; the sums are also used by the tests
(function (root) {
  'use strict';
  var RATE = 16000, SPAN = 2, STEP = 1, ALIKE = 0.45;
  // what the model listens to: 80 bands of loudness, 100 times a second
  var N = 512, LONG = 400, HOP = 160, BANDS = 80, shape = new Float32Array(LONG), cos = new Float32Array(N / 2), sin = new Float32Array(N / 2), flip = new Uint16Array(N), bank = [];
  (function () {
    var i, b, k;
    for (i = 0; i < LONG; i++) shape[i] = Math.pow(0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (LONG - 1)), 0.85);
    for (i = 0; i < N / 2; i++) { cos[i] = Math.cos((2 * Math.PI * i) / N); sin[i] = -Math.sin((2 * Math.PI * i) / N); }
    for (i = 0; i < N; i++) for (b = 0; b < 9; b++) flip[i] |= ((i >> b) & 1) << (8 - b);
    function mel(f) { return 1127 * Math.log(1 + f / 700); }
    var low = mel(20), wide = (mel(RATE / 2) - low) / (BANDS + 1);
    for (b = 0; b < BANDS; b++) {
      var from = -1, w = [], left = low + b * wide;
      for (k = 0; k < N / 2; k++) { var m = (mel((k * RATE) / N) - left) / wide; if (m > 0 && m < 2) { if (from < 0) from = k; w.push(m <= 1 ? m : 2 - m); } }
      bank.push([from, w]);
    }
  })();
  function spectrum(re, im) {
    var i, s, k;
    for (i = 0; i < N; i++) { var j = flip[i]; if (j > i) { var t = re[i]; re[i] = re[j]; re[j] = t; } }
    im.fill(0);
    for (s = 2; s <= N; s <<= 1) for (i = 0; i < N; i += s) for (k = 0; k < s >> 1; k++) {
      var c = cos[(k * N) / s], d = sin[(k * N) / s], a = i + k, b = a + (s >> 1), x = re[b] * c - im[b] * d, y = re[b] * d + im[b] * c;
      re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y;
    }
  }
  function bands(pcm) {
    var T = Math.max(0, 1 + Math.floor((pcm.length - LONG) / HOP)), out = new Float32Array(T * BANDS), re = new Float32Array(N), im = new Float32Array(N), t, i, b;
    for (t = 0; t < T; t++) {
      var mean = 0;
      for (i = 0; i < LONG; i++) mean += pcm[t * HOP + i];
      mean /= LONG; re.fill(0);
      for (i = 0; i < LONG; i++) re[i] = (pcm[t * HOP + i] - mean) * 32768;
      for (i = LONG - 1; i > 0; i--) re[i] -= 0.97 * re[i - 1];
      re[0] *= 0.03;
      for (i = 0; i < LONG; i++) re[i] *= shape[i];
      spectrum(re, im);
      for (b = 0; b < BANDS; b++) { var e = 0, w = bank[b][1], at = bank[b][0]; for (i = 0; i < w.length; i++) e += w[i] * (re[at + i] * re[at + i] + im[at + i] * im[at + i]); out[t * BANDS + b] = Math.log(Math.max(e, 1.19e-7)); }
    }
    for (b = 0; b < BANDS; b++) { var sum = 0; for (t = 0; t < T; t++) sum += out[t * BANDS + b]; for (t = 0; t < T; t++) out[t * BANDS + b] -= sum / T; }
    return { data: out, frames: T, bands: BANDS };
  }
  // the moments of a piece that are loud enough to be speech
  function spoken(pcm, start) {
    var fr = RATE / 10, loud = [], out = [], i, k;
    for (i = 0; i + fr <= pcm.length; i += fr) { var e = 0; for (k = i; k < i + fr; k++) e += pcm[k] * pcm[k]; loud.push(10 * Math.log10(e / fr + 1e-10)); }
    var sorted = loud.slice().sort(function (a, b) { return a - b; }), floor = sorted[Math.floor(sorted.length * 0.1)], top = sorted[Math.floor(sorted.length * 0.9)], line = Math.max(-60, Math.min(floor + (top - floor) * 0.2, top - 6));
    for (i = Math.ceil(start / STEP) * STEP; (i + SPAN - start) * RATE <= pcm.length + 1; i += STEP) {
      var at = Math.round((i - start) * 10), n = 0;
      for (k = at; k < at + SPAN * 10; k++) if (loud[k] > line) n++;
      if (n >= SPAN * 5) out.push(i);
    }
    return out;
  }
  function dot(a, b) { var s = 0; for (var i = 0; i < a.length; i++) s += a[i] * b[i]; return s; }
  function unit(v) { var n = Math.sqrt(dot(v, v)) || 1, out = new Float32Array(v.length); for (var i = 0; i < v.length; i++) out[i] = v[i] / n; return out; }
  function middle(list) { var m = new Float32Array(list[0].length); list.forEach(function (v) { for (var i = 0; i < m.length; i++) m[i] += v[i]; }); return unit(m); }
  // prints: [{t, v}], v of length 1. Gives {step, voices: [{seconds, at: [moments to listen to]}], each: [voice number, -1 when unclear, per second; null where nobody speaks]}, the one who speaks most first
  function group(prints) {
    var left = prints.slice(), found = [], tries, k;
    while (left.length >= 4 && found.length < 8) {
      var best = null, most = 0, by = Math.max(1, Math.floor(left.length / 60));
      for (k = 0; k < left.length; k += by) { var n = 0; for (var q = 0; q < left.length; q++) if (dot(left[k].v, left[q].v) > ALIKE) n++; if (n > most) { most = n; best = left[k].v; } }
      if (most < 4) break;
      for (tries = 0; tries < 5; tries++) { var near = left.filter(function (x) { return dot(x.v, best) > ALIKE; }); if (!near.length) break; best = middle(near.map(function (x) { return x.v; })); }
      var rest = left.filter(function (x) { return dot(x.v, best) <= ALIKE; });
      if (left.length - rest.length < 4) break;
      if (!found.some(function (f) { return dot(f, best) > 0.6; })) found.push(best);
      left = rest;
    }
    var end = prints.length ? prints[prints.length - 1].t + SPAN : 0, seen = [], each = [], sure = [], i;
    prints.forEach(function (x) {
      var how = found.map(function (f) { return dot(x.v, f); }), top = Math.max.apply(null, how), who = how.indexOf(top);
      if (top > ALIKE) (sure[who] = sure[who] || []).push([top, x.t]);
      for (var s = x.t; s < x.t + SPAN; s++) (seen[s] = seen[s] || []).push(how);
    });
    // a second is heard in two overlapping prints, their middle decides
    for (i = 0; i < end; i++) {
      if (!seen[i] || !found.length) { each.push(seen[i] ? -1 : null); continue; }
      var mean = found.map(function (f, n) { return seen[i].reduce(function (a, h) { return a + h[n]; }, 0) / seen[i].length; }), high = Math.max.apply(null, mean);
      each.push(high > ALIKE - 0.03 ? mean.indexOf(high) : -1);
    }
    // a change of one lone second is a slip of the model, not a person
    each = each.map(function (w, i) { return w !== null && i && each[i - 1] !== null && each[i - 1] === each[i + 1] && w !== each[i - 1] ? each[i - 1] : w; });
    var order = found.map(function (f, i) { return { i: i, seconds: each.filter(function (w) { return w === i; }).length }; }).filter(function (x) { return x.seconds > 2; }).sort(function (a, b) { return b.seconds - a.seconds; }), number = {};
    order.forEach(function (x, n) { number[x.i] = n; });
    return {
      voices: order.map(function (x) { return { seconds: x.seconds, at: (sure[x.i] || []).sort(function (a, b) { return b[0] - a[0]; }).slice(0, 3).map(function (y) { return y[1]; }) }; }),
      each: each.map(function (w) { return w === null ? null : number[w] === undefined ? -1 : number[w]; }),
    };
  }

  var api = { bands: bands, spoken: spoken, group: group, unit: unit, SPAN: SPAN, RATE: RATE };
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (typeof WorkerGlobalScope === 'undefined' || !(root instanceof WorkerGlobalScope)) return;
  // the worker: {pcm, start} for each piece in order, then {end: true}
  var model = null, prints = [], line = Promise.resolve();
  function open() {
    if (!model) model = (async function () {
      root.importScripts('vendor/voice/ort.js');
      var here = root.location.href.replace(/[^/]*$/, ''), ort = root.ort;
      ort.env.wasm.numThreads = 1; ort.env.wasm.proxy = false;
      ort.env.wasm.wasmPaths = { mjs: here + 'vendor/voice/ort-glue.js', wasm: here + 'vendor/voice/ort.wasm' };
      var r = await fetch(here + 'vendor/voice/speaker.onnx');
      if (!r.ok) throw Error('The voice finder could not be downloaded.');
      return ort.InferenceSession.create(new Uint8Array(await r.arrayBuffer()), { executionProviders: ['wasm'] });
    })();
    return model;
  }
  async function piece(d) {
    var session = await open(), when = spoken(d.pcm, d.start);
    for (var i = 0; i < when.length; i++) {
      var from = Math.round((when[i] - d.start) * RATE), b = bands(d.pcm.subarray(from, from + SPAN * RATE));
      var out = await session.run({ x: new root.ort.Tensor('float32', b.data, [1, b.frames, b.bands]) });
      prints.push({ t: when[i], v: unit(out.embedding.data) });
    }
    root.postMessage({ heard: d.start + d.pcm.length / RATE });
  }
  root.onmessage = function (e) {
    line = line.then(function () { return e.data.end ? root.postMessage({ done: group(prints) }) : piece(e.data); })
      .catch(function (x) { root.postMessage({ error: String((x && x.message) || x) }); });
  };
})(typeof self !== 'undefined' ? self : this);
