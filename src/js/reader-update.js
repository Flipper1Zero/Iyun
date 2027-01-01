// the service workers before v545 could give this page an older gemara.js on the first visit after a release, then the daf box stays dead and the word menu has its old look, when the new worker takes over the page is loaded once more, by itself and only in that case
(function () {
  'use strict';
  var KEY = 'iyun-reader-updated';
  if (!('serviceWorker' in navigator) || !navigator.serviceWorker.controller) return;
  var typed = false;
  document.addEventListener('input', function () { typed = true; }, true);
  function mixed() {
    return !window.ccDafList || !document.getElementById('tbApps');
  }
  function busy() {
    return typed || !!document.querySelector('.pn-card, dialog[open], #toolPanel:not([hidden])');
  }
  navigator.serviceWorker.addEventListener('controllerchange', function () {
    try {
      if (sessionStorage.getItem(KEY) || busy() || !mixed()) return;
      sessionStorage.setItem(KEY, '1');
    } catch (e) {
      return; // without the mark it could go round
    }
    location.reload();
  });
})();
