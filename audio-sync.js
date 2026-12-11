// Audio Sync: play a recording from your own device and tie moments in it to passages of the text.
// The file is read in this browser only (an object URL plus a local waveform); nothing is uploaded.
// Cue times (not the audio) are saved, so the same recording has to be chosen again after a reload.
//
// IYUN_AUDIO_SYNC.mount(root, { get(), set(cues), current(), text(i), goTo(i) })
//   get / set  read and save this text's cues: [{ segment, time }]
//   current    () => index of the passage the reader is on
//   text       (i) => the words of passage i
//   goTo       (i) => move the reader to passage i
(function () {
  'use strict';
  var MAX_DECODE_BYTES = 40 * 1024 * 1024; // decoding a long recording holds all of it in memory
  var BARS = 160;

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function fmt(t) {
    var m = Math.floor(t / 60),
      s = t - m * 60;
    return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
  }
  function parseTime(v) {
    var m = /^\s*(\d+):(\d{1,2}(?:\.\d+)?)\s*$/.exec(v);
    if (m) return Number(m[1]) * 60 + Number(m[2]);
    var n = Number(v);
    return Number.isFinite(n) && n >= 0 ? n : null;
  }

  window.IYUN_AUDIO_SYNC = {
    mount: function (root, host) {
      var section = el('section', 'audio-sync');
      root.append(section);
      var url = null,
        peaks = [],
        selected = null,
        lastFollowed = -1,
        generation = 0,
        audioCtx = null,
        destroyed = false;
      function cues() {
        var list = host.get();
        return Array.isArray(list) ? list : [];
      }
      function save(list) {
        host.set(list);
      }

      section.append(
        el('p', null, 'Choose a recording on this device, then link the passage you are on to a moment in it. The recording never leaves your browser; reselect it after reloading.')
      );
      var file = el('input', 'ws-field');
      file.type = 'file';
      file.accept = 'audio/*';
      file.setAttribute('aria-label', 'Choose audio recording');
      var fileLabel = el('label', 'ws-label', 'Choose a recording');
      fileLabel.append(file);
      var audio = el('audio', 'ws-audio');
      audio.controls = true;
      audio.preload = 'metadata';
      var status = el('p', 'ws-status');
      status.setAttribute('role', 'status');

      var canvas = el('canvas', 'sync-wave');
      canvas.width = 640;
      canvas.height = 84;
      canvas.setAttribute('aria-hidden', 'true');
      var markers = el('div', 'sync-markers');
      var seek = el('input', 'sync-seek');
      seek.type = 'range';
      seek.min = 0;
      seek.max = 0;
      seek.step = 0.1;
      seek.value = 0;
      seek.disabled = true;
      seek.setAttribute('aria-label', 'Position in the recording');
      var waveBox = el('div', 'sync-wavebox');
      waveBox.append(canvas, markers);

      var controls = el('div', 'ws-toolbar');
      function btn(text, fn, parent) {
        var b = el('button', 'ws-btn', text);
        b.type = 'button';
        b.onclick = fn;
        (parent || controls).append(b);
        return b;
      }
      var speed = el('select', 'ws-field sync-speed');
      speed.setAttribute('aria-label', 'Playback speed');
      [0.5, 0.75, 1, 1.25, 1.5, 2].forEach(function (s) {
        var o = el('option', null, s + '×');
        o.value = s;
        if (s === 1) o.selected = true;
        speed.append(o);
      });
      speed.onchange = function () {
        audio.playbackRate = Number(speed.value);
      };
      btn('−5 s', function () {
        audio.currentTime = Math.max(0, audio.currentTime - 5);
      });
      btn('+5 s', function () {
        audio.currentTime = Math.min(audio.duration || 0, audio.currentTime + 5);
      });
      controls.append(speed);
      var follow = el('input');
      follow.type = 'checkbox';
      follow.checked = true;
      var followLabel = el('label', 'sync-follow');
      followLabel.append(follow, document.createTextNode(' Follow the text as it plays'));
      controls.append(followLabel);

      var linkRow = el('div', 'ws-toolbar');
      var preview = el('p', 'ws-clip');
      preview.dir = 'auto';
      var link = btn('Link this passage here', function () {
        if (!url || !Number.isFinite(audio.currentTime)) {
          status.textContent = 'Choose a recording first.';
          return;
        }
        var seg = host.current();
        if (!Number.isSafeInteger(seg) || seg < 0) return;
        // a passage has one cue: linking it again moves it
        var list = cues().filter(function (c) {
          return c.segment !== seg;
        });
        list.push({ segment: seg, time: Math.round(audio.currentTime * 10) / 10 });
        save(list);
        selected = seg;
        status.textContent = 'Linked at ' + fmt(audio.currentTime) + '.';
        showCues();
      }, linkRow);
      link.classList.add('primary');

      var cueTitle = el('h3', null, 'Linked moments');
      var list = el('div', 'sync-cues');
      section.append(fileLabel, audio, waveBox, seek, controls, preview, linkRow, status, cueTitle, list);

      // ---- loading ----
      file.addEventListener('change', function () {
        if (url) URL.revokeObjectURL(url);
        url = null;
        var f = file.files[0];
        audio.removeAttribute('src');
        peaks = [];
        draw();
        if (!f) return;
        if (f.type && f.type.indexOf('audio/') !== 0 && f.type.indexOf('video/') !== 0) {
          status.textContent = 'That does not look like an audio file.';
          return;
        }
        url = URL.createObjectURL(f);
        audio.src = url;
        audio.playbackRate = Number(speed.value);
        status.textContent = 'Recording loaded on this device.';
        decode(f);
      });
      audio.addEventListener('error', function () {
        if (url) status.textContent = 'This browser cannot play that recording. Try an MP3, M4A or WAV file.';
      });
      audio.addEventListener('loadedmetadata', function () {
        draw();
        showCues();
      });
      async function decode(f) {
        var ticket = ++generation;
        var Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx || f.size > MAX_DECODE_BYTES) {
          status.textContent = 'Playback works, but a waveform is not shown for this file.';
          return;
        }
        var local;
        try {
          local = new Ctx();
          audioCtx = local;
          var data = await local.decodeAudioData(await f.arrayBuffer());
          if (destroyed || ticket !== generation) return;
          var ch = data.getChannelData(0),
            size = Math.max(1, Math.floor(ch.length / BARS));
          peaks = Array.from({ length: BARS }, function (_, i) {
            var max = 0;
            for (var j = i * size; j < Math.min(ch.length, (i + 1) * size); j += 16) max = Math.max(max, Math.abs(ch[j]));
            return max;
          });
          var top = Math.max.apply(null, peaks) || 1;
          peaks = peaks.map(function (p) {
            return p / top;
          });
          status.textContent = 'Waveform ready.';
        } catch (e) {
          if (ticket === generation) status.textContent = 'Playback works, but the waveform could not be read from this file.';
        } finally {
          if (local && local.state !== 'closed') local.close().catch(function () {});
          if (audioCtx === local) audioCtx = null;
          draw();
        }
      }

      // ---- drawing ----
      function cssVar(name, fallback) {
        return getComputedStyle(section).getPropertyValue(name).trim() || fallback;
      }
      function draw() {
        if (destroyed) return;
        var c = canvas.getContext('2d');
        if (!c) return;
        var w = canvas.width,
          h = canvas.height;
        c.clearRect(0, 0, w, h);
        c.fillStyle = cssVar('--muted', '#7f93ad');
        var step = w / BARS;
        peaks.forEach(function (v, i) {
          var bar = Math.max(2, v * (h - 8));
          c.fillRect(i * step, (h - bar) / 2, Math.max(1, step - 1.5), bar);
        });
        var d = audio.duration;
        if (Number.isFinite(d) && d > 0) {
          c.fillStyle = cssVar('--accent', '#2a7fd0');
          c.fillRect((audio.currentTime / d) * w, 0, 2, h);
          seek.disabled = false;
          seek.max = d;
          seek.value = audio.currentTime;
        } else {
          seek.disabled = true;
        }
      }
      // Click or drag on the waveform to seek.
      var scrubbing = false;
      function scrubTo(e) {
        var d = audio.duration;
        if (!Number.isFinite(d) || d <= 0) return;
        var r = canvas.getBoundingClientRect();
        audio.currentTime = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * d;
      }
      canvas.addEventListener('pointerdown', function (e) {
        scrubbing = true;
        canvas.setPointerCapture(e.pointerId);
        scrubTo(e);
      });
      canvas.addEventListener('pointermove', function (e) {
        if (scrubbing) scrubTo(e);
      });
      canvas.addEventListener('pointerup', function () {
        scrubbing = false;
      });
      seek.oninput = function () {
        audio.currentTime = Number(seek.value);
      };

      function showCues() {
        if (destroyed) return;
        var sorted = cues().slice().sort(function (a, b) {
          return a.time - b.time;
        });
        var d = audio.duration;
        // markers on the waveform: each is a button, and Left/Right nudges it
        markers.replaceChildren();
        if (Number.isFinite(d) && d > 0)
          sorted.forEach(function (c) {
            if (c.time > d) return;
            var m = el('button', 'sync-marker' + (c.segment === selected ? ' is-selected' : ''));
            m.type = 'button';
            m.style.left = (c.time / d) * 100 + '%';
            m.setAttribute('aria-label', 'Cue at ' + fmt(c.time) + ' for passage ' + (c.segment + 1) + '. Left and right arrows move it.');
            m.onclick = function () {
              selected = c.segment;
              audio.currentTime = c.time;
              showCues();
            };
            m.onkeydown = function (e) {
              var dir = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
              if (!dir) return;
              e.preventDefault();
              move(c, c.time + dir * (e.shiftKey ? 5 : 0.5));
              var again = markers.querySelector('.is-selected');
              if (again) again.focus();
            };
            markers.append(m);
          });
        list.replaceChildren();
        cueTitle.hidden = !sorted.length;
        if (!sorted.length) {
          list.append(el('p', 'ws-mini', 'Nothing linked yet. Play the recording, move to a passage and choose “Link this passage here”.'));
        }
        sorted.forEach(function (c) {
          var row = el('div', 'ws-row sync-cue' + (c.segment === selected ? ' is-selected' : ''));
          var info = el('div');
          var t = el('strong', null, fmt(c.time));
          var s = el('small', null, 'Passage ' + (c.segment + 1) + ' · ' + (host.text(c.segment) || '').slice(0, 60));
          s.dir = 'auto';
          info.append(t, s);
          var acts = el('div', 'ws-toolbar');
          function a(text, fn, label) {
            var b = el('button', 'ws-btn', text);
            b.type = 'button';
            if (label) b.setAttribute('aria-label', label);
            b.onclick = fn;
            acts.append(b);
          }
          a('Play', function () {
            selected = c.segment;
            if (url) {
              audio.currentTime = c.time;
              audio.play().catch(function () {
                status.textContent = 'Could not start playback.';
              });
            }
            host.goTo(c.segment);
            showCues();
          }, 'Play from ' + fmt(c.time));
          a('Set to now', function () {
            if (!url) return;
            move(c, audio.currentTime);
          }, 'Move this cue to the current playback time');
          var time = el('input', 'ws-field sync-time');
          time.type = 'text';
          time.value = fmt(c.time);
          time.setAttribute('aria-label', 'Time of this cue, minutes:seconds');
          time.onchange = function () {
            var v = parseTime(time.value);
            if (v == null) {
              status.textContent = 'Write the time like 1:23.5 or 83.5.';
              time.value = fmt(c.time);
              return;
            }
            move(c, v);
          };
          a('Remove', function () {
            save(
              cues().filter(function (x) {
                return x !== c && !(x.segment === c.segment && x.time === c.time);
              })
            );
            showCues();
          });
          acts.prepend(time);
          row.append(info, acts);
          list.append(row);
        });
      }
      function move(c, time) {
        var d = audio.duration;
        time = Math.max(0, Math.round(time * 10) / 10);
        if (Number.isFinite(d) && time > d) time = d;
        var all = cues().map(function (x) {
          return x.segment === c.segment ? { segment: x.segment, time: time } : x;
        });
        save(all);
        selected = c.segment;
        showCues();
      }

      // ---- follow ----
      audio.addEventListener('timeupdate', function () {
        draw();
        if (!follow.checked || audio.paused) return;
        var latest = cues()
          .filter(function (c) {
            return c.time <= audio.currentTime;
          })
          .sort(function (a, b) {
            return b.time - a.time;
          })[0];
        // only move the reader when the cue changes, so a user scrolling elsewhere is not yanked back each tick
        if (latest && latest.segment !== lastFollowed) {
          lastFollowed = latest.segment;
          host.goTo(latest.segment);
        }
      });
      audio.addEventListener('seeked', function () {
        lastFollowed = -1;
        draw();
      });
      function refreshPreview() {
        var i = host.current();
        preview.textContent = Number.isSafeInteger(i) && i >= 0 ? host.text(i) || '' : '';
      }
      refreshPreview();

      // ---- cleanup: free the file and stop playing when the tool is closed or switched ----
      function destroy() {
        if (destroyed) return;
        destroyed = true;
        generation++;
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
        if (url) URL.revokeObjectURL(url);
        url = null;
        if (audioCtx && audioCtx.state !== 'closed') audioCtx.close().catch(function () {});
        observer.disconnect();
      }
      var observer = new MutationObserver(function () {
        if (!section.isConnected) destroy();
      });
      observer.observe(root, { childList: true });
      if (root.parentNode) observer.observe(root.parentNode, { childList: true, subtree: true });
      showCues();
      return {
        refresh: function () {
          refreshPreview();
          showCues();
        },
        destroy: destroy,
      };
    },
  };
})();
