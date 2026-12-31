// which chapters of a tanach or mishnah book are learned: { title: { chapter: when } } under one key, joined between tabs and devices item by item (item-merge.js), kept apart from the amudim in progress.js b/c a server that does not know chapters would strip them from there, and mishnah berakhot must never count toward the tractate
(function (root) {
  'use strict';
  var KEY = 'iyun.learned.chapters.v1';
  function own(o, k) {
    return !!o && typeof o === 'object' && !Array.isArray(o) && Object.prototype.hasOwnProperty.call(o, k);
  }
  // save(key, text) throws when the browser refuses
  function create(storage, save) {
    function load() {
      try {
        var v = JSON.parse(storage.getItem(KEY));
        return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
      } catch (e) {
        return {};
      }
    }
    function isLearned(title, chapter) {
      var all = load();
      return own(all, title) && own(all[title], chapter);
    }
    // read again before each change, another tab may have marked something, returns what is true now
    function toggle(title, chapter) {
      var all = load(), on = !isLearned(title, chapter), next = {};
      Object.keys(all).forEach(function (t) {
        if (all[t] && typeof all[t] === 'object' && !Array.isArray(all[t])) next[t] = all[t];
      });
      var book = Object.assign({}, own(next, title) ? next[title] : {});
      if (on) book[chapter] = new Date().toISOString();
      else delete book[chapter];
      if (Object.keys(book).length) next[title] = book;
      else delete next[title];
      try {
        save(KEY, JSON.stringify(next));
      } catch (e) {}
      return isLearned(title, chapter);
    }
    // only chapters the book has count, one that sits in two portions counts once
    function summary(title, chapters) {
      var all = load(), seen = Object.create(null), total = 0, learned = 0;
      chapters.forEach(function (c) {
        if (seen[c]) return;
        seen[c] = true;
        total++;
        if (own(all, title) && own(all[title], c)) learned++;
      });
      return { learned: learned, total: total, percent: total ? Math.round((learned / total) * 100) : 0 };
    }
    return { isLearned: isLearned, toggle: toggle, summary: summary };
  }
  var api = { KEY: KEY, create: create };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else {
    var store = null;
    try {
      store = root.localStorage;
    } catch (e) {}
    root.IYUN_CHAPTERS = create(store || { getItem: function () { return null; } }, function (key, text) {
      if (root.IYUN_ITEMS) root.IYUN_ITEMS.save(key, text);
      else store.setItem(key, text);
    });
  }
})(typeof window !== 'undefined' ? window : globalThis);
