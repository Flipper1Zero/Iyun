// input checks for shiur rooms + teacher tools, shared by server.js and worker/index.js so both accept the same things
// each clean* returns { value } or { error }, nothing here touches a database
(function () {
  'use strict';
  var MAX_MEMBERS = 500; // one shiur, bigger than this needs a different design (see docs/proposals/shiur-rooms.md)
  var str = function (v, n) {
    return String(v == null ? '' : v)
      .trim()
      .slice(0, n);
  };
  function cleanQuestion(d) {
    var body = str(d.body, 1000);
    if (!body) return { error: 'Write your question (up to 1000 characters).' };
    return { value: { ref: str(d.ref, 160), body: body } };
  }
  function cleanPointer(d) {
    var ref = str(d.ref, 160),
      start = str(d.start, 40),
      end = str(d.end, 40);
    if (!ref || !start || !end) return { error: 'Invalid pointer.' };
    return { value: { ref: ref, start: start, end: end, quote: str(d.quote, 200) } };
  }
  function cleanAssignment(d) {
    var ref = str(d.ref, 160);
    if (!ref) return { error: 'Choose a passage to assign.' };
    var due = null;
    if (d.due_at) {
      var t = Date.parse(String(d.due_at));
      if (isNaN(t)) return { error: 'The due date is not a date.' };
      due = new Date(t).toISOString();
    }
    return {
      value: { ref: ref, ref_end: str(d.ref_end, 160), note: str(d.note, 500), due_at: due },
    };
  }
  var api = {
    MAX_MEMBERS: MAX_MEMBERS,
    cleanQuestion: cleanQuestion,
    cleanPointer: cleanPointer,
    cleanAssignment: cleanAssignment,
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else if (typeof globalThis !== 'undefined') globalThis.IYUN_SHIUR = api;
})();
