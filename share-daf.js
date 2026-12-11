// Copy a link to the current daf (works for every tractate).
document.getElementById('shareDaf').addEventListener('click', function () {
  var d = window.IYUN_DAF_NOW && window.IYUN_DAF_NOW();
  var u = new URL(location.href);
  u.search = '';
  if (d) {
    u.searchParams.set('tractate', d.name);
    u.searchParams.set('daf', d.daf);
  }
  var link = u.toString(),
    t = document.getElementById('toast');
  function say(m) {
    t.textContent = m;
    t.classList.add('show');
    setTimeout(function () {
      t.classList.remove('show');
    }, 2200);
  }
  (navigator.clipboard ? navigator.clipboard.writeText(link) : Promise.reject()).then(
    function () {
      say('Link copied');
      // the text button says it on itself; the icon button keeps its picture and just turns green for a moment
      var qs = document.getElementById('qsShare'),
        ico = document.getElementById('shareDaf');
      if (qs) {
        if (!qs._was) qs._was = qs.textContent;
        qs.textContent = 'Link copied ✓';
        clearTimeout(qs._t);
        qs._t = setTimeout(function () {
          qs.textContent = qs._was;
          qs._was = null;
        }, 2000);
      }
      if (ico) {
        ico.classList.add('done');
        setTimeout(function () {
          ico.classList.remove('done');
        }, 2000);
      }
    },
    function () {
      say(link);
    }
  );
});
document.getElementById('qsShare').addEventListener('click', function () {
  document.getElementById('shareDaf').click();
});
