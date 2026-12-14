// share a link to the current daf: the device's own share sheet where the browser has one (phones, some desktops), otherwise copy the link (works for every tractate)
(function () {
  var ico = document.getElementById('shareDaf'),
    qs = document.getElementById('qsShare'),
    t = document.getElementById('toast');
  function say(m) {
    t.textContent = m;
    t.classList.add('show');
    setTimeout(function () {
      t.classList.remove('show');
    }, 2200);
  }
  // the text button says it on itself; the icon button keeps its picture and just turns green for a moment
  function confirm(word) {
    if (qs) {
      if (!qs._was) qs._was = qs.textContent;
      qs.textContent = word + ' ✓';
      clearTimeout(qs._t);
      qs._t = setTimeout(function () {
        qs.textContent = qs._was;
        qs._was = null;
      }, 2000);
    }
    ico.classList.add('done');
    setTimeout(function () {
      ico.classList.remove('done');
    }, 2000);
  }
  function copy(link) {
    (navigator.clipboard ? navigator.clipboard.writeText(link) : Promise.reject()).then(
      function () {
        say('Link copied');
        confirm('Link copied');
      },
      function () {
        say(link);
      }
    );
  }
  ico.addEventListener('click', function () {
    var d = window.IYUN_DAF_NOW && window.IYUN_DAF_NOW();
    var u = new URL(location.href);
    u.search = '';
    if (d) {
      u.searchParams.set('tractate', d.name);
      u.searchParams.set('daf', d.daf);
    }
    var link = u.toString(),
      title = d ? d.name + ' ' + d.daf : 'Iyun',
      data = { title: title + ' on Iyun', text: title, url: link };
    var canShare = navigator.share && (!navigator.canShare || navigator.canShare(data));
    if (!canShare) return copy(link);
    navigator.share(data).then(
      function () {
        confirm('Shared');
      },
      function (err) {
        // closing the share sheet is not an error and needs no message; anything else falls back to copying the link
        if (!err || err.name !== 'AbortError') copy(link);
      }
    );
  });
  if (qs)
    qs.addEventListener('click', function () {
      ico.click();
    });
})();
