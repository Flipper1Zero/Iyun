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
  // -> Promise<string[]>, the notes of '<prefix> on <tractate>' for one amud
  function loadBook(prefix, tractate, amud) {
    var lib = window.IYUN_LIB;
    if (!lib || !tractate || !/^\d{1,3}[ab]$/.test(amud || '')) return Promise.resolve([]);
    return loadIndex().then(function (idx) {
      var title = prefix + ' on ' + tractate;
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
  function load(tractate, amud) {
    return loadBook('Gilyon HaShas', tractate, amud);
  }
  // the other printed margin books, only for the tractates whose Sefaria version record says Vilna Edition, Public Domain (checked 2026-12-21, evidence-rabbeinu-chananel-rav-nissim-licences): Rabbeinu Chananel on Shabbat has no licence recorded and Rav Nissim Gaon on Eruvin is the Wien 1847 edition with none, so neither is here
  var RISHONIM = [
    {
      prefix: 'Rabbeinu Chananel',
      he: 'רבנו חננאל',
      tractates: ['Avodah Zarah', 'Bava Kamma', 'Bava Metzia', 'Beitzah', 'Chagigah', 'Eruvin', 'Horayot', 'Makkot', 'Megillah', 'Moed Katan', 'Pesachim', 'Rosh Hashanah', 'Sanhedrin', 'Shevuot', 'Sukkah', 'Taanit', 'Yoma']
    },
    { prefix: 'Rav Nissim Gaon', he: 'רב נסים גאון', tractates: ['Berakhot', 'Shabbat'] }
  ];
  // -> Promise<[{he, notes}]>, a section for each of those books that has text on the amud, in printed order
  function loadRishonim(tractate, amud) {
    return Promise.all(
      RISHONIM.map(function (b) {
        if (b.tractates.indexOf(tractate) < 0) return Promise.resolve({ he: b.he, notes: [] });
        return loadBook(b.prefix, tractate, amud).then(function (notes) {
          return { he: b.he, notes: notes };
        });
      })
    ).then(function (all) {
      return all.filter(function (x) {
        return x.notes.length;
      });
    });
  }
  window.IYUN_GILYON = { load: load, loadBook: loadBook, loadRishonim: loadRishonim };
})();
