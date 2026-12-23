// presentation view (tch-03): the student copy of a lesson from this device, one block at a time, larger text, full screen and keys, it only ever reads lesson.js studentCopy so teacher notes, answers and times cannot appear, nothing is sent or saved except the text size
(function () {
  'use strict';
  var S = window.IYUN_LESSON,
    SIZE_KEY = 'iyun.present.size',
    sizes = [100, 125, 150, 200, 250, 300],
    size = 2,
    shown = 1,
    view = null;
  function $(id) {
    return document.getElementById(id);
  }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  var NAMES = { source: 'Source', question: 'Question', activity: 'Activity' };
  try {
    var raw = localStorage.getItem(SIZE_KEY),
      saved = raw === null ? -1 : Number(raw);
    if (saved >= 0 && saved < sizes.length) size = Math.floor(saved);
  } catch (e) {}
  function render() {
    var ol = $('pr-blocks');
    ol.textContent = '';
    view.blocks.slice(0, shown).forEach(function (b, i) {
      var li = el('li', 'pr-block' + (i === shown - 1 ? ' pr-new' : ''));
      li.tabIndex = 0;
      li.appendChild(el('strong', null, NAMES[b.type] + (b.title ? ': ' + b.title : '')));
      if (b.ref) {
        var r = el('div', 'pr-ref');
        if (b.url) {
          var a = el('a', null, b.ref);
          a.href = b.url;
          r.appendChild(a);
        } else r.textContent = b.ref;
        li.appendChild(r);
      }
      if (b.text && b.text !== b.title) li.appendChild(el('div', 'pr-text', b.text));
      if (b.attribution) li.appendChild(el('div', 'small', 'From: ' + b.attribution));
      // a tap marks a block so the room can see which one is being talked about
      li.addEventListener('click', function () {
        li.classList.toggle('pr-mark');
      });
      ol.appendChild(li);
    });
    $('pr-blocks').style.fontSize = sizes[size] + '%';
    $('pr-smaller').disabled = size === 0;
    $('pr-bigger').disabled = size === sizes.length - 1;
    $('pr-pos').textContent = 'Block ' + shown + ' of ' + view.blocks.length;
    $('pr-prev').disabled = shown <= 1;
    $('pr-next').disabled = shown >= view.blocks.length;
  }
  function start(l) {
    view = S.studentCopy(l);
    if (!view || !view.blocks.length) return;
    shown = 1;
    $('pr-title').textContent = view.title || 'Lesson';
    $('pr-pick').hidden = true;
    $('pr-stage').hidden = false;
    render();
    $('pr-next').focus();
  }
  function stop() {
    if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen();
    $('pr-stage').hidden = true;
    $('pr-pick').hidden = false;
    view = null;
  }
  function step(n) {
    if (!view) return;
    shown = Math.max(1, Math.min(view.blocks.length, shown + n));
    render();
  }
  function bigger(n) {
    size = Math.max(0, Math.min(sizes.length - 1, size + n));
    try {
      localStorage.setItem(SIZE_KEY, String(size));
    } catch (e) {}
    if (view) render();
  }
  function full() {
    var s = $('pr-stage');
    if (document.fullscreenElement) document.exitFullscreen();
    else if (s.requestFullscreen) s.requestFullscreen().catch(function () {});
  }
  function list() {
    var ls = S.load(localStorage).filter(function (l) {
        return S.studentCopy(l).blocks.length;
      }),
      ul = $('pr-list');
    ul.textContent = '';
    ls.forEach(function (l) {
      var li = el('li'),
        b = el('button', 'btn', 'Present ' + (l.title || 'Untitled'));
      b.type = 'button';
      b.addEventListener('click', function () {
        start(l);
      });
      li.appendChild(b);
      ul.appendChild(li);
    });
    $('pr-empty').textContent = ls.length
      ? ''
      : 'You have no lesson with a source or question to present yet. Make one in the Shiur builder.';
    var want = new URLSearchParams(location.search).get('id');
    var hit =
      want &&
      ls.filter(function (l) {
        return l.id === want;
      })[0];
    if (hit) start(hit);
  }
  $('pr-exit').addEventListener('click', stop);
  $('pr-full').addEventListener('click', full);
  $('pr-smaller').addEventListener('click', function () {
    bigger(-1);
  });
  $('pr-bigger').addEventListener('click', function () {
    bigger(1);
  });
  $('pr-all').addEventListener('click', function () {
    if (view) {
      shown = view.blocks.length;
      render();
    }
  });
  $('pr-prev').addEventListener('click', function () {
    step(-1);
  });
  $('pr-next').addEventListener('click', function () {
    step(1);
  });
  document.addEventListener('keydown', function (e) {
    if (!view || e.ctrlKey || e.metaKey || e.altKey) return;
    var t = e.target && e.target.tagName;
    if (t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT') return;
    if (e.key === 'ArrowRight' || (e.key === ' ' && t !== 'BUTTON')) step(1);
    else if (e.key === 'ArrowLeft') step(-1);
    else if (e.key === '+' || e.key === '=') bigger(1);
    else if (e.key === '-') bigger(-1);
    else if (e.key === 'f' || e.key === 'F') full();
    else return;
    e.preventDefault();
  });
  list();
})();
