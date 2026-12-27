// follow a recorded shiur on the daf or in a book: the recording is matched to the words of the text (shiur-match.js), then a small player stays open while the daf turns by itself and the word being read lights up; recordings, matches and corrections are kept in this browser only
(function () {
  'use strict';
  var M = window.IYUN_SHIUR_MATCH, RATE = 16000, PIECE = 55, WHOLE_MAX = 160 * 1024 * 1024;
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function button(text, cls, fn, label) { var b = el('button', cls || 'ws-btn', text); b.type = 'button'; if (label) b.setAttribute('aria-label', label); b.onclick = fn; return b; }
  function fmt(t) { t = Math.max(0, Math.floor(t || 0)); var h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = t % 60; return (h ? h + ':' + (m < 10 ? '0' : '') : '') + m + ':' + (s < 10 ? '0' : '') + s; }
  function owner() { var c = window.IYUN_CLOUD; return (c && c.user && c.user.id) || ''; }

  // what the player needs from a reader: the parts of the text in order (an amud, a chapter), the words of any part, and ways to open a part, find a word on the page and move to a line; a word is known by its part and its key
  function dafReader(R) {
    return {
      id: window.IYUN_TRACTATE, one: 'daf', many: 'dapim', moved: 'iyun:daf', name: function (part) { return part; },
      parts: R.dapim, words: R.words, english: R.english, here: function () { return R.daf().dafEn; }, open: R.openDaf, line: R.segment, goLine: R.goSegment, lineOf: R.phraseOf,
      node: function (key) { return document.querySelector('#colMain .w[data-key="' + key + '"], .col-main .w[data-key="' + key + '"]') || document.querySelector('.w[data-key="' + key + '"]'); },
      keyAt: function (target) { var w = target.closest('.w[data-key]'); return w && w.dataset.key; },
    };
  }
  function bookReader(B) {
    return {
      id: 'book:' + B.canonical, one: 'section', many: 'sections', moved: 'iyun:book-loaded', name: function (part) { return String(B.sectionName(part)); },
      parts: function () { return B.outline.map(function (o) { return o.id; }); },
      words: function (part) { return B.linesOf(part).then(function (lines) {
        var out = [];
        lines.forEach(function (l, i) { l.he.split(/\s+/).filter(Boolean).forEach(function (t, n) { if (!/^\{[פס]\}$/.test(t)) out.push({ key: i + ':' + n, h: t }); }); });
        return out;
      }); },
      english: function (part) { return B.linesOf(part).then(function (lines) { return lines.map(function (l) { return l.en; }); }); },
      here: function () { return B.section; }, open: B.openSection, line: function () { return B.active; }, goLine: function (i) { B.goSegment(i); }, lineOf: function (key) { return parseInt(key, 10); },
      node: function (key) { var k = key.split(':'); return document.querySelector('#bookText .word[data-segment="' + k[0] + '"][data-word="' + k[1] + '"]'); },
      keyAt: function (target) { var w = target.closest('#bookText .word'); return w && w.dataset.segment + ':' + w.dataset.word; },
    };
  }
  var reader = window.IYUN_READER ? dafReader(window.IYUN_READER) : bookReader(window.IYUN_BOOK);

  // the shelf of recordings
  var opening = null;
  function db() {
    if (!opening) opening = new Promise(function (yes, no) {
      var r = indexedDB.open('iyun-shiurim', 1);
      r.onupgradeneeded = function () { r.result.createObjectStore('shiurim', { keyPath: 'id' }); r.result.createObjectStore('sound'); };
      r.onsuccess = function () { yes(r.result); };
      r.onerror = function () { opening = null; no(r.error); };
    });
    return opening;
  }
  function store(names, mode, fn) {
    return db().then(function (d) { return new Promise(function (yes, no) {
      var t = d.transaction(names, mode), out = fn(t);
      t.oncomplete = function () { yes(out && out.result); };
      t.onerror = t.onabort = function () { no(t.error || Error('Could not save on this device.')); };
    }); });
  }
  // a private window in Safari refuses to keep a file but does keep its bytes. It is asked with one byte in a database of its own: beside the recordings a refusal leaves the store stuck, and WebKit can write the trial over a real recording
  function keepsFiles() {
    return new Promise(function (answer) {
      var r = indexedDB.open('iyun-file-trial', 1);
      r.onupgradeneeded = function () { r.result.createObjectStore('trial'); };
      r.onerror = function () { answer(true); };
      r.onsuccess = function () {
        var d = r.result, t = d.transaction('trial', 'readwrite');
        t.objectStore('trial').put(new Blob(['x']), 'x');
        t.oncomplete = function () { d.close(); answer(true); };
        t.onerror = t.onabort = function () { d.close(); answer(false); };
      };
    });
  }
  var shelf = {
    // a recording belongs to whoever was signed in when it was added, so another account on this browser does not see it
    list: function () { return store(['shiurim'], 'readonly', function (t) { return t.objectStore('shiurim').getAll(); }).then(function (a) { return a.filter(function (x) { return x.owner === owner() && x.tractate === reader.id; }).sort(function (x, y) { return y.added - x.added; }); }); },
    save: function (rec) { return store(['shiurim'], 'readwrite', function (t) { t.objectStore('shiurim').put(rec); }); },
    add: function (rec, blob) {
      return keepsFiles().then(function (yes) { return yes ? blob : blob.arrayBuffer().then(function (b) { return { bytes: b, type: blob.type }; }); })
        .then(function (sound) { return store(['shiurim', 'sound'], 'readwrite', function (t) { t.objectStore('shiurim').put(rec); t.objectStore('sound').put(sound, rec.id); }); });
    },
    sound: function (id) { return store(['sound'], 'readonly', function (t) { return t.objectStore('sound').get(id); }).then(function (x) { return x && !(x instanceof Blob) ? new Blob([x.bytes], { type: x.type }) : x; }); },
    remove: function (id) { return store(['shiurim', 'sound'], 'readwrite', function (t) { t.objectStore('shiurim').delete(id); t.objectStore('sound').delete(id); }); },
  };

  // sound to 16 kHz mono pieces. An MP3 is cut at its own frame marks and decoded a few minutes at a time, so a shiur of many hours fits in memory; other kinds are decoded whole
  function mp3Slices(u8) {
    var at = 0, slices = [], from = 0, t = 0, begun = 0, bits = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], low = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160], good = 0;
    if (u8[0] === 73 && u8[1] === 68 && u8[2] === 51) at = 10 + ((u8[6] << 21) | (u8[7] << 14) | (u8[8] << 7) | u8[9]);
    from = at;
    while (at + 4 < u8.length) {
      var v = (u8[at + 1] >> 3) & 3, r = (u8[at + 2] >> 2) & 3, b = u8[at + 2] >> 4;
      if (u8[at] !== 255 || (u8[at + 1] & 0xe6) !== 0xe2 || v === 1 || r === 3 || !b || b === 15) { at++; if (!good && at > 65536) return null; continue; }
      var rate = [44100, 48000, 32000][r] / (v === 3 ? 1 : v === 2 ? 2 : 4), n = v === 3 ? 1152 : 576;
      var size = Math.floor(((n / 8) * (v === 3 ? bits : low)[b] * 1000) / rate) + ((u8[at + 2] >> 1) & 1);
      good++; at += size; t += n / rate;
      if (t - begun >= 180) { slices.push([from, Math.min(at, u8.length), begun]); from = at; begun = t; }
    }
    if (good < 20) return null;
    if (from < u8.length) slices.push([from, u8.length, begun]);
    return slices;
  }
  function mono(buf) {
    var a = buf.getChannelData(0);
    if (buf.numberOfChannels < 2) return a;
    var b = buf.getChannelData(1), out = new Float32Array(a.length);
    for (var i = 0; i < a.length; i++) out[i] = (a[i] + b[i]) / 2;
    return out;
  }
  function wav(pcm) {
    // each piece is brought to the same loudness, a quiet phone recording is otherwise missed
    var top = 0.01, i; for (i = 0; i < pcm.length; i++) top = Math.max(top, Math.abs(pcm[i]));
    var gain = Math.min(8, 0.9 / top), v = new DataView(new ArrayBuffer(44 + pcm.length * 2));
    function s(at, x) { for (var k = 0; k < 4; k++) v.setUint8(at + k, x.charCodeAt(k)); }
    s(0, 'RIFF'); v.setUint32(4, 36 + pcm.length * 2, true); s(8, 'WAVE'); s(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, RATE, true); v.setUint32(28, RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); s(36, 'data'); v.setUint32(40, pcm.length * 2, true);
    for (i = 0; i < pcm.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, pcm[i] * gain)) * 32767, true);
    return v.buffer;
  }
  // cut near PIECE seconds, at the quietest moment, so no word is split
  function quietest(pcm, lo, hi) {
    var w = RATE / 5, best = Infinity, at = hi;
    for (var i = lo; i + w <= hi; i += w / 2) { var e = 0; for (var k = i; k < i + w; k += 4) e += pcm[k] * pcm[k]; if (e < best) { best = e; at = i + w / 2; } }
    return Math.floor(at);
  }
  async function eachPiece(blob, use) {
    var ctx = new OfflineAudioContext(1, 1, RATE), u8 = new Uint8Array(await blob.arrayBuffer()), slices = mp3Slices(u8);
    if (!slices && blob.size > WHOLE_MAX) throw Error('This file is too large to open at once. Save it as an MP3 and add it again; an MP3 can be any length.');
    slices = slices || [[0, u8.length, 0]];
    var rest = new Float32Array(0), start = 0;
    for (var i = 0; i < slices.length; i++) {
      var pcm;
      try { pcm = mono(await ctx.decodeAudioData(u8.slice(slices[i][0], slices[i][1]).buffer)); }
      catch (e) { if (slices.length === 1) throw Error('This browser cannot read that recording. Try an MP3, M4A or WAV file.'); continue; }
      if (!rest.length) start = slices[i][2];
      var all = new Float32Array(rest.length + pcm.length); all.set(rest); all.set(pcm, rest.length);
      var at = 0, last = i === slices.length - 1;
      while (all.length - at > PIECE * RATE || (last && at < all.length)) {
        var cut = all.length - at > PIECE * RATE ? quietest(all, at + (PIECE - 10) * RATE, at + PIECE * RATE) : all.length;
        await use(all.slice(at, cut), start + at / RATE);
        at = cut;
      }
      rest = all.slice(at); start += at / RATE;
    }
  }
  async function hear(rec, blob, say, stopped) {
    rec.pieces = rec.pieces || {};
    var going = [], failed = null, done = 0;
    async function send(pcm, start, key) {
      for (var tries = 0; ; tries++) {
        var r = await fetch('api/listen?language=' + rec.language, { method: 'POST', headers: { 'content-type': 'audio/wav' }, body: wav(pcm) }).catch(function () { return null; });
        var d = r && (await r.json().catch(function () { return null; }));
        if (r && r.ok && d) { rec.pieces[key] = d.words.map(function (w) { return { word: w[0], start: w[1] + start, end: w[2] + start }; }); return shelf.save(rec); }
        if ((r && r.status < 500) || tries >= 2) throw Error((d && d.error) || 'The connection was lost. What is done so far is saved.');
        await new Promise(function (go) { setTimeout(go, 1500 * (tries + 1)); });
      }
    }
    await eachPiece(blob, async function (pcm, start) {
      if (stopped()) throw Error('Stopped. What is done so far is saved.');
      if (failed) throw failed;
      var key = start.toFixed(1), end = start + pcm.length / RATE;
      say(Math.min(1, end / (rec.duration || end)));
      if (rec.pieces[key] || pcm.length < RATE / 2) return;
      while (going.length >= 3) await Promise.race(going);
      var job = send(pcm, start, key).catch(function (e) { failed = e; }).then(function () { going.splice(going.indexOf(job), 1); done++; });
      going.push(job);
    });
    await Promise.all(going);
    if (failed) throw failed;
    return Object.keys(rec.pieces).reduce(function (a, k) { return a.concat(rec.pieces[k]); }, []).sort(function (a, b) { return a.start - b.start; });
  }

  // matching runs in a worker so the page stays usable; without one it runs here
  function match(heard, text, english, say) {
    return new Promise(function (yes, no) {
      var w;
      function here() { var r = M.align(heard, text); return { done: r, asides: M.asides(heard, text, r, english) }; }
      try { w = new Worker('shiur-match.js'); } catch (e) { return yes(here()); }
      w.onmessage = function (e) { if (e.data.progress) return say(e.data.progress); w.terminate(); if (e.data.error) no(Error(e.data.error)); else yes(e.data); };
      w.onerror = function () { w.terminate(); try { yes(here()); } catch (x) { no(x); } };
      w.postMessage({ heard: heard, text: text, english: english });
    });
  }
  async function place(rec, say) {
    var all = reader.parts(), a = all.indexOf(rec.from), b = all.indexOf(rec.to), map = [], text = [], english = [];
    for (var i = a; i <= b; i++) {
      var start = text.length;
      (await reader.words(all[i])).forEach(function (w) { map.push([all[i], w.key]); text.push(w.h); });
      english.push({ from: start, lines: await reader.english(all[i]).catch(function () { return []; }) });
    }
    var out = await match(rec.heard, text, english, say), r = out.done;
    if (!r.runs.length) throw Error('Nothing in this recording matched ' + reader.name(rec.from) + ' to ' + reader.name(rec.to) + '. Check the ' + reader.many + ' and try again.');
    rec.map = map; rec.result = r; rec.own = { fixes: [], skips: [], keeps: [] };
    rec.asides = out.asides; rec.named = M.mentions(rec.heard);
    // a transcript that names its speakers settles who is who; otherwise voices found earlier in this recording still hold
    var told = M.speakers(rec.heard);
    if (told) { rec.voices = told; rec.keepVoices = [0]; }
    return shelf.save(rec);
  }

  // tells the voices apart on this device: the pieces go to shiur-voices.js one at a time, so a long recording never waits in memory
  function voices(rec, blob, say, stopped) {
    return new Promise(function (yes, no) {
      var w = new Worker('shiur-voices.js'), next = null, over = false;
      function end(fn, x) { if (over) return; over = true; w.terminate(); if (next) next(); fn(x); }
      w.onmessage = function (e) {
        if (e.data.error) return end(no, Error('The voices could not be told apart: ' + e.data.error));
        if (e.data.done) return end(yes, e.data.done);
        say(Math.min(1, e.data.heard / (rec.duration || e.data.heard)));
        if (next) { var go = next; next = null; go(); }
      };
      w.onerror = function (e) { if (e.preventDefault) e.preventDefault(); end(no, Error('The voice finder could not start in this browser.')); };
      eachPiece(blob, function (pcm, start) {
        if (over) throw Error('stopped');
        if (stopped()) throw Error('Stopped.');
        return new Promise(function (go) { next = go; w.postMessage({ pcm: pcm, start: start }, [pcm.buffer]); });
      }).then(function () { if (!over) w.postMessage({ end: true }); }, function (x) { end(no, x); });
    });
  }

  // the player
  var live = null;
  function play(rec, blob) {
    if (live) live.close();
    var url = URL.createObjectURL(blob), audio = el('audio'), bar = el('section', 'shiur-bar'), P = {}, line = [], quiet = [], now = -1, tapping = null, turning = false, marking = null, looping = null, frame = 0, savedAt = 0, passage = -1, lit = '', all = [], finding = false, passed = null, sound = null;
    rec.own = rec.own || { fixes: [], skips: [], keeps: [] };
    bar.setAttribute('aria-label', 'Shiur player');
    audio.preload = 'metadata';
    var top = el('div', 'shiur-row'), more = el('div', 'shiur-row shiur-more'), mend = el('div', 'shiur-row shiur-more shiur-mend'), say = el('span', 'shiur-say'); say.setAttribute('role', 'status');
    var go = button('▶', 'shiur-play', function () { if (audio.paused) audio.play().catch(function () { say.textContent = 'This browser cannot play that recording.'; }); else audio.pause(); }, 'Play');
    var time = el('span', 'shiur-time'), where = button('', 'shiur-where', function () { setFollow(true); now = -1; show(); }, null);
    var track = el('div', 'shiur-track'), marks = el('div', 'shiur-marks'), seek = el('input'); marks.setAttribute('aria-hidden', 'true');
    seek.type = 'range'; seek.min = 0; seek.step = 0.1; seek.setAttribute('aria-label', 'Position in the shiur'); seek.oninput = function () { looping = null; audio.currentTime = Number(seek.value); };
    track.append(marks, seek);
    var speed = el('select'); speed.setAttribute('aria-label', 'Speed');
    [0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2].forEach(function (x) { var o = el('option', null, x + '×'); o.value = x; speed.append(o); });
    speed.value = rec.speed || 1; speed.onchange = function () { rec.speed = audio.playbackRate = Number(speed.value); keep(); };
    function toggle(text, on, fn) { var b = button(text, 'shiur-toggle', function () { fn(b.getAttribute('aria-pressed') !== 'true'); }); b.setAttribute('aria-pressed', String(!!on)); return b; }
    var follow = toggle('Follow', true, setFollow), skip = toggle('Skip pauses', rec.skip !== false, function (on) { rec.skip = on; skip.setAttribute('aria-pressed', String(on)); rebuild(); keep(); });
    var hush = toggle('Skip other voices', rec.skipVoices !== false, function (on) { rec.skipVoices = on; hush.setAttribute('aria-pressed', String(on)); rebuild(); keep(); });
    var stay = toggle('Skip tangents', rec.skipAsides, function (on) { rec.skipAsides = on; stay.setAttribute('aria-pressed', String(on)); rebuild(); keep(); });
    var clean = toggle('Reduce background noise', false, function (on) { clean.setAttribute('aria-pressed', String(on)); quieten(on); });
    var open = button('Voices and tangents', 'shiur-toggle', function () { var on = sheet.hidden; sheet.hidden = !on; open.setAttribute('aria-expanded', String(on)); if (on) fill(); settle(); }); open.setAttribute('aria-expanded', 'false');
    var sheet = el('div', 'shiur-sheet'), tag = el('div', 'shiur-row shiur-tag'); sheet.hidden = tag.hidden = true;
    var tap = toggle('Tap a word to hear it', false, function (on) { arm(on ? 'hear' : null); }), fix = toggle('Fix the place', false, function (on) { arm(on ? 'fix' : null); });
    var loop = toggle('Repeat this line', false, function (on) { looping = on ? around() : null; loop.setAttribute('aria-pressed', String(!!looping)); if (on && !looping) say.textContent = 'Nothing is being read here to repeat.'; });
    var here = button('It is at my passage', 'shiur-toggle', function () { var p = reader.line(), daf = reader.here(); var i = rec.map.findIndex(function (m) { return m[0] === daf && inPhrase(m[1], p); }); if (i < 0) say.textContent = 'This passage is not part of the shiur’s ' + reader.many + '.'; else correct(i); });
    var undo = button('Undo fix', 'shiur-toggle', function () { rec.own.fixes.pop(); rebuild(); keep(); });
    var cut = button('Skip from here', 'shiur-toggle', function () {
      if (marking == null) { marking = audio.currentTime; cut.textContent = 'Skip to here'; say.textContent = 'Play or move to where the shiur picks up again, then press “Skip to here”.'; return; }
      var a = Math.min(marking, audio.currentTime), b = Math.max(marking, audio.currentTime); marking = null; cut.textContent = 'Skip from here';
      if (b - a > 0.5) { rec.own.skips.push({ from: a, to: b }); rebuild(); keep(); say.textContent = 'That part will be skipped.'; }
    });
    var hearAll = button('Play this skipped part', 'shiur-toggle', function () {
      var t = audio.currentTime, s = quiet.filter(function (q) { return t >= q.from - 0.5 && t - q.to < 6; }).pop();
      if (!s) { say.textContent = 'Nothing was skipped just here.'; return; }
      include(s, true); audio.currentTime = s.from;
    });
    function inPhrase(key, p) { return reader.lineOf(key) === p; }
    top.append(button('−10', 'shiur-jump', function () { audio.currentTime = Math.max(0, audio.currentTime - 10); }, 'Back 10 seconds'), go, button('+10', 'shiur-jump', function () { audio.currentTime = Math.min(audio.duration || 0, audio.currentTime + 10); }, 'Forward 10 seconds'), time, track, speed, where,
      button('✕', 'shiur-close', function () { P.close(); }, 'Close the shiur player'));
    more.append(follow, skip, hush, stay, open, clean, loop, tap, fix); mend.append(here, undo, cut, hearAll); mend.hidden = true;
    var hold = el('div', 'shiur-hold'); // keeps the bar's height in the page, so it never covers the top of the daf
    bar.append(top, tag, more, mend, sheet, say, audio); hold.append(bar);
    var head = document.querySelector('header.topbar');
    if (head) head.after(hold); else document.body.prepend(hold);
    function settle() {
      hold.style.height = bar.offsetHeight + 'px';
      var roof = head ? Math.max(0, head.getBoundingClientRect().bottom) : 0;
      bar.style.top = roof + 'px'; document.documentElement.style.setProperty('--shiur-bottom', roof + bar.offsetHeight + 'px');
    }
    window.addEventListener('scroll', settle, { passive: true }); window.addEventListener('resize', settle);
    document.body.classList.add('has-shiur');

    function keep() { savedAt = audio.currentTime; rec.at = audio.currentTime; shelf.save(rec).catch(function () { say.textContent = 'Changes could not be saved on this device.'; }); }
    function setFollow(on) { P.follow = on; follow.setAttribute('aria-pressed', String(on)); }
    function arm(kind) {
      tapping = kind; tap.setAttribute('aria-pressed', String(kind === 'hear')); fix.setAttribute('aria-pressed', String(kind === 'fix'));
      document.body.classList.toggle('shiur-tapping', !!kind);
      mend.hidden = kind !== 'fix'; settle();
      if (kind === 'fix') audio.pause();
      say.textContent = kind === 'fix' ? 'Tap the word the shiur is up to right now.' : kind === 'hear' ? 'Tap any word that was read.' : '';
    }
    function rebuild() {
      line = M.timeline(rec.result, rec.heard, rec.own); all = M.parts(rec, audio.duration || rec.duration, { pause: rec.skip !== false, voice: rec.skipVoices !== false, aside: !!rec.skipAsides }); quiet = all.filter(function (q) { return q.skip; }); now = -1; lit = '';
      undo.disabled = !rec.own.fixes.length; hush.hidden = !rec.voices || rec.voices.voices.length < 2; stay.hidden = !(rec.asides || []).length;
      var d = audio.duration || rec.duration || 1; marks.replaceChildren();
      function mark(cls, a, b) { var m = el('i', cls); m.style.left = (a / d) * 100 + '%'; m.style.width = Math.max(0.15, ((b - a) / d) * 100) + '%'; marks.append(m); }
      rec.result.runs.forEach(function (r) { mark('is-read', r.start, r.end); });
      all.forEach(function (q) { if (q.kind === 'aside') mark('is-aside', q.from, q.to); if (q.skip) mark('is-skip', q.from, q.to); });
      if (!sheet.hidden && !finding) fill();
      label(); show();
    }
    // one part played or passed over, whatever the switches say
    function include(q, on) {
      function same(x) { return x.from < q.to && x.to > q.from; }
      rec.own.skips = rec.own.skips.filter(function (x) { return !(q.kind === 'own' ? x.from === q.from : x.part === q.kind && same(x)); });
      rec.own.keeps = rec.own.keeps.filter(function (x) { return !((!x.kind || x.kind === q.kind) && same(x)); });
      if (on) { if (q.kind !== 'own') rec.own.keeps.push({ from: q.from, to: q.to, kind: q.kind }); }
      else rec.own.skips.push({ from: q.from, to: q.to, part: q.kind });
      rebuild(); keep();
    }
    function long(q) { return fmt(q.to - q.from); }
    // says what is playing when it is not the text, and what was just passed over, with the way to change it beside it
    function label() {
      var t = audio.currentTime, q = all.find(function (x) { return x.kind === 'aside' && t >= x.from && t < x.to; }), key = '';
      if (q && !q.skip) key = 'in' + q.from;
      else if (passed && t >= passed.to - 0.5 && t < passed.to + 8) key = 'out' + passed.from;
      if (tag.dataset.key === key) return;
      tag.dataset.key = key; tag.hidden = !key; tag.replaceChildren();
      if (key.indexOf('in') === 0) tag.append(el('span', null, 'This may be a tangent (' + long(q) + ')'), button('Skip it', 'shiur-toggle', function () { include(q, false); audio.currentTime = q.to; }));
      else if (key) { var p = passed; tag.append(el('span', null, p.kind === 'aside' ? 'Skipped a tangent (' + long(p) + ')' : 'Skipped another voice (' + long(p) + ')'), button('Play it', 'shiur-toggle', function () { passed = null; include(p, true); audio.currentTime = p.from; })); }
      settle();
    }
    function fill() {
      sheet.replaceChildren();
      var who = el('div', 'shiur-voices'), list = rec.voices && rec.voices.voices;
      sheet.append(el('h3', null, 'Voices'));
      if (!list) {
        who.append(el('p', null, 'Iyun can tell the teacher’s voice from the others and skip the others. The work is done on this device and the sound is not sent anywhere. It downloads about 11 MB the first time and takes several minutes for a long shiur.'));
        var start = button('Find the voices', 'shiur-toggle', find), halt = button('Stop', 'shiur-toggle', function () { finding = false; }); halt.hidden = !finding; start.disabled = finding;
        who.append(start, halt);
      } else {
        who.append(el('p', null, list.length > 1 ? 'The voice heard most is taken to be the teacher. Tick every voice you want to keep.' : 'Only one voice was found.'));
        list.forEach(function (v, i) {
          var row = el('div', 'shiur-part'), l = el('label'), box = el('input'), name = v.name || (i ? 'Voice ' + (i + 1) : 'Voice 1, heard most');
          box.type = 'checkbox'; box.checked = (rec.keepVoices || [0]).indexOf(i) >= 0;
          box.onchange = function () {
            var keepers = (rec.keepVoices || [0]).filter(function (x) { return x !== i; }); if (box.checked) keepers.push(i);
            if (!keepers.length) { box.checked = true; say.textContent = 'Keep at least one voice.'; return; }
            rec.keepVoices = keepers.sort(); rebuild(); keep();
            var again = sheet.querySelectorAll('input')[i]; if (again) again.focus();
          };
          l.append(box, ' ' + name + ' · ' + fmt(v.seconds)); row.append(l);
          if (v.at.length) row.append(button('Listen', 'shiur-toggle', function () { listen(v.at); }, 'Listen to ' + name));
          who.append(row);
        });
      }
      sheet.append(who, el('h3', null, 'Tangents'));
      var aside = all.filter(function (q) { return q.kind === 'aside'; });
      sheet.append(el('p', null, aside.length ? 'Found by computer from the everyday English in them, so check before you skip. A digression in Torah is usually not noticed.' : 'None were noticed. Only talk in everyday English can be; a digression in Torah usually is not. “Fix the place” has a way to skip any part yourself.'));
      aside.forEach(function (q) {
        var row = el('div', 'shiur-part'), l = el('label'), box = el('input'), out = rec.own.skips.some(function (x) { return x.part === 'aside' && x.from === q.from; });
        box.type = 'checkbox'; box.checked = !q.skip && !out; box.onchange = function () { include(q, box.checked); };
        l.append(box, ' ' + fmt(q.from) + ' · ' + long(q) + ' · “' + q.words + '…”'); row.append(l, button('Listen', 'shiur-toggle', function () { listen([q.from]); }, 'Listen to the tangent at ' + fmt(q.from)));
        sheet.append(row);
      });
      if (aside.length) sheet.append(el('p', null, 'A ticked part is played.'));
      if ((rec.named || []).length) {
        sheet.append(el('h3', null, 'Other works named'));
        var works = el('div', 'shiur-works');
        rec.named.forEach(function (n) { works.append(button(n.name + ' · ' + fmt(n.t), 'shiur-toggle', function () { listen([Math.max(0, n.t - 3)]); })); });
        sheet.append(works);
      }
    }
    var trial = 0;
    function listen(at) { looping = null; trial = Date.now() + 6000; audio.currentTime = at[0]; audio.play().catch(function () {}); }
    async function find() {
      if (finding) return;
      finding = true; fill(); say.textContent = 'Getting the voice finder…';
      try {
        var found = await voices(rec, blob, function (p) { if (live === P) say.textContent = 'Telling the voices apart… ' + Math.round(p * 100) + '%'; }, function () { return !finding || live !== P; });
        if (!found.voices.length) throw Error('No voices could be told apart in this recording.');
        rec.voices = found; rec.keepVoices = [0]; await shelf.save(rec);
        if (live !== P) return;
        finding = false; rebuild();
        var rest = all.filter(function (q) { return q.kind === 'voice'; });
        say.textContent = rest.length ? 'Other voices were heard ' + rest.length + (rest.length === 1 ? ' time.' : ' times.') + ' They are skipped now; turn off “Skip other voices” to hear them.' : 'No other voice was heard for long enough to skip.';
      } catch (x) { finding = false; if (live === P) { say.textContent = x.message; fill(); } }
    }
    // takes away rumble and hiss, evens out loud and soft, and turns the sound down where the teacher is not speaking. A voice on top of the teacher's cannot be taken out this way
    function quieten(on) {
      try {
        if (!sound) {
          var c = new (window.AudioContext || window.webkitAudioContext)(), low = c.createBiquadFilter(), high = c.createBiquadFilter(), even = c.createDynamicsCompressor(), level = c.createGain();
          low.type = 'highpass'; low.frequency.value = 110; high.type = 'lowpass'; high.frequency.value = 6800;
          even.threshold.value = -30; even.ratio.value = 3.5; even.attack.value = 0.01; even.release.value = 0.3;
          sound = { c: c, from: c.createMediaElementSource(audio), low: low, level: level };
          low.connect(high); high.connect(even); even.connect(level); level.connect(c.destination);
        }
        sound.from.disconnect(); sound.on = on; sound.from.connect(on ? sound.low : sound.c.destination);
        if (sound.c.state === 'suspended') sound.c.resume();
      } catch (e) { clean.setAttribute('aria-pressed', 'false'); say.textContent = 'This browser cannot change the sound.'; }
    }
    function correct(i) { rec.own.fixes.push({ t: Math.round(audio.currentTime * 100) / 100, w: i }); arm(null); setFollow(true); rebuild(); keep(); say.textContent = 'Fixed. Press play to go on from here.'; }
    function index(t) { var a = 0, b = line.length; while (a < b) { var m = (a + b) >> 1; if (line[m].t <= t + 0.08) a = m + 1; else b = m; } return a - 1; }
    function around() { var i = index(audio.currentTime); if (i < 0) return null; var l = line.filter(function (x) { return x.line === line[i].line; }); var to = l[l.length - 1].t + 1; return { from: Math.max(0, l[0].t - 0.3), to: to }; }
    function clear() { document.querySelectorAll('.shiur-now,.shiur-line').forEach(function (n) { n.classList.remove('shiur-now', 'shiur-line'); }); }
    function word(m) { return reader.node(m[1]); }
    // the page may still be moving or laying itself out when a word lights up, so its place is looked at once more when that is over, unless the reader scrolled meanwhile
    var settled = 0, moved = false;
    function bring(node) { var r = node.getBoundingClientRect(), roof = bar.getBoundingClientRect().bottom; if (r.top < roof + 20 || r.bottom > innerHeight * 0.72) node.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
    function byHand() { moved = true; }
    function show() {
      var i = index(audio.currentTime), at = line[i];
      if (!at) { if (lit) clear(); now = -1; lit = ''; where.textContent = line.length ? 'Reading starts at ' + fmt(line[0].t) : ''; return; }
      var m = rec.map[at.w];
      where.textContent = (P.follow ? 'At ' : 'Back to ') + reader.name(m[0]);
      if (reader.here() !== m[0]) {
        if (!P.follow || turning) return;
        turning = true; passage = -1;
        Promise.resolve(reader.open(m[0])).finally(function () { turning = false; now = -1; });
        return;
      }
      var node = word(m), reading = audio.currentTime - at.t < 2.5;
      var state = i + (reading ? 'r' : 'e');
      if (state === lit && node && (!reading || node.classList.contains('shiur-now'))) return;
      lit = state;
      if (i !== now && P.follow) { // the translation strip follows by phrase
        var p = reader.lineOf(m[1]);
        if (p >= 0 && p !== passage) { passage = p; reader.goLine(p); node = word(m); }
      }
      now = i; clear();
      // where the text has phrases the reader already colours the one being read; elsewhere the whole line read is underlined
      if (reader.lineOf(m[1]) < 0) line.forEach(function (x) { if (x.line === at.line && rec.map[x.w][0] === m[0]) { var n = word(rec.map[x.w]); if (n) n.classList.add('shiur-line'); } });
      if (!node) return;
      if (reading) node.classList.add('shiur-now');
      if (P.follow) { bring(node); clearTimeout(settled); settled = setTimeout(function () { if (live === P && P.follow && lit === state && !moved) bring(node); }, 800); moved = false; }
    }
    function tick() {
      var t = audio.currentTime;
      if (!audio.paused) {
        if (looping && t >= looping.to) audio.currentTime = looping.from;
        else if (!looping && Date.now() > trial) { var s = quiet.find(function (q) { return t >= q.from && t < q.to - 0.25; }); if (s) { if (s.kind === 'aside' || s.kind === 'voice') passed = s; if (s.to >= (audio.duration || Infinity) - 0.3) audio.pause(); audio.currentTime = s.to; } }
      }
      if (sound && sound.on) sound.level.gain.setTargetAtTime(all.some(function (q) { return (q.kind === 'pause' || q.kind === 'voice') && t >= q.from && t < q.to; }) ? 0.12 : 1.3, sound.c.currentTime, 0.08);
      label();
      time.replaceChildren(fmt(audio.currentTime), el('span', null, ' / ' + fmt(audio.duration || rec.duration))); seek.value = audio.currentTime; seek.setAttribute('aria-valuetext', fmt(audio.currentTime));
      settle(); show();
      if (Math.abs(audio.currentTime - savedAt) > 10) keep();
    }
    function run() { tick(); frame = audio.paused ? 0 : requestAnimationFrame(run); }
    audio.onplay = function () { if (sound && sound.c.state === 'suspended') sound.c.resume(); go.textContent = '❚❚'; go.setAttribute('aria-label', 'Pause'); cancelAnimationFrame(frame); run(); };
    audio.onpause = function () { go.textContent = '▶'; go.setAttribute('aria-label', 'Play'); keep(); };
    audio.onseeked = tick;
    audio.ontimeupdate = tick; // keeps skipping and saving while the tab is in the background
    audio.onloadedmetadata = function () { seek.max = audio.duration; audio.playbackRate = rec.speed || 1; audio.preservesPitch = true; if (rec.at) audio.currentTime = rec.at; rebuild(); tick(); };
    audio.onerror = function () { say.textContent = 'This browser cannot play that recording. Try an MP3, M4A or WAV file.'; };
    function turned() { now = -1; lit = ''; if (!turning) setFollow(false); show(); }
    function tapped(e) {
      var key = tapping && e.target.closest && reader.keyAt(e.target);
      if (!key) return;
      e.preventDefault(); e.stopPropagation();
      var daf = reader.here(), i = rec.map.findIndex(function (m) { return m[0] === daf && m[1] === key; });
      if (i < 0) { say.textContent = 'This ' + reader.one + ' is not part of the shiur.'; return; }
      if (tapping === 'fix') return correct(i);
      var hit = line.filter(function (x) { return x.w === i; });
      if (!hit.length) { say.textContent = 'That word was not read in this shiur.'; return; }
      var next = hit.find(function (x) { return x.t > audio.currentTime + 1; }) || hit[0]; // tapping again goes to the next time it was read
      setFollow(true); audio.currentTime = Math.max(0, next.t - 0.2); audio.play().catch(function () {}); say.textContent = hit.length > 1 ? 'Read ' + hit.length + ' times. Tap again for the next one.' : '';
    }
    function keys(e) { if (e.key === 'Escape' && tapping) { arm(null); e.stopPropagation(); } }
    window.addEventListener(reader.moved, turned); document.addEventListener('click', tapped, true); document.addEventListener('keydown', keys, true); window.addEventListener('wheel', byHand, { passive: true }); window.addEventListener('touchmove', byHand, { passive: true });
    P.id = rec.id; P.audio = audio; setFollow(true);
    P.close = function () {
      if (live !== P) return;
      live = null; finding = false; if (sound) sound.c.close(); keep(); cancelAnimationFrame(frame); audio.onpause = audio.ontimeupdate = audio.onerror = audio.onseeked = null; audio.pause(); audio.removeAttribute('src'); audio.load(); URL.revokeObjectURL(url);
      window.removeEventListener(reader.moved, turned); document.removeEventListener('click', tapped, true); document.removeEventListener('keydown', keys, true); window.removeEventListener('wheel', byHand); window.removeEventListener('touchmove', byHand); clearTimeout(settled);
      clear(); hold.remove(); window.removeEventListener('scroll', settle); window.removeEventListener('resize', settle); document.documentElement.style.removeProperty('--shiur-bottom'); document.body.classList.remove('has-shiur', 'shiur-tapping');
    };
    live = P; audio.src = url; settle();
    return P;
  }

  // the panel
  function mount(root) {
    var box = el('section', 'shiur-panel'), status = el('p', 'ws-status'), list = el('div', 'shiur-list'), work = el('div'), enabled = false, stop = false, busy = false;
    status.setAttribute('role', 'status');
    box.append(el('p', null, 'Add a recording of a shiur. Iyun finds where each line is read, lights up the words as the teacher says them, ' + (reader.one === 'daf' ? 'turns the daf' : 'opens the next section') + ', skips the empty parts, and marks what seems to be a tangent.'), list, work, status);
    root.append(box);
    function say(t) { status.textContent = t; }
    var file = el('input', 'ws-field'); file.type = 'file'; file.accept = 'audio/*,video/mp4'; file.setAttribute('aria-label', 'Add a shiur recording');
    file.onchange = async function () {
      var f = file.files[0]; if (!f) return;
      if (f.type && !/^(audio|video)\//.test(f.type)) return say('That does not look like a recording.');
      var all = reader.parts(), here = all.indexOf(reader.here());
      var rec = { id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random(), owner: owner(), tractate: reader.id, name: f.name.replace(/\.[^.]+$/, ''), added: Date.now(), language: 'en', from: all[here], to: all[Math.min(all.length - 1, here + 3)] };
      rec.duration = await new Promise(function (yes) { var a = new Audio(), u = URL.createObjectURL(f); function end(v) { URL.revokeObjectURL(u); yes(v); } a.preload = 'metadata'; a.onloadedmetadata = function () { end(isFinite(a.duration) ? a.duration : 0); }; a.onerror = function () { end(null); }; a.src = u; });
      if (rec.duration === null) return say('This browser cannot play that recording. Try an MP3, M4A or WAV file.');
      try { await shelf.add(rec, f); } catch (e) { return say('There is not enough room on this device to keep that recording.'); }
      file.value = ''; if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});
      say(''); await draw(); setup(rec);
    };
    function pick(label, value, all, fn) { var l = el('label', 'ws-label', label), s = el('select', 'ws-field'); all.forEach(function (o) { var x = el('option', null, o[1]); x.value = o[0]; s.append(x); }); s.value = value; s.onchange = function () { fn(s.value); }; l.append(s); return l; }
    function setup(rec) {
      work.replaceChildren();
      var card = el('div', 'shiur-setup'), dapim = reader.parts().map(function (d) { return [d, reader.name(d)]; }), row = el('div', 'shiur-pair');
      row.append(pick('Starts on', rec.from, dapim, function (v) { rec.from = v; }), pick('Ends by', rec.to, dapim, function (v) { rec.to = v; }));
      card.append(el('strong', null, rec.name), row, el('p', 'ws-mini', 'A wide range is fine. The match finds its own place.'), pick('Mostly spoken in', rec.language, [['en', 'English with Hebrew'], ['he', 'Hebrew'], ['yi', 'Yiddish']], function (v) { rec.language = v; }));
      var acts = el('div', 'ws-toolbar');
      async function begin(get) {
        if (busy) return;
        var all = reader.parts(); if (all.indexOf(rec.to) < all.indexOf(rec.from)) { say('The last ' + reader.one + ' comes before the first one.'); return; }
        busy = true; stop = false; halt.hidden = false;
        try {
          rec.heard = await get(); if (!rec.heard.length) throw Error('No words were found in it.');
          say('Finding the place…'); await place(rec, function (p) { say('Finding the place… ' + Math.round(p * 100) + '%'); });
          delete rec.pieces; await shelf.save(rec); work.replaceChildren(); await draw(); await open(rec);
        } catch (e) { say(e.message); } finally { busy = false; halt.hidden = true; }
      }
      var listen = button(rec.pieces ? 'Continue listening' : 'Listen and match', 'ws-btn primary', function () { begin(async function () { say('Listening…'); return hear(rec, await shelf.sound(rec.id), function (p) { say('Listening… ' + Math.round(p * 100) + '%'); }, function () { return stop; }); }); });
      var halt = button('Stop', 'ws-btn', function () { stop = true; }); halt.hidden = true;
      acts.append(listen, halt); card.append(acts);
      var note = el('p', 'ws-mini');
      var signed = window.IYUN_CLOUD && window.IYUN_CLOUD.user;
      listen.disabled = !enabled || !signed;
      note.textContent = !enabled ? 'Automatic listening is not switched on for this site yet. You can use a transcript with times instead.' : !signed ? 'Sign in to use automatic listening, or use a transcript with times.' : 'The sound is sent to the site’s speech service (Cloudflare) to be turned into words. Iyun does not keep it; the recording stays on this device.';
      card.append(note);
      var tl = el('label', 'ws-label', 'Or use a transcript with times (SRT, VTT or JSON)'), tf = el('input', 'ws-field'); tf.type = 'file'; tf.accept = '.srt,.vtt,.json,text/vtt,application/json'; tl.append(tf); card.append(tl);
      tf.onchange = function () { var f = tf.files[0]; if (f) begin(async function () { var h = M.readTranscript(await f.text()); if (!h.length) throw Error('No words with times were found in that file.'); return h; }); };
      work.append(card);
    }
    async function open(rec) {
      var blob = await shelf.sound(rec.id);
      if (!blob) return say('The recording is no longer on this device.');
      play(rec, blob);
      var a = rec.map[Math.min.apply(null, rec.result.words.map(function (w) { return w.w; }))][0], b = rec.map[Math.max.apply(null, rec.result.words.map(function (w) { return w.w; }))][0];
      say('Found ' + rec.result.runs.length + ' readings, from ' + reader.name(a) + ' to ' + reader.name(b) + '. This match was made by computer; use “Fix the place” where it is off.' + (rec.asides && rec.asides.length ? ' ' + (rec.asides.length === 1 ? 'One part seems' : rec.asides.length + ' parts seem') + ' to be a tangent; see “Voices and tangents” in the player.' : ''));
    }
    async function draw() {
      var all = await shelf.list().catch(function () { say('Recordings cannot be kept in this browser window.'); return []; });
      list.replaceChildren();
      all.forEach(function (rec) {
        var row = el('div', 'ws-row'), info = el('div'), acts = el('div', 'ws-toolbar');
        info.append(el('strong', null, rec.name), el('small', null, reader.name(rec.from) + '–' + reader.name(rec.to) + (rec.duration ? ' · ' + fmt(rec.duration) : '') + (rec.result ? '' : ' · not matched yet')));
        if (rec.result) acts.append(button('Open', 'ws-btn primary', function () { open(rec); }, 'Open ' + rec.name));
        acts.append(button(rec.result ? 'Match again' : 'Match', 'ws-btn', function () { setup(rec); }));
        var sure = false, del = button('Delete', 'ws-btn', async function () { if (!sure) { sure = true; del.textContent = 'Delete for good?'; return; } if (live && live.id === rec.id) live.close(); await shelf.remove(rec.id); work.replaceChildren(); draw(); }, 'Delete ' + rec.name);
        acts.append(del); row.append(info, acts); list.append(row);
      });
      var l = el('label', 'ws-label', all.length ? 'Add another recording' : 'Choose a recording'); l.append(file); list.append(l);
    }
    fetch('api/listen').then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; }).then(function (d) { enabled = !!d.enabled; draw(); });
    return { draw: draw };
  }
  window.IYUN_SHIUR = { mount: mount, player: function () { return live; }, pieces: eachPiece, wav: wav };
})();
