// reads a typed cite for the non-daf books: "Genesis 1:3", "בראשית א:ג", "Psalms 23", "Mishnah Brachot 2", "ירושלמי ברכות א" gives back the book + chapter (+ verse) so search can link straight to book.html?...&ref=<chapter>&seg=<verse> uses the same numbering the book itself uses, nothing is converted (a mishnah chapter is not a daf)
(function (root) {
  'use strict';
  // [catalog name, hebrew name, other english spellings]
  var TANACH = [
    ['Bereishit', 'בראשית', ['Genesis', 'Bereshit', 'Breishis', 'Bereishis']],
    ['Shemot', 'שמות', ['Exodus', 'Shemos']],
    ['Vayikra', 'ויקרא', ['Leviticus']],
    ['Bamidbar', 'במדבר', ['Numbers']],
    ['Devarim', 'דברים', ['Deuteronomy']],
    ['Yehoshua', 'יהושע', ['Joshua']],
    ['Shoftim', 'שופטים', ['Judges']],
    ['Shmuel I', 'שמואל א', ['Shmuel A', 'Samuel I', '1 Samuel', 'I Samuel', 'Shmuel 1']],
    ['Shmuel II', 'שמואל ב', ['Shmuel B', 'Samuel II', '2 Samuel', 'II Samuel', 'Shmuel 2']],
    ['Melachim I', 'מלכים א', ['Melachim A', 'Kings I', '1 Kings', 'I Kings', 'Melachim 1']],
    ['Melachim II', 'מלכים ב', ['Melachim B', 'Kings II', '2 Kings', 'II Kings', 'Melachim 2']],
    ['Yeshayahu', 'ישעיהו', ['ישעיה', 'Isaiah', 'Yeshaya']],
    ['Yirmiyahu', 'ירמיהו', ['ירמיה', 'Jeremiah', 'Yirmiya']],
    ['Yechezkel', 'יחזקאל', ['Ezekiel']],
    ['Hoshea', 'הושע', ['Hosea']],
    ['Yoel', 'יואל', ['Joel']],
    ['Amos', 'עמוס', []],
    ['Ovadiah', 'עובדיה', ['Obadiah', 'Ovadia']],
    ['Yonah', 'יונה', ['Jonah']],
    ['Michah', 'מיכה', ['Micah']],
    ['Nachum', 'נחום', ['Nahum']],
    ['Chavakuk', 'חבקוק', ['Habakkuk']],
    ['Tzefaniah', 'צפניה', ['Zephaniah', 'Tzefania']],
    ['Chaggai', 'חגי', ['Haggai']],
    ['Zechariah', 'זכריה', ['Zekharia', 'Zecharia']],
    ['Malachi', 'מלאכי', []],
    ['Tehillim', 'תהילים', ['תהלים', 'Psalms', 'Psalm', 'Tehilim']],
    ['Mishlei', 'משלי', ['Proverbs']],
    ['Iyov', 'איוב', ['Job']],
    ['Shir Hashirim', 'שיר השירים', ['Song of Songs', 'Song of Solomon']],
    ['Ruth', 'רות', ['Rus']],
    ['Eicha', 'איכה', ['Lamentations', 'Eichah']],
    ['Kohelet', 'קהלת', ['Ecclesiastes', 'Koheles']],
    ['Esther', 'אסתר', []],
    ['Daniel', 'דניאל', []],
    ['Ezra', 'עזרא', []],
    ['Nechemiah', 'נחמיה', ['Nehemiah']],
    ['Divrei Hayamim I', 'דברי הימים א', ['Divrei Hayamim A', 'Chronicles I', '1 Chronicles', 'I Chronicles']],
    ['Divrei Hayamim II', 'דברי הימים ב', ['Divrei Hayamim B', 'Chronicles II', '2 Chronicles', 'II Chronicles']],
  ];
  // hebrew names for mishnah / yerushalmi tractates that are not a bavli tractate (those come from daf-jump)
  var SEDER_ONLY = [
    ['Peah', 'פאה', []],
    ['Demai', 'דמאי', []],
    ['Kilayim', 'כלאים', ['Kilaim']],
    ['Sheviit', 'שביעית', ["Shevi'it", 'Sheviis']],
    ['Terumot', 'תרומות', ['Terumos']],
    ['Maaserot', 'מעשרות', ["Ma'aserot", "Ma'asrot", 'Maasros']],
    ['Maaser Sheni', 'מעשר שני', ["Ma'aser Sheni"]],
    ['Challah', 'חלה', ['Chalah']],
    ['Orlah', 'ערלה', []],
    ['Bikkurim', 'ביכורים', ['Bikurim']],
    ['Shekalim', 'שקלים', []],
    ['Eduyot', 'עדיות', ['Eduyos']],
    ['Pirkei Avot', 'אבות', ['Avot', 'Pirkei Avos', 'Avos', 'Ethics of the Fathers']],
    ['Middot', 'מדות', ['Midos', 'Midot', 'מידות']],
    ['Kinnim', 'קינים', []],
    ['Kelim', 'כלים', ['Keilim']],
    ['Ohalot', 'אהלות', ['Oholot', 'Ohalos']],
    ['Negaim', 'נגעים', []],
    ['Parah', 'פרה', []],
    ['Tahorot', 'טהרות', ['Taharos']],
    ['Mikvaot', 'מקוואות', ['Mikvaos', 'Mikvot']],
    ['Machshirin', 'מכשירין', []],
    ['Zavim', 'זבים', []],
    ['Tevul Yom', 'טבול יום', []],
    ['Yadayim', 'ידים', []],
    ['Oktzin', 'עוקצין', ['Uktzin', 'Oktzim']],
  ];

  function latinKey(s) {
    return String(s)
      .toLowerCase()
      .replace(/\bii\b/g, '2')
      .replace(/\bi\b/g, '1')
      .replace(/[^a-z0-9]/g, '')
      .replace(/kh/g, 'ch')
      .replace(/([a-z])\1+/g, '$1')
      .replace(/h$/, '');
  }
  function hebrewKey(s) {
    return String(s)
      .replace(/[֑-ׇ]/g, '')
      .replace(/[^א-ת]/g, '');
  }
  var VALUES = {
    א: 1,
    ב: 2,
    ג: 3,
    ד: 4,
    ה: 5,
    ו: 6,
    ז: 7,
    ח: 8,
    ט: 9,
    י: 10,
    כ: 20,
    ך: 20,
    ל: 30,
    מ: 40,
    ם: 40,
    נ: 50,
    ן: 50,
    ס: 60,
    ע: 70,
    פ: 80,
    ף: 80,
    צ: 90,
    ץ: 90,
    ק: 100,
    ר: 200,
    ש: 300,
    ת: 400,
  };
  function numeral(s) {
    var t = String(s).trim();
    if (/^\d{1,3}$/.test(t)) return +t;
    var letters = t.replace(/[^א-ת]/g, '');
    if (!letters || letters.length > 4 || /[^א-ת"'״׳.]/.test(t)) return null;
    var n = 0;
    for (var i = 0; i < letters.length; i++) n += VALUES[letters.charAt(i)] || 0;
    return n || null;
  }

  var TABLES = {};
  function table(list, cat) {
    var by = {};
    list.forEach(function (t) {
      by[latinKey(t[0])] = t[0];
      by['he:' + hebrewKey(t[1])] = t[0];
      t[2].forEach(function (a) {
        by[/[א-ת]/.test(a) ? 'he:' + hebrewKey(a) : latinKey(a)] = t[0];
      });
    });
    TABLES[cat] = by;
  }
  table(TANACH, 'Tanach');
  table(SEDER_ONLY, 'seder');

  var CATEGORY_WORDS = [
    [/^(talmud\s+)?yerushalmi\s+/i, 'Talmud Yerushalmi'],
    [/^ירושלמי\s+/, 'Talmud Yerushalmi'],
    [/^mishn(a|ah|ayot)\s+/i, 'Mishnah'],
    [/^משנה\s+/, 'Mishnah'],
    [/^tanach\s+|^tanakh\s+/i, 'Tanach'],
    [/^תנ["״]?ך\s+/, 'Tanach'],
  ];

  // names the catalog has for a seder category, matched against what was typed
  function lookupName(typed, cat, catalog, jump) {
    var he = /[א-ת]/.test(typed);
    var key = he ? 'he:' + hebrewKey(typed) : latinKey(typed);
    if (!key || key === 'he:') return null;
    if (cat === 'Tanach') return TABLES.Tanach[key] || null;
    var names = [];
    (catalog[cat] || []).forEach(function (g) {
      names = names.concat(g.books);
    });
    if (TABLES.seder[key]) {
      var s = TABLES.seder[key];
      var direct = names.filter(function (n) {
        return latinKey(n) === latinKey(s);
      })[0];
      if (direct) return direct;
    }
    // bavli tractates: "Berachos", "ברכות" -> berakhot, then whichever catalog name resolves to it
    var canon = jump && jump.resolveTractate(typed);
    if (canon)
      return (
        names.filter(function (n) {
          return jump.resolveTractate(n) === canon;
        })[0] || null
      );
    return (
      names.filter(function (n) {
        return latinKey(n) === key;
      })[0] || null
    );
  }
  function groupOf(catalog, cat, name) {
    var hit = (catalog[cat] || []).filter(function (g) {
      return g.books.indexOf(name) >= 0;
    })[0];
    return hit ? hit.group : '';
  }

  // null when it is not a cite we understand, { name, category, group, ref, seg } otherwise
  function parseBookCite(input, catalog, jump) {
    var raw = String(input || '')
      .trim()
      .replace(/\s+/g, ' ');
    if (!raw || !catalog) return null;
    var explicit = null;
    CATEGORY_WORDS.some(function (c) {
      if (c[0].test(raw)) {
        explicit = c[1];
        raw = raw.replace(c[0], '');
        return true;
      }
      return false;
    });
    // the last word is the chapter ("1", "א") or chapter:verse ("1:3", "א:ג"), everything before it is the book name
    var words = raw.split(' ');
    var cats = explicit ? [explicit] : ['Tanach', 'Mishnah'];
    for (var k = words.length - 1; k >= 1; k--) {
      var tail = words.slice(k).join(' ');
      var loc = /^([^\s:.]+)(?:[:.]([^\s:.]+))?$/.exec(tail);
      // "בראשית א א" is chapter then verse. only in tanach: "ברכות ב א" already means the daf
      var spaced = !loc && /^([^\s:.]+) ([^\s:.]+)$/.exec(tail);
      if (spaced) loc = spaced;
      if (!loc) continue;
      // "46a" and "10b" are dapim, not chapters
      if (/\d[ab]$/i.test(loc[1])) continue;
      var ch = numeral(loc[1]),
        vs = loc[2] ? numeral(loc[2]) : null;
      if (!ch || (loc[2] && !vs)) continue;
      if (ch > 150) continue; // no chapter runs that long (Tehillim is the longest at 150)
      var typedName = words.slice(0, k).join(' ');
      for (var i = 0; i < cats.length; i++) {
        if (spaced && cats[i] !== 'Tanach') continue;
        var name = lookupName(typedName, cats[i], catalog, jump);
        // mishnah and yerushalmi chapters stop well before 40 (kelim has 30), so "ברכות מו" is a daf, not a chapter
        if (name && cats[i] !== 'Tanach' && ch > 40) continue;
        if (name)
          return {
            name: name,
            category: cats[i],
            group: groupOf(catalog, cats[i], name),
            ref: String(ch),
            seg: vs ? String(vs) : '',
          };
      }
    }
    return null;
  }

  // display metadata only, the original calendar reference and link remain the source of truth
  function dailyHebrew(text, volumes) {
    const match = /^(.+?) (\d[\d:–-]*[ab]?)$/.exec(String(text || '').replace(/, verses /, ':').replace(' to ', '–'));
    if (!match) return '';
    const name = match[1], number = match[2];
    // the catalog supplies shulchan arukh, the section names and tanya, the arukh title is in the master inventory
    const names = {
      'Shulchan Arukh, Orach Chayim': 'שולחן ערוך אורח חיים',
      'Arukh HaShulchan, Orach Chaim': 'ערוך השולחן, אורח חיים',
      "Arukh HaShulchan, Yoreh De'ah": 'ערוך השולחן, יורה דעה',
    };
    let label = Object.hasOwn(names, name) ? names[name] : '';
    if (name.startsWith('Mishneh Torah, ')) label = volumes?.[name] || '';
    const part = /^Tanya, Part (I|II|III|IV|V); (.+)$/.exec(name);
    if (part) {
      const sub = part[2].split(', ')[1];
      label = 'תניא · ' + part[1] + (sub ? ' · ' + sub : '') + ' ·';
    }
    const short = name.replace(/^(Mishnah |Jerusalem Talmud )/, '');
    const key = latinKey(short);
    const lookup = TABLES.seder[key] || TABLES.Tanach[key];
    const record = SEDER_ONLY.concat(TANACH).find(t => t[0] === lookup);
    const jump = root.IYUN_DAF_JUMP;
    const tractate = jump?.resolveTractate(short);
    label ||= record?.[1] || jump?.tractates.find(t => t.name === tractate)?.he;
    if (!label) return '';
    const prefix = name.startsWith('Mishnah ') ? 'משנה ' : name.startsWith('Jerusalem Talmud ') ? 'ירושלמי ' : '';
    return prefix + label + ' ' + number;
  }
  root.IYUN_BOOK_CITE = { parseBookCite: parseBookCite, numeral: numeral, dailyHebrew };
  if (typeof module === 'object' && module.exports) module.exports = root.IYUN_BOOK_CITE;
})(typeof window !== 'undefined' ? window : globalThis);
