/*
 * Study tools for the daf reader: the drawer of tools and the panel that
 * opens beside the text. Most tools save to this browser's localStorage.
 * Sign-in, AI answers, shared discussion and cross-device following are
 * handled by cloud.js when it is loaded, and are skipped when it is not.
 */
(function () {
  'use strict';
  var reader = window.IYUN_READER;
  var cloud = window.IYUN_CLOUD;
  var $ = function (id) {
    return document.getElementById(id);
  };
  var apps = [
    ['golem', 'Search', 'Search this daf for a word or phrase', '#13bf78', '⌕'],
    ['writer', 'Writer', 'Write notes and a source sheet', '#ffbd00', '✎'],
    ['punctuate', 'Punctuation', 'Add your own punctuation to the text', '#ff5d15', '،'],
    ['markup', 'Markup', 'See the argument markup (Shakla v’Tarya)', '#2685ee', 'A'],
    ['flowcharts', 'Flowcharts', 'Draw the argument as a chart', '#ffb824', '◇'],
    ['sync', 'Audio sync', 'Link an audio file on your device to phrases', '#f72485', '▷'],
    ['touchquiz', 'TouchQuiz', 'Make flash cards from this daf', '#00acd6', '?'],
    ['collections', 'Collections', 'Save passages into lists', '#ef003b', '▤'],
    ['chavruta', 'Chavruta', 'Private discussion draft', '#8646c7', '☷'],
    ['media', 'Media', 'Attach media links', '#5566c9', '▶'],
    ['live', 'Live', 'Follow between browser tabs', '#3d93ed', '●'],
    ['networks', 'Chaburahs', 'Local study groups', '#364d91', '◎'],
  ];
  // Line icons for the drawer. The descriptions above describe what each tool
  // does in this browser, since none of them needs the server to work.
  var appIcons = {
    golem:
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
  var currentTool = null;
  var punctuateBadge = null;
  // Storage can be blocked (private windows, disabled site data) or full.
  // The tools still work for the session when that happens, so errors are ignored.
  function read(key, fallback) {
    try {
      return JSON.parse(localStorage.getItem(key)) || fallback;
    } catch (e) {
      return fallback;
    }
  }
  function write(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      // Nothing to do: the in-memory value is still shown.
    }
  }
  function node(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  // gemara.js reads IYUN_PUNCTUATION to draw the marks on each word.
  var punctuation = read('iyun.daf.punctuation.v1', {});
  window.IYUN_PUNCTUATION = punctuation;
  reader.refresh();

  // The drawer shows the first eight tools. The others open through ?tool=<id>
  // or window.IYUN_OPEN_TOOL, so they are left out of the drawer.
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

  function closeDrawer(returnFocus) {
    var wasOpen = !drawer.hidden;
    drawer.hidden = true;
    shade.hidden = true;
    $('appsToggle').setAttribute('aria-expanded', 'false');
    if (wasOpen && returnFocus === true) $('appsToggle').focus();
  }
  // Runs cleanup hooks that tools attach to their elements, releases the
  // audio file URL, and resets punctuation mode so the reader stops
  // treating taps as marks.
  function closeTool(returnFocus) {
    var wasOpen = !panel.hidden;
    Array.prototype.forEach.call(content.querySelectorAll('*'), function (item) {
      if (item._cleanup) item._cleanup();
    });
    if (currentTool === 'sync' && audioUrl) {
      URL.revokeObjectURL(audioUrl);
      audioUrl = null;
    }
    if (punctuateBadge) {
      punctuateBadge.remove();
      punctuateBadge = null;
    }
    panel.hidden = true;
    currentTool = null;
    if ($('golemFab')) $('golemFab').setAttribute('aria-pressed', 'false');
    window.IYUN_PUNCTUATE_CHAR = undefined;
    if (wasOpen && returnFocus === true) $('appsToggle').focus();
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
  // Opens one tool in the panel. Every tool gets the same phrase buttons first.
  function openTool(id) {
    if (!apps.some(a=>a[0]===id)) return;
    closeTool();
    closeDrawer();
    currentTool = id;
    panel.dataset.studyTool = id;
    if ($('golemFab')) $('golemFab').setAttribute('aria-pressed', id === 'golem' ? 'true' : 'false');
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
    if (id === 'markup') renderMarkup();
    else if (id === 'punctuate') renderPunctuate();
    else if (id === 'flowcharts') renderFlowcharts();
    else if (id === 'sync') renderSync();
    else if (id === 'writer') renderWriter();
    else if (id === 'touchquiz') renderQuiz();
    else if (id === 'collections') renderCollections();
    else if (id === 'chavruta') renderChavruta();
    else if (id === 'media') renderMedia();
    else if (id === 'golem') renderGolem();
    else if (id === 'live') renderLive();
    else if (id === 'networks') renderNetworks();
  }
  window.IYUN_OPEN_TOOL = openTool;
  $('golemFab')?.addEventListener('click', function () {
    // a second press closes the search again
    if (currentTool === 'golem' && !panel.hidden) closeTool(false);
    else openTool('golem');
  });
  // ?tool=<id> lets the home page and book browser open a specific tool directly.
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
  // Link a follower can open to land on the same daf:
  // gemara.html?tractate=Shabbat&daf=2a
  function dafLiveUrl() {
    var d = reader.daf(),
      name = d.masechetEn === 'Berachot' ? 'Berakhot' : d.masechetEn;
    return (
      'gemara.html?tractate=' + encodeURIComponent(name) + '&daf=' + encodeURIComponent(d.dafEn)
    );
  }
  // Readable daf name used as the key for shared discussion and Live,
  // for example "Shabbat 15b".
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
    ['All','Single','Multiple'].forEach(function(label){
      var original=$('mbModes')?.querySelector('[data-mode="'+label.toLowerCase()+'"]');
      if(!original)return;
      var b=button(modes,label,function(){original.click();modes.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));});
      b.setAttribute('aria-pressed',String(original.classList.contains('active')));
    });
    var highlightHeading=node('h3',null,'Personal highlights');content.appendChild(highlightHeading);
    var highlights=row();highlights.classList.add('study-mark-choices');
    ['yellow','green','blue','pink'].forEach(function(color){
      var original=$('hlBar')?.querySelector('[data-hl="'+color+'"]');if(!original)return;
      var b=button(highlights,color[0].toUpperCase()+color.slice(1),function(){closeTool();if(document.body.classList.contains('mb-collapsed'))$('fabAnnotate').click();original.click();});
      b.classList.add('study-highlight-choice');b.dataset.highlightColor=color;
    });
    button(row(), 'Show markup bar', function () {
      if (getComputedStyle($('markbar')).display === 'none') $('fabAnnotate').click();
      closeTool();
    });
  }

  // Punctuation mode: the reader turns taps into marks, see the
  // iyun:punctuate handler below.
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
        // On narrow screens the panel covers the daf, so show a small badge instead.
        if (window.innerWidth <= 900) showMobilePunctuate();
      });
    });
    window.IYUN_PUNCTUATE_CHAR = '.';
    markBar.firstChild.classList.add('active');
    markBar.querySelectorAll('button').forEach((x,i)=>x.setAttribute('aria-pressed',String(i===0)));
    paragraph('Tap a word in the center column; Close ends punctuation mode.');
  }
  // Small badge shown on phones while marking words. "Change" reopens the panel.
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
    if (!punctuation[id]) punctuation[id] = {};
    // An empty mark means "Remove", which deletes the saved mark for this word.
    if (window.IYUN_PUNCTUATE_CHAR) punctuation[id][key] = window.IYUN_PUNCTUATE_CHAR;
    else delete punctuation[id][key];
    write('iyun.daf.punctuation.v1', punctuation);
    reader.refresh();
  });

  // Hebrew words shown on a flowchart card: from the range start, up to six
  // words or the range end, whichever comes first. The cap keeps cards short.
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

  // One card per argument range in the daf's preset markup. Selecting a card
  // moves the reader to that range.
  function renderFlowcharts() {
    paragraph(
      'Follow the marked moves of the argument on this daf. Select a node to focus its words on the daf.'
    );
    var flow = node('div', 'argument-flow');
    content.appendChild(flow);
    var defaults = window.IYUN_DEFAULT_MARKS[currentId()];
    window.IYUN_PERSONAL_FLOW?.mount(content,{key:'iyun.workspace.flow.v1',ref:'daf:'+String(window.IYUN_TRACTATE||'Berakhot')+':'+currentId(),current:currentSegment,text:snippet,open:i=>reader.goSegment(i)});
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

  // The panel edits the same notes box as the reader, so both stay in sync.
  function renderWriter() {
    paragraph('A private draft for this daf, saved in this browser.');
    var notes = read('iyun.daf.notes', {});
    var area = node('textarea');
    area.rows = 14;
    area.value = notes[currentId()] || '';
    area.placeholder = 'Write notes or a sourcesheet draft…';
    area.addEventListener('input', function () {
      notes[currentId()] = area.value;
      write('iyun.daf.notes', notes);
      $('notes').value = area.value;
      // Fire a real input event so listeners on the reader's notes box run too.
      $('notes').dispatchEvent(new Event('input', { bubbles: true }));
    });
    content.appendChild(area);
  }

  var audioUrl = null;
  // Lets a reader link phrases to times in an audio file. Only the times are
  // saved, so the audio file has to be chosen again after a reload.
  function renderSync() {
    paragraph(
      'Choose an audio recording, then link the current phrase to a playback time. This browser saves cue times; reselect the audio file after reloading.'
    );
    var file = node('input');
    file.type = 'file';
    file.accept = 'audio/*';
    file.setAttribute('aria-label', 'Choose audio recording');
    content.appendChild(file);
    var audio = node('audio');
    audio.controls = true;
    audio.style.width = '100%';
    content.appendChild(audio);
    file.addEventListener('change', function () {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      audioUrl = file.files[0] ? URL.createObjectURL(file.files[0]) : null;
      audio.src = audioUrl || '';
    });
    var cues = read('iyun.daf.audio-cues.v1', {});
    var timeline=window.IYUN_AUDIO_TIMELINE?.mount(content,audio,file,()=>cues[currentId()]||[]);
    // Lists this daf's cues, earliest first. Clicking one seeks the audio and the reader.
    function showCues() {
      timeline?.refresh();list.replaceChildren();
      (cues[currentId()] || [])
        .sort(function (a, b) {
          return a.time - b.time;
        })
        .forEach(function (cue) {
          var cueRow=node('div','study-action-row');list.appendChild(cueRow);
          button(cueRow,cue.time.toFixed(1)+'s · '+snippet(cue.segment),function(){if(audioUrl)audio.currentTime=cue.time;reader.goSegment(cue.segment);});
          var remove=button(cueRow,'Remove',function(){var id=currentId();cues[id]=(cues[id]||[]).filter(c=>c!==cue);write('iyun.daf.audio-cues.v1',cues);showCues();});remove.className='study-remove';
        });
    }
    button(row(), 'Link current phrase', function () {
      if (!audioUrl || !Number.isFinite(audio.currentTime)) {
        status.textContent = 'Choose an audio file first.';
        return;
      }
      var id = currentId();
      if (!cues[id]) cues[id] = [];
      // A phrase has one cue, so linking it again replaces the old time.
      cues[id] = cues[id].filter(function (cue) {
        return cue.segment !== currentSegment();
      });
      cues[id].push({ segment: currentSegment(), time: audio.currentTime });
      write('iyun.daf.audio-cues.v1', cues);
      status.textContent = 'Phrase linked.';
      showCues();
    });
    var status = node('p');
    content.appendChild(status);
    var list = node('div', 'tool-list');
    content.appendChild(list);
    showCues();
    // While the audio plays, move the reader to the latest cue that has started.
    // lastCue avoids moving again while the same phrase is still active.
    var lastCue = -1;
    audio.addEventListener('timeupdate', function () {
      var active = (cues[currentId()] || [])
        .filter(function (cue) {
          return cue.time <= audio.currentTime;
        })
        .sort(function (a, b) {
          return b.time - a.time;
        })[0];
      if (active && active.segment !== lastCue) {
        lastCue = active.segment;
        reader.goSegment(active.segment);
      }
    });
  }

  // Study cards are kept per daf. Each card remembers the phrase it was made on.
  function renderQuiz() {
    paragraph('Create a question about the current passage and reveal its answer while studying.');
    var cards = read('iyun.daf.quiz.v1', {}),
      id = currentId();
    var question = node('input');
    question.placeholder = 'Question';
    content.appendChild(question);
    var answer = node('textarea');
    answer.rows = 3;
    answer.placeholder = 'Answer';
    content.appendChild(answer);
    var list = node('div', 'tool-list');
    button(row(), 'Save card', function () {
      if (!question.value.trim() || !answer.value.trim()) return;
      if (!cards[id]) cards[id] = [];
      cards[id].push({
        segment: currentSegment(),
        question: question.value.trim(),
        answer: answer.value.trim(),
      });
      write('iyun.daf.quiz.v1', cards);
      question.value = '';
      answer.value = '';
      show();
    });
    content.appendChild(list);
    function show() {
      list.replaceChildren();
      (cards[id] || []).forEach(function (card) {
        var b = button(list, card.question + ' · Show answer', function () {
          b.textContent = card.question + ' — ' + card.answer;
          reader.goSegment(card.segment);
        });
      });
    }
    show();
    renderCardReview(cards);
  }

  // Review every card from every daf in one go, with simple spaced repetition: a card you knew comes back after
  // 1, 2, 4, 8, then 16 days, a card you missed comes back today. Each card keeps its own box and due date.
  var GAPS = [1, 2, 4, 8, 16];
  function todayIso() {
    var d = new Date(),
      m = d.getMonth() + 1,
      day = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
  }
  function addDaysIso(iso, n) {
    var p = iso.split('-'),
      d = new Date(+p[0], +p[1] - 1, +p[2] + n),
      m = d.getMonth() + 1,
      day = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
  }
  function renderCardReview(cards) {
    var box = node('div', 'tool-list'),
      heading = node('h3', null, 'Review all your cards');
    content.appendChild(heading);
    content.appendChild(box);
    function every() {
      var out = [];
      Object.keys(cards).forEach(function (daf) {
        (cards[daf] || []).forEach(function (card) {
          out.push(card);
        });
      });
      return out;
    }
    function due() {
      var t = todayIso();
      return every().filter(function (c) {
        return !c.due || c.due <= t;
      });
    }
    function idle() {
      box.replaceChildren();
      var all = every(),
        d = due();
      if (!all.length) {
        box.appendChild(node('p', 'small muted', 'No cards yet. Save a card above on any daf.'));
        return;
      }
      box.appendChild(
        node(
          'p',
          'small muted',
          all.length +
            (all.length === 1 ? ' card' : ' cards') +
            ' in all, ' +
            d.length +
            ' due now.'
        )
      );
      if (d.length)
        button(box, 'Review ' + d.length + (d.length === 1 ? ' card' : ' cards'), function () {
          ask(d, 0);
        });
      else {
        var next = all
          .map(function (c) {
            return c.due;
          })
          .sort()[0];
        box.appendChild(
          node('p', 'small', 'Nothing is due. The next card comes back on ' + next + '.')
        );
      }
    }
    function ask(queue, i) {
      box.replaceChildren();
      if (i >= queue.length) {
        write('iyun.daf.quiz.v1', cards);
        box.appendChild(
          node(
            'p',
            null,
            'Done. ' + queue.length + (queue.length === 1 ? ' card' : ' cards') + ' reviewed.'
          )
        );
        idle();
        return;
      }
      var card = queue[i];
      box.appendChild(node('p', 'small muted', 'Card ' + (i + 1) + ' of ' + queue.length));
      box.appendChild(node('p', null, card.question));
      var actions = node('div', 'tool-row');
      box.appendChild(actions);
      button(actions, 'Show answer', function () {
        actions.replaceChildren();
        box.insertBefore(node('p', 'sr-reply', card.answer), actions);
        function rate(knew) {
          var b = knew ? Math.min((card.box || 0) + 1, GAPS.length) : 0;
          card.box = b;
          card.due = knew ? addDaysIso(todayIso(), GAPS[b - 1]) : todayIso();
          write('iyun.daf.quiz.v1', cards);
          ask(queue, i + 1);
        }
        button(actions, 'I knew it', function () {
          rate(true);
        });
        button(actions, 'Again', function () {
          rate(false);
        });
      });
    }
    idle();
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
      collections.push({ name: title, daf: currentId(), segment: currentSegment() });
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
  }

  // Private notes per phrase. The shared part comes from cloud.js and is only mounted when it loads.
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

  // Only http and https links are accepted, so a link cannot run a script
  // when it is clicked.
  function renderMedia() {
    paragraph('Attach a public media URL to the current passage. Links are saved in this browser.');
    var items = read('iyun.daf.media.v1', []);
    var input = node('input');
    input.type = 'url';
    input.setAttribute('aria-label', 'Media URL');
    input.placeholder = 'https://…';
    var attachBar = row();
    attachBar.appendChild(input);
    var status = node('p');
    button(attachBar, 'Attach', function () {
      try {
        var url = new URL(input.value);
        if (!/^https?:$/.test(url.protocol)) throw new Error('Use an HTTP or HTTPS URL.');
        items.push({ daf: currentId(), segment: currentSegment(), url: url.href });
        write('iyun.daf.media.v1', items);
        input.value = '';
        status.textContent = '';
        show();
      } catch (e) {
        status.textContent = 'Enter a valid web URL.';
      }
    });
    content.appendChild(status);
    var list = node('div', 'tool-list');
    content.appendChild(list);
    function show() {
      list.replaceChildren();
      items
        .filter(function (item) {
          return item.daf === currentId();
        })
        .forEach(function (item) {
          if(!item || typeof item.url!=='string' || !/^https?:\/\//i.test(item.url))return;
          var itemRow=node('div','study-action-row'),link=node('a',null,item.url);
          link.href=item.url;link.target='_blank';link.rel='noopener noreferrer';
          itemRow.appendChild(link);list.appendChild(itemRow);
          var remove=button(itemRow,'Remove',function(){items=items.filter(x=>x!==item);write('iyun.daf.media.v1',items);show();});remove.className='study-remove';
        });
    }
    show();
  }

  // Search for passages on this daf. The AI question is added later, once
  // cloud.js reports whether this user can ask it.
  function renderGolem() {
    paragraph(
      'Search this daf for a word or phrase. Asking an AI question is available only where the site has it turned on.'
    );
    var input = node('input');
    input.type = 'search';
    input.placeholder = 'Search this daf…';
    content.appendChild(input);
    var list = node('div', 'tool-list');
    content.appendChild(list);
    // Nothing is searched until two characters are typed.
    input.addEventListener('input', function () {
      list.replaceChildren();
      var query = input.value.trim().toLocaleLowerCase();
      if (query.length < 2) return;
      var passages = reader.daf().translations;
      passages.forEach(function (seg, i) {
        if ((seg.he + ' ' + seg.en).toLocaleLowerCase().indexOf(query) < 0) return;
        button(list, i + 1 + '. ' + (seg.en || seg.he).slice(0, 120), function () {
          reader.goSegment(i);
          closeTool();
        });
      });
      if (!list.children.length)
        list.appendChild(node('p', null, 'No matching passage on this daf.'));
    });
    if (cloud)
      cloud.ready.then(function () {
        if (currentTool !== 'golem') return;
        if (!cloud.ai) {
          paragraph(
            'AI questions are not turned on for this site. Passage search above still works.'
          );
          return;
        }
        if (!cloud.user) {
          paragraph(
            'Sign in to ask an AI question. Passage search above works without an account.'
          );
          return;
        }
        mountAsk(input);
      });
  }

  // Adds the "Ask" button. The question sent to the server includes the
  // daf's mishnah and gemara text as context.
  function mountAsk(input) {
    var label=node('p','study-answer-label','AI-assisted explanation · check against the original text');
    var answer = node('div', 'study-answer');answer.setAttribute('role','status');
    content.appendChild(label);content.appendChild(answer);
    var conversation=window.IYUN_GOLEM_LOG?.mount(content);
    var ask=button(row(), 'Ask', async function () {
      if(!input.value.trim())return;
      ask.disabled=true;
      var question=input.value.trim();
      answer.textContent = 'Thinking…';
      try {
        answer.textContent = await cloud.askAI(
          question,
          (reader.daf().mishnah || '') + ' ' + (reader.daf().gemara || '')
        );
        conversation?.add(question,answer.textContent);
      } catch (e) {
        answer.textContent = e.message;
      } finally { ask.disabled=false; }
    });
  }

  // Live follows another tab in the same browser through BroadcastChannel.
  // A signed-in host also posts changes to the server, so other devices can follow.
  var liveChannel =
    typeof BroadcastChannel === 'function' ? new BroadcastChannel('iyun.live') : null;
  var liveRole = 'off';
  if (liveChannel)
    liveChannel.addEventListener('message', function (event) {
      if (liveRole !== 'follow' || !event.data || event.data.daf !== currentId()) return;
      if (event.data.segment !== currentSegment()) reader.goSegment(event.data.segment);
    });
  // Passage changes that arrive from the server while following.
  window.addEventListener('iyun:cloudlive', function (event) {
    if (
      liveRole === 'follow' &&
      event.detail.ref === dafRef(currentId()) &&
      event.detail.segment !== currentSegment()
    )
      reader.goSegment(event.detail.segment);
  });
  // Only a host sends changes. The server call is best effort, so a failed
  // request is ignored and the tab-to-tab copy still works.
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

  // Local groups of passages. Each group is a list of phrase indexes.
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
      if (!groups[title]) groups[title] = [];
      write('iyun.daf.networks.v1', groups);
      name.value = '';
      show();
    });
    content.appendChild(list);
    function show() {
      list.replaceChildren();
      Object.keys(groups).forEach(function (title) {
        var heading = node('h3', null, title);
        list.appendChild(heading);
        button(list, 'Add current passage', function () {
          if (groups[title].indexOf(currentSegment()) < 0) groups[title].push(currentSegment());
          write('iyun.daf.networks.v1', groups);
          show();
        });
        groups[title].forEach(function (index) {
          button(list, snippet(index), function () {
            reader.goSegment(index);
            closeTool();
          });
        });
      });
    }
    show();
    var shared = node('div', 'tool-list');
    content.appendChild(shared);
    if (cloud) cloud.mountNetworks(shared);
  }
})();
