// every passage saved to a collection in the two readers as one list, the daf keeps all of them under one key and each section of a book has its own, an entry has no id so it is known by its key and content, pure logic without the dom
(function (root) {
  'use strict';
  var DAF = 'iyun.daf.collections.v1',
    BOOK = /^iyun\.book\.(.+)\.([^.]+)\.collections$/,
    // what the daf calls a collection nobody named, lines saved in a book before names were asked go there too
    UNNAMED = 'Study list';

  function read(storage, key) {
    try {
      var v = JSON.parse(storage.getItem(key));
      return Array.isArray(v) ? v : [];
    } catch (e) {
      return [];
    }
  }
  function nameOf(item) {
    return typeof item.name === 'string' && item.name.trim() ? item.name.trim() : UNNAMED;
  }
  function usable(key, x) {
    return !!x && typeof x === 'object' && Number.isSafeInteger(x.segment) && x.segment >= 0 && (key !== DAF || (typeof x.daf === 'string' && !!x.daf));
  }
  // [{ name, items: [{ key, item, daf | title + section, segment, text }] }] by name
  function list(storage) {
    var groups = Object.create(null);
    for (var i = 0; i < storage.length; i++) {
      var key = storage.key(i) || '',
        book = BOOK.exec(key);
      if (key !== DAF && !book) continue;
      read(storage, key).forEach(function (x) {
        if (!usable(key, x)) return;
        var e = { key: key, item: x, segment: x.segment, text: typeof x.text === 'string' ? x.text : typeof x.he === 'string' ? x.he : '' };
        if (book) {
          e.title = book[1];
          e.section = book[2];
        } else e.daf = x.daf;
        (groups[nameOf(x)] = groups[nameOf(x)] || []).push(e);
      });
    }
    return Object.keys(groups).sort(function (a, b) { return a.localeCompare(b, undefined, { numeric: true }); })
      .map(function (name) { return { name: name, items: groups[name] }; });
  }
  function find(items, item) {
    var s = JSON.stringify(item);
    return items.findIndex(function (x) { return JSON.stringify(x) === s; });
  }
  // each change reads the stored list again b/c another tab may have saved meanwhile, save(key, list) throws when the browser refuses
  function remove(storage, save, entry) {
    var items = read(storage, entry.key),
      at = find(items, entry.item);
    if (at < 0) return -1;
    items.splice(at, 1);
    save(entry.key, items);
    return at;
  }
  function putBack(storage, save, entry, at) {
    var items = read(storage, entry.key);
    items.splice(Math.min(at, items.length), 0, entry.item);
    save(entry.key, items);
  }
  // returns what was changed, so swap() can turn it around
  function rename(storage, save, name, to) {
    to = String(to || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    var group = list(storage).filter(function (g) { return g.name === name; })[0];
    if (!to || to === name || !group) return [];
    var changes = group.items.map(function (e) { return { key: e.key, from: e.item, to: Object.assign({}, e.item, { name: to }) }; });
    swap(storage, save, changes);
    return changes;
  }
  function swap(storage, save, changes) {
    var byKey = Object.create(null), done = [];
    changes.forEach(function (c) { (byKey[c.key] = byKey[c.key] || []).push(c); });
    try {
      Object.keys(byKey).forEach(function (key) {
        var was = read(storage, key), items = was.slice();
        byKey[key].forEach(function (c) {
          var at = find(items, c.from);
          if (at >= 0) items[at] = c.to;
        });
        save(key, items);
        done.push([key, was]);
      });
    } catch (e) {
      // half a collection under the new name would be worse than none
      done.forEach(function (d) { save(d[0], d[1]); });
      throw e;
    }
  }
  function back(changes) {
    return changes.map(function (c) { return { key: c.key, from: c.to, to: c.from }; });
  }

  var api = { DAF: DAF, BOOK: BOOK, UNNAMED: UNNAMED, list: list, remove: remove, putBack: putBack, rename: rename, swap: swap, back: back };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.IYUN_COLLECTIONS = api;
})(typeof window !== 'undefined' ? window : globalThis);
