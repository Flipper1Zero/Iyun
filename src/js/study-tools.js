/* study tools for the daf reader, the drawer of tools and the panel that opens beside the text, most tools save to this browser localStorage, sign-in, ai answers, shared discussion and cross-device following are handled by cloud.js when it is loaded, and are skipped when it is not */
(function () {
  'use strict';
  // The guided reader uses its own temporary exercises, never the ordinary saved tools.
  if (new URLSearchParams(location.search).get('tour') === '1' && /\/gemara(\.html)?$/.test(location.pathname)) return;
  var reader = window.IYUN_READER;
  var cloud = window.IYUN_CLOUD;
  var $ = function (id) {
    return document.getElementById(id);
  };
  var apps = [
    ['ask', 'Ask Leviathan', 'Ask Leviathan about this passage (not connected on this site yet)', '#6b5bd2', '✦'],
    ['chipus', 'Search', 'Search this daf for a word or phrase', '#13bf78', '⌕'],
    ['writer', 'Writer', 'Write notes and a source sheet', '#ffbd00', '✎'],
    ['punctuate', 'Punctuation', 'Add your own punctuation to the text', '#ff5d15', '،'],
    ['markup', 'Markup', 'See the argument markup (Shakla v’Tarya)', '#2685ee', 'A'],
    ['flowcharts', 'Flowcharts', 'Draw the argument as a chart', '#ffb824', '◇'],
    ['sync', 'Audio sync', 'Follow a recorded shiur word by word on the daf', '#f72485', '▷'],
    ['rashitos', 'Rashi & Tosafos', 'Rashi and Tosafos that open on the same words', '#0f8a8a', '⇄'],
    ['touchquiz', 'TouchQuiz', 'Make flash cards from this daf', '#00acd6', '?'],
    ['collections', 'Collections', 'Save passages into lists', '#ef003b', '▤'],
    ['chavruta', 'Chavruta', 'Private discussion draft', '#8646c7', '☷'],
    ['media', 'Media', 'Attach media links', '#5566c9', '▶'],
    ['live', 'Live', 'Follow between browser tabs', '#3d93ed', '●'],
    ['networks', 'Chaburahs', 'Local study groups', '#364d91', '◎'],
  ];
  // line icons for the drawer, the descriptions above describe what each tool does in this browser, since none of them needs the server to work
  var appIcons = {
    chipus:
      '<rect x="5" y="8" width="30" height="23" rx="11" fill="white"/><circle cx="14" cy="19" r="3" fill="#13bf78"/><circle cx="26" cy="19" r="3" fill="#13bf78"/><path d="M14 31l6 5 6-5" fill="white"/>',
    writer: '<path d="M7 30L28 9l5 5-21 21-7 2zM25 12l5 5M4 37h32"/>',
    punctuate:
      '<path d="M22 8c-5 0-8 3-8 8s3 8 8 8c2 0 3-.3 4-1-1 6-5 10-10 12 9-1 15-9 15-19 0-5-4-8-9-8z" fill="white" stroke="none"/>',
    markup:
      '<circle cx="20" cy="20" r="17"/><path d="M13 29V19a2 2 0 014 0v-9a2 2 0 014 0v8a2 2 0 014 0v1a2 2 0 014 0v8c0 5-4 8-9 8h-2c-4 0-7-2-9-6l-2-4a2 2 0 013-3l3 3"/>',
    flowcharts:
      '<rect x="16" y="4" width="8" height="8" rx="1" fill="white" stroke="none"/><rect x="4" y="28" width="8" height="8" rx="1" fill="white" stroke="none"/><rect x="16" y="28" width="8" height="8" rx="1" fill="white" stroke="none"/><rect x="28" y="28" width="8" height="8" rx="1" fill="white" stroke="none"/><path d="M20 12v9M8 28v-7h24v7M20 21v7"/>',
    sync: '<path d="M31 12A14 14 0 007 18M9 10l-2 8 8-2M9 28a14 14 0 0024-6M31 30l2-8-8 2"/><path d="M17 14l10 6-10 6z" fill="white" stroke="none"/>',
    touchquiz:
      '<path d="M13 24V11a3 3 0 016 0v11-5a3 3 0 016 0v2a3 3 0 016 0v3a3 3 0 015 2l-1 8c-.3 4-4 7-8 7h-5c-4 0-7-2-9-5l-6-8a3 3 0 015-4l4 4"/>',
    collections:
      '<path d="M5 13h12l3 4h15v17H5z" fill="white" stroke="none"/><path d="M9 21h22M13 26h14" stroke="#ef003b"/>',
  };
  var shade = $('appsShade'),
    drawer = $('appsDrawer'),
    panel = $('toolPanel');
  var content = $('toolContent');
  var currentTool = null, toolGeneration = 0;
  var punctuateBadge = null;
  // storage can be blocked (private windows, disabled site data) or full, the tools still work for the session when that happens, so errors are ignored
  function read(key, fallback) {
    try {
      return JSON.parse(localStorage.getItem(key)) || fallback;
    } catch (e) {
      return fallback;
    }
  }
  function write(key, value) {
    try {
      if (window.IYUN_ITEMS) window.IYUN_ITEMS.save(key, JSON.stringify(value));
      else localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      // nothing to do: the in-memory value is still shown
    }
  }
  function node(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  // gemara.js reads IYUN_PUNCTUATION to draw the marks on each word
  var punctuation = read('iyun.daf.punctuation.v1', {});
  window.IYUN_PUNCTUATION = punctuation;
  reader.refresh();
  // punctuation another tab saved is read again before a change here and shown when it arrives
  function freshPunctuation() {
    punctuation = window.IYUN_PUNCTUATION = read('iyun.daf.punctuation.v1', punctuation);
  }
  window.addEventListener('storage', function (event) {
    if (event.key !== 'iyun.daf.punctuation.v1') return;
    punctuation = window.IYUN_PUNCTUATION = read('iyun.daf.punctuation.v1', {});
    reader.redraw();
  });

  apps.forEach(function (app) {
    var button = node('button', 'app-item');
    button.dataset.workspaceTool=app[0];
    button.type = 'button';
    var icon = node('span', 'app-icon');
    icon.style.setProperty('--c', app[3]);
    if (appIcons[app[0]])
      icon.innerHTML =
        '<svg viewBox="0 0 40 40" aria-hidden="true" fill="none" stroke="white" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">' +
        appIcons[app[0]] +
        '</svg>';
    else icon.textContent = app[4];
    button.appendChild(icon);
    var copy = node('span', 'app-copy');
    copy.appendChild(node('strong', null, app[1]));
    copy.appendChild(node('small', null, app[2]));
    button.appendChild(copy);
    button.addEventListener('click', function () {
      openTool(app[0]);
    });
    $('appsList').appendChild(button);
  });

  // on a phone the button is a row in the More menu, which is closed by now, so the focus goes back to More
  function opener() {
    return $('appsToggle').getClientRects().length || !$('tbMore') ? $('appsToggle') : $('tbMore');
  }
  function closeDrawer(returnFocus) {
    var wasOpen = !drawer.hidden;
    drawer.hidden = true;
    shade.hidden = true;
    $('appsToggle').setAttribute('aria-expanded', 'false');
    if (wasOpen && returnFocus === true) opener().focus();
  }
  // runs cleanup hooks that tools attach to their elements and resets punctuation mode so the reader stops treating taps as marks, audio sync releases its own file when its panel is emptied
  function closeTool(returnFocus) {
    toolGeneration++;
    var wasOpen = !panel.hidden;
    Array.prototype.forEach.call(content.querySelectorAll('*'), function (item) {
      if (item._cleanup) item._cleanup();
    });
    if (punctuateBadge) {
      punctuateBadge.remove();
      punctuateBadge = null;
    }
    panel.hidden = true;
    currentTool = null;
    window.IYUN_PUNCTUATE_CHAR = undefined;
    if (wasOpen && returnFocus === true) opener().focus();
  }
  $('appsToggle').addEventListener('click', function () {
    if (!drawer.hidden) {
      closeDrawer();
      return;
    }
    closeTool();
    shade.hidden = false;
    drawer.hidden = false;
    $('appsToggle').setAttribute('aria-expanded', 'true');
  });
  $('appsClose').addEventListener('click', function () {
    closeDrawer(true);
  });
  $('toolClose').addEventListener('click', function () {
    closeTool(true);
  });
  shade.addEventListener('click', closeDrawer);
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') {
      closeDrawer(true);
      closeTool(true);
    }
  });
  // opens one tool in the panel, every tool gets the same phrase buttons first
  function openTool(id) {
    if (!apps.some(a=>a[0]===id)) return;
    closeTool();
    closeDrawer();
    currentTool = id;
    panel.dataset.studyTool = id;
    var app = apps.filter(function (item) {
      return item[0] === id;
    })[0];
    $('toolTitle').textContent = app[1];
    panel.hidden = false;
    $('toolClose').focus(); // move focus into the panel so keyboard users arent left behind it
    content.replaceChildren();
    var nav = row();
    nav.classList.add('study-phrase-nav');
    // previous on the left and next on the right, each arrow pointing the way it goes (they were the other way round, with the words and arrows crossed)
    button(nav, '‹ Previous phrase', function () {
      reader.goSegment(currentSegment() - 1);
    });
    button(nav, 'Next phrase ›', function () {
      reader.goSegment(currentSegment() + 1);
    });
    var generation = toolGeneration;
    if (['flowcharts','sync','media','chipus','ask','rashitos'].includes(id)) {
      var loading = node('p', null, 'Loading study tool…');
      loading.setAttribute('role','status');
      content.appendChild(loading);
      window.IYUN_LOAD_STUDY_MODULE(id).then(function () {
        if (generation !== toolGeneration) return;
        loading.remove();
        renderTool(id);
      }).catch(function () {
        if (generation !== toolGeneration) return;
        loading.textContent = 'This tool could not be loaded.';
        button(content,'Retry',function () { openTool(id); });
      });
      return;
    }
    renderTool(id);
  }
  function renderTool(id) {
    if (id === 'markup') renderMarkup();
    else if (id === 'punctuate') renderPunctuate();
    else if (id === 'flowcharts') renderFlowcharts();
    else if (id === 'sync') renderSync();
    else if (id === 'writer') renderWriter();
    else if (id === 'touchquiz') renderQuiz();
    else if (id === 'collections') renderCollections();
    else if (id === 'chavruta') renderChavruta();
    else if (id === 'media') renderMedia();
    else if (id === 'chipus') renderChipus();
    else if (id === 'ask') renderAsk();
    else if (id === 'rashitos') renderRashitos();
    else if (id === 'live') renderLive();
    else if (id === 'networks') renderNetworks();
  }
  window.IYUN_OPEN_TOOL = openTool;
  // ?tool=<id> lets the home page and book browser open a specific tool directly
  var requestedTool = new URLSearchParams(window.location.search).get('tool');
  if (
    requestedTool &&
    apps.some(function (app) {
      return app[0] === requestedTool;
    })
  ) {
    setTimeout(function () {
      openTool(requestedTool);
    }, 0);
  }
  function paragraph(text) {
    content.appendChild(node('p', null, text));
  }
  function row() {
    var bar = node('div', 'tool-row');
    content.appendChild(bar);
    return bar;
  }
  function button(parent, text, action) {
    var b = node('button', null, text);
    b.type = 'button';
    b.addEventListener('click', action);
    parent.appendChild(b);
    return b;
  }
  function currentId() {
    return reader.daf().id;
  }
  // link a follower can open to land on the same daf: gemara.html?tractate=Shabbat&daf=2a
  function dafLiveUrl() {
    var d = reader.daf(),
      name = d.masechetEn === 'Berachot' ? 'Berakhot' : d.masechetEn;
    return (
      'gemara.html?tractate=' + encodeURIComponent(name) + '&daf=' + encodeURIComponent(d.dafEn)
    );
  }
  // readable daf name used as the key for shared discussion and live, for example "shabbat 15b"
  function dafRef(id) {
    return window.IYUN_DAF_LABEL ? window.IYUN_DAF_LABEL(id) : 'Berakhot ' + id;
  }
  function currentSegment() {
    return reader.segment();
  }
  function snippet(index) {
    var seg = reader.daf().translations[index];
    return seg ? (seg.he || seg.en || '').slice(0, 70) : '';
  }

  function renderMarkup() {
    paragraph('Choose how to display the available argument ranges, or highlight your own words.'); 
    var heading=node('h3',null,'Argument display');content.appendChild(heading);
    var modes=row();modes.classList.add('study-mark-choices');
    // with no argument map on this amud the reader shows a line in place of the modes, so this panel says the same
    if($('mbModes')&&$('mbModes').hidden){paragraph($('mbEmpty')?$('mbEmpty').textContent+'.':'No reviewed argument map for this amud yet.');}
    ['All','Single','Multiple'].forEach(function(label){
      var original=$('mbModes')?.querySelector('[data-mode="'+label.toLowerCase()+'"]');
      if(!original)return;
      var b=button(modes,label,function(){original.click();modes.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));});
      if($('mbModes').hidden)b.hidden=true;
      b.setAttribute('aria-pressed',String(original.classList.contains('active')));
    });
    var highlightHeading=node('h3',null,'Personal highlights');content.appendChild(highlightHeading);
    var highlights=row();highlights.classList.add('study-mark-choices');
    ['yellow','green','blue','pink'].forEach(function(color){
      var original=$('hlBar')?.querySelector('[data-hl="'+color+'"]');if(!original)return;
      var b=button(highlights,color[0].toUpperCase()+color.slice(1),function(){closeTool();if(document.body.classList.contains('mb-collapsed'))$('fabAnnotate').click();original.click();});
      b.classList.add('study-highlight-choice');b.dataset.highlightColor=color;
    });
    // tapping a role here arms it, then each word tapped in the daf takes it until Stop is pressed
    var ui=window.IYUN_UI;
    if(ui&&ui.markAs){
      content.appendChild(node('h3',null,'Mark words yourself'));
      var roles=row();roles.classList.add('study-mark-choices');
      ui.roles().forEach(function(cat){
        var b=button(roles,cat.label,function(){closeTool();ui.markAs(cat.id);});
        b.dataset.markRole=cat.id;
      });
    }
    button(row(), 'Show markup bar', function () {
      if (getComputedStyle($('markbar')).display === 'none') $('fabAnnotate').click();
      closeTool();
    });
  }

  // punctuation mode: the reader turns taps into marks, see the iyun:punctuate handler below
  function renderPunctuate() {
    reader.disarm();
    paragraph(
      'Choose a mark, then tap a word in the daf. Your punctuation is saved in this browser.'
    );
    var markBar = row();
    markBar.classList.add('study-mark-choices');
    [
      ['Period', '.'],
      ['Comma', ','],
      ['Colon', ':'],
      ['Question', '?'],
      ['Sof pasuk', '׃'],
      ['Remove', ''],
    ].forEach(function (entry) {
      var b = button(markBar, entry[0], function () {
        window.IYUN_PUNCTUATE_CHAR = entry[1];
        Array.prototype.forEach.call(markBar.querySelectorAll('button'), function (x) {
          x.classList.remove('active');
        });
        b.classList.add('active');
        markBar.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
        // on narrow screens the panel covers the daf, so show a small badge instead
        if (window.innerWidth <= 900) showMobilePunctuate();
      });
    });
    window.IYUN_PUNCTUATE_CHAR = '.';
    markBar.firstChild.classList.add('active');
    markBar.querySelectorAll('button').forEach((x,i)=>x.setAttribute('aria-pressed',String(i===0)));
    paragraph('Tap a word in the center column; Close ends punctuation mode.');
  }
  // small badge shown on phones while marking words, "change" reopens the panel
  function showMobilePunctuate() {
    panel.hidden = true;
    if (!punctuateBadge) {
      punctuateBadge = node('div', 'punctuate-badge');
      document.body.appendChild(punctuateBadge);
    }
    punctuateBadge.replaceChildren();
    punctuateBadge.appendChild(
      node('span', null, 'Punctuate: ' + (window.IYUN_PUNCTUATE_CHAR || 'remove'))
    );
    button(punctuateBadge, 'Change', function () {
      panel.hidden = false;
      punctuateBadge.remove();
      punctuateBadge = null;
    });
    button(punctuateBadge, 'Done', closeTool);
  }
  window.addEventListener('iyun:punctuate', function (event) {
    if (currentTool !== 'punctuate') return;
    var id = currentId(),
      key = event.detail.key;
    freshPunctuation();
    if (!punctuation[id]) punctuation[id] = {};
    // an empty mark means "remove", which deletes the saved mark for this word
    if (window.IYUN_PUNCTUATE_CHAR) punctuation[id][key] = window.IYUN_PUNCTUATE_CHAR;
    else delete punctuation[id][key];
    write('iyun.daf.punctuation.v1', punctuation);
    reader.refresh();
  });

  // hebrew words shown on a flowchart card: from the range start, up to six words or the range end, whichever comes first, the cap keeps cards short
  function rangeWords(range) {
    var prefix = range.start.charAt(0),
      from = +range.start.slice(1);
    var words = [];
    for (var k = from; k < from + 6; k++) {
      var token = reader.token(prefix + k);
      if (!token) break;
      words.push(token.h);
      if (prefix + k === range.end) break;
    }
    return words;
  }

  // one card per argument range in the daf's preset markup, selecting a card moves the reader to that range
  function renderFlowcharts() {
    // your own chart comes first; the marked argument moves from the shakla v'tarya markup sit below it
    window.IYUN_PERSONAL_FLOW.mount(content, {
      key: 'iyun.workspace.flow.v1',
      ref: 'daf:' + String(window.IYUN_TRACTATE || 'Berakhot') + ':' + currentId(),
      current: currentSegment,
      text: snippet,
      open: function (i) {
        reader.goSegment(i);
      },
    });
    var full = node('a', null, 'Open this chart on a full page');
    full.className = 'ws-btn';
    full.href =
      'flowchart.html?ref=' +
      encodeURIComponent('daf:' + String(window.IYUN_TRACTATE || 'Berakhot') + ':' + currentId());
    content.appendChild(full);
    var preset = node('details', 'flow-preset');
    preset.appendChild(node('summary', null, 'Marked moves of the argument on this daf (draft markup)'));
    preset.appendChild(
      node('p', null, 'These come from the site’s Shakla v’Tarya markup, not from you. Select a step to focus its words on the daf.')
    );
    var flow = node('div', 'argument-flow');
    preset.appendChild(flow);
    content.appendChild(preset);
    var defaults = window.IYUN_DEFAULT_MARKS[currentId()];
    if (!defaults || !defaults.ranges || !defaults.ranges.length) {
      flow.appendChild(node('p', 'study-empty', 'No argument ranges are available for this daf. You can mark the text yourself using Markup.'));
      return;
    }
    var cards = [];
    defaults.ranges.forEach(function (range, i) {
      var cat = window.IYUN_PALETTE.categories.filter(function (c) {
        return c.id === range.cat;
      })[0];
      var words = rangeWords(range);
      var card = button(flow, '', function () {
        reader.goRange(i);
        cards.forEach(function (item, index) {
          item.classList.toggle('is-current', index === i);
        });
      });
      card.className = 'argument-node' + (reader.range() === i ? ' is-current' : '');
      card.style.setProperty('--flow-color', cat ? cat.color : 'var(--accent)');
      var heading = node('span', 'argument-heading');
      heading.appendChild(node('span', 'argument-number', String(i + 1)));
      heading.appendChild(node('strong', null, cat ? cat.label : 'Passage'));
      card.appendChild(heading);
      card.appendChild(node('span', 'argument-hebrew', words.join(' ')));
      cards.push(card);
      if (i < defaults.ranges.length - 1) flow.appendChild(node('div', 'argument-link', '↓'));
    });
  }

  // the panel edits the same notes box as the reader, so both stay in sync
  function renderWriter() {
    paragraph('A private draft for this daf, saved in this browser.');
    var area = node('textarea');
    area.rows = 14;
    area.placeholder = 'Write notes or a sourcesheet draft…';
    window.IYUN_ITEMS.field(area, {
      key: function () { return 'iyun.daf.notes'; },
      get: function () { return read('iyun.daf.notes', {})[currentId()] || ''; },
      set: function (text) {
        var notes = read('iyun.daf.notes', {});
        notes[currentId()] = text;
        write('iyun.daf.notes', notes);
      },
    });
    area.addEventListener('input', function () {
      // the reader's box has the new text by now, fire a real input event so listeners on the reader's notes box run too
      $('notes').dispatchEvent(new Event('input', { bubbles: true }));
    });
    content.appendChild(area);
  }

  // the recording, its waveform and the cue editor live in audio-sync.js; this only supplies this daf's cues
  function renderSync() {
    window.IYUN_SHIUR.mount(content);
    // linking by hand is still here for a recording the match cannot follow
    var hand = node('details', 'sync-by-hand');
    hand.append(node('summary', null, 'Link passages by hand'));
    content.appendChild(hand);
    window.IYUN_AUDIO_SYNC.mount(hand, {
      get: function () {
        return read('iyun.daf.audio-cues.v1', {})[currentId()] || [];
      },
      set: function (list) {
        var all = read('iyun.daf.audio-cues.v1', {});
        all[currentId()] = list;
        write('iyun.daf.audio-cues.v1', all);
      },
      current: currentSegment,
      text: snippet,
      goTo: function (i) {
        reader.goSegment(i);
      },
    });
  }

  // study cards live in chazarah (chazarah.js), the one place cards are made, scheduled and reviewed; this tab saves a card for the passage on screen and lists the ones made for this daf
  function renderQuiz() {
    var Z = window.IYUN_CHAZARAH && window.IYUN_CHAZARAH.shared && window.IYUN_CHAZARAH.shared();
    if (!Z) return paragraph('Cards are not available right now. Reload the page to try again.');
    paragraph('Create a question about the current passage. Cards are reviewed in Chazarah, on a schedule.');
    var id = currentId();
    var question = node('input');
    question.placeholder = 'Question';
    var attached = null;
    question.dir = 'auto';
    question.setAttribute('aria-label', 'Question');
    question.maxLength = 600;
    content.appendChild(question);
    var answer = node('textarea');
    answer.rows = 3;
    answer.placeholder = 'Answer';
    answer.dir = 'auto';
    answer.setAttribute('aria-label', 'Answer');
    answer.maxLength = 2100;
    content.appendChild(answer);
    var draft = window.IYUN_SHELL.draft('daf.' + id, [question, answer], function () { return attached; });
    attached = draft.extra == null ? null : draft.extra;
    var msg = node('p', 'small muted');
    msg.setAttribute('role', 'status');
    var list = node('div', 'tool-list');
    // the hebrew of the passage on screen goes in as the question, the answer is left for the learner (the english here can be an unchecked draft so it is not copied into a card)
    button(row(), 'Use this passage as the question', function () {
      var seg = reader.daf().translations[currentSegment()];
      if (!seg || !seg.he) {
        msg.textContent = 'There is no text for this passage.';
        return;
      }
      if (seg.he.length > question.maxLength) {
        msg.textContent = 'The passage is too long to copy intact. Type a shorter question.';
        return;
      }
      attached = currentSegment();
      question.value = seg.he;
      draft.keep();
      msg.textContent = 'Attached to passage ' + (attached + 1) + '. Type your answer, then save the card.';
      answer.focus();
    });
    button(row(), 'Save card', function () {
      try {
        // label and link let Chazarah say where the card came from and open that daf
        if (id !== currentId()) {
          msg.textContent = 'The page changed. Reopen TouchQuiz at the original passage.';
          return;
        }
        var seg = attached == null ? currentSegment() : attached;
        var r = Z.addManual(question.value, answer.value, {
          ref: id,
          segment: String(seg),
          label: dafRef(id) + ', passage ' + (seg + 1),
          url: dafLiveUrl(),
        });
        msg.textContent = r.added ? 'Saved.' : 'You already have this card.';
        if (r.added) {
          attached = null;
          question.value = '';
          answer.value = '';
          draft.keep();
        }
      } catch (e) {
        msg.textContent = e.message;
      }
      show();
    });
    content.appendChild(msg);
    content.appendChild(list);
    function show() {
      list.replaceChildren();
      var mine = Object.values(Z.load().cards).filter(function (c) {
        return c.source && c.source.ref === id;
      });
      mine.forEach(function (card) {
        var b = button(list, card.front + ' · Show answer', function () {
          b.textContent = card.front + ' — ' + card.back;
          if (card.source.segment !== '' && card.source.segment != null) reader.goSegment(+card.source.segment);
        });
      });
      var s = Z.stats();
      var link = node('p', 'small');
      var a = node('a', null, 'Review in Chazarah (' + s.due + ' due, ' + s.total + ' in all)');
      a.href = 'chazarah.html';
      link.appendChild(a);
      list.appendChild(link);
    }
    show();
  }

  // rashi and tosafot comments on this daf that open on the same words, side by side, matched only by those opening words so each pair still has to be read against the page
  function renderRashitos() {
    var C = window.IYUN_COMMENT_COMPARE, d = reader.daf();
    paragraph(
      'Rashi and Tosafos comments on this daf that open on the same words, side by side. They are matched only by their opening words, so read each pair against the page.'
    );
    var found = C ? C.pairs(d.rashi, d.tosafot) : [];
    if (!found.length) return paragraph('No Rashi and Tosafos comment on this daf opens on the same words.');
    var count = node('p', 'small muted', found.length + (found.length === 1 ? ' pair' : ' pairs'));
    count.setAttribute('role', 'status');
    content.appendChild(count);
    found.forEach(function (pair) {
      var box = node('section', 'rt-pair');
      var h = node('h3', 'rt-dh', pair.dh);
      h.setAttribute('dir', 'rtl');
      h.setAttribute('lang', 'he');
      box.appendChild(h);
      function col(title, text) {
        var c = node('div', 'rt-col');
        c.appendChild(node('strong', null, title));
        var p = node('p', null, text);
        p.setAttribute('dir', 'rtl');
        p.setAttribute('lang', 'he');
        c.appendChild(p);
        return c;
      }
      var cols = node('div', 'rt-cols');
      cols.appendChild(col('Rashi', pair.rashi.text));
      pair.tosafot.forEach(function (t) {
        cols.appendChild(col('Tosafos', t.text));
      });
      box.appendChild(cols);
      content.appendChild(box);
    });
    paragraph('The texts are the ones in the daf reader. Credits are at the bottom of the page.');
  }

  function renderCollections() {
    paragraph('Save a passage to a named collection in this browser.');
    var collections = read('iyun.daf.collections.v1', []);
    var name = node('input');
    name.placeholder = 'Collection name';
    var saveBar = row();
    saveBar.appendChild(name);
    button(saveBar, 'Save passage', function () {
      var title = name.value.trim() || 'Study list';
      collections = read('iyun.daf.collections.v1', []); // another tab may have added passages
      collections.push({ name: title, daf: currentId(), segment: currentSegment(), text: snippet(currentSegment()) });
      write('iyun.daf.collections.v1', collections);
      name.value = '';
      show();
    });
    var list = node('div', 'tool-list');
    content.appendChild(list);
    function show() {
      list.replaceChildren();
      collections
        .filter(function (item) {
          return item.daf === currentId();
        })
        .forEach(function (item) {
          button(list, item.name + ' · ' + snippet(item.segment), function () {
            reader.goSegment(item.segment);
            closeTool();
          });
        });
    }
    show();
    var all = node('p'), link = node('a', null, 'All collections');
    link.href = 'notes.html#collections';
    all.appendChild(link);
    content.appendChild(all);
  }

  // private notes per phrase, the shared part comes from cloud.js and is only mounted when it loads
  function renderChavruta() {
    paragraph('Keep a private draft here, or use a shared group discussion when signed in.');
    var threads = read('iyun.daf.threads.v1', {});
    var key = currentId() + ':' + currentSegment();
    var list = node('div', 'tool-list');
    content.appendChild(list);
    var message = node('textarea');
    message.rows = 3;
    message.placeholder = 'Your thought or question…';
    content.appendChild(message);
    button(row(), 'Add to discussion', function () {
      if (!message.value.trim()) return;
      threads = read('iyun.daf.threads.v1', threads);
      if (!threads[key]) threads[key] = [];
      threads[key].push(message.value.trim());
      write('iyun.daf.threads.v1', threads);
      message.value = '';
      show();
    });
    function show() {
      list.replaceChildren();
      (threads[key] || []).forEach(function (item) {
        list.appendChild(node('p', null, item));
      });
    }
    show();
    var shared = node('div', 'tool-list');
    content.appendChild(shared);
    if (cloud) cloud.mountDiscussion(shared, dafRef(currentId()) + ':' + currentSegment());
  }

  // only http and https links are accepted, so a link cannot run a script when it is clicked, links are managed in media-manager.js; each is stored with the daf it belongs to
  function renderMedia() {
    var KEY = 'iyun.daf.media.v1';
    window.IYUN_MEDIA.mount(content, {
      get: function () {
        return read(KEY, []).filter(function (x) {
          return x && x.daf === currentId();
        });
      },
      set: function (mine) {
        var others = read(KEY, []).filter(function (x) {
          return !x || x.daf !== currentId();
        });
        write(
          KEY,
          others.concat(
            mine.map(function (x) {
              return Object.assign({}, x, { daf: currentId() });
            })
          )
        );
      },
      current: currentSegment,
      label: function (i) {
        return snippet(i);
      },
      goTo: function (i) {
        reader.goSegment(i);
      },
    });
  }

  var plain = window.IYUN_SEARCH_TEXT.plain;
  function found(texts, query) {
    return texts.some(function (t) {
      return plain(t).indexOf(query) >= 0;
    });
  }
  function printed(seg) {
    if (!seg._range) return '';
    return reader
      .tokens()
      .slice(seg._range[0], seg._range[1] + 1)
      .map(function (t) {
        return t.h;
      })
      .join(' ');
  }

  // search for passages on this daf, the ai question is added later, once cloud.js reports whether this user can ask it
  function renderChipus() {
    paragraph(
      'Search this daf for a word or phrase. Asking Leviathan, the AI helper, is available only where the site has it turned on.'
    );
    var input = node('input');
    input.type = 'search';
    input.placeholder = 'Search this daf…';
    content.appendChild(input);
    var list = node('div', 'tool-list');
    content.appendChild(list);
    // nothing is searched until two characters are typed
    input.addEventListener('input', function () {
      list.replaceChildren();
      var query = plain(input.value);
      if (query.length < 2) return;
      var passages = reader.daf().translations;
      passages.forEach(function (seg, i) {
        // the words printed on the daf, then the pointed edition (it writes some abbreviations out), then the English
        if (!found([printed(seg), seg.he, seg.en], query)) return;
        button(list, i + 1 + '. ' + (seg.en || seg.he).slice(0, 120), function () {
          reader.goSegment(i);
          closeTool();
        });
      });
      if (!list.children.length)
        list.appendChild(node('p', null, 'No matching passage on this daf.'));
    });
    var generation = toolGeneration;
    if (cloud)
      cloud.ready.then(function () {
        if (currentTool !== 'chipus' || generation !== toolGeneration) return;
        if (!cloud.ai) {
          paragraph(
            'Leviathan, the AI helper, is not turned on for this site. Passage search above still works.'
          );
          return;
        }
        if (!cloud.user) {
          paragraph(
            'Sign in to ask Leviathan, the AI helper. Passage search above works without an account.'
          );
          return;
        }
        mountAsk();
      });
  }

  // the conversation itself (history, follow-ups, cancel) is in chipus-log.js, the question sent to the server is grounded in this daf's mishnah and gemara text
  // the question helper is part of the site but it only answers where the server has it connected, so say plainly when it is not and never show a made up answer
  function renderAsk() {
    paragraph('Leviathan by Iyun is an AI helper. Ask it about the passage on screen.');
    var generation = toolGeneration;
    function unavailable(text) {
      var q = node('input');
      q.type = 'text';
      q.placeholder = 'Ask a question';
      q.setAttribute('aria-label', 'Ask a question');
      q.disabled = true;
      content.appendChild(q);
      var go = button(row(), 'Ask', function () {});
      go.disabled = true;
      var note = node('p', null, text);
      note.setAttribute('role', 'status');
      content.appendChild(note);
    }
    if (!cloud) return unavailable('Leviathan is not connected on this site yet, so it cannot answer. Search this daf and the other tools still work.');
    cloud.ready.then(function () {
      if (currentTool !== 'ask' || generation !== toolGeneration) return;
      if (!cloud.ai)
        return unavailable('Leviathan is not connected on this site yet, so it cannot answer. Search this daf and the other tools still work.');
      if (!cloud.user) return paragraph('Sign in to ask Leviathan.');
      mountAsk();
    });
  }

  function mountAsk() {
    window.IYUN_CHIPUS.mount(content, {
      cloud: cloud,
      ref: 'daf:' + String(window.IYUN_TRACTATE || 'Berakhot') + ':' + currentId(),
      label: String(window.IYUN_TRACTATE || 'Berakhot') + ' ' + currentId(),
      passage: function () {
        return (reader.daf().mishnah || '') + ' ' + (reader.daf().gemara || '');
      },
    });
  }

  // live follows another tab in the same browser through BroadcastChannel, a signed-in host also posts changes to the server, so other devices can follow
  var liveChannel =
    typeof BroadcastChannel === 'function' ? new BroadcastChannel('iyun.live') : null;
  var liveRole = 'off';
  if (liveChannel)
    liveChannel.addEventListener('message', function (event) {
      if (liveRole !== 'follow' || !event.data || event.data.daf !== currentId()) return;
      if (event.data.segment !== currentSegment()) reader.goSegment(event.data.segment);
    });
  // passage changes that arrive from the server while following
  window.addEventListener('iyun:cloudlive', function (event) {
    if (
      liveRole === 'follow' &&
      event.detail.ref === dafRef(currentId()) &&
      event.detail.segment !== currentSegment()
    )
      reader.goSegment(event.detail.segment);
  });
  // only a host sends changes, the server call is best effort, so a failed request is ignored and the tab-to-tab copy still works
  window.addEventListener('iyun:segmentchange', function (event) {
    if (liveRole === 'host' && liveChannel) liveChannel.postMessage(event.detail);
    if (liveRole === 'host' && cloud && cloud.user)
      cloud
        .request(cloud.liveRoute(), {
          method: 'POST',
          body: JSON.stringify({
            ref: dafRef(event.detail.daf),
            segment: event.detail.segment,
            url: dafLiveUrl(),
          }),
        })
        .catch(function () {});
  });
  function renderLive() {
    paragraph(
      'Share passage changes across tabs. When signed in, your other devices follow through the server too.'
    );
    var status = node('p', null, 'Status: ' + liveRole);
    content.appendChild(status);
    var modeBar = row();
    button(modeBar, 'Share this tab', function () {
      liveRole = 'host';
      status.textContent = 'Status: sharing passage changes';
      if (liveChannel) liveChannel.postMessage({ daf: currentId(), segment: currentSegment() });
    });
    button(modeBar, 'Follow another tab', function () {
      liveRole = 'follow';
      status.textContent = 'Status: following another tab';
    });
    button(modeBar, 'Stop', function () {
      liveRole = 'off';
      status.textContent = 'Status: off';
    });
    if (!liveChannel) paragraph('This browser does not support BroadcastChannel.');
  }

  // local groups of passages, each group is a list of phrase indexes
  function renderNetworks() {
    paragraph('Organize local passages here, or create a shared group with an invite code below.');
    var groups = read('iyun.daf.networks.v1', {});
    var name = node('input');
    name.placeholder = 'Group or class name';
    var createBar = row();
    createBar.appendChild(name);
    var list = node('div', 'tool-list');
    button(createBar, 'Create group', function () {
      var title = name.value.trim();
      if (!title) return;
      groups = read('iyun.daf.networks.v1', groups);
      if (!groups[title]) groups[title] = [];
      write('iyun.daf.networks.v1', groups);
      name.value = '';
      show();
    });
    content.appendChild(list);
    var undo = node('div', 'tool-row');
    undo.setAttribute('role', 'status');
    content.appendChild(undo);
    function change(title, edit) {
      groups = read('iyun.daf.networks.v1', groups); // another tab may have changed the groups
      edit(groups[title] || (groups[title] = []));
      write('iyun.daf.networks.v1', groups);
      show();
    }
    function same(x, y) {
      return JSON.stringify(x) === JSON.stringify(y);
    }
    // a passage is kept with its daf, a bare number is from before that and nobody knows which daf it was on, so it is not opened and not guessed
    function entry(title, item) {
      var known = !!item && typeof item === 'object' && typeof item.id === 'string' && Number.isSafeInteger(item.segment),
        line = node('div', 'tool-row group-passage'),
        name = known ? dafRef(item.id) + ' · ' + (typeof item.text === 'string' ? item.text : '') : 'Saved without its daf, line ' + (Number(item) + 1 || '?');
      list.appendChild(line);
      var at = known && /^(.*) (\S+)$/.exec(dafRef(item.id));
      if (at) {
        var link = node('a', null, name);
        link.href = 'gemara.html?tractate=' + encodeURIComponent(item.tractate || at[1]) + '&daf=' + encodeURIComponent(at[2]) + '&phrase=' + (item.segment + 1);
        // asked at the click, b/c the reader can move to another daf while this panel is open
        link.addEventListener('click', function (e) {
          if (e.metaKey || e.ctrlKey || e.shiftKey || item.id !== currentId()) return;
          e.preventDefault();
          reader.goSegment(item.segment);
          closeTool();
        });
        line.appendChild(link);
      } else line.appendChild(node('span', null, name));
      var remove = button(line, 'Remove', function () {
        var place = -1;
        change(title, function (g) {
          var i = g.findIndex(function (x) { return same(x, item); });
          place = i;
          if (i >= 0) g.splice(i, 1);
        });
        undo.replaceChildren(node('span', null, 'Removed from ' + title + '.'));
        button(undo, 'Undo', function () {
          change(title, function (g) {
            if (!g.some(function (x) { return same(x, item); })) g.splice(place < 0 ? g.length : place, 0, item);
          });
          undo.replaceChildren();
        }).focus();
      });
      remove.setAttribute('aria-label', 'Remove ' + name + ' from ' + title);
    }
    function show() {
      list.replaceChildren();
      Object.keys(groups).forEach(function (title) {
        list.appendChild(node('h3', null, title));
        button(list, 'Add current passage', function () {
          var item = { id: currentId(), tractate: window.IYUN_TRACTATE || 'Berakhot', segment: currentSegment(), text: snippet(currentSegment()) };
          change(title, function (g) {
            if (!g.some(function (x) { return x && x.id === item.id && x.segment === item.segment; })) g.push(item);
          });
        });
        groups[title].forEach(function (item) { entry(title, item); });
      });
    }
    show();
    var shared = node('div', 'tool-list');
    content.appendChild(shared);
    if (cloud) cloud.mountNetworks(shared);
  }
})();
