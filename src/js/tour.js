// a guided look at the real site, without recording a demo visit
(function () {
  'use strict';
  const params = new URLSearchParams(location.search);
  // the home page offers the tour (button and first visit card) again once it is finished, ?tour=1 still opens it
  const OFFER_TOUR = false;
  const demo = /\/gemara(\.html)?$/.test(location.pathname) && params.get('tour') === '1';
  const roles = ['student', 'rebbe', 'learner'];
  const valid = r => roles.includes(r) ? r : 'learner';
  function savedRole() {
    try {
      const raw = localStorage.getItem('iyun.profile.role');
      try { return valid(JSON.parse(raw)); } catch { return valid(raw); }
    } catch { return 'learner'; }
  }
  const home = [
    ['#heroSearch', 'Find a sefer', 'Search for a sefer, a daf or a pasuk.'],
    ['#daily', 'Learn every day', 'Open Mishnah Yomi, Daf Yomi or Shnayim Mikra.'],
    ['#bookStack', 'See the sefarim', 'Swipe through real previews before opening a reader.'],
    ['#categoryGrid', 'Browse the library', 'Find Tanakh, Mishnah, Gemara, halacha and more.'],
    ['#toolGrid', 'Study tools', 'Find tools for notes, learning and chaburahs.']
  ];
  const daf = [
    ['#colMain', 'The daf', 'Read the Gemara in its traditional layout. Reading mode makes the text larger on a phone.'],
    ['#colRashi, #readModeBtn', 'Rashi and Tosafot', 'Read commentary alongside the Gemara, or switch reading modes.'],
    ['#xlation', 'Translation', 'Select a phrase for its available translation.'],
    ['#fabAnnotate, #markbar', 'Shakla v’Tarya', 'Markup distinguishes questions, answers and other moves in the argument. Reviewed material is labeled separately from drafts.'],
    ['#appsToggle, #tbMore', 'Flowcharts and notes', 'Open Study tools to draw the argument, write notes or add a passage to your Chazarah cards.'],
    ['#controlToggle', 'Make the reader yours', 'Open controls for text size, commentary, punctuation and learning progress.']
  ];
  const total = home.length + daf.length + 2;
  const seenKey = 'iyun-tour-seen-v1';
  let welcome;
  function remember() {
    try { localStorage.setItem(seenKey, '1'); } catch {}
    welcome?.remove();
    welcome = null;
  }
  function memoryStore() {
    const values = new Map();
    return { getItem: k => values.get(k) ?? null, setItem: (k,v) => values.set(k,String(v)),
      key: i => [...values.keys()][i] ?? null, get length() { return values.size; } };
  }
  const practiceStore = memoryStore();
  let practiceNote = '', practiceCard = null;
  let readerReady = !demo, renderGeneration = 0;
  let observer;
  function freezeNew() {
    for (const n of document.body.children) {
      if (n === panel || n.inert || ['SCRIPT','STYLE','LINK'].includes(n.tagName)) continue;
      n.inert = true;
      frozen.push(n);
    }
  }
  let role = valid(params.get('role') || savedRole()), step = 0, panel, highlighted, previous, frozen = [];
  const node = (tag, text, cls) => {
    const n = document.createElement(tag);
    if (text) n.textContent = text;
    if (cls) n.className = cls;
    return n;
  };
  function button(label, fn) {
    const b = node('button', label);
    b.type = 'button';
    b.onclick = fn;
    return b;
  }
  function clear() {
    highlighted?.classList.remove('tour-highlight');
    highlighted = null;
  }
  function finish() {
    renderGeneration++;
    window.IYUN_LEX?.close();
    remember();
    clear();
    observer?.disconnect();
    if (demo) return location.replace('index.html');
    document.getElementById('searchClose')?.click();
    document.getElementById('menuClose')?.click();
    panel.remove();
    panel = null;
    frozen.forEach(n => n.inert = false);
    frozen = [];
    previous?.focus();
    if (params.has('tour')) history.replaceState(null, '', './');
  }
  function render() {
    const generation = ++renderGeneration;
    clear();
    document.getElementById('searchClose')?.click();
    document.getElementById('menuClose')?.click();
    window.IYUN_LEX?.close();
    if (demo && document.getElementById('toolPanel')?.hidden === false) document.getElementById('toolClose')?.click();
    const heading = node('h2');
    heading.id = 'tourTitle';
    heading.tabIndex = -1;
    const detail = node('p');
    const content = [node('p', 'Step ' + (step + 1) + ' of ' + total, 'tour-count'), heading, detail];
    let selected;
    if (step === 0) {
      heading.textContent = 'Welcome to Iyun';
      detail.textContent = 'Take a tour of the library and the daf. Choose how you learn.';
      const choices = node('fieldset', '', 'tour-roles');
      choices.append(node('legend', 'I am a'));
      for (const [value,label] of [['student','Talmid / student'],['rebbe','Rebbe / teacher'],['learner','Independent learner']]) {
        const item = node('label'), radio = node('input');
        radio.type = 'radio';
        radio.name = 'tour-role';
        radio.value = value;
        radio.checked = role === value;
        radio.onchange = () => role = value;
        item.append(radio, document.createTextNode(label));
        choices.append(item);
      }
      content.push(choices);
    } else if (step === total - 1) {
      heading.textContent = role === 'rebbe' ? 'Ready to teach' : 'Ready to learn';
      detail.textContent = role === 'rebbe' ? 'Prepare a shiur with source sheets and Teaching Board.' : role === 'student' ? 'Review your notes and Chazarah cards after a shiur.' : 'Start a daily learning cycle and review what you learn.';
    } else {
      selected = step <= home.length ? home[step - 1] : daf[step - home.length - 1];
      heading.textContent = selected[1];
      detail.textContent = selected[2];
      if (step === home.length && role === 'rebbe') detail.textContent += ' Explore the teaching tools in the full tools list.';
      if (step === home.length && role === 'student') detail.textContent += ' Try Chazarah after a shiur.';
      if (step === 2 && role === 'learner') detail.textContent += ' Pick a daily cycle that fits your schedule.';
      if (step === home.length + 4 && role === 'student') detail.textContent += ' Identify the question and answer before your next shiur.';
      if (step === home.length + 5 && role === 'rebbe') detail.textContent += ' Sketch an argument you can explain to your talmidim.';
      if (step === home.length + 6 && role === 'learner') detail.textContent += ' Adjust the text to your preferred reading size.';
    }
    if (!demo && selected) {
      const practice = node('div', '', 'tour-practice');
      const result = node('p', '', 'tour-practice-status');
      result.setAttribute('role','status');
      if (step === 1) {
        const input = node('input');
        input.setAttribute('aria-label','Practice search');
        input.value = 'Berakhot';
        practice.append(input, button('Try search', () => {
          window.IYUN_OPEN_SEARCH(input.value.trim());
          result.textContent = 'The actual search results are open behind this panel.';
        }));
      }
      if (step === 3) practice.append(button('Next sefer preview', () => {
        document.querySelector('.stack-card[data-depth="0"] .stack-hit')?.click();
        result.textContent = document.getElementById('stackStatus')?.textContent || '';
      }));
      if (step === 4) for (const category of ['Tanach','Mishnah','Talmud']) practice.append(button(category, () => {
        window.IYUN_OPEN_LIBRARY(category);
        result.textContent = 'Browsing ' + category + ' in the actual library.';
      }));
      if (practice.childElementCount) { practice.append(result); content.push(practice); }
    }
    if (demo && selected) {
      const exercise = node('div', '', 'tour-practice');
      const status = node('p', '', 'tour-practice-status');
      status.setAttribute('role','status');
      function practice(label, action) {
        const b = button(label, async () => {
          b.disabled = true;
          try { await action(); } catch { if (generation === renderGeneration) status.textContent = 'This demo tool is unavailable right now. You can still continue.'; }
          finally { if (generation === renderGeneration) b.disabled = false; }
        });
        b.disabled = !readerReady;
        exercise.append(b);
      }
      const index = step - home.length - 1;
      if (index === 1) {
        practice('Try Rashi', () => {
          if (document.body.classList.contains('reading-mode')) window.IYUN_PANES?.select('rashi');
          status.textContent = 'Rashi is beside the Gemara, or in its own reading-mode tab.';
        });
        practice('Try Tosafot', () => {
          if (document.body.classList.contains('reading-mode')) window.IYUN_PANES?.select('tosafot');
          status.textContent = 'Tosafot is the other commentary column.';
        });
      }
      if (index === 2) {
        if (document.body.classList.contains('reading-mode')) window.IYUN_PANES?.select('gemara');
        practice('Look up a word', async () => {
          const glossary = window.IYUN_GLOSSARY;
          const word = [...document.querySelectorAll('#colMain .w')].find(n => glossary?.find(n.textContent));
          if (!word || !window.IYUN_LEX) throw Error('not ready');
          const entry = glossary.find(word.textContent);
          // the built-in glossary is available even when the optional dictionary shards are absent
          status.textContent = 'Dictionary lookup: ' + word.textContent.trim() + ' — ' + entry.en + ' (Iyun starter glossary)';
          try {
            await window.IYUN_LEX.show(word);
            if (generation !== renderGeneration) return;
            const card = document.querySelector('.lex-card:not([hidden])');
            const definition = card?.querySelector('.lex-def')?.textContent.trim();
            const qualifier = card?.querySelector('.lex-note')?.textContent.trim();
            if (definition) status.textContent += ' · Dictionary: ' + definition + (qualifier ? ' (' + qualifier + ')' : '');
          } finally { if (generation === renderGeneration) window.IYUN_LEX.close(); }
        });
        practice('Next phrase', () => {
          const r = window.IYUN_READER;
          if (!r) throw Error('not ready');
          r.goSegment(r.segment() + 1);
          status.textContent = 'Moved to the next available phrase.';
        });
      }
      if (index === 3) {
        practice('Highlight a word', () => {
          const word = document.querySelector('#colMain .w'), color = document.querySelector('#hlBar [data-hl="yellow"]');
          if (!word || !color) throw Error('not ready');
          if (document.body.classList.contains('mb-collapsed')) document.getElementById('fabAnnotate').click();
          if (color.getAttribute('aria-pressed') !== 'true') color.click();
          if (word.dataset.hl !== 'yellow') word.click();
          if (color.getAttribute('aria-pressed') === 'true') color.click();
          status.textContent = 'Highlighted in this demo only.';
        });
      }
      if (index === 4) {
        practice('Try a flowchart', async () => {
          await window.IYUN_LOAD_STUDY_MODULE('flowcharts');
          if (!window.IYUN_PERSONAL_FLOW || !exercise.isConnected) return;
          if (exercise.querySelector('.tour-flow')) return;
          const area = node('div', '', 'tour-flow');
          exercise.append(area);
          window.IYUN_PERSONAL_FLOW.mount(area, { key:'practice-flow', ref:'demo', storage:practiceStore,
            current:() => window.IYUN_READER.segment(), text:() => document.getElementById('xlText')?.textContent || '', open:i => window.IYUN_READER.goSegment(i) });
          status.textContent = 'Add or connect steps. This chart disappears when you leave the demo.';
        });
        const label = node('label', 'Practice note');
        const note = node('textarea');
        note.rows = 2;
        note.value = practiceNote;
        note.oninput = () => {
          practiceNote = note.value;
          const actual = document.getElementById('notes');
          if (actual) { actual.value = note.value; actual.dispatchEvent(new Event('input',{bubbles:true})); }
        };
        label.append(note);
        exercise.append(label, button('Save practice note', () => { status.textContent = 'Practice note kept only in this tour.'; }));
        if (role === 'rebbe') exercise.append(button('Plan a shiur question', () => {
          note.value = 'What is the question in this passage?';
          note.dispatchEvent(new Event('input'));
        }));
        if (role === 'student') exercise.append(button('Practice a review question', () => {
          note.value = 'What did I learn from this passage?';
          note.dispatchEvent(new Event('input'));
        }));
        practice('Make a practice Chazarah card', () => {
          const Z = window.IYUN_CHAZARAH?.create({storage:practiceStore});
          if (!Z) throw Error('not ready');
          practiceCard = Z.addManual('What is the first Mishnah in Berakhot about?', 'The time for reciting the evening Shema.', {ref:'2a',segment:'0'});
          status.textContent = 'Practice card created. It is not added to your real Chazarah schedule.';
        });
        exercise.append(button('Reveal practice answer', () => {
          status.textContent = practiceCard ? 'The time for reciting the evening Shema.' : 'Make the practice card first.';
        }));
      }
      if (exercise.childElementCount) {
        exercise.append(status);
        content.push(exercise);
      }
    }
    const back = button('Back', () => {
      if (demo && step === home.length + 1) location.href = 'index.html?tour=1&step=' + home.length + '&role=' + role;
      else { step--; render(); }
    });
    back.disabled = step === 0;
    const next = button(step === total - 1 ? 'Finish' : step === home.length ? 'Open demo daf' : 'Next', () => {
      if (step === total - 1) finish();
      else if (step === home.length) location.href = 'gemara.html?tractate=Berakhot&daf=2a&tour=1&role=' + role;
      else { step++; render(); }
    });
    next.className = 'tour-next';
    next.disabled = demo && !readerReady && step < total - 1;
    const actions = node('div', '', 'tour-actions');
    // one way out beside Next; on the last step Next is Finish
    actions.append(back);
    if (step < total - 1) actions.append(button('Skip tour', finish));
    actions.append(next);
    content.push(actions);
    panel.replaceChildren(...content);
    ['right','bottom','left','top'].forEach(k => panel.style[k] = '');
    if (selected) {
      highlighted = [...document.querySelectorAll(selected[0])].find(n => n.getClientRects().length && getComputedStyle(n).visibility !== 'hidden');
      if (highlighted) {
        highlighted.classList.add('tour-highlight');
        highlighted.scrollIntoView({block:'center',behavior:'instant'});
        placePanel();
      }
    }
    heading.focus({preventScroll:true});
    if (window.IYUN_SHELL?.motionAllowed() && panel.animate) panel.animate([{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'translateY(0)'}],{duration:180,easing:'ease-out'});
  }
  // the panel goes to the corner that covers least of what it is talking about
  function placePanel() {
    const covered = () => {
      const a = panel.getBoundingClientRect(), b = highlighted.getBoundingClientRect();
      return Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
    };
    const at = (corner) => {
      ['right','bottom','left','top'].forEach(k => panel.style[k] = corner.includes(k) ? '16px' : 'auto');
      return covered();
    };
    const best = () => {
      const c = [['right','bottom'],['left','bottom'],['right','top'],['left','top']].map(c => [at(c), c]).sort((x, y) => x[0] - y[0])[0];
      return at(c[1]);
    };
    // a tall target on a phone reaches under every corner when centred, from the top of the window there is more room below it
    if (best()) {
      highlighted.scrollIntoView({block:'start',behavior:'instant'});
      best();
    }
  }
  function start(n) {
    if (panel) return;
    step = n;
    previous = document.activeElement;
    panel = node('section', '', 'iyun-tour');
    panel.id = 'iyunTour';
    panel.setAttribute('role','dialog');
    panel.setAttribute('aria-modal','true');
    panel.setAttribute('aria-labelledby','tourTitle');
    freezeNew();
    document.body.append(panel);
    observer = new MutationObserver(freezeNew);
    observer.observe(document.body,{childList:true});
    panel.addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.key === 'Escape') { e.preventDefault(); finish(); }
      if (e.key !== 'Tab') return;
      const items = [...panel.querySelectorAll('button:not(:disabled),input:not([type=radio]):not(:disabled),input[type=radio]:checked,textarea:not(:disabled),select:not(:disabled),a[href]')].filter(n => n.getClientRects().length && getComputedStyle(n).visibility !== 'hidden');
      if (!items.length) return;
      if (e.shiftKey && (document.activeElement === items[0] || !items.includes(document.activeElement))) { e.preventDefault(); items.at(-1).focus(); }
      else if (!e.shiftKey && document.activeElement === items.at(-1)) { e.preventDefault(); items[0].focus(); }
    });
    render();
  }
  if (demo) {
    document.addEventListener('keydown', e => {
      if (panel && !panel.contains(e.target)) { e.preventDefault(); e.stopImmediatePropagation(); }
    }, true);
    window.addEventListener('iyun:tour-ready', () => { readerReady = true; if (panel) render(); }, {once:true});
    readerReady = !!window.IYUN_OPEN_TOOL;
    start(home.length + 1);
  } else if (document.getElementById('startTour')) {
    document.getElementById('startTour').onclick = () => { remember(); start(0); };
    if (params.get('tour') === '1') {
      const n = Number(params.get('step'));
      remember();
      start(Number.isInteger(n) && n >= 0 && n <= home.length ? n : 0);
    } else {
      let seen = true;
      try { seen = !!localStorage.getItem(seenKey); } catch {}
      if (OFFER_TOUR && !seen && !location.hash) {
        welcome = node('aside', '', 'tour-welcome');
        welcome.id = 'tourWelcome';
        welcome.setAttribute('aria-label','Welcome to Iyun');
        welcome.append(node('strong','New to Iyun?'), node('p','Learn your way around the site and try the daf tools without changing your saved work.'),
          button('Start guided tour', () => { remember(); start(0); }), button('Not now', remember));
        document.getElementById('startTour').after(welcome);
      }
    }
  }
})();
