// flowchart workspace helpers (the full page for personal flowcharts): finding the charts already saved by the reader panel under iyun.workspace.flow.v1, naming them, and building a plain text outline, pure logic without the dom, the chart editor itself stays in personal-flow.js so old charts open unchanged
(function (root) {
  'use strict';
  var KEY = 'iyun.workspace.flow.v1';

  // refs the editor writes: "daf:Berakhot:2a" from the daf reader and "book:<section>" from the book reader
  function parseRef(ref) {
    if (typeof ref !== 'string') return null;
    var m = /^daf:([^:]{1,60}):(?:[a-z0-9-]+-[0-9a-f]{6}:)?(\d{1,3}[ab])$/.exec(ref);
    if (m) return { kind: 'daf', tractate: m[1], daf: m[2] };
    if (/^book:.{1,200}$/.test(ref)) return { kind: 'book', section: ref.slice(5) };
    return null;
  }
  function title(ref) {
    var p = parseRef(ref);
    if (!p) return 'Chart';
    return p.kind === 'daf' ? p.tractate + ' ' + p.daf : p.section.replace(/[|_]+/g, ' ').trim();
  }
  // where the passage a chart belongs to can be opened, or '' when it is not known
  function openUrl(ref) {
    var p = parseRef(ref);
    return p && p.kind === 'daf'
      ? 'gemara.html?tractate=' +
          encodeURIComponent(p.tractate) +
          '&daf=' +
          encodeURIComponent(p.daf)
      : '';
  }
  // a ref from a resolved link such as gemara.html?tractate=Berakhot&daf=2a, only that form is accepted
  function refFromUrl(url) {
    var m = /^gemara\.html\?tractate=([^&]+)&daf=(\d{1,3}[ab])$/.exec(String(url || ''));
    return m ? 'daf:' + decodeURIComponent(m[1]) + ':' + m[2] : null;
  }
  function read(storage) {
    try {
      var x = JSON.parse(storage.getItem(KEY) || '{}');
      return x && typeof x === 'object' && !Array.isArray(x) ? x : {};
    } catch (e) {
      return {};
    }
  }
  // every saved chart that has at least one step, charts the editor would not read are left out
  function list(storage) {
    var all = read(storage);
    return Object.keys(all)
      .filter(function (ref) {
        return Array.isArray(all[ref]) && all[ref].length > 0 && parseRef(ref);
      })
      .map(function (ref) {
        return { ref: ref, title: title(ref), count: all[ref].length };
      })
      .sort(function (a, b) {
        return a.title < b.title ? -1 : a.title > b.title ? 1 : 0;
      });
  }
  function remove(storage, ref) {
    var all = read(storage);
    if (!Object.prototype.hasOwnProperty.call(all, ref)) return false;
    delete all[ref];
    try {
      storage.setItem(KEY, JSON.stringify(all));
      return true;
    } catch (e) {
      return false;
    }
  }
  // steps as an indented list, parents above the steps under them, in the order they were made
  function outline(nodes) {
    var kids = Object.create(null),
      ids = Object.create(null);
    (nodes || []).forEach(function (n) {
      ids[n.id] = 1;
    });
    (nodes || []).forEach(function (n) {
      var p = n.parent && ids[n.parent] ? n.parent : '';
      (kids[p] = kids[p] || []).push(n);
    });
    var out = [];
    function line(n, depth) {
      var role = typeof n.role === 'string' ? n.role : '';
      return { depth: depth, label: (role ? '[' + role + '] ' : '') + n.label,
        linked: n.segment != null, segment: n.segment };
    }
    function walk(parent, depth, seen) {
      (kids[parent] || []).forEach(function (n) {
        if (seen[n.id]) return;
        seen[n.id] = 1;
        out.push(line(n, depth));
        walk(n.id, depth + 1, seen);
      });
    }
    var seen = Object.create(null);
    walk('', 0, seen);
    // a step left out because its parents loop back on themselves is still shown, as a top step
    (nodes || []).forEach(function (n) {
      if (!seen[n.id]) {
        seen[n.id] = 1;
        out.push(line(n, 0));
        walk(n.id, 1, seen);
      }
    });
    return out;
  }
  function outlineText(nodes) {
    return outline(nodes)
      .map(function (l) {
        return new Array(l.depth + 1).join('  ') + '- ' + l.label;
      })
      .join('\n');
  }
  var api = {
    KEY: KEY,
    parseRef: parseRef,
    title: title,
    openUrl: openUrl,
    refFromUrl: refFromUrl,
    list: list,
    remove: remove,
    outline: outline,
    outlineText: outlineText,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.IYUN_FLOWCHART = api;
})(typeof window !== 'undefined' ? window : globalThis);
