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
        (b.seg ? '&seg=' + enc(b.seg) : ''),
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
        m = new RegExp('^' + w.replace(/ /g, '\\s+') + '(?:\\s+on)?\\s+(.+)$').exec(lower);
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
  // the places a commentator's cite can open, [] when the rest is not a cite or the library has no such commentary
  function commentaryCandidates(split, ctx, J, B) {
    var out = [];
    var d = J.parseDafJump(split.rest, { tractates: ctx.tractates, current: ctx.current });
    if (d && !d.error) {
      var bare = !/[\s\d]/.test(split.rest.replace(/["'.״׳]/g, '')) || J.resolveTractate(split.rest) === d.tractate;
      if (split.onPage) {
        var c = dafCandidate(d, bare);
        c.layer = split.who;
        c.ref = split.who + ', ' + c.ref;
        out.push(c);
      } else if (!bare) {
        var t = split.who + ' on ' + d.tractate;
        if (hasBook(ctx, t))
          out.push({
            work: 'Commentary', kind: 'daf', title: t, ref: t + ' ' + d.daf, verified: false,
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
          ref: title + (withChapter ? ' ' + b.ref : ''), complete: withChapter, section: withChapter ? String(b.ref) : '',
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
      var bare =
        !/[\s\d]/.test(text.replace(/["'.״׳]/g, '')) || J.resolveTractate(text) === d.tractate;
      out.push(dafCandidate(d, bare));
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
            var typed = title.toLowerCase();
            var matches = Object.keys(books).filter(function (name) {
              return name.toLowerCase() === typed;
            });
            if (!matches.length && root.IYUN_DISPLAY && root.IYUN_DISPLAY.names) {
              matches = Object.keys(books).filter(function (name) {
                return root.IYUN_DISPLAY.names(name).some(function (alias) { return alias.toLowerCase() === typed; });
              });
            }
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
    // Folio numbering is not interchangeable with a Yerushalmi perek/halachah citation.
    if (c.work === 'Talmud Yerushalmi') return unavailable('This Yerushalmi chapter or halachah is not mapped to the reader edition.');
    try {
      var info = c.work === 'Library' || c.work === 'Commentary' ? { title: c.title } : await lib.resolve(c.work, c.title);
      if (!info || !info.title || info.collection) return unavailable('The exact edition is not available.');
      var record = await lib.book(info.title);
      var item = (record.outline || []).find(function (o) { return String(o.id) === c.section; });
      if (!item) return unavailable('This edition has no section ' + c.section + '.');
      if (c.segment != null) {
        var section = await lib.section(record, item);
        var count = (section.he || []).length || (section.en || []).length;
        if (!Number.isInteger(c.segment) || c.segment < 1 || c.segment > count)
          return unavailable('This section has no line or verse ' + c.segment + '.');
      }
      c.verified = true;
      c.edition = info.title;
      return { status: c.complete ? 'exact' : 'section', label: result.label, candidates: [c], message: '' };
    } catch (e) {
      return unavailable('The edition could not be checked. Try again when connected.');
    }
  }
  var api = { resolve: resolve, verify: verify };
  root.IYUN_REF = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
