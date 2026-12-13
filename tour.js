// guided tour engine: a list of steps, each aimed at a real element by a stable data-tour id, with back, next, skip a step, pause and exit, progress kept per device in iyun.tour.v1, pure logic without the dom so it can be tested, a step whose target is missing is skipped instead of breaking the tour, and nothing here changes the learner's data
(function (root) {
  'use strict';
  var KEY = 'iyun.tour.v1',
    VERSION = 1;

  function read(storage) {
    try {
      var v = JSON.parse(storage.getItem(KEY) || '{}');
      if (!v || typeof v !== 'object' || Array.isArray(v)) v = {};
      var done = {};
      if (v.completed && typeof v.completed === 'object') {
        Object.keys(v.completed).forEach(function (k) {
          if (typeof v.completed[k] === 'number') done[k] = v.completed[k];
        });
      }
      var run = null;
      if (
        v.run &&
        typeof v.run.chapter === 'string' &&
        Number.isInteger(v.run.index) &&
        v.run.index >= 0 &&
        v.run.version === VERSION
      )
        run = { chapter: v.run.chapter, index: v.run.index, paused: v.run.paused === true };
      return { completed: done, run: run };
    } catch (e) {
      return { completed: {}, run: null };
    }
  }
  function write(storage, s) {
    try {
      storage.setItem(
        KEY,
        JSON.stringify({
          completed: s.completed,
          run: s.run
            ? { chapter: s.run.chapter, index: s.run.index, paused: s.run.paused, version: VERSION }
            : null,
        })
      );
    } catch (e) {
      /* storage full or blocked, the tour still works for this visit */
    }
  }

  // chapters: { id: { title, steps: [{ id, target, title, text }] } }, present(step) tells whether the target is on the page now
  function create(chapters, storage, present) {
    var state = read(storage);
    function steps(chapter) {
      return chapters[chapter] ? chapters[chapter].steps : [];
    }
    // the next usable step from index in a direction, steps whose target is missing are passed over
    function seek(chapter, from, dir) {
      var list = steps(chapter);
      for (var i = from; i >= 0 && i < list.length; i += dir) if (present(list[i])) return i;
      return -1;
    }
    function save() {
      write(storage, state);
    }
    var api = {
      state: function () {
        return {
          running: !!state.run && !state.run.paused,
          paused: !!state.run && state.run.paused,
          chapter: state.run && state.run.chapter,
          index: state.run && state.run.index,
          completed: Object.assign({}, state.completed),
        };
      },
      // a chapter is done once its finished version is the current one
      isDone: function (chapter) {
        return state.completed[chapter] === VERSION;
      },
      start: function (chapter) {
        if (!chapters[chapter]) return null;
        var i = seek(chapter, 0, 1);
        if (i < 0) return null;
        state.run = { chapter: chapter, index: i, paused: false };
        save();
        return api.current();
      },
      current: function () {
        if (!state.run) return null;
        var list = steps(state.run.chapter),
          step = list[state.run.index];
        if (!step) return null;
        var usable = list.filter(function (s) {
          return present(s);
        });
        return {
          step: step,
          position: usable.indexOf(step) + 1,
          total: usable.length,
          first: seek(state.run.chapter, state.run.index - 1, -1) < 0,
          last: seek(state.run.chapter, state.run.index + 1, 1) < 0,
        };
      },
      next: function () {
        if (!state.run) return null;
        var i = seek(state.run.chapter, state.run.index + 1, 1);
        if (i < 0) return api.finish();
        state.run.index = i;
        state.run.paused = false;
        save();
        return api.current();
      },
      back: function () {
        if (!state.run) return null;
        var i = seek(state.run.chapter, state.run.index - 1, -1);
        if (i < 0) return api.current();
        state.run.index = i;
        save();
        return api.current();
      },
      // skip this step: the same as next, kept as its own name so the page and the tests say what they mean
      skipStep: function () {
        return api.next();
      },
      pause: function () {
        if (state.run) {
          state.run.paused = true;
          save();
        }
      },
      resume: function () {
        if (state.run) {
          state.run.paused = false;
          save();
          return api.current();
        }
        return null;
      },
      // leaving early keeps nothing as done, so the chapter can be started again
      exit: function () {
        state.run = null;
        save();
      },
      finish: function () {
        if (state.run) state.completed[state.run.chapter] = VERSION;
        state.run = null;
        save();
        return null;
      },
      // asked after a reload: the step to show again, or null
      resumeable: function () {
        if (!state.run) return null;
        var list = steps(state.run.chapter);
        if (!list[state.run.index]) {
          state.run = null;
          save();
          return null;
        }
        return state.run.paused ? null : api.current();
      },
    };
    return api;
  }
  var api = { KEY: KEY, VERSION: VERSION, create: create };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.IYUN_TOUR = api;
})(typeof window !== 'undefined' ? window : globalThis);
