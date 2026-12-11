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
  // one CSV cell: quoted when it needs to be, and a leading = + - @ is defused so a spreadsheet never runs a student's name as a formula
  function csvCell(v) {
    var s = v == null ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  // assignments: [{ id, ref, ref_end, due_at }], statuses: { id: { shared: [{ name, opened_at, done_at }], members } }
  // only students who chose to share appear; the last lines say how many that is, so a missing name is not read as "did nothing"
  // a stored time like 2026-12-10T14:03:22.123Z is written as 2026-12-10 14:03 UTC, which a spreadsheet reads as a time and a person can read; a plain date or anything else is left as it is
  function when(v) {
    if (!v || !/^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(v)) return v || '';
    return v.slice(0, 10) + ' ' + v.slice(11, 16) + ' UTC';
  }
  function progressCsv(assignments, statuses) {
    var rows = [['Assignment', 'To', 'Due', 'Student', 'Status', 'Opened', 'Done']];
    (assignments || []).forEach(function (a) {
      var s = (statuses && statuses[a.id]) || { shared: [], members: 0 };
      (s.shared || []).forEach(function (m) {
        rows.push([
          a.ref,
          a.ref_end || '',
          when(a.due_at),
          m.name,
          m.done_at ? 'done' : 'opened',
          when(m.opened_at),
          when(m.done_at),
        ]);
      });
    });
    rows.push([]);
    rows.push([
      'Times are in UTC. When Opened and Done are the same, the student marked it done without opening it first.',
    ]);
    (assignments || []).forEach(function (a) {
      var s = (statuses && statuses[a.id]) || { shared: [], members: 0 };
      rows.push([
        a.ref +
          ': ' +
          (s.shared || []).length +
          ' of ' +
          (s.members || 0) +
          ' students chose to share their progress',
      ]);
    });
    return rows
      .map(function (r) {
        return r.map(csvCell).join(',');
      })
      .join('\r\n');
  }
  var api = {
    csvCell: csvCell,
    progressCsv: progressCsv,
    MAX_MEMBERS: MAX_MEMBERS,
    cleanQuestion: cleanQuestion,
    cleanPointer: cleanPointer,
    cleanAssignment: cleanAssignment,
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else if (typeof globalThis !== 'undefined') globalThis.IYUN_SHIUR = api;
})();
