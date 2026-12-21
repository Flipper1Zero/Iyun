// Gilyon HaShas notes for the amud being read, for the margin of the traditional layout. The text is the library's own "Gilyon HaShas on <tractate>" book (Sefaria's Vilna edition record is Public Domain), read as it is: one string per note, nothing added, reordered or aligned to a Gemara word. Without the book, or without notes on the amud, the answer is an empty list and the layout draws no margin.
(function () {
  'use strict';
  var index = null;
  function loadIndex() {
    if (!index)
      index = fetch('texts/commentary-index.json')
        .then(function (r) {
          return r.ok ? r.json() : {};
        })
        .catch(function () {
          index = null;
          return {};
        });
    return index;
  }
  // -> Promise<string[]>
  function load(tractate, amud) {
    var lib = window.IYUN_LIB;
    if (!lib || !tractate || !/^\d{1,3}[ab]$/.test(amud || '')) return Promise.resolve([]);
    return loadIndex().then(function (idx) {
      var title = 'Gilyon HaShas on ' + tractate;
      var hit = (idx[tractate] || []).filter(function (c) {
        return c.t === title && (',' + c.a + ',').indexOf(',' + amud + ',') >= 0;
      })[0];
      if (!hit) return [];
      return lib.book(title).then(function (rec) {
        var o = (rec.outline || []).filter(function (x) {
          return x.id === amud;
        })[0];
        var he = Array.isArray(rec.he) ? rec.he : rec.he && Array.isArray(rec.he['']) ? rec.he[''] : null;
        var notes = o && he ? he[o.i] : null;
        return (Array.isArray(notes) ? notes : []).filter(function (s) {
          return typeof s === 'string' && s.trim();
        });
      });
    }).catch(function () {
      return [];
    });
  }
  window.IYUN_GILYON = { load: load };
})();
