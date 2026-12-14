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
    var exact = c.kind === 'daf' || c.kind === 'verse' || (c.kind === 'chapter' && c.complete);
    return { status: exact ? 'exact' : 'section', label: label, candidates: out, message: '' };
  }
  var api = { resolve: resolve };
  root.IYUN_REF = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
