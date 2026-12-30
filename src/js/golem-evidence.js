// local evidence for the reference page, only a literal slice of the pinned text can become a result
(function (root) {
  'use strict';
  var integrity = 'sha384-qJyHS1WaxyD0kcJK3Eh1EEpuy+q4onSArLLQdKtUohWpwFUk26LO0x5yKVoprRzA';
  var layers = ['mishnah', 'gemara', 'rashi', 'tosafot'];
  var missing = 'The text could not be opened or did not match the checked copy.';
  function abstain(reason) {
    return { status: 'abstain', reason: reason, hits: [] };
  }
  function retrieve(pages, scope, layer, phrase) {
    if (!Array.isArray(pages) || !pages.length || layers.indexOf(layer) < 0 ||
        typeof scope !== 'string' || (scope !== 'all' && !/^[1-9]\d?[ab]$/.test(scope))) return abstain(missing);
    var q = typeof phrase === 'string' ? phrase.trim() : '';
    if (q.length > 200 || !/^[א-תיִ-ﭏ][א-תיִ-ﭏ֑-ֽֿׁׂׄ-ׇ״׳"']*(?: [א-תיִ-ﭏ][א-תיִ-ﭏ֑-ֽֿׁׂׄ-ׇ״׳"']*)+$/.test(q)) {
      return abstain('Enter at least two Hebrew or Aramaic words separated by single spaces. Keep abbreviation marks.');
    }
    var hits = [], seen = new Set(), count = 0;
    function scan(daf, field, text) {
      if (typeof text !== 'string') return;
      var letter = /[\p{L}\p{N}\p{M}״׳"']/u;
      for (var from = 0; from < text.length;) {
        var start = text.indexOf(q, from);
        if (start < 0) return;
        var end = start + q.length;
        from = start + 1;
        if (letter.test(text.charAt(start - 1)) || letter.test(text.charAt(end))) continue;
        count++;
        if (hits.length === 20) continue;
        hits.push({
          daf: daf, field: field, start: start, end: end, quote: text.slice(start, end),
          before: text.slice(Math.max(0, start - 55), start), after: text.slice(end, end + 55),
        });
      }
    }
    for (var i = 0; i < pages.length; i++) {
      var d = pages[i];
      if (!d || d.masechetEn !== 'Berachot' || d.id !== d.dafEn ||
          !/^[1-9]\d?[ab]$/.test(d.id) || seen.has(d.id)) return abstain(missing);
      seen.add(d.id);
      if (scope !== 'all' && d.id !== scope) continue;
      if (layer === 'gemara' || layer === 'mishnah') scan(d.id, layer, d[layer]);
      else if (Array.isArray(d[layer])) {
        d[layer].forEach(function (comment, j) {
          if (!comment) return;
          ['dh', 'text'].forEach(function (part) {
            scan(d.id, layer + '[' + j + '].' + part, comment[part]);
          });
        });
      }
    }
    if (scope !== 'all' && !seen.has(scope)) return abstain(missing);
    return hits.length ? { status: 'found', hits: hits, count: count } :
      abstain('These exact words were not found. Check the spelling, page or text.');
  }
  // the field keeps the exact place for checking, a reader needs the comment as it is counted on the page
  function place(field) {
    var m = /^(rashi|tosafot)\[(\d+)\]\.(dh|text)$/.exec(field);
    if (!m) return field === 'mishnah' ? 'Mishnah' : 'Gemara';
    return (m[1] === 'rashi' ? 'Rashi' : 'Tosafot') + ', comment ' + (+m[2] + 1) + (m[3] === 'dh' ? ', opening words' : '');
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { retrieve: retrieve, place: place, integrity: integrity };
    return;
  }
  function byId(id) { return document.getElementById(id); }
  var panel = byId('evidence'), field = byId('evidenceWords'), pages = byId('evidencePage'),
    layer = byId('evidenceLayer'), list = byId('evidenceList'), status = byId('evidenceStatus');
  var source;
  function reset() {
    list.replaceChildren();
    status.textContent = '';
  }
  function forget() {
    field.value = '';
    reset();
  }
  function load() {
    if (!panel.open) return forget();
    if (source) return;
    source = document.createElement('script');
    source.integrity = integrity;
    source.src = 'daf-data.js';
    status.textContent = 'Opening the text…';
    source.onerror = function () {
      source.remove();
      source = null;
      status.textContent = missing + ' Reopen the panel to try again.';
    };
    source.onload = function () {
      if (!Array.isArray(root.IYUN_DAFS)) {
        source.onerror();
        return;
      }
      root.IYUN_DAFS.forEach(function (d) { pages.add(new Option(d.id, d.id)); });
      pages.value = '2a';
      byId('evidenceControls').disabled = false;
      reset();
    };
    document.head.append(source);
  }
  panel.addEventListener('toggle', load);
  if (panel.open) load();
  window.addEventListener('pagehide', forget);
  window.addEventListener('storage', function (e) {
    if (!e.key || e.key === 'iyun.cloud.owner') forget();
  });
  byId('evidenceClear').onclick = function () { forget(); field.focus(); };
  byId('evidenceForm').oninput = reset;
  byId('evidenceForm').onsubmit = function (e) {
    e.preventDefault();
    reset();
    var result = retrieve(root.IYUN_DAFS, pages.value, layer.value, field.value);
    if (result.status !== 'found') {
      status.textContent = result.reason;
      return;
    }
    status.textContent = result.count > result.hits.length
      ? 'Showing the first ' + result.hits.length + ' of ' + result.count + ' places.'
      : result.count === 1 ? 'Found in 1 place.' : 'Found in ' + result.count + ' places.';
    result.hits.forEach(function (hit) {
      var item = document.createElement('li'), link = document.createElement('a'),
        location = document.createElement('small'), context = document.createElement('p'),
        quote = document.createElement('mark');
      link.href = 'gemara.html?tractate=Berakhot&daf=' + hit.daf;
      link.textContent = 'Berakhot ' + hit.daf;
      location.textContent = ' · ' + place(hit.field);
      context.dir = 'rtl';
      quote.textContent = hit.quote;
      context.append(hit.before, quote, hit.after);
      item.append(link, location, context);
      list.append(item);
    });
  };
})(typeof window === 'undefined' ? globalThis : window);
