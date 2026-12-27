/* Isolated, disabled-by-default synthetic player preview. Access is enforced by
 * the server for the page, manifest-derived JSON, audio and scripts. No browser
 * storage or client-supplied audience, role, manifest, or asset path. */
(function () {
  'use strict';
  const route = '/api/shiur-v1/sample/';
  const h = window.IYUN_SHIUR;
  const $ = id => document.getElementById(id);
  const audio = $('audio');
  let Z, line, sourceWords = [], transcriptWords = [], place = null, replayEnd = null;

  function node(tag, content, className) {
    const e = document.createElement(tag);
    if (content != null) e.textContent = content;
    if (className) e.className = className;
    return e;
  }
  function add(parent, tag, content, className) {
    const e = node(tag, content, className);
    parent.append(e);
    return e;
  }
  function time(t) {
    return Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
  }
  function originalNow() { return h.toOriginal(Z, audio.currentTime); }
  function lookup(id) { return Z.text.pieces.find(x => x.id === id); }
  function setCurrent(e, active) {
    if (e.classList.contains('is-current') === active) return;
    e.classList.toggle('is-current', active);
    if (active) e.setAttribute('aria-current', 'true');
    else e.removeAttribute('aria-current');
  }
  function clearSelection() {
    sourceWords.forEach(x => setCurrent(x.e, false));
    transcriptWords.forEach(x => setCurrent(x.e, false));
  }
  function disable(message) {
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
    $('player').hidden = true;
    $('preview-status').textContent = message;
    // Remove access-controlled text when a failure is detected. The
    // next authorized view must fetch the bundle afresh.
    for (const id of ['source-pieces','transcript','help-content','recording-title','explanation','explanation-he','source-version','position','cuts']) $(id).replaceChildren();
    line = null;
    sourceWords = [];
    transcriptWords = [];
    Z = null;
  }
  function refresh() {
    if (!Z) return;
    const t = originalNow();
    $('position').textContent = 'Clean ' + time(audio.currentTime) + ' / ' +
      time(Z.recording.sound.clean.seconds) + ' · Original position ' + time(t);
    const next = Z.lines.find(x => x.a <= t && t < x.b);
    if (line !== next) {
      line = next;
      $('explanation').textContent = line
        ? (line.line || 'No translation is available for this reading line.')
        : 'No explanation is available at this moment.';
      $('explanation-he').textContent = line ? line.he : '';
      $('evidence-button').disabled = !line;
    }
    const readings = Z.reading.filter(x => x.a <= t && t < x.b);
    for (const w of sourceWords) setCurrent(w.e, w.key !== null && readings.some(x => x.text === w.id && x.word === w.index));
    for (const w of transcriptWords) setCurrent(w.e, w.word.a <= t && t < w.word.b);
    if (replayEnd != null && audio.currentTime >= replayEnd) {
      audio.pause();
      replayEnd = null;
    }
  }
  function mountSources() {
    $('source-version').textContent = Z.text.book + ' · ' + Z.text.library.version +
      ' · translation: ' + Z.text.translation.version;
    for (const piece of Z.text.pieces) {
      const block = add($('source-pieces'), 'article', null, 'piece');
      add(block, 'p', Z.text.book + ' ' + piece.at.map(x => x.page).join(', ') +
        ' · ' + piece.id, 'muted');
      const p = add(block, 'p', null, 'hebrew');
      p.lang = 'he'; p.dir = 'rtl';
      piece.words.forEach((w, index) => {
        const e = add(p, 'span', w.w, 'word');
        sourceWords.push({id:piece.id,index,e,key:w.key});
        p.append(document.createTextNode(' '));
      });
      if (piece.en) add(block, 'p', piece.en);
      else add(block, 'p', 'Translation unavailable.', 'muted');
    }
    for (const w of Z.words) {
      const e = add($('transcript'), 'span', w.t, 'said-word');
      transcriptWords.push({word:w,e});
      $('transcript').append(document.createTextNode(' '));
    }
  }
  function resetHelp(title) {
    $('help-title').textContent = title;
    $('help-content').replaceChildren();
    $('help').hidden = false;
    $('close-help').hidden = false;
    $('help').focus({preventScroll:true});
    return $('help-content');
  }
  function completedLine(p, item, cutoff) {
    // Even when a line is listed in a card, never trust it to be completed
    // until the associated speech interval itself is complete.
    if (!item || !item.from || item.from.said[1] > cutoff + .001) return;
    add(p, 'p', item.line || 'No translation is available for this reading line.');
  }
  function lost() {
    audio.pause();
    replayEnd = null;
    const t = originalNow(), card = h.lostAt(Z, audio.currentTime);
    const p = resetHelp("I'm lost · " + time(t));
    if (!card) { add(p, 'p', 'No prepared help is available before this point.'); return; }
    if (card.now) {
      // Do not show the full title, answer or source from a step that
      // is still being read. The excerpt remains available separately.
      add(p, 'p', 'Current stage: ' + card.now.kind);
    } else add(p, 'p', 'The text has not started yet.');
    for (const item of card.path) if (item.done <= t + .001) add(p, 'p', item.say);
    for (const id of card.just) completedLine(p, Z.lines.find(x => x.id === id), t);
    if (card.question) add(p, 'p', 'Question: ' +
      (card.question.state === 'answered' && card.question.done <= t + .001 ? 'answered' : 'still open'));
  }
  function playReplay(start, end) {
    if (!(end > start)) return;
    audio.pause();
    audio.currentTime = start;
    replayEnd = end;
    audio.play().catch(() => { replayEnd = null; });
  }
  function last() {
    audio.pause();
    const now = audio.currentTime, result = h.last(Z, now, 20);
    const p = resetHelp('Previous 20 seconds of the original');
    place = now;
    $('return-button').hidden = false;
    const cutoff = result.to;
    add(p, 'p', time(result.from) + '–' + time(cutoff) + ' (original timeline)');
    add(p, 'p', 'Transcript: ' + result.words.filter(w => w.b <= cutoff + .001).map(x => x.t).join(' '));
    for (const item of result.lines) completedLine(p, item, cutoff);
    if (result.pending) add(p, 'p', 'The next explanation is available when the statement finishes.', 'muted');
    if (result.cut > .001) {
      add(p, 'p', result.cut.toFixed(1) + ' seconds were skipped in the clean audio. The original is unavailable in the synthetic preview.', 'muted');
      const clean = add(p, 'button', 'Hear the previous 20 seconds of clean sound');
      clean.type = 'button';
      clean.addEventListener('click', () => {
        const other = h.lastClean(Z, now, 20);
        // Display the same bounded evidence for the alternate replay.
        const section = add(p, 'section');
        add(section, 'h5', 'Clean replay evidence');
        add(section, 'p', 'Transcript: ' + other.words.filter(w => w.b <= other.to + .001).map(w => w.t).join(' '));
        for (const item of other.lines) completedLine(section, item, other.to);
        if (other.pending) add(section, 'p', 'The next explanation is not finished.', 'muted');
        clean.disabled = true;
        playReplay(other.at, other.until);
      });
    }
    if (result.parts.length) playReplay(result.parts[0].at, result.parts[result.parts.length - 1].until);
  }
  function evidence() {
    if (!line) return;
    audio.pause();
    replayEnd = null;
    const t = originalNow(), p = resetHelp('Where is this from?');
    add(p, 'p', 'Prepared evidence · original ' + time(line.from.said[0]) + '–' + time(line.from.said[1]));
    // During a line, only evidence already heard is shown. Never hand
    // the complete later statement to the learner as a help answer.
    const ended = line.from.said[1] <= t + .001;
    if (!ended) {
      add(p, 'p', 'The supporting statement is still in progress. Seek to its end to reveal prepared evidence.');
      return;
    }
    add(p, 'p', 'Transcript: ' + Z.words.filter(w => w.a >= line.from.said[0] - .001 &&
      w.b <= line.from.said[1] + .001).map(w => w.t).join(' '));
    if (!line.from.text.length) {
      add(p, 'p', 'The computer is not sure of a text source.');
      return;
    }
    add(p, 'p', line.from.direct ? 'Matched source excerpt' : 'Computer-suggested source; not an exact quotation.');
    for (const id of line.from.text) {
      const piece = lookup(id);
      if (!piece) continue;
      const he = add(p, 'p', piece.he, 'hebrew');
      he.lang = 'he'; he.dir = 'rtl';
      if (piece.en) add(p, 'p', piece.en);
      for (const loc of piece.at) {
        add(p, 'p', Z.text.book + ' ' + loc.page + ' · segment ' + loc.seg +
          ' · words ' + loc.from + '–' + loc.to, 'muted');
      }
    }
  }
  function wire() {
    for (const event of ['timeupdate','loadedmetadata','seeked','play','ended']) audio.addEventListener(event, refresh);
    audio.addEventListener('ended', () => { replayEnd = null; clearSelection(); });
    audio.addEventListener('error', () => disable('The preview audio is unavailable. Reload to try again.'));
    $('lost-button').addEventListener('click', lost);
    $('last-button').addEventListener('click', last);
    $('evidence-button').addEventListener('click', evidence);
    $('return-button').addEventListener('click', () => {
      audio.pause(); replayEnd = null;
      if (place != null) audio.currentTime = place;
      place = null;
      $('return-button').hidden = true;
      $('last-button').focus();
    });
    $('close-help').addEventListener('click', () => {
      $('help').hidden = true; $('close-help').hidden = true; $('help-content').replaceChildren();
      $('lost-button').focus();
    });
    window.addEventListener('pagehide', () => { audio.pause(); });
    window.addEventListener('pageshow', event => { if (event.persisted) window.location.reload(); });
    document.addEventListener('visibilitychange', () => {
      if (!Z || document.visibilityState !== 'visible') return;
      get('status').catch(() => disable('Shiur preview unavailable.'));
    });
  }
  async function get(name) {
    const res = await fetch(route + name, {credentials:'same-origin', cache:'no-store', redirect:'error'});
    if (!res.ok) throw Error('unavailable');
    return res;
  }
  async function start() {
    try {
      if (!h || typeof h.toOriginal !== 'function') throw Error('unavailable');
      const status = await (await get('status')).json();
      if (status.enabled !== true || status.preview !== true || status.synthetic !== true || status.originalAvailable !== false) throw Error('unavailable');
      const data = await (await get('shiur.json')).json();
      // Only the agreed synthetic fixture is permitted in this preview.
      if (!data || data.format !== 'iyun-shiur' || data.version !== 1 ||
          data.id !== 'c603621f90ccab4d' || !data.recording || !data.recording.sound ||
          !data.recording.sound.clean || data.recording.sound.clean.file !== 'clean.wav' ||
          !Array.isArray(data.clean) || !data.clean.length ||
          !Array.isArray(data.lines) || !Array.isArray(data.words) ||
          !Array.isArray(data.removed) || !Array.isArray(data.reading) ||
          !Array.isArray(data.lost) || !data.text || !Array.isArray(data.text.pieces)) throw Error('unavailable');
      Z = data;
      mountSources();
      $('recording-title').textContent = Z.title;
      $('cuts').textContent = 'The prepared timeline omits ' +
        Z.removed.reduce((sum, r) => sum + r.to - r.from, 0).toFixed(1) + ' seconds from the original.';
      line = undefined;
      wire();
      audio.src = route + 'clean.wav';
      $('preview-status').textContent = 'Authorized synthetic preview.';
      $('player').hidden = false;
      refresh();
    } catch (_) { disable('Shiur preview unavailable.'); }
  }
  start();
})();
