// the home page's tool grid, categories, hero search and stack of featured sefarim, the stack previews read real library text and never open a reader, b/c opening one would count as a visit and move the learning progress
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const icon = (n) => '<svg aria-hidden="true"><use href="#icon-' + n + '"/></svg>';
  const catalog = window.IYUN_CATALOG || {};
  const I18N = () => window.IYUN_I18N;

  // sefarim: the eight headline categories; the rest are one click away in the browser, each is [catalog key, english label, hebrew label, spine letter, spine colour], every colour is its own hue so no two spines look alike
  const CATS = [
    ['Tanach', 'Tanach', 'תנ״ך', 'ת', '#376daf'],
    ['Mishnah', 'Mishnah', 'משנה', 'מ', '#a16056'],
    ['Talmud', 'Talmud', 'תלמוד', 'ת', '#367b73'],
    ['Halacha', 'Halacha', 'הלכה', 'ה', '#7669a7'],
    ['Midrash', 'Midrash', 'מדרש', 'מ', '#9d783d'],
    ['Chasidut', 'Chassidus', 'חסידות', 'ח', '#868a3b'],
    ['Kabbalah', 'Kabbalah', 'קבלה', 'ק', '#8b576e'],
    ['Musar', 'Mussar', 'מוסר', 'מ', '#658452'],
  ];
  function renderCategories() {
    $('categoryGrid').replaceChildren(
      ...CATS.filter((c) => catalog[c[0]]).map(([key, en, he, letter, color]) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'category';
        b.innerHTML =
          '<span class="book-spine" lang="he"></span><span><strong></strong><small lang="he"></small></span>' +
          icon('chev');
        b.querySelector('.book-spine').style.setProperty('--book-color', color);
        b.querySelector('.book-spine').textContent = letter;
        const hebrew = I18N()?.lang() === 'he';
        const primary = b.querySelector('strong'), secondary = b.querySelector('small');
        primary.lang = hebrew ? 'he' : 'en';
        secondary.lang = hebrew ? 'en' : 'he';
        primary.textContent = hebrew ? he : en;
        secondary.textContent = hebrew ? en : he;
        b.onclick = () => window.IYUN_OPEN_LIBRARY && window.IYUN_OPEN_LIBRARY(key);
        return b;
      })
    );
  }
  renderCategories();
  $('browseAll').onclick = () => window.IYUN_OPEN_LIBRARY && window.IYUN_OPEN_LIBRARY();

  const TOOLS = [
    ['sets', 'Study sets', 'Practise a list of terms', 'shelf', 'sets.html'],
    ['flowcharts', 'Flowcharts', 'Follow the argument', 'flow', 'gemara.html?daf=2a&tool=flowcharts'],
    ['chavruta', 'Chavruta & Chaburahs', 'Learn with a partner or group', 'users', 'chavruta.html'],
    ['chazarah', 'Chazarah', 'Review cards due today', 'book', 'chazarah.html'],
    ['notes', 'Notes', 'Keep your insights', 'bookmark', 'notes.html'],
    ['plans', 'Learning plans', 'Set a pace for a tractate', 'calendar', 'plans.html'],
  ];
  function renderTools() {
    const he = I18N() && I18N().lang() === 'he';
    $('toolGrid').replaceChildren(
      ...TOOLS.map(([id, name, note, ic, href]) => {
        const a = document.createElement('a');
        a.className = 'tool';
        a.href = href;
        a.innerHTML = icon(ic) + '<span><strong></strong><p></p></span>';
        a.querySelector('strong').textContent = he ? I18N().t('app.' + id, name) : name;
        a.querySelector('p').textContent = he ? I18N().t('tool.' + id, note) : note;
        return a;
      })
    );
  }
  renderTools();
  window.addEventListener('iyun:lang', () => {
    renderTools();
    renderCategories();
  });

  // hero search opens the real search with what was typed
  $('heroSearch').onsubmit = (e) => {
    e.preventDefault();
    if (!window.IYUN_OPEN_SEARCH) return;
    window.IYUN_OPEN_SEARCH($('heroInput').value.trim(), $('heroSearch'));
    // the query now lives in the search dialog, so the box is empty when the dialog closes
    $('heroInput').value = '';
  };

  const strip = (s) =>
    String(s || '')
      .replace(/<[^>]*>/g, '')
      .replace(/&[a-z]+;/g, ' ')
      .replace(/[֑-ׇ]/g, '') // the readers hide vowels and cantillation by default
      .replace(/\s+/g, ' ')
      .trim();
  const clip = (s, n) => {
    s = strip(s);
    if (s.length <= n) return s;
    const cut = s.slice(0, n);
    return cut.slice(0, cut.lastIndexOf(' ')) + '…';
  };
  const VERSE = 'אבגדהוזחטיכלמנסעפצקרשת';
  const built = document.getElementById('builtHomePreviews');
  const builtSections = built ? JSON.parse(built.textContent).sections : null;
  async function sectionOf(title, id) {
    // An omitted preview in a built page means it is unavailable, not that
    // we should download an entire book to replace it.
    if (builtSections) {
      const section = builtSections[title + '|' + id];
      if (!section) throw Error('Preview unavailable: ' + title);
      return section;
    }
    const lib = window.IYUN_LIB;
    const rec = await lib.book(title);
    const item = (rec.outline || []).find((o) => String(o.id) === String(id));
    if (!item) throw new Error('missing section ' + title + ' ' + id);
    return lib.section(rec, item);
  }
  const maybe = (p) => p.catch(() => null);
  // splits text at a word near the given length, so one commentary can run down a column and continue under the gemara
  const splitAt = (s, n) => {
    s = strip(s);
    if (s.length <= n) return [s, ''];
    const cut = s.lastIndexOf(' ', n);
    return [s.slice(0, cut), s.slice(cut + 1)];
  };
  const textOf = (sec, from, to) => (sec ? sec.he.slice(from, to).map(strip).filter(Boolean).join(' ') : '');
  const previews = {
    // the daf as printed: the gemara in the middle, rashi on the binding side (right on amud a) and tosafot outside, both of them carrying on under the gemara in two columns
    async gemara(host) {
      const [main, rashi, tos] = await Promise.all([
        sectionOf('Berakhot', '2a'),
        maybe(sectionOf('Rashi on Berakhot', '2a')),
        maybe(sectionOf('Tosafot on Berakhot', '2a')),
      ]);
      if (!main.he.length) throw new Error('no text');
      const put = (part, text) => {
        const p = host.querySelector('[data-part="' + part + '"] p');
        if (p && text) p.textContent = text;
      };
      host.querySelector('.daf-gem p').textContent = clip(textOf(main, 0, 3), 280);
      const [t1, t2] = splitAt(textOf(tos, 0, 3), 330);
      const [r1, r2] = splitAt(textOf(rashi, 0, 4), 290);
      put('tos1', t1);
      put('tos2', clip(t2 || textOf(tos, 3, 5), 300));
      put('ras1', r1);
      put('ras2', clip(r2 || textOf(rashi, 4, 8), 300));
    },
    // a chumash page: the hebrew with its verse numbers on the right, the translation facing it
    async chumash(host) {
      const he = await sectionOf('Genesis', '1');
      if (!he.he.length) throw new Error('no text');
      const heCol = host.querySelector('.chumash-he'),
        enCol = host.querySelector('.chumash-en');
      heCol.replaceChildren();
      enCol.replaceChildren();
      const count = Math.min(3, he.he.length);
      for (let i = 0; i < count; i++) {
        const p = document.createElement('p');
        const n = document.createElement('span');
        n.className = 'vnum';
        n.textContent = VERSE[i];
        p.append(n, clip(he.he[i], 80));
        heCol.append(p);
        const en = he.en[i] && strip(he.en[i]);
        if (en) {
          const q = document.createElement('p');
          const m = document.createElement('span');
          m.className = 'vnum';
          m.textContent = String(i + 1);
          q.append(m, clip(en, 96));
          enCol.append(q);
        }
      }
      if (!enCol.childNodes.length) {
        host.classList.add('no-en');
        const rashi = await maybe(sectionOf('Rashi on Genesis', '1'));
        if (rashi && rashi.he.length) {
          const note = document.createElement('p');
          note.className = 'chumash-rashi';
          const b = document.createElement('b');
          b.textContent = 'רש״י ';
          note.append(b, clip(rashi.he[0], 120));
          heCol.append(note);
        }
      } else host.classList.remove('no-en');
    },
    // a page of the mishneh torah: the work, the book, the chapter, then the halachot with their letters
    async rambam(host) {
      const data = await sectionOf('Mishneh Torah, Foundations of the Torah', '1');
      if (!data.he.length) throw new Error('no text');
      const list = host.querySelector('.rambam-list');
      list.replaceChildren();
      data.he.slice(0, 3).forEach((t, i) => {
        const li = document.createElement('li');
        const n = document.createElement('span');
        n.className = 'vnum';
        n.textContent = VERSE[i];
        const p = document.createElement('p');
        p.textContent = clip(t, i === 0 ? 150 : 110);
        li.append(n, p);
        list.append(li);
      });
    },
  };
  const loaded = new Set();
  async function fill(index) {
    const card = document.querySelector('.stack-card[data-card="' + index + '"]');
    const host = card && card.querySelector('[data-preview]');
    if (!host || loaded.has(index) || !window.IYUN_LIB) return;
    loaded.add(index);
    try {
      await previews[host.dataset.preview](host);
      host.classList.add('is-ready');
    } catch (e) {
      host.classList.add('is-ready'); // the opening text already in the page is shown instead
      // the excerpt already in the page stays; it is the same opening text
      loaded.delete(index);
    }
  }

  // the stack: click or swipe the front card to bring the next sefer forward
  const stack = $('bookStack');
  const cards = [...stack.querySelectorAll('.stack-card')];
  const names = ['Berachos', 'Bereishis', 'Mishneh Torah'];
  let active = 0,
    start = null,
    suppress = false,
    animation = null;
  function render(next, dir) {
    next = (next + cards.length) % cards.length;
    if (next === active) return;
    const previous = cards[active],
      focused = previous.contains(document.activeElement);
    if (animation) {
      animation.cancel();
      animation = null;
      cards.forEach((c) => c.classList.remove('departing'));
    }
    const motion = window.IYUN_SHELL ? window.IYUN_SHELL.motionAllowed('stack') : true;
    active = next;
    cards.forEach((card, i) => {
      const depth = (i - active + cards.length) % cards.length;
      card.dataset.depth = depth;
      card.inert = depth !== 0;
      card.setAttribute('aria-hidden', String(depth !== 0));
    });
    fill(active);
    $('stackStatus').textContent = active + 1 + ' of ' + cards.length + ': ' + names[active];
    if (motion && previous.animate) {
      previous.classList.add('departing');
      const depth = Number(previous.dataset.depth),
        x = depth === 1 ? 8 : 15,
        y = depth === 1 ? 10 : 17;
      animation = previous.animate(
        [
          { transform: 'translate(0,0)', zIndex: 4, opacity: 1 },
          {
            transform: 'translate(' + (dir > 0 ? -68 : 68) + 'px,-9px) rotate(' + (dir > 0 ? -7 : 7) + 'deg) scale(.96)',
            zIndex: 4,
            opacity: 0.65,
            offset: 0.42,
          },
          { transform: 'translate(' + x + 'px,' + y + 'px) scale(.986)', zIndex: depth === 1 ? 2 : 1, opacity: 1 },
        ],
        { duration: 520, easing: 'cubic-bezier(.2,.75,.2,1.15)' }
      );
      animation.onfinish = () => previous.classList.remove('departing');
    }
    if (focused) cards[active].querySelector('.stack-hit').focus({ preventScroll: true });
  }
  const step = (dir) => render(active + dir, dir);
  stack.querySelectorAll('.stack-hit').forEach((b) => b.addEventListener('click', () => step(1)));
  stack.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      step(e.key === 'ArrowRight' ? 1 : -1);
    }
  });
  stack.addEventListener('pointerdown', (e) => {
    if (e.target.closest('a') || e.button !== 0) return;
    suppress = false;
    start = { x: e.clientX, y: e.clientY, id: e.pointerId };
  });
  stack.addEventListener('pointerup', (e) => {
    if (!start || start.id !== e.pointerId) return;
    const dx = e.clientX - start.x,
      dy = e.clientY - start.y;
    start = null;
    if (Math.abs(dx) > 38 && Math.abs(dx) > Math.abs(dy) * 1.25) {
      suppress = true;
      step(dx < 0 ? 1 : -1);
    }
  });
  stack.addEventListener('pointercancel', () => {
    start = null;
    suppress = false;
  });
  // a swipe ends in a click on the card; swallow it so the swipe does not also turn the page
  stack.addEventListener(
    'click',
    (e) => {
      if (suppress) {
        e.preventDefault();
        e.stopImmediatePropagation();
        suppress = false;
      }
    },
    true
  );

  // the featured card grows when its real text arrives and the next ones differ a little in height, so the page under the deck used to jump when a card came forward: once the first card has its text, every card's body is held to that height (the text is clipped, never the page moved)
  let pinning = 0;
  function pinHeight() {
    cancelAnimationFrame(pinning);
    pinning = requestAnimationFrame(() => {
      stack.style.removeProperty('--stack-body-h');
      const body = cards[0].querySelector('.book-body');
      if (!body) return;
      // the other cards' text is not fetched until they come forward, so the height they will need is reserved by the card width (measured with the text loaded: about 270px at 450px and wider, 320px from 305px, 345px under that), never less than the first card now needs
      const w = cards[0].getBoundingClientRect().width,
        reserve = w >= 440 ? 272 : w >= 305 ? 322 : 348;
      stack.style.setProperty('--stack-body-h', Math.max(reserve, Math.ceil(body.getBoundingClientRect().height)) + 'px');
    });
  }
  // the first card's text keeps arriving after fill() returns (the lower columns, the web fonts), so the height is taken again whenever its content changes size
  const firstContent = cards[0].querySelector('.book-body > *');
  if (firstContent && window.ResizeObserver) new ResizeObserver(pinHeight).observe(firstContent);
  fill(0).then(pinHeight, pinHeight);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(pinHeight);
  window.addEventListener('resize', pinHeight);
  // if the library is slow or missing, the opening text already on the page is shown anyway
  setTimeout(() => stack.querySelectorAll('[data-preview]').forEach((h) => h.classList.add('is-ready')), 2500);
  // Each card already has its opening excerpt. Fetch the full book only when
  // that card comes to the front; an idle homepage should not download hidden sefarim.

  // the stylesheet only hides these when motion is on and this script is running, and everything is shown again after a moment even if the observer never fires so nothing can stay hidden; whole groups are marked and not their items, b/c a grid that is drawn again later (after a language change for example) must still arrive
  (function reveal() {
    if (!window.IYUN_SHELL || !window.IYUN_SHELL.motionAllowed() || !('IntersectionObserver' in window)) return;
    const targets = [];
    document.querySelectorAll('#sections > .section, #sections > .about').forEach((sec) => {
      sec.querySelectorAll('.section-head').forEach((n) => (n.setAttribute('data-reveal', ''), targets.push(n)));
      sec.querySelectorAll('.daily-grid, .library-grid, .tool-grid').forEach((n) => (n.setAttribute('data-reveal-group', ''), targets.push(n)));
    });
    document.querySelectorAll('#sections > .about > *').forEach((n) => (n.setAttribute('data-reveal', ''), targets.push(n)));
    const show = (node) => {
      node.classList.add('is-in');
      // once it has arrived, hand the elements back to their normal hover styles
      setTimeout(() => {
        node.removeAttribute('data-reveal');
        node.removeAttribute('data-reveal-group');
        node.classList.remove('is-in');
      }, 1800);
    };
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (!e.isIntersecting) return;
          io.unobserve(e.target);
          show(e.target);
        }),
      { threshold: 0.1, rootMargin: '0px 0px -5% 0px' }
    );
    targets.forEach((n) => io.observe(n));
    setTimeout(() => targets.forEach((n) => (n.hasAttribute('data-reveal') || n.hasAttribute('data-reveal-group')) && !n.classList.contains('is-in') && show(n)), 6000);
  })();
})();
