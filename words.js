// "My words": words saved from the dictionary card, kept in this browser only (iyun.words.v1, left out of the account sync by cloud.js)
// a beginner's notebook of the words that keep coming back. Each item is the form that was tapped, its headword and the start of the
// definition, so the list still reads without the dictionary being loaded. In node this file exports the functions for the tests.
(function (root) {
  'use strict';
  var KEY = 'iyun.words.v1',
    MAX = 500;
  function valid(w) {
    return (
      !!w &&
      typeof w === 'object' &&
      typeof w.id === 'string' &&
      typeof w.head === 'string' &&
      w.head &&
      typeof w.form === 'string'
    );
  }
  function store(storage) {
    storage = storage || root.localStorage;
    function list() {
      try {
        var v = JSON.parse(storage.getItem(KEY));
        return Array.isArray(v) ? v.filter(valid) : [];
      } catch (e) {
        return [];
      }
    }
    function write(items) {
      try {
        storage.setItem(KEY, JSON.stringify(items.slice(-MAX)));
        return true;
      } catch (e) {
        return false;
      }
    }
    function changed() {
      if (typeof root.dispatchEvent === 'function' && typeof root.CustomEvent === 'function')
        root.dispatchEvent(new root.CustomEvent('iyun:words'));
    }
    return {
      list: list,
      // false when it is already there (the same headword and the same tapped form), or there is nothing to save
      add: function (item, now) {
        var head = String((item && item.head) || '')
            .trim()
            .slice(0, 80),
          form = String((item && item.form) || '')
            .trim()
            .slice(0, 80),
          def = String((item && item.def) || '')
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 300);
        if (!head) return false;
        var items = list();
        if (
          items.some(function (w) {
            return w.head === head && w.form === form;
          })
        )
          return false;
        var at = now || Date.now();
        items.push({
          id: at.toString(36) + Math.floor(Math.random() * 1e6).toString(36),
          form: form,
          head: head,
          def: def,
          at: at,
        });
        var ok = write(items);
        if (ok) changed();
        return ok;
      },
      has: function (head, form) {
        return list().some(function (w) {
          return w.head === String(head || '').trim() && w.form === String(form || '').trim();
        });
      },
      remove: function (id) {
        var items = list(),
          next = items.filter(function (w) {
            return w.id !== id;
          });
        if (next.length === items.length) return false;
        write(next);
        changed();
        return true;
      },
    };
  }
  // a CSV a spreadsheet can open: a leading quote on cells that start with = + - or @ so nothing runs as a formula
  function csv(items) {
    var cell = function (v) {
      var t = String(v == null ? '' : v);
      if (/^[=+\-@\t\r]/.test(t)) t = "'" + t;
      return '"' + t.replace(/"/g, '""') + '"';
    };
    return ['Word as seen', 'Headword', 'Meaning', 'Saved']
      .map(cell)
      .join(',')
      .concat(
        items
          .map(function (w) {
            return (
              '\r\n' +
              [w.form, w.head, w.def, new Date(w.at).toISOString().slice(0, 10)].map(cell).join(',')
            );
          })
          .join('')
      );
  }
  var api = { KEY: KEY, store: store, csv: csv };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    var shared;
    try {
      shared = store(root.localStorage);
    } catch (e) {
      shared = store({
        getItem: function () {
          return null;
        },
        setItem: function () {
          throw new Error('no storage');
        },
      });
    }
    root.IYUN_WORDS = {
      list: shared.list,
      add: shared.add,
      has: shared.has,
      remove: shared.remove,
      csv: csv,
      KEY: KEY,
    };
  }
})(typeof window !== 'undefined' ? window : globalThis);
