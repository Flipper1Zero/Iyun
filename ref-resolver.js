// one contract for typed references (FND-04): resolve("Berachot 2") -> { status, label, candidates[], message }. It wraps the existing parsers (daf-jump.js for dapim, book-cite.js for chapters and verses) and never guesses:
//   exact       one candidate that names a complete unit (a daf with its amud, a verse, a chapter of a Mishnah or Talmud Yerushalmi tractate)
//   section     one candidate that is only a container (a tractate, a chapter of Tanach with no verse), the reader opens its start
//   ambiguous   more than one reading ("Berachot 2" is Bavli daf 2a or Mishnah chapter 2); all are returned, the caller asks the person
//   unavailable the text names a place that does not exist or is not in the library; `message` says why, `label` keeps exactly what was typed so a saved reference never loses its original wording
// Pure: no network, no DOM. ctx: { catalog, tractates (names the library has, optional), current (the tractate on screen for a bare "10b", optional) }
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
        'book.html?name=' + enc(b.name) + '&category=' + enc(b.category) + '&group=' + enc(b.group || '') + '&ref=' + enc(b.ref) + (b.seg ? '&seg=' + enc(b.seg) : ''),
    };
  }
  function resolve(input, ctx) {
    ctx = ctx || {};
    var label = String(input == null ? '' : input);
    var text = label.trim();
    var J = root.IYUN_DAF_JUMP,
      B = root.IYUN_BOOK_CITE;
    if (!text) return { status: 'unavailable', label: label, candidates: [], message: 'Nothing to look up.' };
    if (!J || !B) return { status: 'unavailable', label: label, candidates: [], message: 'The reference parsers are not loaded.' };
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
      var bare = !/[\s\d]/.test(text.replace(/["'.״׳]/g, '')) || J.resolveTractate(text) === d.tractate;
      out.push(dafCandidate(d, bare));
    }
    if (b) out.push(bookCandidate(b));
    if (!out.length) return { status: 'unavailable', label: label, candidates: [], message: 'No matching text in the library for "' + text + '".' };
    if (out.length > 1) return { status: 'ambiguous', label: label, candidates: out, message: 'More than one text matches "' + text + '".' };
    var c = out[0];
    var exact = c.kind === 'daf' || c.kind === 'verse' || (c.kind === 'chapter' && c.complete);
    return { status: exact ? 'exact' : 'section', label: label, candidates: out, message: '' };
  }
  var api = { resolve: resolve };
  root.IYUN_REF = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
