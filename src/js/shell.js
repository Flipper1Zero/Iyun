// the header, footer and appearance settings every page shares, loaded first in <body> so the header is there before the rest of the page is parsed; reader text themes (sepia, night) stay separate and this only styles the site around the text
(function () {
  'use strict';
  var KEY = 'iyun.workspace.appearance.v1';
  var OLD_KEY = 'iyun-home-design-v1';
  var THEMES = ['blue', 'sepia', 'light', 'night'];
  var ACCENTS = ['blue', 'green', 'ochre', 'purple'];
  // [colour on a light page, colour on a dark page]
  var ACCENT_COLORS = {
    blue: ['#175d98', '#8ac4f7'],
    green: ['#367565', '#90d1bd'],
    ochre: ['#995d26', '#ebc28e'],
    purple: ['#765b9b', '#cfb8f0'],
  };
  var HOME_SECTIONS = {
    daily: 'Limud Yomi',
    library: 'Sefarim',
    tools: 'Study tools',
    about: 'About Iyun',
  };
  var DEFAULTS = {
    theme: 'blue',
    accent: 'blue',
    density: 'comfortable',
    motion: true,
    stackMotion: true,
    panelMotion: true,
    order: ['daily', 'library', 'tools', 'about'],
    hidden: ['about'],
  };
  var HEX = /^#[0-9a-f]{6}$/i;
  // lets the stylesheet hide things that are about to animate in only when this script is running to reveal them
  document.documentElement.classList.add('iy-js');
  // reader pages load this file with data-chrome="none": they get the saved choices on <html> only, b/c their own text themes live on <body>
  var CHROMELESS = !!(document.currentScript && document.currentScript.dataset.chrome === 'none');
  // Apply the initial reading layout before the text arrives.
  if (document.body?.hasAttribute('data-reader-loading')) {
    var readerMode = null, offNarrow = false, barOpen = true;
    if (new URLSearchParams(location.search).get('tour') !== '1') {
      try {
        var saved = JSON.parse(localStorage.getItem('iyun.daf.prefs.v4') || '{}') || {};
        readerMode = saved.readingMode;
        offNarrow = saved.readingOffNarrow === true;
        barOpen = saved.barOpen !== false;
      } catch {}
    }
    document.body.classList.toggle('reading-mode', readerMode === 'on' || (window.innerWidth <= 900 && !(readerMode === 'off' && offNarrow)));
    if (!barOpen) document.body.classList.add('loading-bar-closed');
  }

  function $(id) {
    return document.getElementById(id);
  }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  // turns one chosen colour into a full set (page, panel, hero, text, muted, line, accent) whose text always reads on its background, used by the "custom theme" setting
  function paletteMake(hex) {
    if (!HEX.test(hex || '')) return null;
    var rgb = hex
      .slice(1)
      .match(/../g)
      .map(function (x) {
        return parseInt(x, 16);
      });
    function lum(c) {
      return c
        .map(function (v) {
          v /= 255;
          return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
        })
        .reduce(function (s, v, i) {
          return s + v * [0.2126, 0.7152, 0.0722][i];
        }, 0);
    }
    function mix(c, d, t) {
      return c.map(function (v, i) {
        return Math.round(v * (1 - t) + d[i] * t);
      });
    }
    function css(c) {
      return 'rgb(' + c.join(',') + ')';
    }
    // pull the colour into a dark or a light band first, so a mid-tone pick still gets readable text
    var dark = lum(rgb) < 0.35;
    var base = mix(rgb, dark ? [0, 0, 0] : [255, 255, 255], dark ? 0.64 : 0.75);
    var fg = dark ? [255, 255, 255] : [0, 0, 0];
    return {
      bg: css(base),
      panel: css(mix(base, fg, 0.08)),
      hero: css(mix(base, fg, 0.13)),
      ink: css(fg),
      muted: css(mix(base, fg, 0.86)),
      line: css(mix(base, fg, 0.3)),
      accent: css(dark ? [200, 232, 255] : [5, 42, 85]),
    };
  }
  window.IYUN_PALETTE_THEME = { make: paletteMake };

  function readRaw() {
    try {
      var p = JSON.parse(localStorage.getItem(KEY) || localStorage.getItem(OLD_KEY) || '{}');
      return p && typeof p === 'object' && !Array.isArray(p) ? p : {};
    } catch (e) {
      return {};
    }
  }
  function clean(saved) {
    var p = JSON.parse(JSON.stringify(DEFAULTS));
    if (saved.theme === 'sepia' || THEMES.indexOf(saved.theme) >= 0) p.theme = saved.theme;
    if (saved.accent === 'gold') saved.accent = 'ochre'; // the old name for the same colour
    if (ACCENTS.indexOf(saved.accent) >= 0) p.accent = saved.accent;
    if (saved.themePicked === true) p.themePicked = true; // chosen by hand, so the readers follow it
    if (saved.density === 'compact') p.density = 'compact';
    ['motion', 'stackMotion', 'panelMotion'].forEach(function (k) {
      if (typeof saved[k] === 'boolean') p[k] = saved[k];
    });
    if (HEX.test(saved.customSurface || '')) p.customSurface = saved.customSurface;
    if (HEX.test(saved.customAccent || '')) p.customAccent = saved.customAccent;
    if (Array.isArray(saved.order)) {
      var known = saved.order.filter(function (k) {
        return Object.prototype.hasOwnProperty.call(HOME_SECTIONS, k);
      });
      // sections added later still show up for people who saved an older order
      p.order = known.concat(
        DEFAULTS.order.filter(function (k) {
          return known.indexOf(k) < 0;
        })
      );
    }
    if (Array.isArray(saved.hidden))
      p.hidden = saved.hidden.filter(function (k) {
        return Object.prototype.hasOwnProperty.call(HOME_SECTIONS, k);
      });
    else if (Array.isArray(saved.order)) p.hidden = []; // an older save without "about" hidden
    return p;
  }
  var prefs = clean(readRaw());
  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(prefs));
      localStorage.removeItem(OLD_KEY);
    } catch (e) {
      /* private mode: the choice lasts for this page only */
    }
    apply();
    window.dispatchEvent(new Event('iyun:appearance'));
  }

  // the hebrew interface runs right to left on the pages that use the shell, readers keep their own layout
  function setDirection() {
    if (CHROMELESS) return;
    var he = document.documentElement.lang === 'he';
    document.documentElement.dir = he ? 'rtl' : 'ltr';
  }
  window.addEventListener('iyun:lang', setDirection);
  var CUSTOM_VARS = ['bg', 'paper', 'hero', 'ink', 'muted', 'line'];
  function apply() {
    var root = document.documentElement,
      body = document.body;
    if (!body) return;
    var dark = prefs.theme === 'blue' || prefs.theme === 'night';
    if (!CHROMELESS) {
      body.classList.add('iy');
      // a theme change fades every colour for a moment (not on first load)
      if (body.dataset.theme && body.dataset.theme !== prefs.theme && window.IYUN_SHELL && window.IYUN_SHELL.motionAllowed()) {
        body.classList.add('iy-theming');
        clearTimeout(body._theming);
        body._theming = setTimeout(function () {
          body.classList.remove('iy-theming');
        }, 520);
      }
      body.dataset.theme = prefs.theme;
      body.dataset.density = prefs.density;
      body.dataset.motion = prefs.motion ? 'on' : 'off';
      body.dataset.stackMotion = prefs.stackMotion ? 'on' : 'off';
    }
    // the same choices on <html>, for the reader stylesheets that style the page around the text
    root.dataset.appearance = prefs.theme === 'sepia' ? 'sepia' : prefs.theme;
    setDirection();
    root.dataset.uiAccent = prefs.accent;
    root.dataset.uiDensity = prefs.density;
    root.dataset.uiMotion = prefs.motion ? 'on' : 'off';
    root.dataset.uiPanelMotion = prefs.panelMotion ? 'on' : 'off';
    var colors = paletteMake(prefs.customSurface);
    root.toggleAttribute('data-ui-custom-theme', !!colors);
    var map = {
      bg: 'bg',
      paper: 'panel',
      hero: 'hero',
      ink: 'ink',
      muted: 'muted',
      line: 'line',
    };
    CUSTOM_VARS.forEach(function (name) {
      if (CHROMELESS) return;
      if (colors) {
        body.style.setProperty('--' + name, colors[map[name]]);
        root.style.setProperty('--workspace-theme-' + (name === 'paper' ? 'panel' : name), colors[map[name]]);
      } else {
        body.style.removeProperty('--' + name);
        root.style.removeProperty('--workspace-theme-' + (name === 'paper' ? 'panel' : name));
      }
    });
    var accent =
      prefs.customAccent || (colors && colors.accent) || ACCENT_COLORS[prefs.accent][dark || colors ? 1 : 0];
    if (!CHROMELESS) body.style.setProperty('--accent', accent);
    root.style.setProperty('--workspace-custom-accent', accent);
    if (prefs.customAccent) root.dataset.uiCustomAccent = '';
    else delete root.dataset.uiCustomAccent;
    syncSettings();
    placeSections();
  }

  var NAV = [
    ['index.html#library', 'nav.library', 'Library'],
    ['tools.html', 'nav.tools', 'Study tools'],
    ['notes.html', 'nav.notes', 'Notes'],
  ];
  var ICON = function (name) {
    return '<svg aria-hidden="true"><use href="#icon-' + name + '"/></svg>';
  };
  var SPRITE =
    '<svg aria-hidden="true" style="position:absolute;width:0;height:0;overflow:hidden" xmlns="http://www.w3.org/2000/svg"><defs>' +
    '<symbol id="icon-shelf" viewBox="0 0 24 24"><path d="M3 4v16M8 4v16M13 4v16M17 4l5 16"/></symbol>' +
    '<symbol id="icon-search" viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></symbol>' +
    '<symbol id="icon-settings" viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h16"/><circle cx="8" cy="6" fill="var(--bg)" r="2"/><circle cx="15" cy="12" fill="var(--bg)" r="2"/><circle cx="10" cy="18" fill="var(--bg)" r="2"/></symbol>' +
    '<symbol id="icon-arrow" viewBox="0 0 24 24"><path d="M4 12h15m-6-6 6 6-6 6"/></symbol>' +
    '<symbol id="icon-chev" viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></symbol>' +
    '<symbol id="icon-book" viewBox="0 0 24 24"><path d="M12 5C8 2 3 3 2 4v15c3-1 7-1 10 2 3-3 7-3 10-2V4c-1-1-6-2-10 1zm0 0v16"/></symbol>' +
    '<symbol id="icon-calendar" viewBox="0 0 24 24"><rect height="16" rx="2" width="18" x="3" y="5"/><path d="M7 3v4m10-4v4M3 10h18"/></symbol>' +
    '<symbol id="icon-torah" viewBox="0 0 24 24"><rect x="2" y="4" width="3" height="16" rx="1.5"/><rect x="19" y="4" width="3" height="16" rx="1.5"/><path d="M5 6h14v12H5M9 10h6M9 14h6"/></symbol>' +
    '<symbol id="icon-bookmark" viewBox="0 0 24 24"><path d="M6 3h12v18l-6-4-6 4z"/></symbol>' +
    '<symbol id="icon-pen" viewBox="0 0 24 24"><path d="m4 17 13-13 4 4L8 21H4zM14 7l4 4"/></symbol>' +
    '<symbol id="icon-users" viewBox="0 0 24 24"><circle cx="9" cy="8" r="3"/><circle cx="18" cy="9" r="2.5"/><path d="M2 21v-3a7 7 0 0 1 14 0v3m1-6a5 5 0 0 1 5 5"/></symbol>' +
    '<symbol id="icon-flow" viewBox="0 0 24 24"><rect height="5" width="6" x="9" y="2"/><rect height="5" width="6" x="2" y="17"/><rect height="5" width="6" x="16" y="17"/><path d="M12 7v5H5v5m7-5h7v5"/></symbol>' +
    '<symbol id="icon-audio" viewBox="0 0 24 24"><path d="M3 10v4m4-8v12m5-15v18m5-15v12m4-8v4"/></symbol>' +
    '<symbol id="icon-sheet" viewBox="0 0 24 24"><path d="M5 3h10l4 4v14H5zM15 3v5h4M8 12h8m-8 4h8"/></symbol>' +
    '<symbol id="icon-close" viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18"/></symbol>' +
    '<symbol id="icon-sun" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2m0-14-2 2M7 17l-2 2"/></symbol>' +
    '<symbol id="icon-live" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M6.3 6.3a8 8 0 0 0 0 11.4m11.4 0a8 8 0 0 0 0-11.4M3.5 3.5a12 12 0 0 0 0 17m17 0a12 12 0 0 0 0-17"/></symbol>' +
    '<symbol id="icon-quote" viewBox="0 0 24 24"><path d="M5 8h5v5c0 3-1.5 5-4.5 6M14 8h5v5c0 3-1.5 5-4.5 6"/></symbol>' +
    '<symbol id="icon-group" viewBox="0 0 24 24"><circle cx="12" cy="7" r="3"/><circle cx="4.5" cy="10.5" r="2.2"/><circle cx="19.5" cy="10.5" r="2.2"/><path d="M6.5 20v-2a5.5 5.5 0 0 1 11 0v2M1.5 18.5V17a3.5 3.5 0 0 1 3.2-3.5M22.5 18.5V17a3.5 3.5 0 0 0-3.2-3.5"/></symbol>' +
    '<symbol id="icon-expand" viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></symbol>' +
    '<symbol id="icon-journal" viewBox="0 0 24 24"><path d="M6 3h12a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6zM6 3v18M10 8h5M10 12h5"/></symbol>' +
    '<symbol id="icon-bulb" viewBox="0 0 24 24"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/></symbol>' +
    '<symbol id="icon-media" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m10 9 5 3-5 3z"/></symbol>' +
    '<symbol id="icon-quiz" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 1-1 1.7M12 17h.01"/></symbol>' +
    '<symbol id="icon-target" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/></symbol>' +
    '<symbol id="icon-checklist" viewBox="0 0 24 24"><path d="m4 6 1.5 1.5L8 5M4 12l1.5 1.5L8 11M4 18l1.5 1.5L8 17M12 6h8M12 12h8M12 18h8"/></symbol>' +
    '<symbol id="icon-board" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="12" rx="1.5"/><path d="M12 15v3m-4 3 4-3 4 3M7 9h6"/></symbol>' +
    '<symbol id="icon-globe" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/></symbol>' +
    '</defs></svg>';

  function navLinks() {
    return NAV.map(function (n) {
      return '<a href="' + n[0] + '" data-i18n="' + n[1] + '">' + n[2] + '</a>';
    }).join('');
  }
  // the name of whoever signed in last on this device, so a reload shows it at once instead of "Sign in" for a moment it is only a label: the page still asks the account service and corrects it if the person is no longer signed in
  var NAME_KEY = 'iyun-ui-user';
  function rememberedName() {
    try {
      return (localStorage.getItem(NAME_KEY) || '').slice(0, 60);
    } catch (e) {
      return '';
    }
  }
  function signInHTML() {
    var name = rememberedName();
    if (!name) return '<a class="signin" id="signIn" href="index.html#signin" data-i18n="nav.signin">Sign in</a>';
    var safe = name.replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
    return '<a class="signin" id="signIn" href="#account" title="' + safe + '">' + safe + '</a>';
  }
  // the readers have their own header, so the remembered name goes into its account link, and "Sign up" stays hidden (reader-iy.css), until cloud.js has the answer
  function paintRemembered() {
    var name = rememberedName();
    if (!name) return;
    document.querySelectorAll('[data-account-link][data-i18n]').forEach(function (a) {
      a.removeAttribute('data-i18n');
      a.textContent = name;
    });
  }
  if (rememberedName()) {
    document.documentElement.classList.add('iy-known-user');
    // the link is read after this script, and is painted as soon as it is there
    var seen = new MutationObserver(paintRemembered);
    seen.observe(document.documentElement, { childList: true, subtree: true });
    document.addEventListener('DOMContentLoaded', function () {
      paintRemembered();
      seen.disconnect();
    });
  }
  function headerHTML(currentPath) {
    var here = (currentPath || '').replace(/^\//, '') || 'index.html';
    var links = NAV.map(function (n) {
      var cur = n[0].split('#')[0] === here && n[0].indexOf('#') < 0 ? ' aria-current="page"' : '';
      var id = n[0] === 'index.html#library' ? ' id="menuToggle"' : '';
      return '<a href="' + n[0] + '"' + id + ' data-i18n="' + n[1] + '"' + cur + '>' + n[2] + '</a>';
    }).join('');
    return (
      '<div class="shell top">' +
      '<a class="brand" href="index.html" aria-label="Iyun home">' +
      ICON('shelf') +
      'Iyun <small lang="he">עיון</small></a>' +
      '<nav class="nav" aria-label="Main">' +
      links +
      '</nav>' +
      '<div class="actions">' +
      '<button class="iconbutton" id="searchToggle" type="button" aria-label="Search" data-i18n-title="nav.search" title="Search">' +
      ICON('search') +
      '</button>' +
      '<button class="iconbutton" id="iyTheme" type="button" aria-label="Switch between night and light theme">' +
      ICON('sun') +
      '</button>' +
      '<button class="iconbutton iy-lang" id="languageToggle" type="button" data-lang-toggle aria-label="Switch language">עב</button>' +
      signInHTML() +
      '</div></div>' +
      '<nav class="shell mobile-nav" aria-label="Main (compact)">' +
      navLinks() +
      (rememberedName()
        ? '<a href="account.html" data-iy-mobile-signin>Account</a>'
        : '<a href="index.html#signin" data-iy-mobile-signin data-i18n="nav.signin">Sign in</a>') +
      '</nav>'
    );
  }
  function footerHTML() {
    return (
      '<footer class="shell foot"><span>Iyun · <span lang="he">עיון</span></span>' +
      '<nav aria-label="Footer">' +
      '<a href="about.html" data-i18n="footer.about">About</a>' +
      '<a href="privacy.html" data-i18n="footer.privacy">Privacy</a>' +
      '<a href="terms.html" data-i18n="footer.terms">Terms</a>' +
      '<a href="review.html" data-i18n="footer.review">Review</a>' +
      '<a href="reference.html" data-i18n="footer.reference">Reference</a>' +
      '<a href="contact.html" data-i18n="footer.contact">Contact</a>' +
      '<a href="changelog.html" data-i18n="footer.changelog">Changelog</a>' +
      '<a href="#appearance" data-iy-appearance data-i18n="footer.appearance">Appearance</a>' +
      '<a href="https://github.com/Flipper1Zero/Iyun" rel="noopener">GitHub</a>' +
      '</nav></footer>'
    );
  }

  function mountChrome() {
    var script = document.currentScript;
    if (!document.body.querySelector('svg#iySprite')) {
      var holder = el('div');
      holder.innerHTML = SPRITE;
      var sprite = holder.firstChild;
      sprite.id = 'iySprite';
      document.body.insertBefore(sprite, document.body.firstChild);
    }
    var chromeless = script && script.dataset.chrome === 'none';
    if (!chromeless) {
      var head = el('header', 'iy-head');
      head.id = 'iyHead';
      head.innerHTML = headerHTML(location.pathname.split('/').pop());
      if (script && script.parentNode) script.parentNode.insertBefore(head, script);
      else document.body.insertBefore(head, document.body.firstChild);
      $('iyTheme').onclick = function () {
        prefs.theme = prefs.theme === 'blue' || prefs.theme === 'night' ? 'light' : 'blue';
        prefs.themePicked = true;
        save();
      };
      $('searchToggle').onclick = function () {
        // the home page has the real search; everywhere else sends you there with it open
        if (window.IYUN_OPEN_SEARCH) window.IYUN_OPEN_SEARCH();
        else location.href = 'index.html#search';
      };
      window.addEventListener('iyun:lang', function () {
        var b = $("languageToggle");
        if (b) b.textContent = document.documentElement.lang === 'he' ? 'EN' : 'עב';
      });
    }
    var onReady = function () {
      var slot = document.querySelector('[data-iy-footer]');
      if (slot) {
        var wrap = el('div');
        wrap.innerHTML = footerHTML();
        while (wrap.firstChild) slot.parentNode.insertBefore(wrap.firstChild, slot);
        slot.remove();
        var ap = document.querySelector('[data-iy-appearance]');
        if (ap)
          ap.addEventListener('click', function (e) {
            e.preventDefault();
            openSettings();
          });
      }
      if (window.IYUN_I18N) window.IYUN_I18N.apply();
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', onReady);
    else onReady();
  }

  function loadAccountScript() {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = 'cloud.js';
      s.onload = resolve;
      s.onerror = reject;
      document.head.appendChild(s);
    });
  }
  function bindAccount() {
    var cloud = window.IYUN_CLOUD;
    if (!cloud || !cloud.ready) {
      // pages like About, Contact and Terms do not load the account script, so a remembered name would sit there as a dead button, the first tap loads the script and then opens the menu
      var first = $('signIn');
      if (!first || !rememberedName()) return;
      first.addEventListener('click', function opener(e) {
        if (window.IYUN_CLOUD && window.IYUN_CLOUD.ready && first.onclick) return;
        e.preventDefault();
        first.removeEventListener('click', opener);
        loadAccountScript()
          .then(function () {
            bindAccount();
            return window.IYUN_CLOUD.ready;
          })
          .then(function (c) {
            if (c && c.user) toggleAccountMenu(first, c);
            else location.href = 'index.html#signin';
          })
          .catch(function () {
            location.href = 'index.html#signin';
          });
      });
      return;
    }
    cloud.ready.then(function (c) {
      var btn = $('signIn');
      if (!btn) return;
      if (!c || !c.user) {
        var mm = document.querySelector('[data-iy-mobile-signin]');
        if (mm && !mm.hasAttribute('data-i18n')) {
          mm.setAttribute('data-i18n', 'nav.signin');
          mm.textContent = 'Sign in';
          mm.setAttribute('href', 'index.html#signin');
        }
        // not signed in after all (signed out elsewhere, or the session ended): forget the remembered name. no answer (offline, or the page is being left) is not that
        if (c && c.available)
          try {
            localStorage.removeItem(NAME_KEY);
          } catch (e) {}
        if (!btn.hasAttribute('data-i18n')) {
          btn.setAttribute('data-i18n', 'nav.signin');
          btn.textContent = 'Sign in';
          btn.setAttribute('href', 'index.html#signin');
          if (window.IYUN_I18N) window.IYUN_I18N.apply();
        }
        return;
      }
      try {
        localStorage.setItem(NAME_KEY, c.user.name || 'Account');
      } catch (e) {}
      btn.removeAttribute('data-i18n');
      btn.textContent = c.user.name || 'Account';
      btn.title = c.user.name || '';
      btn.href = '#account';
      btn.onclick = function (e) {
        e.preventDefault();
        toggleAccountMenu(btn, c);
      };
      var m = document.querySelector('[data-iy-mobile-signin]');
      if (m) {
        // on a very narrow phone the name button is hidden, so this link is the way to the account page (it has Sign out on it)
        m.removeAttribute('data-i18n');
        m.textContent = 'Account';
        m.href = 'account.html';
        m.onclick = null;
      }
    });
  }
  function toggleAccountMenu(anchor, cloud) {
    var old = $('iyAccountMenu');
    if (old) {
      old.remove();
      return;
    }
    var menu = el('div', 'iy-menu');
    menu.id = 'iyAccountMenu';
    menu.setAttribute('role', 'menu');
    var who = el('div', 'iy-menu-who');
    who.append(el('strong', null, (cloud.user && cloud.user.name) || 'Account'));
    if (cloud.user && cloud.user.email) who.append(el('small', null, cloud.user.email));
    function item(tag, label, href, onclick) {
      var n = el(tag, null, label);
      n.setAttribute('role', 'menuitem');
      if (tag === 'a') n.href = href;
      else n.type = 'button';
      if (onclick)
        n.addEventListener('click', function (e) {
          e.preventDefault();
          close();
          onclick();
        });
      return n;
    }
    var onMove = null;
    var account = item('a', 'Account and settings', 'account.html');
    var notes = item('a', 'My notes', 'notes.html');
    var groups = item('a', 'Chaburahs', 'chavruta.html#chaburahs');
    var look = item('button', 'Appearance', null, openSettings);
    var out = item('button', 'Sign out', null, function () {
      cloud.signOut();
    });
    out.classList.add('iy-menu-out');
    menu.append(who, account, notes, groups, look, out);
    document.body.append(menu);
    // fixed under the button, its edge lined up with the button's, and kept on screen
    var r = anchor.getBoundingClientRect(),
      rtl = document.documentElement.dir === 'rtl';
    menu.style.top = Math.round(r.bottom + 8) + 'px';
    var w = menu.offsetWidth;
    var left = rtl ? r.left : r.right - w;
    menu.style.left = Math.max(8, Math.min(left, window.innerWidth - w - 8)) + 'px';
    function close() {
      menu.remove();
      document.removeEventListener('click', away, true);
      window.removeEventListener('resize', onMove);
      window.removeEventListener('scroll', onMove, true);
    }
    function away(e) {
      if (!menu.contains(e.target) && !anchor.contains(e.target)) close();
    }
    // a phone fires a small scroll and resize when a menu opens or its address bar moves, which used to close the menu at once, so only a real scroll or a width change closes it
    var startY = window.scrollY,
      startW = window.innerWidth;
    onMove = function (e) {
      if (e && e.target && e.target.nodeType === 1 && menu.contains(e.target)) return;
      if (Math.abs(window.scrollY - startY) > 24 || window.innerWidth !== startW) close();
    };
    document.addEventListener('click', away, true);
    window.addEventListener('resize', onMove);
    window.addEventListener('scroll', onMove, true);
    menu.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        close();
        anchor.focus();
      }
    });
    account.focus({ preventScroll: true });
  }

  var dialog = null;
  function field(label, control, cls) {
    var l = el('label', cls || 'pref');
    l.append(document.createTextNode(label), control);
    return l;
  }
  function select(id, options) {
    var s = el('select');
    s.id = id;
    options.forEach(function (o) {
      var op = el('option', null, o[1]);
      op.value = o[0];
      s.append(op);
    });
    return s;
  }
  function checkbox(id) {
    var c = el('input');
    c.type = 'checkbox';
    c.id = id;
    return c;
  }
  function colorRow(label, enabledId, colorId, aria) {
    var wrap = el('div', 'pref');
    var l = el('span', null, label);
    var box = el('span', 'pref-inline');
    var on = checkbox(enabledId);
    on.setAttribute('aria-label', 'Use ' + aria);
    var c = el('input');
    c.type = 'color';
    c.id = colorId;
    c.setAttribute('aria-label', aria);
    box.append(on, c);
    wrap.append(l, box);
    return wrap;
  }
  function buildSettings() {
    dialog = el('dialog', 'modal');
    dialog.id = 'settingsDialog';
    dialog.setAttribute('aria-labelledby', 'settingsTitle');
    var head = el('div', 'modal-head');
    var h = el('h2', null, 'Customize the site');
    h.id = 'settingsTitle';
    var close = el('button', 'iconbutton');
    close.type = 'button';
    close.setAttribute('aria-label', 'Close settings');
    close.innerHTML = ICON('close');
    close.onclick = closeSettings;
    head.append(h, close);
    var intro = el('p', null, 'These preferences apply immediately and are saved on this device. Reading text size, fonts and commentary layout are set inside each reader.');
    dialog.append(head, intro);
    dialog.append(
      field(
        'Appearance',
        select('setTheme', [
          ['blue', 'Blue'],
          ['sepia', 'Sepia'],
          ['light', 'Light'],
          ['night', 'Night'],
        ])
      ),
      field(
        'Page density',
        select('setDensity', [
          ['comfortable', 'Comfortable'],
          ['compact', 'Compact'],
        ])
      )
    );
    var sw = el('div', 'pref');
    sw.append(el('span', null, 'Accent color'));
    var swatches = el('div', 'swatches');
    swatches.id = 'swatches';
    [
      ['blue', 'Blue', '#175d98'],
      ['green', 'Green', '#367565'],
      ['ochre', 'Ochre', '#995d26'],
      ['purple', 'Purple', '#765b9b'],
    ].forEach(function (a) {
      var b = el('button');
      b.type = 'button';
      b.dataset.accent = a[0];
      b.setAttribute('aria-label', a[1]);
      b.style.background = a[2];
      swatches.append(b);
    });
    sw.append(swatches);
    dialog.append(sw);
    dialog.append(
      colorRow('Custom accent', 'setAccentOn', 'setAccent', 'custom accent colour'),
      colorRow('Custom theme', 'setSurfaceOn', 'setSurface', 'theme base colour'),
      field('Motion effects', checkbox('setMotion')),
      field('Book stack animation', checkbox('setStackMotion')),
      field('Reader panel animations', checkbox('setPanelMotion'))
    );
    var sections = el('div');
    sections.id = 'sectionsBlock';
    var sh = el('h3', null, 'Homepage sections');
    sh.style.cssText = 'margin-top:20px;font-size:15px';
    var sp = el('div');
    sp.id = 'sectionPrefs';
    sections.append(sh, sp);
    dialog.append(sections);
    var reset = el('button', 'reset', 'Reset to defaults');
    reset.type = 'button';
    reset.id = 'setReset';
    dialog.append(reset);
    var tour = el('a', 'reset', 'Take a tour of Iyun');
    tour.href = 'index.html?tour=1';
    dialog.append(tour);
    var note = el('p', 'pref-status');
    note.setAttribute('role', 'status');
    note.id = 'setStatus';
    dialog.append(note);
    document.body.append(dialog);

    $('setTheme').onchange = function (e) {
      prefs.theme = e.target.value;
      prefs.themePicked = true;
      save();
    };
    $('setDensity').onchange = function (e) {
      prefs.density = e.target.value;
      save();
    };
    swatches.onclick = function (e) {
      var a = e.target.dataset && e.target.dataset.accent;
      if (a) {
        prefs.accent = a;
        delete prefs.customAccent;
        save();
      }
    };
    $('setAccent').oninput = function (e) {
      prefs.customAccent = e.target.value;
      save();
    };
    $('setAccentOn').onchange = function (e) {
      if (e.target.checked) prefs.customAccent = $('setAccent').value;
      else delete prefs.customAccent;
      save();
    };
    $('setSurface').oninput = function (e) {
      prefs.customSurface = e.target.value;
      save();
    };
    $('setSurfaceOn').onchange = function (e) {
      if (e.target.checked) prefs.customSurface = $('setSurface').value;
      else delete prefs.customSurface;
      save();
    };
    [
      ['setMotion', 'motion'],
      ['setStackMotion', 'stackMotion'],
      ['setPanelMotion', 'panelMotion'],
    ].forEach(function (p) {
      $(p[0]).onchange = function (e) {
        prefs[p[1]] = e.target.checked;
        save();
      };
    });
    reset.onclick = function () {
      prefs = clean({});
      save();
      $('setStatus').textContent = 'Appearance reset to the defaults.';
    };
    dialog.addEventListener('click', function (e) {
      if (e.target !== dialog) return;
      var r = dialog.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
        closeSettings();
    });
    // Escape goes through the same slide-out as the X button
    dialog.addEventListener('cancel', function (e) {
      e.preventDefault();
      closeSettings();
    });
    dialog.addEventListener('close', function () {
      var s = $('setStatus');
      if (s) s.textContent = '';
    });
  }
  function syncSettings() {
    if (!dialog) return;
    $('setTheme').value = prefs.theme;
    $('setDensity').value = prefs.density;
    $('swatches')
      .querySelectorAll('button')
      .forEach(function (b) {
        b.setAttribute('aria-pressed', String(!prefs.customAccent && b.dataset.accent === prefs.accent));
      });
    $('setAccentOn').checked = !!prefs.customAccent;
    $('setAccent').value = prefs.customAccent || '#8ac4f7';
    $('setSurfaceOn').checked = !!prefs.customSurface;
    $('setSurface').value = prefs.customSurface || '#112442';
    $('setMotion').checked = prefs.motion;
    $('setStackMotion').checked = prefs.stackMotion;
    $('setPanelMotion').checked = prefs.panelMotion;
    var hasSections = !!document.querySelector('[data-section]');
    $('sectionsBlock').hidden = !hasSections;
    if (hasSections) renderSectionPrefs();
  }
  function renderSectionPrefs() {
    var box = $('sectionPrefs');
    box.replaceChildren();
    prefs.order.forEach(function (key, i) {
      if (!document.querySelector('[data-section="' + key + '"]')) return;
      var row = el('div', 'pref');
      var label = el('label');
      var c = el('input');
      c.type = 'checkbox';
      c.checked = prefs.hidden.indexOf(key) < 0;
      c.onchange = function () {
        prefs.hidden = c.checked
          ? prefs.hidden.filter(function (k) {
              return k !== key;
            })
          : prefs.hidden.concat(key);
        save();
      };
      label.append(c, document.createTextNode(' ' + HOME_SECTIONS[key]));
      var moves = el('div');
      [-1, 1].forEach(function (dir) {
        var b = el('button', null, dir < 0 ? '↑' : '↓');
        b.type = 'button';
        b.setAttribute('aria-label', 'Move ' + HOME_SECTIONS[key] + (dir < 0 ? ' up' : ' down'));
        b.disabled = i + dir < 0 || i + dir >= prefs.order.length;
        b.onclick = function () {
          var j = i + dir,
            t = prefs.order[i];
          prefs.order[i] = prefs.order[j];
          prefs.order[j] = t;
          save();
        };
        moves.append(b, document.createTextNode(' '));
      });
      row.append(label, moves);
      box.append(row);
    });
  }
  function placeSections() {
    var host = document.getElementById('sections');
    if (!host) return;
    prefs.order.forEach(function (k) {
      var s = host.querySelector('[data-section="' + k + '"]');
      if (!s) return;
      host.append(s);
      s.classList.toggle('hidden', prefs.hidden.indexOf(k) >= 0);
    });
  }
  // the panel slides out before it closes, b/c dialog.close() removes it in the same frame, a second press while it is leaving does nothing
  function closeSettings() {
    if (!dialog || !dialog.open) return;
    if (dialog.classList.contains('closing')) return;
    if (!(window.IYUN_SHELL && window.IYUN_SHELL.motionAllowed()) || !dialog.animate) {
      dialog.close();
      return;
    }
    dialog.classList.add('closing');
    var done = false;
    function finish() {
      if (done) return;
      done = true;
      dialog.classList.remove('closing');
      dialog.close();
    }
    dialog.addEventListener('animationend', function onEnd(e) {
      if (e.target !== dialog) return;
      dialog.removeEventListener('animationend', onEnd);
      finish();
    });
    setTimeout(finish, 420);
  }
  function openSettings() {
    if (!dialog) {
      buildSettings();
      syncSettings();
    }
    dialog.showModal();
  }


  // use the same local catalog as the readers, without starting another account or sync session
  let pickerLoad;
  async function loadPicker() {
    for (const [key, src] of [
      ['IYUN_CATALOG', 'catalog.js'], ['IYUN_DIRECTORIES', 'catalog-directories.js'],
      ['IYUN_LIB', 'library.js'], ['IYUN_NAV', 'reader-library.js'],
    ]) {
      if (window[key]) continue;
      await new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.onload = resolve;
        script.onerror = reject;
        script.src = src;
        document.head.append(script);
      });
    }
  }
  document.addEventListener('click', async function (event) {
    const opener = event.target.closest?.('#readerMenuToggle, a[href="index.html#library"]');
    if (!opener || $('library') || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const panel = el('dialog', 'library-picker');
    panel.id = 'library';
    panel.setAttribute('aria-label', window.IYUN_I18N?.t('nav.library', 'Library') || 'Library');
    const bar = el('header'), close = el('button', '', '×'), body = el('div', 'picker-body');
    close.type = 'button';
    close.id = 'menuClose';
    close.setAttribute('aria-label', 'Close library');
    close.onclick = () => panel.close();
    bar.append(el('strong', '', panel.getAttribute('aria-label')), close);
    body.setAttribute('role', 'status');
    body.textContent = 'Loading library…';
    panel.append(bar, body);
    panel.onclose = () => {
      panel.remove();
      opener.focus({ preventScroll: true });
    };
    panel.onkeydown = e => e.stopPropagation();
    document.body.append(panel);
    panel.showModal();
    try {
      await (pickerLoad ||= loadPicker());
      if (panel.open) window.IYUN_NAV.browse(panel, body);
    } catch {
      pickerLoad = null;
      body.textContent = 'Library unavailable. Check your connection and reopen the library.';
    }
  });

  window.IYUN_SHELL = {
    // a closed panel gives focus back to the control that opened it (or the fallback when that control is gone or hidden), otherwise keyboard and screen reader users land at the top of the page, nothing moves when focus already sits somewhere else outside the panel
    focusBack: function (panel, opener, fallback) {
      var a = document.activeElement;
      if (a && a !== document.body && !(panel && panel.contains(a))) return;
      [opener, fallback].some(function (el) {
        if (!el || el === document.body || !el.isConnected || !el.focus || !el.getClientRects().length || (panel && panel.contains(el))) return false;
        el.focus();
        return true;
      });
    },
    prefs: function () {
      return JSON.parse(JSON.stringify(prefs));
    },
    set: function (patch) {
      Object.keys(patch).forEach(function (k) {
        if (patch[k] === undefined) delete prefs[k];
        else prefs[k] = patch[k];
      });
      prefs = clean(prefs);
      save();
    },
    openSettings: openSettings,
    // one choice of day, sepia or night for the whole site: a reader opens in what was picked anywhere, and a choice made in a reader is kept for the other pages. '' until someone has picked one, so the daf still opens in day by default
    readerTheme: function () {
      if (!prefs.themePicked) return '';
      return prefs.theme === 'sepia' || prefs.theme === 'light' ? prefs.theme : 'night';
    },
    pickReaderTheme: function (t) {
      var dark = prefs.theme === 'blue' || prefs.theme === 'night';
      prefs.theme = t === 'sepia' ? 'sepia' : t === 'night' ? (dark ? prefs.theme : 'blue') : 'light';
      prefs.themePicked = true;
      save();
    },
    motionAllowed: function (which) {
      if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
      return prefs.motion && (which === 'stack' ? prefs.stackMotion : true);
    },
  };

  // the daf reader sets its theme only once the daf has loaded, so until then the page stood in the pale default: the same choice (gemara.js) is made here before anything is painted
  if (document.body?.hasAttribute('data-reader-loading')) {
    var dafTheme = window.IYUN_SHELL.readerTheme();
    try {
      dafTheme = dafTheme || JSON.parse(localStorage.getItem('iyun.daf.prefs.v4') || '{}').theme;
    } catch {}
    document.documentElement.setAttribute('data-theme', ['sepia', 'night'].includes(dafTheme) ? dafTheme : 'light');
  }

  mountChrome();
  apply();
  // the account button needs cloud.js, which loads after this file
  window.addEventListener('DOMContentLoaded', function () {
    apply(); // the page's own sections exist by now
    bindAccount();
  });
  window.addEventListener('storage', function (e) {
    if (e.key === KEY || e.key === null) {
      prefs = clean(readRaw());
      apply();
    }
  });
  // another script (the reader workspace, a synced device) changed the saved choices
  window.addEventListener('iyun:appearance-saved', function () {
    prefs = clean(readRaw());
    apply();
  });
  if (location.hash === '#appearance') openSettings();
})();
