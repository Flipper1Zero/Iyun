// "More commentaries on this amud" in the daf reader's Commentaries block: links to the other commentaries in the library on this tractate
// (Rashba, Ritva, Rosh, Penei Yehoshua, Petach Einayim and so on) that have comments on the amud being read, each opening in the book reader at that
// amud. Which commentaries cover which amudim comes from texts/commentary-index.json (scripts/build-commentary-index.mjs). Without the file the
// block stays hidden. The reader's own Rashi and Tosafot are not repeated here.
(function () {
  'use strict';
  var box = document.getElementById('moreComm'),
    list = document.getElementById('moreCommList');
  if (!box || !list) return;
  var loading = null;
  function load() {
    if (!loading)
      loading = fetch('texts/commentary-index.json').then(
        function (r) {
          return r.ok ? r.json() : {};
        },
        function () {
          return {};
        }
      );
    return loading;
  }
  function render(amud) {
    if (!/^\d{1,3}[ab]$/.test(amud || '')) return;
    // read when the daf arrives: this script runs before daf-loader.js has said which tractate it is, and it used to keep the first answer (Berakhot) for every tractate
    var title = window.IYUN_TRACTATE || 'Berakhot';
    load().then(function (index) {
      var items = (index[title] || []).filter(function (c) {
        return (',' + c.a + ',').indexOf(',' + amud + ',') >= 0;
      });
      list.replaceChildren();
      box.hidden = !items.length;
      items.forEach(function (c) {
        var li = document.createElement('li'),
          a = document.createElement('a');
        // the name without "on <tractate>", with the Hebrew title beside it
        a.textContent = c.t.replace(
          new RegExp(' on ' + title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$'),
          ''
        );
        a.href =
          'book.html?name=' +
          encodeURIComponent(c.t) +
          '&category=Talmud&ref=' +
          encodeURIComponent(amud);
        li.appendChild(a);
        if (c.h) {
          var he = document.createElement('span');
          he.className = 'small muted';
          he.lang = 'he';
          he.dir = 'rtl';
          he.textContent = ' · ' + c.h;
          li.appendChild(he);
        }
        list.appendChild(li);
      });
    });
  }
  window.addEventListener('iyun:daf', function (e) {
    render(e.detail && e.detail.daf);
  });
  window.addEventListener('load', function () {
    var r = window.IYUN_READER;
    if (r && r.daf) render(r.daf().dafEn);
  });
})();
