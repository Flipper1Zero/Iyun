// who may do what on the real worker (wrangler local D1), a table of actors against routes with the status each must get, run once with the production flags (classrooms on, grades, co-teachers and sheet questions off) and once with every flag on, run: node tests/integration/worker-auth-matrix-test.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { freePort } from '../../scripts/lib/free-port.mjs';
import { spawnTree } from '../../scripts/lib/spawn-tree.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const wrangler = path.join(root, 'node_modules/.bin/wrangler');
let failed = 0,
  total = 0;
const ok = (n, c, d = '') => {
  total++;
  if (!c) failed++;
  console.log((c ? '  ✓ ' : '  ✗ ') + n + (!c && d ? ' → ' + d : ''));
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function run(label, vars) {
  console.log('\n' + label);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'worker-auth-'));
  ok('migrations apply', spawnSync(wrangler, ['d1', 'migrations', 'apply', 'DB', '--local', '--persist-to', dir], { cwd: root }).status === 0);
  const port = await freePort(),
    base = 'http://127.0.0.1:' + port;
  const args = ['dev', '--local', '--port', String(port), '--inspector-port', String(await freePort()), '--persist-to', dir];
  for (const [k, v] of Object.entries(vars)) args.push('--var', k + ':' + v);
  const w = spawnTree(wrangler, args, { cwd: root, stdio: 'ignore' });
  try {
    for (let i = 0; i < 120; i++) {
      try {
        if ((await fetch(base + '/api/status')).ok) break;
      } catch {}
      await wait(500);
    }
    const status = await (await fetch(base + '/api/status')).json();
    ok('the flags are what this run says', status.classrooms === (vars.CLASSROOMS_ENABLED === '1') && status.grades === (vars.GRADES_ENABLED === '1') && status.coTeachers === (vars.CO_TEACHERS_ENABLED === '1') && status.sheetQuestions === (vars.SHEET_QUESTIONS_ENABLED === '1'), JSON.stringify(status));
    const call = async (cookie, method, route, body) => {
      const h = { 'content-type': 'application/json' };
      if (cookie) h.cookie = cookie;
      const x = await fetch(base + route, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
      return { status: x.status, json: await x.json().catch(() => ({})) };
    };
    const person = async (tag) => {
      const r = await fetch(base + '/api/auth/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Name' + tag, email: tag + Date.now() + '@example.test', password: 'pass-' + tag + '-12345', ageConfirmed: true }) });
      const m = /iyun_session=([^;]*)/.exec(r.headers.get('set-cookie') || '');
      const cookie = 'iyun_session=' + m[1];
      const me = (await call(cookie, 'GET', '/api/auth/me')).json.user;
      return { cookie, id: me.id, name: 'Name' + tag, call: (method, route, body) => call(cookie, method, route, body) };
    };
    const T = await person('teach'),
      S1 = await person('stuone'),
      S2 = await person('stutwo'),
      X = await person('outsider');
    const room = (await T.call('POST', '/api/rooms', { name: 'Class', mode: 'class' })).json.room;
    ok('a teacher can open a closed classroom', !!room && !!room.id, JSON.stringify(room));
    await S1.call('POST', '/api/rooms/join', { code: room.code });
    await S2.call('POST', '/api/rooms/join', { code: room.code });
    const R = '/api/rooms/' + room.id;
    const asg = (await T.call('POST', R + '/assignments', { ref: 'Berakhot 2a' })).json.assignment;
    ok('a teacher can assign a passage', !!asg && !!asg.id);
    const A = R + '/assignments/' + asg.id;
    const classSheet = (await S1.call('POST', '/api/sheets', { title: 'c', blocks: [{ type: 'note', text: 'x' }], roomId: room.id })).json.id;
    const ownSheet = (await S1.call('POST', '/api/sheets', { title: 'o', blocks: [{ type: 'note', text: 'x' }] })).json.id;
    const ctx = { A, R };

    // actor, method, route, body, the status it must get (a list means any of them), and what it means
    const cases = [
      // signed out
      ['anon', 'GET', '/api/rooms', 401, 'rooms list needs sign-in'],
      ['anon', 'POST', '/api/rooms', 401, 'making a room needs sign-in'],
      ['anon', 'GET', R + '/state', 401, 'room state needs sign-in'],
      ['anon', 'GET', R + '/assignments', 401, 'assignments need sign-in'],
      ['anon', 'GET', A + '/grades', 401, 'grades need sign-in'],
      ['anon', 'GET', '/api/state', 401, 'synced state needs sign-in'],
      ['anon', 'PUT', '/api/state', 401, 'writing synced state needs sign-in', { key: 'k', value: 1 }],
      ['anon', 'GET', '/api/notes', 401, 'notes need sign-in'],
      ['anon', 'GET', '/api/account/export', 401, 'the account export needs sign-in'],
      ['anon', 'DELETE', '/api/account', 401, 'deleting an account needs sign-in'],
      ['anon', 'GET', '/api/sheets', 401, 'the sheet list needs sign-in'],
      ['anon', 'GET', '/api/review/me', 401, 'the reviewer check needs sign-in'],
      ['anon', 'GET', '/api/admin/contact', [401, 403, 404], 'the admin inbox is closed'],
      ['anon', 'GET', '/api/admin/reports', [401, 403, 404], 'the admin reports are closed'],
      // signed in, not in the class
      ['X', 'GET', R + '/state', 403, 'an outsider cannot read room state'],
      ['X', 'GET', R + '/assignments', 403, 'an outsider cannot read assignments'],
      ['X', 'POST', R + '/assignments', 403, 'an outsider cannot assign', { ref: 'Berakhot 3a' }],
      ['X', 'GET', A + '/grades', 403, 'an outsider cannot read grades'],
      ['X', 'PUT', A + '/grades/' + S1.id, 403, 'an outsider cannot set a grade', { grade: '100' }],
      ['X', 'GET', R + '/members', 403, 'an outsider cannot list the class'],
      ['X', 'GET', R + '/messages', 403, 'an outsider cannot read messages'],
      ['X', 'PATCH', R, 403, 'an outsider cannot rename the class', { name: 'mine now' }],
      ['X', 'DELETE', R, 403, 'an outsider cannot delete the class'],
      ['X', 'POST', R + '/code', 403, 'an outsider cannot rotate the invite code'],
      ['X', 'GET', '/api/sheets/' + classSheet, 403, 'a class sheet is closed to outsiders'],
      ['X', 'GET', '/api/rooms', 200, 'an outsider sees only their own list'],
      ['anon', 'POST', '/api/sheets/' + classSheet + '/report', 404, 'a class sheet cannot be reported signed out', { reason: 'x' }],
      ['X', 'POST', '/api/sheets/' + classSheet + '/report', 404, 'a class sheet cannot be reported from outside the class', { reason: 'x' }],
      ['S2', 'POST', '/api/sheets/' + classSheet + '/report', 200, 'a classmate can report it', { reason: 'x' }],
      // a student in the class
      ['S1', 'GET', R + '/state', 200, 'a student can read room state'],
      ['S1', 'POST', R + '/pointer', 403, 'a student cannot move the shared place', { ref: 'Berakhot 2a', start: 'g0', end: 'g3' }],
      ['S1', 'POST', R + '/assignments', 403, 'a student cannot assign', { ref: 'Berakhot 3a' }],
      ['S1', 'DELETE', A, 403, 'a student cannot delete an assignment'],
      ['S1', 'GET', A + '/status', 403, 'a student cannot read who finished'],
      ['S1', 'PUT', A + '/grades/' + S2.id, 403, 'a student cannot set a grade', { grade: '100' }],
      ['S1', 'DELETE', A + '/grades/' + S2.id, 403, 'a student cannot clear a grade'],
      ['S1', 'PATCH', R, 403, 'a student cannot rename the class', { name: 'mine now' }],
      ['S1', 'DELETE', R, 403, 'a student cannot delete the class'],
      ['S1', 'POST', R + '/code', 403, 'a student cannot rotate the invite code'],
      ['S1', 'POST', R + '/members/' + S2.id + '/role', 403, 'a student cannot change roles', { role: 'coteacher' }],
      ['S1', 'DELETE', R + '/members/' + S2.id, 403, 'a student cannot remove a classmate'],
      ['S1', 'GET', '/api/sheets/' + classSheet, 200, 'a student reads the class sheet'],
      ['S2', 'GET', '/api/sheets/' + classSheet, 200, 'a classmate reads the class sheet'],
      ['X', 'GET', '/api/sheets/' + ownSheet, [200, 403, 404], 'a sheet outside a class follows its own share rule'],
      // the teacher
      ['T', 'GET', A + '/status', 200, 'the teacher reads who finished'],
      ['T', 'GET', R + '/members', 200, 'the teacher lists the class'],
      ['T', 'POST', R + '/pointer', [200, 201], 'the teacher moves the shared place', { ref: 'Berakhot 2a', start: 'g0', end: 'g3' }],
      ['T', 'PUT', A + '/grades/' + X.id, vars.GRADES_ENABLED === '1' ? 404 : 403, 'a grade for someone outside the class is refused', { grade: '90' }],
      ['T', 'PUT', A + '/grades/' + T.id, vars.GRADES_ENABLED === '1' ? 404 : 403, 'a teacher cannot grade themselves', { grade: '90' }],
    ];
    for (const [actor, method, route, expect, what, body] of cases) {
      const who = { T, S1, S2, X }[actor];
      const x = who ? await who.call(method, route, body) : await call(null, method, route, body);
      const want = Array.isArray(expect) ? expect : [expect];
      ok(`${actor === 'anon' ? 'signed out' : actor} ${method} ${route.replace(room.id, ':room').replace(asg.id, ':assignment').replace(classSheet, ':sheet').replace(ownSheet, ':sheet').replace(S1.id, ':s1').replace(S2.id, ':s2').replace(X.id, ':x').replace(T.id, ':t')}: ${what} (${want.join(' or ')})`, want.includes(x.status), 'got ' + x.status + ' ' + JSON.stringify(x.json).slice(0, 120));
    }

    // the body limit holds with a declared length and with a chunked body that declares none (BUG-17)
    const big = JSON.stringify({ name: 'x'.repeat(300000) });
    for (const [what, init] of [
      ['with a content length', { body: big }],
      ['sent in chunks', { body: new ReadableStream({ start(c) { for (let i = 0; i < big.length; i += 16000) c.enqueue(new TextEncoder().encode(big.slice(i, i + 16000))); c.close(); } }), duplex: 'half' }],
    ]) {
      const x = await fetch(base + '/api/rooms', { method: 'POST', headers: { 'content-type': 'application/json', cookie: T.cookie }, ...init });
      ok('an oversized body ' + what + ' is refused with 413', x.status === 413, 'got ' + x.status);
    }

    // what the refused calls must not have changed
    const after = await T.call('GET', R + '/members');
    ok('the class still has its teacher and both students after the refused calls', after.status === 200 && (after.json.members || []).length === 3, JSON.stringify(after.json).slice(0, 160));
    ok('the class still has its name after the refused rename', (await T.call('GET', '/api/rooms')).json.rooms.some((r) => r.id === room.id && r.name === 'Class'));
    ok('the assignment is still there after the refused delete', ((await S1.call('GET', R + '/assignments')).json.assignments || []).some((a) => a.id === asg.id));

    // a student only ever sees their own grade, and who can set one depends on the flag
    const put = await T.call('PUT', A + '/grades/' + S1.id, { grade: '95', comment: 'good' });
    if (vars.GRADES_ENABLED === '1') {
      ok('with grades on, the teacher can set a grade', put.status === 200, 'got ' + put.status);
      await T.call('PUT', A + '/grades/' + S2.id, { grade: '70' });
      const seenBy1 = (await S1.call('GET', A + '/grades')).json.grades || [];
      ok('with grades on, a student sees only their own grade', seenBy1.length === 1 && seenBy1[0].userId === S1.id && seenBy1.every((g) => g.grade === '95'), JSON.stringify(seenBy1));
      ok('with grades on, the teacher sees every grade', ((await T.call('GET', A + '/grades')).json.grades || []).length === 2);
      ok('with grades on, an outsider still cannot read them', (await X.call('GET', A + '/grades')).status === 403);
      const del = await T.call('DELETE', A + '/grades/' + S2.id);
      ok('with grades on, the teacher can clear a grade', del.status === 200, 'got ' + del.status);
    } else {
      ok('with grades off, setting a grade is refused', put.status === 403 && /not switched on/.test(put.json.error || put.json.message || JSON.stringify(put.json)), 'got ' + put.status + ' ' + JSON.stringify(put.json));
      ok('with grades off, no grade was stored', ((await T.call('GET', A + '/grades')).json.grades || []).length === 0);
      // IY-T010: the DELETE route used to skip the flag check PUT had, now both are refused, and a grade recorded earlier is left alone
      const seed = spawnSync(wrangler, ['d1', 'execute', 'DB', '--local', '--persist-to', dir, '--command', `INSERT INTO assignment_grades(assignment_id,user_id,room_id,grade,comment,graded_at) VALUES('${asg.id}','${S1.id}','${room.id}','88','earlier','2026-01-01T00:00:00.000Z')`], { cwd: root });
      ok('a grade recorded earlier is put in the local database', seed.status === 0, String(seed.stderr || seed.stdout).slice(-200));
      const del = await T.call('DELETE', A + '/grades/' + S1.id);
      ok('with grades off, a teacher DELETE is refused like PUT', del.status === 403 && /not switched on/.test(del.json.error || del.json.message || JSON.stringify(del.json)), 'got ' + del.status + ' ' + JSON.stringify(del.json));
      ok('with grades off, a student DELETE is refused', (await S1.call('DELETE', A + '/grades/' + S1.id)).status === 403);
      ok('with grades off, the grade recorded earlier is still there for the teacher', ((await T.call('GET', A + '/grades')).json.grades || []).some((g) => g.userId === S1.id && g.grade === '88'));
      ok('with grades off, the student still sees their own grade', ((await S1.call('GET', A + '/grades')).json.grades || []).some((g) => g.grade === '88'));
    }

    // co-teachers
    const co = await T.call('POST', R + '/members/' + S2.id + '/role', { role: 'coteacher' });
    if (vars.CO_TEACHERS_ENABLED === '1') {
      ok('with co-teachers on, the owner can make one', co.status === 200, 'got ' + co.status);
      ok('a co-teacher can read who finished', (await S2.call('GET', A + '/status')).status === 200);
      ok('a co-teacher cannot delete the class', (await S2.call('DELETE', R)).status === 403);
      ok('a co-teacher cannot rename the class', (await S2.call('PATCH', R, { name: 'x' })).status === 403);
      ok('a co-teacher cannot remove the owner', (await S2.call('DELETE', R + '/members/' + T.id)).status === 400 || (await S2.call('DELETE', R + '/members/' + T.id)).status === 403);
    } else {
      ok('with co-teachers off, making one is refused', co.status === 403, 'got ' + co.status);
      ok('with co-teachers off, the student is still not a teacher', (await S2.call('GET', A + '/status')).status === 403);
    }

    // sheet questions
    const qs = await S2.call('POST', '/api/sheets/' + classSheet + '/questions', { body: 'why?' });
    if (vars.SHEET_QUESTIONS_ENABLED === '1') ok('with sheet questions on, the sheet must allow them', [200, 201, 403].includes(qs.status), 'got ' + qs.status);
    else ok('with sheet questions off, asking is refused', qs.status !== 200 && qs.status !== 201, 'got ' + qs.status);
    ok('an outsider cannot read the questions on a class sheet', [403, 404, 401].includes((await X.call('GET', '/api/sheets/' + classSheet + '/questions')).status));

    // one account never reads another's synced state
    await S1.call('PUT', '/api/state', { key: 'iyun_private_marker', value: 'secret-of-s1' });
    const s2state = JSON.stringify((await S2.call('GET', '/api/state')).json);
    ok('a second account does not get the first account state', !s2state.includes('secret-of-s1'), s2state.slice(0, 160));
    const crossed = await call(S2.cookie, 'GET', '/api/state');
    const hdr = await fetch(base + '/api/state', { headers: { cookie: S2.cookie, 'x-iyun-owner': S1.id } });
    ok('a tab left open on another account is refused (409)', hdr.status === 409 && crossed.status === 200, 'got ' + hdr.status);

    // a signed-in person cannot reach the admin routes
    ok('a normal account cannot read the admin inbox', [401, 403, 404].includes((await S1.call('GET', '/api/admin/contact')).status));
    const rv = await S1.call('GET', '/api/review/me');
    ok('a normal account is not on the reviewer list', rv.status === 200 && rv.json.reviewer === false, JSON.stringify(rv.json));
    ok('a normal account cannot load review drafts', (await S1.call('GET', '/api/review/drafts/berakhot.json')).status === 403);

    // signing out ends the session
    const outer = await person('leaver');
    await outer.call('POST', '/api/auth/signout');
    ok('after sign-out the old cookie is signed out', (await outer.call('GET', '/api/rooms')).status === 401);
    ok('a made-up cookie is signed out', (await call('iyun_session=not-a-real-session', 'GET', '/api/rooms')).status === 401);
  } finally {
    w.kill('SIGKILL');
    await wait(300);
  }
}

await run('production flags (classrooms on; grades, co-teachers, sheet questions off)', { CLASSROOMS_ENABLED: '1' });
await run('every flag on', { CLASSROOMS_ENABLED: '1', GRADES_ENABLED: '1', CO_TEACHERS_ENABLED: '1', SHEET_QUESTIONS_ENABLED: '1' });
console.log(failed ? `\n${failed} of ${total} failed` : `\nall ${total} passed`);
process.exit(failed ? 1 : 0);
