// learning journal (lrn-11): short dated notes about what the learner studied and thought, kept on this device (iyun.journal.v1, in cloud.js LOCAL_PRIVATE), pure logic without the dom, the site writes none of it
(function (root) {
  'use strict';
  var KEY = 'iyun.journal.v1',
    MAX_ENTRIES = 1000,
    MAX_TAGS = 5,
    LIMITS = { place: 120, text: 3000, tag: 24, label: 120 },
    LINK = /^(gemara|book)\.html\?[A-Za-z0-9=&%._+\-]{1,200}$/;

  function str(v, n) {
    return typeof v === 'string' ? v.slice(0, n) : '';
  }
  function validDate(d) {
    if (typeof d !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
    var t = new Date(d + 'T00:00:00Z');
    return !isNaN(t) && t.toISOString().slice(0, 10) === d;
  }
  // tags are lowercase, trimmed, unique, and at most five
  function cleanTags(v) {
    var list = Array.isArray(v) ? v : typeof v === 'string' ? v.split(',') : [],
      out = [];
    list.forEach(function (t) {
      t = str(t, 200).trim().toLowerCase().replace(/\s+/g, ' ').slice(0, LIMITS.tag);
      if (t && out.indexOf(t) < 0 && out.length < MAX_TAGS) out.push(t);
    });
    return out;
  }
  function clean(e) {
    if (!e || typeof e !== 'object' || Array.isArray(e)) return null;
    if (typeof e.id !== 'string' || !e.id || e.id.length > 40) return null;
    if (!validDate(e.date)) return null;
    return {
      id: e.id,
      date: e.date,
      place: str(e.place, LIMITS.place),
      text: str(e.text, LIMITS.text),
      tags: cleanTags(e.tags),
      // a link is kept only when it points at a reader page of this site, so a stored entry cannot send the reader elsewhere
      link: typeof e.link === 'string' && LINK.test(e.link) ? e.link : '',
      linkLabel:
        typeof e.link === 'string' && LINK.test(e.link) ? str(e.linkLabel, LIMITS.label) : '',
      at: Number.isFinite(Number(e.at)) ? Number(e.at) : 0,
    };
  }
  function byDate(a, b) {
    return a.date < b.date ? 1 : a.date > b.date ? -1 : b.at - a.at;
  }
  function load(storage) {
    var list;
    try {
      list = JSON.parse(storage.getItem(KEY) || '[]');
    } catch (e) {
      list = [];
    }
    if (!Array.isArray(list)) return [];
    return list.map(clean).filter(Boolean).sort(byDate);
  }
  // saves one entry, replaces the one with the same id, returns it or null when it is empty or the date is wrong
  function save(storage, entry, now) {
    var c = clean(entry);
    if (!c || !c.text.trim()) return null;
    c.at = now || Date.now();
    var existing = load(storage);
    if (existing.length >= MAX_ENTRIES && !existing.some(function (x) { return x.id === c.id; })) return null;
    var list = existing.filter(function (x) {
      return x.id !== c.id;
    });
    list.push(c);
    list.sort(byDate);
    storage.setItem(KEY, JSON.stringify(list));
    return c;
  }
  function remove(storage, id) {
    storage.setItem(
      KEY,
      JSON.stringify(
        load(storage).filter(function (x) {
          return x.id !== id;
        })
      )
    );
  }
  // every tag in use with how many entries carry it, most used first
  function tagCounts(list) {
    var m = Object.create(null);
    list.forEach(function (e) {
      e.tags.forEach(function (t) {
        m[t] = (m[t] || 0) + 1;
      });
    });
    return Object.keys(m)
      .map(function (t) {
        return { tag: t, count: m[t] };
      })
      .sort(function (a, b) {
        return b.count - a.count || (a.tag < b.tag ? -1 : 1);
      });
  }
  // texts the entries point at, most written about first, the knowledge map is only what the learner linked
  function textMap(list) {
    var m = {};
    list.forEach(function (e) {
      if (!e.link) return;
      var x =
        m[e.link] ||
        (m[e.link] = { url: e.link, label: e.linkLabel || e.link, count: 0, last: '' });
      x.count++;
      if (e.date > x.last) x.last = e.date;
    });
    return Object.keys(m)
      .map(function (k) {
        return m[k];
      })
      .sort(function (a, b) {
        return b.count - a.count || (a.last < b.last ? 1 : a.last > b.last ? -1 : 0);
      });
  }
  // the visual knowledge map: one node per linked text, with the learner's own tags, and an edge between two texts that share a tag; nothing is inferred beyond those links
  function mapGraph(list) {
    var tags = Object.create(null);
    list.forEach(function (e) {
      if (!e.link) return;
      var own = tags[e.link] || (tags[e.link] = []);
      e.tags.forEach(function (t) {
        if (own.indexOf(t) < 0) own.push(t);
      });
    });
    var nodes = textMap(list).map(function (m) {
      return {
        url: m.url,
        label: m.label,
        count: m.count,
        last: m.last,
        tags: (tags[m.url] || []).slice().sort(),
      };
    });
    var edges = [];
    for (var i = 0; i < nodes.length; i++) {
      for (var j = i + 1; j < nodes.length; j++) {
        var shared = nodes[i].tags.filter(function (t) {
          return nodes[j].tags.indexOf(t) >= 0;
        });
        if (shared.length) edges.push({ a: nodes[i].url, b: nodes[j].url, tags: shared });
      }
    }
    return { nodes: nodes, edges: edges };
  }
  // deterministic positions for the map: one node in the middle, two side by side, three or more on a ring, sized by how many entries link the text
  function mapLayout(graph, width, height) {
    width = width || 720;
    height = height || 420;
    var nodes = (graph && graph.nodes) || [],
      n = nodes.length,
      cx = width / 2,
      cy = height / 2,
      rx = Math.max(80, width * 0.34),
      ry = Math.max(70, height * 0.32),
      pos = {};
    var placed = nodes.map(function (node, i) {
      var r = Math.round(Math.min(26, 10 + node.count * 3)),
        x,
        y;
      if (n === 1) {
        x = cx;
        y = cy;
      } else if (n === 2) {
        x = cx + (i ? 1 : -1) * rx * 0.65;
        y = cy;
      } else {
        var a = -Math.PI / 2 + (2 * Math.PI * i) / n;
        x = cx + rx * Math.cos(a);
        y = cy + ry * Math.sin(a);
      }
      x = Math.round(x);
      y = Math.round(y);
      pos[node.url] = { x: x, y: y, r: r };
      return {
        url: node.url,
        label: node.label,
        count: node.count,
        last: node.last,
        tags: node.tags,
        x: x,
        y: y,
        r: r,
      };
    });
    var edges = ((graph && graph.edges) || [])
      .map(function (e) {
        var a = pos[e.a],
          b = pos[e.b];
        return a && b
          ? { a: e.a, b: e.b, tags: e.tags, x1: a.x, y1: a.y, x2: b.x, y2: b.y }
          : null;
      })
      .filter(Boolean);
    return { width: width, height: height, nodes: placed, edges: edges };
  }
  function filter(list, opt) {
    var tag = opt && opt.tag,
      q = ((opt && opt.query) || '').trim().toLowerCase();
    return list.filter(function (e) {
      if (tag && e.tags.indexOf(tag) < 0) return false;
      if (q && (e.text + ' ' + e.place + ' ' + e.tags.join(' ')).toLowerCase().indexOf(q) < 0)
        return false;
      return true;
    });
  }
  // days in a row, ending today or yesterday, that have at least one entry
  function streak(list, today) {
    var days = {};
    list.forEach(function (e) {
      days[e.date] = 1;
    });
    function back(d) {
      var t = new Date(d + 'T00:00:00Z');
      t.setUTCDate(t.getUTCDate() - 1);
      return t.toISOString().slice(0, 10);
    }
    var d = days[today] ? today : back(today),
      n = 0;
    while (days[d]) {
      n++;
      d = back(d);
    }
    return n;
  }
  function toText(list) {
    return list
      .map(function (e) {
        return (
          e.date +
          (e.place ? ' · ' + e.place : '') +
          (e.linkLabel ? ' · ' + e.linkLabel : '') +
          '\n' +
          e.text +
          (e.tags.length ? '\nTags: ' + e.tags.join(', ') : '')
        );
      })
      .join('\n\n');
  }
  var api = {
    KEY: KEY,
    LIMITS: LIMITS,
    MAX_TAGS: MAX_TAGS,
    MAX_ENTRIES: MAX_ENTRIES,
    cleanTags: cleanTags,
    validDate: validDate,
    load: load,
    save: save,
    remove: remove,
    tagCounts: tagCounts,
    textMap: textMap,
    mapGraph: mapGraph,
    mapLayout: mapLayout,
    filter: filter,
    streak: streak,
    toText: toText,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.IYUN_JOURNAL = api;
})(typeof window !== 'undefined' ? window : globalThis);
