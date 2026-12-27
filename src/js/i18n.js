// hebrew / english interface for the site chrome: navigation, buttons and labels, book texts keep their own languages and are not translated here, mark elements with data-i18n="key" (text), data-i18n-ph (placeholder) or data-i18n-title (title and aria-label), the english in the html is the fallback, any element with data-lang-toggle switches the language
(function () {
  'use strict';
  var DICT = {
    en: {},
    he: {
      // compare page (wording drafted by the assistant at the owner's request; not yet reviewed by a hebrew editor)
      'compare.skip': 'דילוג לטקסטים',
      'compare.title': 'השוואת טקסטים',
      'compare.options': 'אפשרויות השוואה',
      'compare.swap': 'החלפת צדדים',
      'compare.stack': 'ערימה למעלה ולמטה',
      'compare.side': 'זה לצד זה',
      'compare.back': 'חזרה לטקסט אחד',
      'compare.left': 'טקסט שמאלי',
      'compare.right': 'טקסט ימני',
      'compare.first': 'טקסט ראשון',
      'compare.second': 'טקסט שני',
      'compare.pick': 'פתיחת טקסט שני',
      'compare.ph': 'למשל: רש״י על בראשית',
      'compare.open': 'פתיחה',
      'compare.suggest': 'אותה מסכת במקום אחר (נפתח בפרק א׳, ואז עוברים לפרק הרצוי):',
      'compare.libfail':
        'לא ניתן לטעון את רשימת הספרייה. בדקו את החיבור ורעננו כדי לבחור טקסט שני.',
      'compare.loading': 'הספרייה עדיין נטענת, נסו שוב בעוד רגע.',
      'compare.unknown': 'הכותרת הזו אינה בספרייה. בחרו מהרשימה.',
      'compare.several': 'יש יותר מכותרת אחת בשם הזה. כתבו את השם המלא:',
      'daf.noRashi': 'בטקסט זה אין רש״י בעמוד זה.',
      'daf.noTosafos': 'בטקסט זה אין תוספות בעמוד זה.',
      'nav.tools': 'כלי לימוד',
      'nav.search': 'חיפוש',
      'footer.review': 'סקירה',
      'footer.reference': 'עיון נוסף',
      'home.title': 'פתחו ספר.',
      'home.find': 'חפשו ספר, דף או פסוק',
      'home.searchbtn': 'חיפוש',
      'home.gemara': 'גמרא',
      'home.chumash': 'חומש',
      'home.rambam': 'רמב״ם',
      'home.opendaf': 'פתיחת הדף ↗',
      'home.openchumash': 'פתיחת החומש ↗',
      'home.opensefer': 'פתיחת הספר ↗',
      'home.customize': 'התאמת הדף',
      'home.browse': 'עיון בספרייה',
      'home.openreader': 'פתיחת הקורא',
      'home.about': 'אודות עיון',
      'home.aboutline': 'טקסטים של תורה, פרשנות וכלי לימוד.',
      'home.mishnahkicker': 'משנה',
      'home.gemarakicker': 'גמרא',
      'home.torahkicker': 'תורה',
      'tool.markup': 'להבין את המבנה',
      'tool.flowcharts': 'לעקוב אחר הסוגיה',
      'tool.sync': 'ללמוד עם הקלטה',
      'tool.chavruta': 'ללמוד עם חברותא',
      'tool.punctuate': 'לסמן את הקריאה שלכם',
      'tool.notes': 'לשמור את החידושים',
      'tool.media': 'לצרף מדיה לטקסט',
      'tool.networks': 'קבוצות לימוד פרטיות',
      'nav.library': 'ספרייה',
      'nav.daf': 'דף',
      'nav.dafyomi': 'דף יומי',
      'nav.notes': 'הערות',
      'nav.signin': 'כניסה',
      'nav.signup': 'הרשמה',
      'nav.about': 'אודות',
      'nav.sheets': 'דפי מקורות',
      'nav.chavruta': 'חברותא',
      'tool.find': 'חיפוש',
      'tool.commentary': 'מפרשים',
      'tool.cite': 'ציטוט',
      'tool.share': 'שיתוף',
      'tool.print': 'הדפסה',
      'home.parasha': 'פרשת השבוע',
      'home.daf': 'הדף היומי',
      'app.markup': 'סימון',
      'app.sync': 'סנכרון',
      'app.punctuate': 'פיסוק',
      'app.chavruta': 'חברותא',
      'app.flowcharts': 'תרשימי זרימה',
      'app.media': 'מדיה',
      'app.live': 'לייב',
      'app.networks': 'חבורות',
      'app.notes': 'הערות',
      'home.resume': 'המשך לימוד',
      'home.recent': 'נפתח לאחרונה',
      'home.daily': 'לימוד יומי',
      'home.sefarim': 'ספרים',
      'home.tools': 'כלי לימוד',
      'home.reference': 'כלי עזר',
      'home.shnayim': 'פרשת השבוע',
      'home.mishnah': 'משנה יומית',
      'chav.groups': 'חבורות',
      'cc.title': 'מרכז הבקרה',
      'cc.size': 'גודל עברית',
      'cc.nikud': 'ניקוד',
      'cc.translation': 'תרגום',
      'cc.theme': 'עיצוב',
      'cc.notes': 'הערות',
      'cc.source': 'מקור',
      'cc.allnotes': 'כל ההערות שלי',
      'footer.disclaimer':
        'עיון: תוכנה חופשית בקוד פתוח (GPL-3.0). הטקסטים מספריא ומקורות פתוחים נוספים.',
      'footer.privacy': 'פרטיות',
      'footer.terms': 'תנאי שימוש',
      'footer.about': 'אודות',
      'notes.title': 'ההערות שלי',
      'notes.search': 'חיפוש בהערות',
      'notes.export': 'ייצוא',
      'notes.import': 'ייבוא',
      'notes.share': 'שיתוף כדף מקורות',
      'notes.empty': 'עדיין אין הערות. כתבו הערה בקורא ותופיע כאן.',
      'sheet.title': 'דף מקורות',
      'sheet.report': 'דיווח',
      'sheet.by': 'מאת',
      'chav.title': 'חברותא',
      'chav.send': 'שליחה',
      'chav.online': 'מחוברים',
      'chav.placeholder': 'כתבו הודעה…',
    },
  };
  var KEY = 'iyun.ui.lang';
  // reading storage can throw in private windows or when site data is blocked, treat that as no saved choice
  function stored() {
    try {
      return localStorage.getItem(KEY);
    } catch (e) {
      return null;
    }
  }
  // without a saved choice, follow the browser's language
  function current() {
    var s = stored();
    if (s === 'he' || s === 'en') return s;
    return (navigator.language || '').slice(0, 2) === 'he' ? 'he' : 'en';
  }
  var lang = current();
  var TABS = {
    Tanach: 'תנ״ך',
    Mishnah: 'משנה',
    Talmud: 'תלמוד',
    Halacha: 'הלכה',
    Midrash: 'מדרש',
    Tosefta: 'תוספתא',
    Kabbalah: 'קבלה',
    Tefilla: 'תפילה',
    Machshava: 'מחשבה',
    Chasidut: 'חסידות',
    Musar: 'מוסר',
    Responsa: 'שו״ת',
    Tannaim: 'תנאים',
    Reference: 'עיון',
    Commentaries: 'מפרשים',
  };

  // the library tabs spell these the way the home page shelves do, the catalog keys stay as they are (they are in links)
  var TAB_EN = { Chasidut: 'Chassidus', Musar: 'Mussar' };

  function t(key, fallback) {
    return (DICT[lang] && DICT[lang][key]) || fallback || DICT.en[key] || key;
  }
  // keeps the original (english) text the first time an element is seen, so switching back to english restores it
  function remember(node, attr, value) {
    var k = 'i18nOrig' + attr;
    if (node.dataset[k] === undefined) node.dataset[k] = value;
    return node.dataset[k];
  }
  function apply() {
    var root = document.documentElement;
    root.lang = lang;
    root.dataset.uiLang = lang;
    document.querySelectorAll('[data-i18n]').forEach(function (n) {
      var orig = remember(n, 'Text', n.textContent);
      n.textContent = lang === 'en' ? orig : t(n.dataset.i18n, orig);
    });
    document.querySelectorAll('[data-i18n-ph]').forEach(function (n) {
      var orig = remember(n, 'Ph', n.getAttribute('placeholder') || '');
      n.setAttribute('placeholder', lang === 'en' ? orig : t(n.dataset.i18nPh, orig));
    });
    document.querySelectorAll('[data-i18n-title]').forEach(function (n) {
      var orig = remember(
        n,
        'Title',
        n.getAttribute('title') || n.getAttribute('aria-label') || ''
      );
      var v = lang === 'en' ? orig : t(n.dataset.i18nTitle, orig);
      n.setAttribute('title', v);
      n.setAttribute('aria-label', v);
    });
    document.querySelectorAll('[data-lang-toggle]').forEach(function (b) {
      if (!b.hasAttribute('data-lang-icon')) b.textContent = lang === 'he' ? 'EN' : 'עב';
      if (b.hasAttribute('data-lang-menu')) {
        b.setAttribute('aria-label', t('lang.menu', 'Interface language'));
        b.setAttribute('title', 'עברית / English');
        return;
      }
      b.setAttribute('aria-label', lang === 'he' ? 'Switch to English' : 'החלפה לעברית');
      b.setAttribute('title', lang === 'he' ? 'English' : 'עברית');
    });
    window.dispatchEvent(new CustomEvent('iyun:lang', { detail: { lang: lang } }));
  }
  function set(l) {
    lang = l === 'he' ? 'he' : 'en';
    try {
      localStorage.setItem(KEY, lang);
    } catch (e) {
      /* storage unavailable */
    }
    apply();
  }
  // in the reader the globe opens a small labelled choice instead of switching at once, b/c a single press that rewrites every label read as the page changing language by itself
  var menu = null;
  function closeMenu() {
    if (!menu) return;
    var opener = menu.opener;
    menu.remove();
    menu = null;
    if (opener) opener.setAttribute('aria-expanded', 'false');
  }
  function openMenu(b) {
    closeMenu();
    menu = document.createElement('div');
    menu.className = 'lang-menu';
    menu.setAttribute('role', 'group');
    menu.setAttribute('aria-label', t('lang.menu', 'Interface language'));
    menu.opener = b;
    var title = document.createElement('p');
    title.className = 'lang-menu-title';
    title.textContent = t('lang.menu', 'Interface language');
    menu.appendChild(title);
    [
      ['en', 'English'],
      ['he', 'עברית'],
    ].forEach(function (pair) {
      var o = document.createElement('button');
      o.type = 'button';
      o.textContent = pair[1];
      o.lang = pair[0];
      o.setAttribute('aria-pressed', lang === pair[0] ? 'true' : 'false');
      o.addEventListener('click', function () {
        set(pair[0]);
        closeMenu();
        b.focus();
      });
      menu.appendChild(o);
    });
    var r = b.getBoundingClientRect();
    menu.style.top = Math.round(r.bottom + 6) + 'px';
    menu.style.insetInlineEnd = '12px';
    document.body.appendChild(menu);
    b.setAttribute('aria-expanded', 'true');
    menu.querySelector('button[aria-pressed="true"]').focus();
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-lang-toggle],#langToggle');
    if (b) {
      e.preventDefault();
      if (b.hasAttribute('data-lang-menu')) {
        if (menu && menu.opener === b) closeMenu();
        else openMenu(b);
        return;
      }
      set(lang === 'he' ? 'en' : 'he');
      return;
    }
    if (menu && !menu.contains(e.target)) closeMenu();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && menu) {
      var o = menu.opener;
      closeMenu();
      if (o) o.focus();
    }
  });
  window.IYUN_I18N = {
    t: t,
    lang: function () {
      return lang;
    },
    set: set,
    apply: apply,
    tab: function (name) {
      return lang === 'he' ? TABS[name] || name : TAB_EN[name] || name;
    },
  };
  // the script can be loaded after the dom is ready, in which case there is nothing to wait for
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', apply);
  else apply();
})();
