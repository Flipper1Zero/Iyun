// reads a typed daf like "Shabbat 10a", "Berachot 2b", "שבת י." or "בבא מציעא נט:" and works out the tractate + daf in hebrew a period = amud a and a colon = amud b (thats how its usually written) every bavli tractate w/ a vilna daf is listed below w/ its range, so a daf that doesnt exist gets a real message instead of a blank page
(function (root) {
  'use strict';
  // [name the reader uses, hebrew name, first daf, last daf, other spellings + abbreviations]
  var TRACTATES = [
    ['Berakhot', 'ברכות', '2a', '64a', ['Berachot', 'Brachot', 'Berachos', 'Brachos', 'Brochos']],
    ['Shabbat', 'שבת', '2a', '157b', ['Shabbos', 'Shabbath', 'Shabbes']],
    ['Eruvin', 'עירובין', '2a', '105a', ['Eiruvin', 'Erubin', 'ערובין']],
    ['Pesachim', 'פסחים', '2a', '121b', ['Pesahim', 'Psachim']],
    ['Rosh Hashanah', 'ראש השנה', '2a', '35a', ['Rosh Hashana', 'Rosh Hoshana', 'ר"ה']],
    ['Yoma', 'יומא', '2a', '88a', []],
    [
      'Sukkah',
      'סוכה',
      '2a',
      '56b',
      ['Succah', 'Sukka', 'Succa', 'Sukkos', 'Succos', 'Sukkot', 'סכה'],
    ],
    ['Beitzah', 'ביצה', '2a', '40b', ['Beitza', 'Betzah', 'Beitsah']],
    ['Taanit', 'תענית', '2a', '31a', ['Taanis', "Ta'anit", "Ta'anis"]],
    ['Megillah', 'מגילה', '2a', '32a', ['Megila', 'מגלה']],
    ['Moed Katan', 'מועד קטן', '2a', '29a', ["Mo'ed Katan", 'מו"ק']],
    ['Chagigah', 'חגיגה', '2a', '27a', ['Hagigah', 'Chagiga']],
    ['Yevamot', 'יבמות', '2a', '122b', ['Yevamos', 'Yebamot', 'Yebamoth']],
    ['Ketubot', 'כתובות', '2a', '112b', ['Kesubos', 'Ketubos', 'Ketuboth', 'Kesuvos']],
    ['Nedarim', 'נדרים', '2a', '91b', []],
    ['Nazir', 'נזיר', '2a', '66b', []],
    ['Sotah', 'סוטה', '2a', '49b', ['Sota']],
    ['Gittin', 'גיטין', '2a', '90b', ['Gitin', 'גטין']],
    ['Kiddushin', 'קידושין', '2a', '82b', ['Kidushin', 'קדושין']],
    ['Bava Kamma', 'בבא קמא', '2a', '119b', ['Baba Kamma', 'Bava Kama', 'Baba Kama', 'ב"ק']],
    [
      'Bava Metzia',
      'בבא מציעא',
      '2a',
      '119a',
      ['Baba Metzia', 'Bava Metziah', 'Baba Metziah', 'ב"מ'],
    ],
    ['Bava Batra', 'בבא בתרא', '2a', '176b', ['Baba Batra', 'Bava Basra', 'Baba Basra', 'ב"ב']],
    ['Sanhedrin', 'סנהדרין', '2a', '113b', []],
    ['Makkot', 'מכות', '2a', '24b', ['Makkos', 'Makos', 'Makot']],
    ['Shevuot', 'שבועות', '2a', '49b', ['Shevuos', 'Shvuos', 'Shevuoth']],
    ['Avodah Zarah', 'עבודה זרה', '2a', '76b', ['Avoda Zara', 'Avodah Zara', 'Avoda Zarah', 'ע"ז']],
    ['Horayot', 'הוריות', '2a', '14a', ['Horayos', 'Horiyot']],
    ['Zevachim', 'זבחים', '2a', '120b', ['Zevahim', 'Zebachim']],
    ['Menachot', 'מנחות', '2a', '110a', ['Menachos', 'Menahot']],
    ['Chullin', 'חולין', '2a', '142a', ['Hullin', 'Chulin', 'חלין']],
    ['Bekhorot', 'בכורות', '2a', '61a', ['Bechorot', 'Bechoros', 'Bekhoros']],
    ['Arakhin', 'ערכין', '2a', '34a', ['Arachin', 'Erchin', 'Erkhin']],
    ['Temurah', 'תמורה', '2a', '34a', ['Temura']],
    ['Keritot', 'כריתות', '2a', '28b', ['Kerisos', 'Kerisus', 'Kreisos', 'Krisos']],
    ['Meilah', 'מעילה', '2a', '22a', ["Me'ilah", 'Meila']],
    ['Tamid', 'תמיד', '25b', '33b', []],
    ['Niddah', 'נדה', '2a', '73a', ['Nidah', 'Nida', 'נידה']],
  ];

  // latin names get compared w/o spaces, apostrophes or doubled letters, and kh is read as ch so "Bava Metzia", "bavametzia" and "Bava-Metzia" all match
  function latinKey(s) {
    return String(s)
      .toLowerCase()
      .replace(/[^a-z]/g, '')
      .replace(/kh/g, 'ch')
      .replace(/(.)\1+/g, '$1')
      .replace(/h$/, '');
  }
  // hebrew names get compared w/o nikud, quote marks, spaces or a leading "מסכת"
  function hebrewKey(s) {
    return String(s)
      .replace(/[\u0591-\u05C7]/g, '')
      .replace(/^\s*מסכת\s+/, '')
      .replace(/[^\u05D0-\u05EA]/g, '');
  }
  var BY_KEY = {};
  var INFO = {};
  TRACTATES.forEach(function (t) {
    INFO[t[0]] = { name: t[0], he: t[1], first: t[2], last: t[3] };
    BY_KEY[latinKey(t[0])] = t[0];
    BY_KEY['he:' + hebrewKey(t[1])] = t[0];
    t[4].forEach(function (alias) {
      // hebrew aliases are spellings + abbreviations like ב"ק, they match w/ or w/o the quote mark
      if (/[\u05D0-\u05EA]/.test(alias)) BY_KEY['he:' + hebrewKey(alias)] = t[0];
      else BY_KEY[latinKey(alias)] = t[0];
    });
  });
  // short forms are matched whole: the key below folds doubled letters, so BB would become B
  var SHORT = { bk: 'Bava Kamma', bm: 'Bava Metzia', bb: 'Bava Batra', rh: 'Rosh Hashanah', mk: 'Moed Katan', az: 'Avodah Zarah' };
  function resolveTractate(name) {
    if (!name) return null;
    var short = SHORT[String(name).trim().replace(/[.']/g, '').toLowerCase()];
    if (short) return short;
    if (/[\u05D0-\u05EA]/.test(name)) return BY_KEY['he:' + hebrewKey(name)] || null;
    var key = latinKey(name);
    return key ? BY_KEY[key] || null : null;
  }

  var HEB_VALUES = {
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
  // hebrew numerals just add up (יא is 10 + 1, טו is 9 + 6) so a plain sum works
  function hebrewNumeral(s) {
    var n = 0;
    var letters = String(s).replace(/[^\u05D0-\u05EA]/g, '');
    for (var i = 0; i < letters.length; i++) {
      if (!HEB_VALUES[letters.charAt(i)]) return null;
      n += HEB_VALUES[letters.charAt(i)];
    }
    return n || null;
  }
  function order(daf) {
    var m = /^(\d+)([ab])$/.exec(daf);
    return m ? +m[1] * 2 + (m[2] === 'b' ? 1 : 0) : NaN;
  }

  // what comes after the tractate name: "10a", "10b", "10.", "10:", "י.", "נט:", "ט״ו ע״ב" or "דף י"
  function parseDafPart(text) {
    var s = String(text || '')
      .trim()
      .replace(/^(daf|דף)\s*/i, '')
      .replace(/(\d[ab])\.$/i, '$1'); // "46a." with a full stop after it
    if (!s) return null;
    var m = /^(\d{1,3})\s*([abאב]|[.:])?$/i.exec(s);
    if (m) return +m[1] + amudFrom(m[2]);
    // "מו ע״א", "מו עמוד א", and a bare "מו א" / "מ״ו ב" all work
    m = /^([\u05D0-\u05EA"'״׳]+?)\s*(?:(?:ע["'״׳]?\s*|עמוד\s*|\s)([אב])|([.:]))?$/.exec(s);
    if (m) {
      var num = hebrewNumeral(m[1]);
      if (num) return num + amudFrom(m[2] || m[3]);
    }
    return null;
  }
  function amudFrom(mark) {
    if (!mark) return 'a';
    mark = mark.toLowerCase();
    return mark === 'b' || mark === 'ב' || mark === ':' ? 'b' : 'a';
  }

  // null = not a cite we understand (or a tractate thats not in opts.tractates) otherwise { tractate, daf } and also an error msg if the daf is out of range a bare daf like "10a" uses opts.current, a tractate name on its own goes to its first daf
  function parseDafJump(input, opts) {
    opts = opts || {};
    var known = opts.tractates || [];
    var raw = String(input || '')
      .trim()
      .replace(/\s+/g, ' ')
      .replace(/^([A-Za-z' -]*[A-Za-z])(\d)/, '$1 $2');
    if (!raw) return null;
    var words = raw.split(' ');
    var tractate = null,
      daf = null;
    for (var k = words.length - 1; k >= 1 && !tractate; k--) {
      var name = resolveTractate(words.slice(0, k).join(' '));
      var part = name && parseDafPart(words.slice(k).join(' '));
      if (part) {
        tractate = name;
        daf = part;
      }
    }
    // just a tractate name or abbreviation ("Shabbat", ב"ק) opens its first daf has to come before the bare daf check, b/c otherwise ב"ק reads as a daf number (102a)
    if (!tractate) {
      var only = resolveTractate(raw);
      if (only && INFO[only]) {
        tractate = only;
        daf = INFO[only].first;
      }
    }
    if (!tractate && opts.current) {
      daf = parseDafPart(raw);
      if (daf) tractate = resolveTractate(opts.current) || opts.current;
    }
    if (!tractate || !daf) return null;
    if (known.length && known.indexOf(tractate) < 0) return null;
    var result = { tractate: tractate, daf: daf };
    var info = INFO[tractate];
    if (info && (order(daf) < order(info.first) || order(daf) > order(info.last)))
      result.error =
        tractate +
        ' runs from ' +
        info.first +
        ' to ' +
        info.last +
        ', so there is no ' +
        daf +
        '.';
    return result;
  }

  root.IYUN_DAF_JUMP = {
    parseDafJump: parseDafJump,
    resolveTractate: resolveTractate,
    tractates: TRACTATES.map(function (t) {
      return { name: t[0], he: t[1], first: t[2], last: t[3] };
    }),
  };
})(typeof window !== 'undefined' ? window : globalThis);
