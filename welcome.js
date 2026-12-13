// first sign-in welcome (k1): what the learner says they are here for and how long a tour they want, kept per account on this device in iyun.welcome.v1, it only decides which tour chapters are offered, it never unlocks or hides a tool and it is not a permission, pure logic without the dom
(function (root) {
  'use strict';
  var KEY = 'iyun.welcome.v1',
    MAX_USERS = 20,
    INTENTS = [
      { id: 'talmid', label: 'Learning as a talmid' },
      { id: 'rebbe', label: 'Teaching, as a rebbe or a teacher' },
      { id: 'independent', label: 'Learning on my own' },
      { id: 'chavruta', label: 'Learning with a chavruta' },
      { id: 'daily', label: 'Keeping up a daily cycle' },
      { id: 'research', label: 'Research' },
      { id: 'bechina', label: 'Preparing for a test' },
      { id: 'shiur', label: 'Preparing a shiur' },
    ],
    LENGTHS = [
      { id: 'quick', label: 'Quick, about 1 to 2 minutes', chapters: ['home'] },
      {
        id: 'personalized',
        label: 'Personalized, about 5 to 8 minutes',
        chapters: ['home', 'gemara'],
      },
      { id: 'full', label: 'Full, as long as it takes', chapters: ['home', 'gemara'] },
    ];
  function ids(list) {
    return list.map(function (x) {
      return x.id;
    });
  }
  function read(storage) {
    try {
      var v = JSON.parse(storage.getItem(KEY) || '{}');
      return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
    } catch (e) {
      return {};
    }
  }
  function userKey(id) {
    return typeof id === 'string' && id && id.length <= 64 ? id : null;
  }
  // the record for one account, an account that has not seen the welcome has seen:false
  function load(storage, userId) {
    var k = userKey(userId),
      r = k && read(storage)[k];
    if (!r || typeof r !== 'object') return { seen: false, intents: [], length: 'quick' };
    return {
      seen: r.seen === true,
      intents: (Array.isArray(r.intents) ? r.intents : []).filter(function (i) {
        return ids(INTENTS).indexOf(i) >= 0;
      }),
      length: ids(LENGTHS).indexOf(r.length) >= 0 ? r.length : 'quick',
    };
  }
  function save(storage, userId, rec) {
    var k = userKey(userId);
    if (!k) return false;
    var all = read(storage),
      clean = {
        seen: true,
        intents: (rec.intents || []).filter(function (i, n, a) {
          return ids(INTENTS).indexOf(i) >= 0 && a.indexOf(i) === n;
        }),
        length: ids(LENGTHS).indexOf(rec.length) >= 0 ? rec.length : 'quick',
      };
    all[k] = clean;
    var keys = Object.keys(all);
    if (keys.length > MAX_USERS) delete all[keys[0]];
    try {
      storage.setItem(KEY, JSON.stringify(all));
      return true;
    } catch (e) {
      return false;
    }
  }
  function chaptersFor(length) {
    var l = LENGTHS.filter(function (x) {
      return x.id === length;
    })[0];
    return l ? l.chapters.slice() : ['home'];
  }
  // the chapter after this one in the learner's chosen length, or null
  function nextAfter(length, chapter) {
    var list = chaptersFor(length),
      i = list.indexOf(chapter);
    return i >= 0 && i + 1 < list.length ? list[i + 1] : null;
  }
  var api = {
    KEY: KEY,
    INTENTS: INTENTS,
    LENGTHS: LENGTHS,
    load: load,
    save: save,
    chaptersFor: chaptersFor,
    nextAfter: nextAfter,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.IYUN_WELCOME = api;
})(typeof window !== 'undefined' ? window : globalThis);
