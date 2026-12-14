// a guided look at the real site, without recording a demo visit
(function () {
  'use strict';
  const params = new URLSearchParams(location.search);
  const demo = /\/gemara\.html$/.test(location.pathname) && params.get('tour') === '1';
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
    ['#xlation', 'Translation and dictionary', 'Select a phrase for its available translation. Tap a word in the regular reader to look it up.'],
    ['#fabAnnotate, #markbar', 'Shakla v’Tarya', 'Markup distinguishes questions, answers and other moves in the argument. Reviewed material is labeled separately from drafts.'],
    ['#appsToggle', 'Flowcharts and notes', 'Open Apps to draw the argument, write notes or add a passage to your Chazarah cards.'],
    ['#controlToggle', 'Make the reader yours', 'Open controls for text size, commentary, punctuation and learning progress.']
  ];
  const total = home.length + daf.length + 2;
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
    clear();
    if (demo) return location.replace('index.html');
    panel.remove();
    panel = null;
    frozen.forEach(n => n.inert = false);
    frozen = [];
    previous?.focus();
    if (params.has('tour')) history.replaceState(null, '', 'index.html');
  }
  function render() {
    clear();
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
    const actions = node('div', '', 'tour-actions');
    actions.append(back, button('Skip tour', finish), next);
    content.push(actions, button('End tour', finish));
    panel.replaceChildren(...content);
    if (selected) {
      highlighted = [...document.querySelectorAll(selected[0])].find(n => n.getClientRects().length && getComputedStyle(n).visibility !== 'hidden');
      if (highlighted) {
        highlighted.classList.add('tour-highlight');
        highlighted.scrollIntoView({block:'center',behavior:'instant'});
      }
    }
    heading.focus({preventScroll:true});
    if (window.IYUN_SHELL?.motionAllowed() && panel.animate) panel.animate([{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'translateY(0)'}],{duration:180,easing:'ease-out'});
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
    frozen = [...document.body.children].filter(n => !n.inert && !['SCRIPT','STYLE','LINK'].includes(n.tagName));
    frozen.forEach(n => n.inert = true);
    document.body.append(panel);
    panel.addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.key === 'Escape') { e.preventDefault(); finish(); }
      if (e.key !== 'Tab') return;
      const items = [...panel.querySelectorAll('button:not(:disabled),input:checked')];
      if (e.shiftKey && (document.activeElement === items[0] || !items.includes(document.activeElement))) { e.preventDefault(); items.at(-1).focus(); }
      else if (!e.shiftKey && document.activeElement === items.at(-1)) { e.preventDefault(); items[0].focus(); }
    });
    render();
  }
  if (demo) {
    document.addEventListener('keydown', e => {
      if (panel && !panel.contains(e.target)) { e.preventDefault(); e.stopImmediatePropagation(); }
    }, true);
    start(home.length + 1);
  } else if (document.getElementById('startTour')) {
    document.getElementById('startTour').onclick = () => start(0);
    if (params.get('tour') === '1') {
      const n = Number(params.get('step'));
      start(Number.isInteger(n) && n >= 0 && n <= home.length ? n : 0);
    }
  }
})();
