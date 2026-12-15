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
      kind: b.seg ? 'verse' : 'chapter',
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
      var info = c.work === 'Library' ? { title: c.title } : await lib.resolve(c.work, c.title);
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
