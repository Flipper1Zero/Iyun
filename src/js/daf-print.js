// printing the daf reader: one clean amud on each page, with the page chrome, colours and buttons left out the print rules are in gemara.css; this file fits the daf to the paper (the page is a fixed 1080 px wide and some dapim are much longer than others) and can add the other side of the daf behind the first
(function () {
  'use strict';
  var dafEl = document.getElementById('daf');
  if (!dafEl) return;
  // the printable area, a little under letter and A4 with a 10 mm margin, in css pixels
  var AREA_W = 7.1 * 96,
    AREA_H = 9.5 * 96;
  var other = null,
    frame = null;
  function natural(el) {
    var old = el.style.zoom;
    el.style.zoom = '1';
    var r = el.getBoundingClientRect();
    el.style.zoom = old;
    return { w: r.width, h: r.height };
  }
  // the zoom that makes one daf fit one page, never above 0.72 (bigger type than the page can hold looks stretched)
  function fitOne(el) {
    var n = natural(el);
    if (!n.w || !n.h) return;
    var z = Math.min(0.72, AREA_W / n.w, AREA_H / n.h);
    // the traditional page may carry long margin texts at its foot: they share the page while the type stays readable, else they follow on the next one
    if (el.querySelector('.tw-foot')) {
      el.classList.add('tw-fit');
      var whole = AREA_H / natural(el).h;
      el.classList.remove('tw-fit');
      if (whole >= 0.52) z = Math.min(z, whole);
    }
    el.style.setProperty('--print-zoom', String(Math.round(z * 1000) / 1000));
  }
  // the credit the texts' license asks for, at the foot of each printed page (the English is not printed)
  function creditLine(el, daf) {
    var now = window.IYUN_DAF_NOW && window.IYUN_DAF_NOW();
    if (!now) return;
    var p = el.querySelector(':scope > .print-source') || el.appendChild(document.createElement('p')),
      src = window.IYUN_DAF_SOURCES || {},
      u = new URL(location.pathname, location.origin);
    u.search = new URLSearchParams({ tractate: now.name, daf: daf || now.daf });
    p.className = 'print-source';
    p.dir = 'ltr';
    p.lang = 'en';
    p.textContent =
      ((window.IYUN_DISPLAY && window.IYUN_DISPLAY.title(now.name)) || now.name) +
      ' ' +
      (daf || now.daf) +
      '. Gemara: ' +
      (src.gemara || 'Vilna Talmud (public domain), digitized on Hebrew Wikisource (CC-BY-SA), via the open Sefaria-Export dataset') +
      '. ' +
      // Berakhot is built into the page and carries no source record of its own
      (src.gemara ? [src.rashi, src.tosafot] : ['Rashi and Tosafot, Vilna edition (public domain)'])
        .filter(Boolean)
        .map(function (t) {
          return t + '. ';
        })
        .join('') +
      u;
  }
  function prepare() {
    var now = window.IYUN_DAF_NOW && window.IYUN_DAF_NOW();
    creditLine(dafEl);
    if (other && now) creditLine(other, now.daf.replace(/[ab]$/, '') + (/a$/.test(now.daf) ? 'b' : 'a'));
    dafEl.classList.add('print-measure');
    if (other) other.classList.add('print-measure');
    fitOne(dafEl);
    if (other) fitOne(other);
    dafEl.classList.remove('print-measure');
    if (other) other.classList.remove('print-measure');
  }
  function clearOther() {
    if (other && other.parentNode) other.parentNode.removeChild(other);
    if (frame && frame.parentNode) frame.parentNode.removeChild(frame);
    other = frame = null;
  }
  window.addEventListener('beforeprint', prepare);
  window.addEventListener('afterprint', function () {
    clearOther();
  });
  // the other side of this daf (3a with 3b, 3b with 3a): the page for it is loaded out of sight and its finished daf is copied in behind this one
  function loadOther() {
    var now = window.IYUN_DAF_NOW && window.IYUN_DAF_NOW();
    if (!now || !/^\d+[ab]$/.test(now.daf)) return Promise.reject(new Error('no daf'));
    var side = /a$/.test(now.daf) ? 'b' : 'a',
      url =
        'gemara.html?tractate=' +
        encodeURIComponent(now.name) +
        '&daf=' +
        now.daf.replace(/[ab]$/, '') +
        side;
    var mode = new URLSearchParams(location.search).get('dafShards');
    if (mode === '0' || mode === '1') url += '&dafShards=' + mode;
    return new Promise(function (resolve, reject) {
      clearOther();
      frame = document.createElement('iframe');
      frame.setAttribute('aria-hidden', 'true');
      frame.tabIndex = -1;
      frame.style.cssText =
        'position:fixed;left:-3000px;top:0;width:1400px;height:1000px;border:0;visibility:hidden';
      frame.src = url;
      var tries = 0,
        t = setInterval(function () {
          tries++;
          try {
            var d = frame.contentDocument,
              words = d && d.querySelectorAll('#colMain .w').length;
            var otherReader = frame.contentWindow.IYUN_READER;
            if (words > 20 && d.getElementById('daf') && otherReader && otherReader.daf().dafEn === now.daf.replace(/[ab]$/, '') + side) {
              var fonts = d.fonts && d.fonts.ready ? d.fonts.ready : Promise.resolve();
              clearInterval(t);
              fonts.then(function () {
                setTimeout(function () {
                  var copy = d.getElementById('daf').cloneNode(true);
                  Array.prototype.forEach.call(copy.querySelectorAll('[id]'), function (e) {
                    e.removeAttribute('id');
                  });
                  copy.removeAttribute('id');
                  copy.className += ' print-other';
                  other = copy;
                  dafEl.parentNode.insertBefore(copy, dafEl.nextSibling);
                  resolve(copy);
                }, 500);
              });
            }
          } catch (e) {
            /* not loaded yet */
          }
          if (tries > 120) {
            clearInterval(t);
            clearOther();
            reject(new Error('timeout'));
          }
        }, 250);
      document.body.appendChild(frame);
    });
  }
  function say(m) {
    var t = document.getElementById('toast');
    if (!t) return;
    t.textContent = m;
    t.classList.add('show');
    setTimeout(function () {
      t.classList.remove('show');
    }, 2600);
  }
  function printThis() {
    clearOther();
    window.print();
  }
  function printBoth() {
    say('Getting the other side of the daf ready to print…');
    return loadOther().then(
      function () {
        window.print();
      },
      function () {
        say('Could not get the other side. Printing this one.');
        window.print();
      }
    );
  }
  window.IYUN_PRINT = {
    prepare: prepare,
    printThis: printThis,
    printBoth: printBoth,
    loadOther: loadOther,
  };
  var a = document.getElementById('printAmud'),
    b = document.getElementById('printBoth');
  if (a) a.addEventListener('click', printThis);
  if (b) b.addEventListener('click', printBoth);
})();
