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
    },
    function () {
      say(link);
    }
  );
});
document.getElementById('qsShare').addEventListener('click', function () {
  document.getElementById('shareDaf').click();
});
