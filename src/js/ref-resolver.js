// one contract for typed references (fnd-04): resolve('berachot 2') returns { status, label, candidates, message }, it wraps the existing parsers (daf-jump.js for dapim, book-cite.js for chapters and verses) and never guesses, exact means one candidate that names a complete unit (a daf with its amud, a verse, a chapter of a mishnah or talmud yerushalmi tractate), section means one candidate that is only a container (a tractate, a chapter of tanach with no verse) and the reader opens its start, ambiguous means more than one reading ('berachot 2' is bavli daf 2a or mishnah chapter 2) so all are returned and the caller asks the person, unavailable means the text names a place that does not exist or is not in the library, message says why, and label keeps exactly what was typed so a saved reference never loses its original wording, pure: no network, no dom, ctx is { catalog, tractates (names the library has, optional), current (the tractate on screen for a bare '10b', optional) }
(function (root) {
  'use strict';
  function enc(s) {
    return encodeURIComponent(s);
  }
  function dafCandidate(d, bare) {
    return {
      work: 'Talmud Bavli',
      kind: bare ? 'tractate' : 'daf',
      title: d.tractate,
      daf: d.daf,
      ref: d.tractate + ' ' + d.daf,
      url: 'gemara.html?tractate=' + enc(d.tractate) + '&daf=' + enc(d.daf),
    };
  }
  function bookCandidate(b) {
    var complete = b.seg || b.category !== 'Tanach';
    return {
      work: b.category,
      // a numbered line is a verse in tanach, a mishnah in the mishnah and a halakhah in the yerushalmi
      kind: !b.seg ? 'chapter' : b.category === 'Mishnah' ? 'mishnah' : b.category === 'Talmud Yerushalmi' ? 'halakhah' : 'verse',
      title: b.name,
      ref: b.name + ' ' + b.ref + (b.seg ? ':' + b.seg : ''),
      complete: !!complete,
      section: String(b.ref),
      segment: b.seg ? Number(b.seg) : null,
      verified: false,
      url:
        'book.html?name=' +
        enc(b.name) +
        '&category=' +
        enc(b.category) +
        '&group=' +
        enc(b.group || '') +
        '&ref=' +
        enc(b.ref) +
        // a chapter of the yerushalmi is divided into halachos, and those into lines, so its second number is not a line
        (b.seg ? (b.category === 'Talmud Yerushalmi' ? '&halakhah=' : '&seg=') + enc(b.seg) : ''),
    };
  }
  // a commentator's name typed before a cite ("tosafot berakhot 2a", "rashi bereishit 1", "רש"י בראשית א") names that commentary on the place, on the daf rashi and tosafot are printed beside the gemara so the daf itself opens, any other commentator opens "<name> on <tractate or book>" in the book reader, [canonical, english spellings, hebrew spellings, on the daf page]
  var COMMENTATORS = [
    ['Rashi', ['rashi'], ['רשי'], true],
    ['Tosafot', ['tosafot', 'tosafos', 'tosfos', 'tosafoth', 'tosfot'], ['תוספות', 'תוס'], true],
    ['Ramban', ['ramban', 'nachmanides'], ['רמבן'], false],
    ['Ibn Ezra', ['ibn ezra', 'even ezra'], ['אבן עזרא', 'אבע'], false],
    ['Rashbam', ['rashbam'], ['רשבם'], false],
    ['Sforno', ['sforno', 'seforno'], ['ספורנו'], false],
    ['Radak', ['radak'], ['רדק'], false],
    ['Ralbag', ['ralbag'], ['רלבג'], false],
    ['Malbim', ['malbim'], ['מלבים'], false],
    ['Or HaChaim', ['or hachaim', 'ohr hachaim', 'or hachayim', 'ohr hachayim'], ['אור החיים'], false],
    ['Kli Yakar', ['kli yakar', 'keli yakar'], ['כלי יקר'], false],
    ['Metzudat David', ['metzudat david', 'metzudos dovid', 'metzudat dovid'], ['מצודת דוד'], false],
    ['Rashba', ['rashba'], ['רשבא'], false],
    ['Ritva', ['ritva'], ['ריטבא'], false],
    // the rosh and the rif are laid out by rif pages, not vilna dapim, so they are left out here
  ];
  // the english titles the library uses after "<commentator> on", by the catalog's tanach names
  var TANACH_EN = {
    Bereishit: 'Genesis', Shemot: 'Exodus', Vayikra: 'Leviticus', Bamidbar: 'Numbers', Devarim: 'Deuteronomy',
    Yehoshua: 'Joshua', Shoftim: 'Judges', 'Shmuel I': 'I Samuel', 'Shmuel II': 'II Samuel', 'Melachim I': 'I Kings',
    'Melachim II': 'II Kings', Yeshayahu: 'Isaiah', Yirmiyahu: 'Jeremiah', Yechezkel: 'Ezekiel', Hoshea: 'Hosea',
    Yoel: 'Joel', Amos: 'Amos', Ovadiah: 'Obadiah', Yonah: 'Jonah', Michah: 'Micah', Nachum: 'Nahum',
    Chavakuk: 'Habakkuk', Tzefaniah: 'Zephaniah', Chaggai: 'Haggai', Zechariah: 'Zechariah', Malachi: 'Malachi',
    Tehillim: 'Psalms', Mishlei: 'Proverbs', Iyov: 'Job', 'Shir Hashirim': 'Song of Songs', Ruth: 'Ruth',
    Eicha: 'Lamentations', Kohelet: 'Ecclesiastes', Esther: 'Esther', Daniel: 'Daniel', Ezra: 'Ezra',
    Nechemiah: 'Nehemiah', 'Divrei Hayamim I': 'I Chronicles', 'Divrei Hayamim II': 'II Chronicles',
  };
  // -> { who, onPage, rest } when the text starts with a commentator's name and has more after it, else null
  function splitCommentator(text) {
    var lower = text.toLowerCase();
    var heb = text.replace(/[֑-ׇ]/g, '').replace(/["'׳״’]/g, '');
    for (var i = 0; i < COMMENTATORS.length; i++) {
      var c = COMMENTATORS[i];
      var m = null;
      c[1].some(function (w) {
        m = new RegExp('^' + w.replace(/ /g, '\\s+') + '(?:\\s+(?:on|to))?\\s+(.+)$').exec(lower);
        return m;
      });
      if (m) return { who: c[0], onPage: c[3], rest: text.slice(text.length - m[1].length) };
      c[2].some(function (w) {
        m = new RegExp('^' + w + '(?:\\s+על)?\\s+(.+)$').exec(heb);
        return m;
      });
      // the hebrew test ran on the text without quote marks, so the rest is taken from that same text
      if (m) return { who: c[0], onPage: c[3], rest: m[1] };
    }
    return null;
  }
  function hasBook(ctx, title) {
    return !ctx.books || Object.prototype.hasOwnProperty.call(ctx.books, title);
  }
  // is this the name of a masechta with no daf after it, the names are compared without digits or doubled letters, so "bava metzia 2a" would pass for the name alone
  function nameOnly(text, tractate, J) {
    return !/[\s\d]/.test(text.replace(/["'.״׳]/g, '')) || (!/\d/.test(text) && J.resolveTractate(text) === tractate);
  }
  // the places a commentator's cite can open, [] when the rest is not a cite or the library has no such commentary
  function commentaryCandidates(split, ctx, J, B) {
    var out = [];
    var d = J.parseDafJump(split.rest, { tractates: ctx.tractates, current: ctx.current });
    if (d && !d.error) {
      var bare = nameOnly(split.rest, d.tractate, J);
      if (split.onPage) {
        var c = dafCandidate(d, bare);
        c.layer = split.who;
        c.ref = split.who + ', ' + c.ref;
        out.push(c);
      } else if (!bare) {
        var t = split.who + ' on ' + d.tractate;
        if (hasBook(ctx, t))
          out.push({
            work: 'Commentary', kind: 'daf', title: t, ref: t + ' ' + d.daf, complete: true, section: d.daf, segment: null, verified: false,
            url: 'book.html?name=' + enc(t) + '&category=Talmud&ref=' + enc(d.daf),
          });
      }
    }
    // a tanach book with or without a chapter: "rashi bereishit 1", "ramban bereishit"
    var withChapter = /\s(\d{1,3}|[א-ת"'״׳]{1,5})([:.]\S+)?$/.test(split.rest);
    var b = B.parseBookCite(withChapter ? split.rest : split.rest + ' 1', { Tanach: [] }, J);
    if (b && b.category === 'Tanach' && TANACH_EN[b.name]) {
      var title = split.who + ' on ' + TANACH_EN[b.name];
      if (hasBook(ctx, title)) {
        // a commentary's lines are its comments, not verses, so a typed verse opens the chapter and says so
        out.push({
          work: 'Commentary', kind: !withChapter ? 'book' : 'chapter', title: title,
          ref: title + (withChapter ? ' ' + b.ref : ''), complete: withChapter && !b.seg, section: withChapter ? String(b.ref) : '',
          segment: null, verified: false, verse: b.seg ? Number(b.seg) : null,
          url: 'book.html?name=' + enc(title) + '&category=Library' + (withChapter ? '&ref=' + enc(b.ref) : ''),
        });
      }
    }
    return out;
  }
  function resolve(input, ctx) {
    ctx = ctx || {};
    var label = String(input == null ? '' : input);
    var text = label.trim();
    var J = root.IYUN_DAF_JUMP,
      B = root.IYUN_BOOK_CITE;
    if (!text)
      return {
        status: 'unavailable',
        label: label,
        candidates: [],
        message: 'Nothing to look up.',
      };
    if (!J || !B)
      return {
        status: 'unavailable',
        label: label,
        candidates: [],
        message: 'The reference parsers are not loaded.',
      };
    var split = splitCommentator(text);
    if (split) {
      var cc = commentaryCandidates(split, ctx, J, B);
      if (cc.length > 1)
        return { status: 'ambiguous', label: label, candidates: cc, message: 'More than one text matches "' + text + '".' };
      if (cc.length === 1) {
        var one = cc[0];
        if (one.work === 'Talmud Bavli')
          return { status: one.kind === 'daf' ? 'exact' : 'section', label: label, candidates: cc, message: '' };
        return { status: one.kind === 'book' ? 'section' : 'unverified', label: label, candidates: cc, message: one.kind === 'book' ? '' : 'Title recognized; the exact location has not been checked against the edition.' };
      }
    }
    var d = J.parseDafJump(text, { tractates: ctx.tractates, current: ctx.current });
    var b = B.parseBookCite(text, ctx.catalog || root.IYUN_CATALOG, J);
    var out = [];
    if (d && d.error) {
      // a daf outside the tractate's range is a reading that does not exist; a book reading, if any, still stands
      if (!b) return { status: 'unavailable', label: label, candidates: [], message: d.error };
      d = null;
    }
    if (d) {
      // a typed tractate name alone (no daf) opens its first daf: that is a container, not a place the person named
      out.push(dafCandidate(d, nameOnly(text, d.tractate, J)));
    }
    if (b) out.push(bookCandidate(b));
    if (!out.length)
      return {
        status: 'unavailable',
        label: label,
        candidates: [],
        message: 'No matching text in the library for "' + text + '".',
      };
    if (out.length > 1)
      return {
        status: 'ambiguous',
        label: label,
        candidates: out,
        message: 'More than one text matches "' + text + '".',
      };
    var c = out[0];
    if (c.work !== 'Talmud Bavli')
      return { status: 'unverified', label: label, candidates: out, message: 'Title recognized; the exact location has not been checked against the edition.' };
    return { status: c.kind === 'daf' ? 'exact' : 'section', label: label, candidates: out, message: '' };
  }
  // spelling-blind the way the header search is (site.js): quote marks, kh and ch, doubled letters
  function looseTitle(t) {
    return String(t).toLowerCase().replace(/[\u0591-\u05C7'"\u2019\u05F3\u05F4]/g, '').replace(/kh/g, 'ch').replace(/([a-z])\1+/g, '$1').replace(/[^a-z0-9\u05D0-\u05EA]/g, '');
  }
  // the library titles a typed name stands for: the title itself, then the title in another case, then any name the site shows or knows it by ("Rashi on Bereishis" is Rashi on Genesis), more than one is for the caller to ask about
  function titles(typed, all) {
    typed = String(typed || '').trim().replace(/\s+/g, ' ');
    if (!typed) return [];
    if (all.indexOf(typed) >= 0) return [typed];
    var low = typed.toLowerCase(),
      hit = all.filter(function (name) { return name.toLowerCase() === low; });
    if (hit.length || !root.IYUN_DISPLAY || !root.IYUN_DISPLAY.names) return hit;
    hit = all.filter(function (name) {
      return root.IYUN_DISPLAY.names(name).some(function (alias) { return alias.toLowerCase() === low; });
    });
    if (hit.length) return hit;
    // the author's name can be spelled both ways too (Tosafos on Brachos), so the shown titles are compared last
    var loose = looseTitle(root.IYUN_DISPLAY.title(typed));
    return loose ? all.filter(function (name) { return looseTitle(root.IYUN_DISPLAY.title(name)) === loose; }) : [];
  }
  // Resolve against the actual available edition, not generic numeric bounds.
  async function verify(input, ctx) {
    ctx = ctx || {};
    var result = resolve(input, ctx), lib = ctx.library || root.IYUN_LIB;
    // Exact indexed titles can cover works outside the hand-written citation catalog.
    // Never infer a named section or convert between numbering systems.
    if (result.status === 'unavailable' && lib && typeof lib.load === 'function') {
      var match = /^(.+?)\s+(\d{1,4})(?::(\d{1,5}))?$/.exec(result.label.trim());
      if (match) {
        try {
          var index = await lib.load(), title = match[1], books = index.books || {};
          if (!Object.prototype.hasOwnProperty.call(books, title)) {
            var matches = titles(title, Object.keys(books));
            if (matches.length > 1) return {status:'ambiguous',label:result.label,candidates:[],message:'More than one indexed edition matches this title. Use the full edition name.'};
            title = matches.length === 1 ? matches[0] : '';
          }
          if (title && !/^(Jerusalem Talmud|Yerushalmi)\b/i.test(title)) {
            result = { status: 'unverified', label: result.label, candidates: [bookCandidate({
              name: title, category: 'Library', ref: match[2], seg: match[3] || null
            })], message: 'Checking indexed edition.' };
          }
        } catch (e) { return result; }
      }
    }
    if (result.status !== 'unverified') return result;
    var c = result.candidates[0];
    function unavailable(message) {
      return { status: 'unavailable', label: result.label, candidates: [], message: message };
    }
    if (!lib) return result;
    try {
      var info = c.work === 'Library' || c.work === 'Commentary' ? { title: c.title } : await lib.resolve(c.work, c.title);
      if (!info || !info.title || info.collection) return unavailable('The exact edition is not available.');
      // a commentary the library does not have is a fact about the library, not about the connection
      var have = c.work === 'Commentary' && typeof lib.load === 'function' ? (await lib.load()).books : null;
      if (have && !Object.prototype.hasOwnProperty.call(have, info.title)) {
        // the ralbag is "Ralbag Ruth" on two books, and the ramban on shas is "Chiddushei Ramban on Bava Metzia"
        var filed = [c.title.replace(' on ', ' '), 'Chiddushei ' + c.title].filter(function (t) { return Object.prototype.hasOwnProperty.call(have, t); })[0];
        if (!filed) return unavailable('"' + c.title + '" is not in the library.');
        c.url = c.url.replace('name=' + enc(c.title) + '&', 'name=' + enc(filed) + '&');
        c.ref = c.ref.replace(c.title, filed);
        c.title = info.title = filed;
      }
      var record = await lib.book(info.title);
      var yerushalmi = c.work === 'Talmud Yerushalmi',
        ids = (record.outline || []).map(function (o) { return o.id; });
      // the chapters of the yerushalmi are stored as 1a, 1b, 2a
      var item = (record.outline || []).find(function (o) {
        return yerushalmi && lib.chapterOf ? String(lib.chapterOf(info.title, ids, o.id)) === c.section : String(o.id) === c.section;
      });
      // some editions name their chapters "Text, 1", the reader opens a link to chapter 1 there too
      if (!item && !yerushalmi) {
        item = (record.outline || []).find(function (o) { return o.id === 'Text, ' + c.section; });
        if (item) c.section = item.id;
      }
      if (!item) return unavailable('This edition has no section ' + c.section + '.');
      if (c.segment != null) {
        var section = await lib.section(record, item);
        var count = (section.he || []).length || (section.en || []).length;
        if (yerushalmi) {
          if (!lib.lineOf || !lib.lineOf(section.starts, String(c.segment))) return unavailable('This chapter has no halachah ' + c.segment + '.');
        } else if (!Number.isInteger(c.segment) || c.segment < 1 || c.segment > count)
          return unavailable('This section has no line or verse ' + c.segment + '.');
      }
      if (yerushalmi) {
        c.section = String(item.id);
        // the lines of the halachah, for a check of the words in it
        if (c.segment != null) c.lines = [section.starts[c.segment - 1], section.starts[c.segment]];
      }
      c.verified = true;
      c.edition = info.title;
      return { status: c.complete ? 'exact' : 'section', label: result.label, candidates: [c], message: '' };
    } catch (e) {
      return unavailable('The edition could not be checked. Try again when connected.');
    }
  }
  // the weekly torah portions and where each one starts, so typing vayigash or ויגש opens bereishit 44:18 (portions named like their book are left to the book itself)
  var PARASHOT = [
    ['Noach', 'Bereishit', 6, 9, ['Noah'], 'נח'],
    ['Lech Lecha', 'Bereishit', 12, 1, ['Lech-Lecha', 'Lekh Lekha'], 'לך לך'],
    ['Vayera', 'Bereishit', 18, 1, ['Vayeira'], 'וירא'],
    ['Chayei Sara', 'Bereishit', 23, 1, ['Chayei Sarah', 'Chaye Sarah'], 'חיי שרה'],
    ['Toldot', 'Bereishit', 25, 19, ['Toldos', 'Toledot'], 'תולדות'],
    ['Vayetzei', 'Bereishit', 28, 10, ['Vayeitzei', 'Vayetze'], 'ויצא'],
    ['Vayishlach', 'Bereishit', 32, 4, [], 'וישלח'],
    ['Vayeshev', 'Bereishit', 37, 1, ['Vayeishev'], 'וישב'],
    ['Miketz', 'Bereishit', 41, 1, ['Mikeitz', 'Mikketz'], 'מקץ'],
    ['Vayigash', 'Bereishit', 44, 18, [], 'ויגש'],
    ['Vayechi', 'Bereishit', 47, 28, ['Vayichi', 'Vaychi'], 'ויחי'],
    ['Vaera', 'Shemot', 6, 2, ["Va'eira", 'Vaeira'], 'וארא'],
    ['Bo', 'Shemot', 10, 1, [], 'בא'],
    ['Beshalach', 'Shemot', 13, 17, ['Beshalach', 'Beshallach'], 'בשלח'],
    ['Yitro', 'Shemot', 18, 1, ['Yisro', 'Jethro'], 'יתרו'],
    ['Mishpatim', 'Shemot', 21, 1, [], 'משפטים'],
    ['Terumah', 'Shemot', 25, 1, ['Teruma'], 'תרומה'],
    ['Tetzaveh', 'Shemot', 27, 20, ['Tetzave'], 'תצוה'],
    ['Ki Tisa', 'Shemot', 30, 11, ['Ki Sisa', 'Ki Tissa'], 'כי תשא'],
    ['Vayakhel', 'Shemot', 35, 1, [], 'ויקהל'],
    ['Pekudei', 'Shemot', 38, 21, ['Pekudey', 'Pikudei'], 'פקודי'],
    ['Tzav', 'Vayikra', 6, 1, ['Tsav'], 'צו'],
    ['Shemini', 'Vayikra', 9, 1, ['Shmini'], 'שמיני'],
    ['Tazria', 'Vayikra', 12, 1, ['Sazria'], 'תזריע'],
    ['Metzora', 'Vayikra', 14, 1, ['Metsora'], 'מצורע'],
    ['Acharei Mot', 'Vayikra', 16, 1, ['Achrei Mot', 'Acharei Mos', 'Achrei Mos'], 'אחרי מות'],
    ['Kedoshim', 'Vayikra', 19, 1, [], 'קדושים'],
    ['Emor', 'Vayikra', 21, 1, [], 'אמור'],
    ['Behar', 'Vayikra', 25, 1, [], 'בהר'],
    ['Bechukotai', 'Vayikra', 26, 3, ['Bechukosai', 'Bechukotay', 'בחקתי'], 'בחוקותי'],
    ['Nasso', 'Bamidbar', 4, 21, ['Naso'], 'נשא'],
    ["Beha'alotcha", 'Bamidbar', 8, 1, ['Behaalotcha', 'Behaaloscha', "Beha'aloscha"], 'בהעלותך'],
    ["Sh'lach", 'Bamidbar', 13, 1, ['Shelach', 'Shlach', 'Shelach Lecha'], 'שלח'],
    ['Korach', 'Bamidbar', 16, 1, ['Korah'], 'קרח'],
    ['Chukat', 'Bamidbar', 19, 1, ['Chukas', 'Chukkat'], 'חקת'],
    ['Balak', 'Bamidbar', 22, 2, [], 'בלק'],
    ['Pinchas', 'Bamidbar', 25, 10, ['Pinehas'], 'פינחס'],
    ['Matot', 'Bamidbar', 30, 2, ['Matos', 'Mattot'], 'מטות'],
    ['Masei', 'Bamidbar', 33, 1, ["Mas'ei", 'Masey'], 'מסעי'],
    ['Vaetchanan', 'Devarim', 3, 23, ["Va'etchanan", 'Vaeschanan'], 'ואתחנן'],
    ['Eikev', 'Devarim', 7, 12, ['Ekev', 'Eikev'], 'עקב'],
    ["Re'eh", 'Devarim', 11, 26, ['Reeh', 'Re’eh'], 'ראה'],
    // shoftim is also the book of judges, so this portion needs parashat in front
    ['Shoftim', 'Devarim', 16, 18, ['Shofetim'], 'שופטים', true],
    ['Ki Teitzei', 'Devarim', 21, 10, ['Ki Seitzei', 'Ki Tetze', 'Ki Teitze'], 'כי תצא'],
    ['Ki Tavo', 'Devarim', 26, 1, ['Ki Savo'], 'כי תבוא'],
    ['Nitzavim', 'Devarim', 29, 9, ['Nitsavim'], 'נצבים'],
    ['Vayeilech', 'Devarim', 31, 1, ['Vayelech'], 'וילך'],
    ["Ha'Azinu", 'Devarim', 32, 1, ['Haazinu', "Ha'azinu"], 'האזינו'],
    ["V'Zot HaBerachah", 'Devarim', 33, 1, ['Vezot Haberakhah', 'Vezos Habracha', 'Zos Habracha'], 'וזאת הברכה'],
  ];
  var PARASHA_PREFIX = /^(parashat|parashas|parshat|parshas|parasha|parsha|פרשת)\s+/i;
  function parashaKey(t) {
    return String(t || '')
      .toLowerCase()
      .replace(/[\u0591-\u05C7]/g, '')
      .trim()
      .replace(PARASHA_PREFIX, '')
      .replace(/[^a-z\u05D0-\u05EA]/g, '');
  }
  var parashaIndex = null;
  // the portion typed, with or without parashat in front, or null
  function parasha(text) {
    if (!parashaIndex) {
      parashaIndex = Object.create(null);
      PARASHOT.forEach(function (p) {
        [p[0], p[5]].concat(p[4]).forEach(function (n) {
          parashaIndex[parashaKey(n)] = p;
        });
      });
    }
    // a number after the name is a chapter, not a portion
    if (/\d/.test(String(text || ''))) return null;
    var p = parashaIndex[parashaKey(text)];
    if (p && p[6] && !PARASHA_PREFIX.test(String(text || '').trim())) p = null;
    return p ? { name: p[0], book: p[1], chapter: p[2], verse: p[3], ref: p[1] + ' ' + p[2] + ':' + p[3] } : null;
  }
  function portionHebrew(name) {
    const label = (s) => {
      const p = parasha('Parashat ' + s);
      return p ? PARASHOT.find(row => row[0] === p.name)[5] : root.IYUN_BOOK_CITE?.dailyHebrew(s + ' 1').replace(/ 1$/, '');
    };
    const value = label(name);
    if (value) return value;
    const pair = String(name).split('-').map(label);
    return pair.length === 2 && pair.every(Boolean) ? pair.join('־') : '';
  }
  var api = { resolve: resolve, verify: verify, titles: titles, parasha: parasha, portionHebrew };
  root.IYUN_REF = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
