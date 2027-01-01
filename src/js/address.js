// addresses without .html: the files and every saved link keep the name of the page file (gemara.html?daf=2a), what a person sees, copies or shares does not
(function () {
  'use strict';
  var FILE = /^(\.?\/)?([a-z][a-z-]*)\.html(?=[?#]|$)/;
  // a link to one of our pages as it is shown, anything else comes back as it was
  function clean(url) {
    var s = String(url), home = '';
    if (s.indexOf(location.origin + '/') === 0) {
      home = location.origin;
      s = s.slice(home.length);
    }
    return home + s.replace(FILE, function (all, lead, name) {
      return name === 'index' ? lead || './' : (lead || '') + name;
    });
  }
  // the page file of an address, the saved links and the checks on them know pages by this name
  function file(path) {
    var name = String(path).split('/').pop();
    return !name ? 'index.html' : name.indexOf('.') < 0 ? name + '.html' : name;
  }
  window.IYUN_ADDRESS = { clean: clean, file: file };
  // an old link or bookmark
  if (/\/[a-z][a-z-]*\.html$/.test(location.pathname))
    history.replaceState(history.state, '', location.pathname.replace(/(index)?\.html$/, '') + location.search + location.hash);
  function show(a) {
    var href = a.getAttribute('href'), to = clean(href);
    if (to !== href) a.setAttribute('href', to);
  }
  // a link is cleaned when someone reaches it, b/c the readers make links all the time and the code that made one may still look for it by its file
  ['pointerover', 'focusin', 'touchstart', 'contextmenu'].forEach(function (type) {
    document.addEventListener(type, function (e) {
      var a = e.target.closest && e.target.closest('a[href]');
      if (a) show(a);
    }, { capture: true, passive: true });
  });
  window.addEventListener('beforeprint', function () {
    document.querySelectorAll('a[href]').forEach(show);
  });
})();
