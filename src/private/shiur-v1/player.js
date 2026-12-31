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
  let programmaticSeek = null, programmaticSeeking = false, replayStopped = false;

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
  function clearPlace() {
    place = null;
    $('return-button').hidden = true;
  }
  function forgetSeek() {
    programmaticSeek = null;
    programmaticSeeking = false;
  }
  function isProgrammaticTarget() {
    return programmaticSeek != null && Math.abs(audio.currentTime - programmaticSeek) < .05;
  }
  function updateReplay(event) {
    const type = event && event.type;
    if (type === 'seeking' || type === 'seeked') {
      // Native seeking/seeked also fire for our assignments to currentTime.
      // A matching replay seek is not a learner leaving their saved place.
      if (isProgrammaticTarget() || (type === 'seeked' && programmaticSeeking)) {
        if (type === 'seeking') programmaticSeeking = true;
        else forgetSeek();
        return;
      }
      // A learner seek cancels the bounded replay. If they intentionally
      // move past their place, any later replay should remember the new one.
      forgetSeek();
      replayEnd = null;
      replayStopped = false;
      if (place != null && audio.currentTime > place + .001) clearPlace();
      return;
    }
    if (audio.seeking) return;
    // A play event while a bounded replay is active is its own start.
    // Only resuming ordinary playback clears the auto-stop marker.
    if (type === 'play' && replayEnd == null && !audio.paused) replayStopped = false;
    if (replayEnd != null) {
      // This is still a bounded replay, even if timeupdate overshoots its end.
      // Auto-pausing must never discard the saved return destination.
      if (audio.currentTime >= replayEnd || type === 'ended') {
        audio.pause();
        replayEnd = null;
        replayStopped = true;
      }
      return;
    }
    // A timeupdate following our auto-pause is not continued listening.
    // Only ordinary playback actually advancing beyond the saved place clears it.
    if (((type === 'timeupdate' && !audio.paused) || (type === 'ended' && !replayStopped)) &&
        place != null && audio.currentTime > place + .001) clearPlace();
  }
  function refresh(event) {
    if (!Z) return;
    updateReplay(event);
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
    if (!item || item.kind === 'reading' || !item.from || item.from.said[1] > cutoff + .001) return;
    if (item.line) add(p, 'p', item.line);
  }
  function transcript(p, words, cutoff) {
    add(p, 'h5', 'Transcript');
    add(p, 'p', words.filter(w => w.b <= cutoff + .001).map(w => w.t).join(' ') ||
      'No completed transcript words are available yet.');
  }
  function meaning(p) {
    const section = add(p, 'section');
    add(section, 'h5', 'What it means');
    add(section, 'p', 'Computer-generated explanations. No rabbi has checked them.', 'muted');
    return section;
  }
  function excerpt(p, piece, includeLocation) {
    const he = add(p, 'p', piece.he, 'hebrew');
    he.lang = 'he'; he.dir = 'rtl';
    add(p, 'p', piece.en || 'Translation unavailable.');
    if (includeLocation) for (const loc of piece.at) {
      add(p, 'p', Z.text.book + ' ' + loc.page + ' · segment ' + loc.seg +
        ' · words ' + loc.from + '–' + loc.to, 'muted');
      // in a new tab, so the shiur keeps its place, and only for a plain page number from the file
      if (/^[1-9]\d{0,2}[ab]$/.test(loc.page)) {
        const a = add(add(p, 'p'), 'a', 'Open ' + Z.text.book + ' ' + loc.page);
        a.href = '/gemara.html?tractate=' + encodeURIComponent(Z.text.book) + '&daf=' + loc.page;
        a.target = '_blank';
        a.rel = 'noopener';
      }
    }
  }
  function readingExcerpts(p, lines, cutoff) {
    // A reading line is the Gemara and its translation, not an AI
    // explanation. Show its prepared source separately in replay help.
    const ids = new Set();
    for (const item of lines) {
      if (item.kind !== 'reading' || item.from.said[1] > cutoff + .001) continue;
      for (const id of item.from.text) ids.add(id);
    }
    const pieces = [...ids].map(lookup).filter(Boolean);
    if (!pieces.length) return;
    add(p, 'h5', 'Gemara excerpt');
    for (const piece of pieces) excerpt(p, piece, true);
  }
  function earlierStep(container, item, cutoff) {
    const step = add(container, 'section');
    add(step, 'h6', item.kind);
    add(step, 'p', item.say);
    hearStep(step, item, cutoff);
  }
  function hearStep(p, item, cutoff) {
    // Only replay the clean mapping of a completed earlier step.
    const start = h.toClean(Z, item.hear), end = h.toClean(Z, Math.min(item.done, cutoff));
    const hear = add(p, 'button', 'Hear it');
    hear.type = 'button';
    hear.setAttribute('aria-label', 'Hear it · ' + item.kind + ' · original ' + time(item.hear));
    if (start.cut || end.cut) add(p, 'p', 'Some original audio may have been cut; this replays only the available clean sound.', 'muted');
    hear.disabled = !(end.t > start.t);
    hear.addEventListener('click', () => {
      if (hear.disabled) return;
      if (place == null) place = audio.currentTime;
      $('return-button').hidden = false;
      playReplay(start.t, end.t);
    });
  }
  function lost() {
    audio.pause();
    replayEnd = null;
    const t = originalNow(), card = h.lostAt(Z, audio.currentTime);
    const p = resetHelp("I'm lost · " + time(t));
    if (!card) { add(p, 'p', 'No prepared help is available before this point.'); return; }
    if (card.now) {
      add(p, 'p', 'Current stage: ' + card.now.kind);
      if (card.now.wentBack) add(p, 'p', 'We went back to this part of the text.');
      // The frozen format marks now.text as the source currently under
      // discussion. The source itself is not hypothetical later speech.
      add(p, 'h5', 'Gemara excerpt');
      for (const id of card.now.text) {
        const piece = lookup(id);
        if (piece) excerpt(p, piece, true);
      }
    } else add(p, 'p', 'The text has not started yet.');
    const recent = h.last(Z, audio.currentTime, 20);
    transcript(p, recent.words, t);
    // Keep previous steps in chronological order. Consecutive steps of
    // the same provenance share a section, never borrowing another label.
    let group = null, previous = null;
    for (const item of card.path) {
      if (item.done > t + .001) continue;
      if (item.by !== previous) {
        if (item.by === 'computer') group = meaning(p);
        else {
          group = add(p, 'section');
          if (item.by === 'translation') {
            add(group, 'h5', 'Translation of the text');
            add(group, 'p', 'Text translation, not a computer-generated explanation.', 'muted');
          } else {
            add(group, 'h5', 'Human explanation');
            add(group, 'p', 'Identified as a person’s words in the prepared data; no rabbinic review is implied.', 'muted');
          }
        }
        previous = item.by;
      }
      earlierStep(group, item, t);
    }
    const explanations = meaning(p);
    for (const id of card.just) completedLine(explanations, Z.lines.find(x => x.id === id), t);
    if (card.question) add(explanations, 'p', 'Question: ' +
      (card.question.state === 'answered' && card.question.done <= t + .001 ? 'answered' : 'still open'));
  }
  function playReplay(start, end) {
    if (!(end > start)) return;
    audio.pause();
    replayEnd = end;
    replayStopped = false;
    forgetSeek();
    if (Math.abs(audio.currentTime - start) > .001 || audio.seeking) {
      programmaticSeek = start;
      audio.currentTime = start;
    }
    audio.play().catch(() => { replayEnd = null; });
  }
  function last() {
    audio.pause();
    replayEnd = null;
    const now = audio.currentTime, result = h.last(Z, now, 20);
    const p = resetHelp('Previous 20 seconds of the original');
    if (place == null) place = now;
    $('return-button').hidden = false;
    const cutoff = result.to;
    add(p, 'p', time(result.from) + '–' + time(cutoff) + ' (original timeline)');
    transcript(p, result.words, cutoff);
    readingExcerpts(p, result.lines, cutoff);
    const explanations = meaning(p);
    for (const item of result.lines) completedLine(explanations, item, cutoff);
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
        transcript(section, other.words, other.to);
        readingExcerpts(section, other.lines, other.to);
        const cleanMeaning = meaning(section);
        for (const item of other.lines) completedLine(cleanMeaning, item, other.to);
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
    // Spoken words are bounded by the current playhead and the evidence
    // interval. The referenced Gemara excerpt is safe to show immediately.
    const ended = line.from.said[1] <= t + .001;
    transcript(p, Z.words.filter(w => w.a >= line.from.said[0] - .001 &&
      w.b <= line.from.said[1] + .001), t);
    if (!ended) add(p, 'p', 'The supporting statement is still in progress. Only the words already completed are shown.');
    add(p, 'h5', 'Gemara excerpt');
    if (!line.from.text.length) {
      add(p, 'p', 'The computer is not sure of a text source.');
    } else {
      add(p, 'p', line.from.direct ? 'Matched source excerpt' : 'Computer-suggested source; not an exact quotation.');
      for (const id of line.from.text) {
        const piece = lookup(id);
        if (piece) excerpt(p, piece, true);
      }
    }
    const explanations = meaning(p);
    if (ended && line.kind === 'reading') add(explanations, 'p', 'The text and its translation are shown above.', 'muted');
    else if (ended) completedLine(explanations, line, t);
    else add(explanations, 'p', 'The explanation is available when the statement finishes.', 'muted');

  }
  function wire() {
    for (const event of ['timeupdate','loadedmetadata','seeking','seeked','play','ended']) audio.addEventListener(event, refresh);
    audio.addEventListener('ended', () => { replayEnd = null; clearSelection(); });
    audio.addEventListener('error', () => disable('The preview audio is unavailable. Reload to try again.'));
    $('lost-button').addEventListener('click', lost);
    $('last-button').addEventListener('click', last);
    $('evidence-button').addEventListener('click', evidence);
    $('return-button').addEventListener('click', () => {
      audio.pause(); replayEnd = null;
      replayStopped = false;
      forgetSeek();
      const destination = place;
      clearPlace();
      if (destination != null) audio.currentTime = destination;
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
