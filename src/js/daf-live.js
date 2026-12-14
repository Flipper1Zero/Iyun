// live follow on the daf reader: one person leads, the others follow, through the server (same group + modes as the book reader's live chip, so it needs an account and a group picked on the chavruta page), the chip cycles off -> follow -> lead
(function () {
  'use strict';
  var cloud = window.IYUN_CLOUD,
    chip = document.getElementById('dafLiveChip'),
    block = document.getElementById('liveBlock');
  if (!cloud || !chip || !block) return;
  function reader() {
    return window.IYUN_READER;
  }
  function tractate() {
    return window.IYUN_TRACTATE || 'Berakhot';
  }
  function dafUrl() {
    var d = reader().daf();
    return (
      'gemara.html?tractate=' +
      encodeURIComponent(tractate()) +
      '&daf=' +
      encodeURIComponent(d.dafEn)
    );
  }
  var leader = ''; // who is leading, learned from the first position they send
  function paint() {
    var mode = cloud.liveMode();
    chip.textContent =
      '● Live: ' +
      (mode === 'follow'
        ? 'following' + (leader ? ' ' + leader : '')
        : mode === 'lead'
          ? 'leading'
          : 'off');
    chip.setAttribute('aria-pressed', String(mode !== 'off'));
    chip.classList.toggle('live-on', mode !== 'off');
  }
  var timer = null;
  // while leading, say where i am (the daf and the phrase); a short pause so flicking through phrases sends only the last one
  function announce() {
    if (cloud.liveMode() !== 'lead' || !cloud.user || !reader()) return;
    clearTimeout(timer);
    timer = setTimeout(function () {
      cloud
        .request(cloud.liveRoute(), {
          method: 'POST',
          body: JSON.stringify({
            ref: tractate() + ' ' + reader().daf().dafEn,
            segment: reader().segment() || 0,
            url: dafUrl(),
          }),
        })
        .catch(function () {});
    }, 250);
  }
  cloud.ready.then(function (c) {
    if (!c.available || !c.user) return;
    block.hidden = false;
    paint();
    chip.addEventListener('click', function () {
      var status = document.getElementById('liveStatus');
      if (!c.liveRoom()) {
        status.textContent = 'Choose a group for Live on the Chavruta page first.';
        return;
      }
      status.textContent = '';
      var next = c.liveMode() === 'off' ? 'follow' : c.liveMode() === 'follow' ? 'lead' : 'off';
      c.setLiveMode(next);
      paint();
      if (next === 'lead') announce(); // announce my place right away
    });
    window.addEventListener('iyun:livemode', paint);
    window.addEventListener('iyun:daf', announce);
    window.addEventListener('iyun:segmentchange', announce);
    // following: move to the leader's daf and phrase; another tractate means a page load
    var followGeneration = 0;
    window.addEventListener('iyun:cloudlive', async function (e) {
      if (c.liveMode() !== 'follow' || !reader()) return;
      var generation = ++followGeneration, d = e.detail || {};
      if (typeof d.from === 'string' && d.from && d.from !== leader) {
        leader = d.from.slice(0, 40);
        paint();
      }
      var m = /^gemara\.html\?tractate=([^&]+)&daf=(\d{1,3}[ab])$/.exec(d.url || '');
      if (!m) return;
      if (decodeURIComponent(m[1]) !== tractate()) {
        location.href = d.url;
        return;
      }
      if (!(await reader().openDaf(m[2])) || generation !== followGeneration || c.liveMode() !== 'follow') return;
      if (Number.isInteger(d.segment)) reader().goSegment(d.segment);
    });
  });
})();
