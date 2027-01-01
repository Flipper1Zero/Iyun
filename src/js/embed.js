// when a reader page is shown inside the compare page (same site, framed by compare.html) add a class so embed.css can drop the parts that dont fit in half a screen, being framed is the signal (not a url param) b/c then every link and prev/next inside the pane stays in embed mode w/o any of them having to remember it
(function () {
  try {
    if (window.top !== window && /\/compare(\.html)?$/.test(window.top.location.pathname))
      document.documentElement.classList.add('is-embed');
  } catch (e) {
    // framed by another site, so its not ours to change
  }
})();

// the compare button on the reader pages opens compare.html w/ the page you are on as the left side, the address is read when you press it b/c the reader changes the url as you move through the text
document.addEventListener(
  'click',
  function (e) {
    var a = e.target.closest && e.target.closest('#compareBtn');
    if (a)
      a.href =
        'compare?a=' +
        encodeURIComponent(window.IYUN_ADDRESS.clean(window.IYUN_ADDRESS.file(location.pathname) + location.search));
  },
  true
);
document.addEventListener(
  'auxclick',
  function (e) {
    var a = e.target.closest && e.target.closest('#compareBtn');
    if (a)
      a.href =
        'compare?a=' +
        encodeURIComponent(window.IYUN_ADDRESS.clean(window.IYUN_ADDRESS.file(location.pathname) + location.search));
  },
  true
);
