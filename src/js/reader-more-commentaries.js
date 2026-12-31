// "More commentaries on this amud" in the daf reader's commentaries block: links to the other commentaries in the library on this tractate (rashba, ritva, rosh, penei yehoshua, petach einayim and so on) that have comments on the amud being read, each opening in the book reader at that amud, which commentaries cover which amudim comes from texts/commentary-index.json (scripts/build-commentary-index.mjs), without the file the block stays hidden, the reader's own rashi and tosafot are not repeated here
(function () {
  'use strict';
  var box = document.getElementById('moreComm'),
    list = document.getElementById('moreCommList');
  if (!box || !list) return;
  var loading = null;
  function load() {
    if (!loading)
      loading = fetch('texts/commentary-index.json').then(function (r) {
        if (!r.ok) throw new Error('Commentary index unavailable');
        return r.json();
      }).catch(function () {
        loading = null;
        return {};
      });
    return loading;
  }
  function render(amud) {
    if (!/^\d{1,3}[ab]$/.test(amud || '')) return;
    // read when the daf arrives: this script runs before daf-loader.js has said which tractate it is, and it used to keep the first answer (berakhot) for every tractate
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
        // the name without "on <tractate>", with the hebrew title beside it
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
          he.textContent = c.h;
          // the dot stays outside the right to left title, inside it lands on the far side
          li.append(' · ', he);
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
