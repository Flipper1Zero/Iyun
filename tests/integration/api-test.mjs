// tests the http api directly with no browser, by default it starts the node server on a temporary data folder, pass --base to point it at something else such as wrangler dev, so the worker and the node server are held to the same behaviour, run: node tests/integration/api-test.mjs [--base=http://localhost:8788 --admin-key=KEY]
import clientPaths from '../../scripts/lib/client-paths.cjs';
const { clientPath } = clientPaths;
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import stateKeys from '../../worker/state-keys.js';
import { spawn } from 'node:child_process';
import { freePort } from '../../scripts/lib/free-port.mjs';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, '').split('=');
    return [k, v ?? true];
  })
);
let BASE = args.base,
  srv = null,
  data = null,
  hook = null,
  hookGot = [];
const ADMIN = args['admin-key'] || 'api-test-admin';
// no --base given, so start our own server on a random port with throwaway data, so the run never touches real data or a dev server
if (!BASE) {
  const PORT = await freePort();
  BASE = 'http://127.0.0.1:' + PORT;
  data = fs.mkdtempSync(path.join(os.tmpdir(), 'api-'));
  // a tiny receiver for the contact webhook, so the test can see what would be sent
  hookGot = [];
  hook = http.createServer((req, res) => {
    let b = '';
    req.on('data', (c) => (b += c));
    req.on('end', () => {
      hookGot.push(b);
      res.end('ok');
    });
  });
  await new Promise((r) => hook.listen(0, '127.0.0.1', r));
  srv = spawn(process.execPath, ['server.js'], {
    cwd: root,
    env: {
      ...process.env,
      PORT: String(PORT),
      HOST: '127.0.0.1',
      IYUN_DATA_DIR: data,
      ADMIN_KEY: ADMIN,
      CONTACT_WEBHOOK_URL: 'http://127.0.0.1:' + hook.address().port + '/',
      CLASSROOMS_ENABLED: '1', // the classroom checks below need it, the off-by-default case has its own server
      SHEET_QUESTIONS_ENABLED: '1', // same for questions on sheets
      CO_TEACHERS_ENABLED: '1', // and for co-teachers
      GRADES_ENABLED: '1', // and for grades
    },
    stdio: 'ignore',
  });
  for (let i = 0; i < 50; i++) {
    try {
      if ((await fetch(BASE + '/api/status')).ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
}
let fail = 0,
  total = 0;
const ok = (n, c, d = '') => {
  total++;
  if (!c) fail++;
  console.log((c ? '  ✓ ' : '  ✗ ') + n + (!c && d ? '  → ' + d : ''));
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// one fake person, keeps its own session cookie and its own list of live events
class User {
  constructor(name) {
    this.name = name;
    this.cookie = '';
    this.events = [];
    this.abort = null;
  }
  async call(method, route, body, extra = {}) {
    const r = await fetch(BASE + '/api/' + route, {
      method,
      headers: { 'content-type': 'application/json', cookie: this.cookie, ...extra },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const set = r.headers.get('set-cookie');
    if (set) {
      const m = /iyun_session=([^;]*)/.exec(set);
      if (m) this.cookie = m[1] ? 'iyun_session=' + m[1] : '';
    }
    let j = {};
    try {
      j = await r.json();
    } catch {}
    return { status: r.status, json: j };
  }
  async signup() {
    this.email = this.name + Date.now() + Math.floor(Math.random() * 1e6) + '@example.com';
    const r = await this.call('POST', 'auth/signup', {
      name: this.name,
      email: this.email,
      password: 'password-' + this.name,
      ageConfirmed: true,
    });
    this.id = r.json.user?.id;
    return r.status === 200 || r.status === 201;
  }
  stream() {
    // open the server-sent events stream and keep every event for later assertions
    this.abort = new AbortController();
    fetch(BASE + '/api/events', { headers: { cookie: this.cookie }, signal: this.abort.signal })
      .then(async (r) => {
        const rd = r.body.getReader(),
          dec = new TextDecoder();
        let buf = '';
        while (true) {
          const { done, value } = await rd.read();
          if (done) break;
          buf += dec.decode(value, { stream: true });
          let i;
          while ((i = buf.indexOf('\n\n')) >= 0) {
            const chunk = buf.slice(0, i);
            buf = buf.slice(i + 2);
            const ev = /^event: (.+)$/m.exec(chunk),
              dt = /^data: (.+)$/m.exec(chunk);
            if (ev && dt) {
              try {
                this.events.push({ type: ev[1], data: JSON.parse(dt[1]) });
              } catch {}
            }
          }
        }
      })
      .catch(() => {});
  }
  got(type, pred = () => true) {
    return this.events.some((e) => e.type === type && pred(e.data));
  }
  close() {
    this.abort?.abort();
  }
}
try {
  // pages carry the same security headers the production worker sends
  const page = await fetch(BASE + '/about.html');
  ok(
    'static pages send the security headers',
    page.headers.get('x-content-type-options') === 'nosniff' &&
      page.headers.get('x-frame-options') === 'SAMEORIGIN' &&
      page.headers.get('referrer-policy') === 'strict-origin-when-cross-origin' &&
      /camera=\(\)/.test(page.headers.get('permissions-policy') || '') &&
      /script-src 'self'(;|$)/.test(page.headers.get('content-security-policy') || '')
  );
  const policy = async (file) => (await fetch(BASE + '/' + file)).headers.get('content-security-policy');
  ok(
    'only the voice finder may run WebAssembly, and its files are served',
    /script-src 'self' 'wasm-unsafe-eval';/.test(await policy('shiur-voices.js')) &&
      /script-src 'self';/.test(await policy('shiur-sync.js')) &&
      (await fetch(BASE + '/vendor/voice/ort.wasm', { method: 'HEAD' })).headers.get('content-type') === 'application/wasm' &&
      (await fetch(BASE + '/vendor/voice/speaker.onnx', { method: 'HEAD' })).ok
  );
  // big text files are gzipped when asked for, and sent as-is otherwise
  const gzPage = await fetch(BASE + '/about.html', { headers: { 'accept-encoding': 'gzip' } });
  const plainPage = await fetch(BASE + '/about.html', {
    headers: { 'accept-encoding': 'identity' },
  });
  ok(
    'static files are gzipped on request and plain otherwise',
    gzPage.headers.get('content-encoding') === 'gzip' &&
      !plainPage.headers.get('content-encoding') &&
      (await gzPage.text()) === (await plainPage.text())
  );
  console.log('Accounts');
  const A = new User('ann'),
    B = new User('ben'),
    C = new User('cy');
  ok('sign up three users', (await A.signup()) && (await B.signup()) && (await C.signup()));
  ok(
    'wrong password is rejected',
    (
      await new User('x').call('POST', 'auth/signin', {
        email: 'nobody@example.com',
        password: 'whatever123',
      })
    ).status === 401
  );
  ok('session works', (await A.call('GET', 'auth/me')).json.user?.name === 'ann');

  console.log('Sheets, reports, moderation');
  const emptySheet = await A.call('POST', 'sheets', { title: '', blocks: [] });
  ok('empty sheet is rejected', emptySheet.status === 400);
  const createRes = await A.call('POST', 'sheets', {
    title: 'Test sheet',
    blocks: [
      {
        type: 'passage',
        ref: 'Genesis 1:1',
        he: 'בראשית',
        en: 'In the beginning',
        url: 'book.html?name=Genesis&ref=1&seg=1',
        license: 'CC0',
      },
      { type: 'note', text: '<script>alert(1)</script> my note' },
      { type: 'passage', ref: 'x', he: 'y', url: 'https://evil.example/' },
    ],
  });
  ok('create sheet', createRes.status === 201 && /^[0-9a-f]{12,40}$/.test(createRes.json.id || ''));
  const sid = createRes.json.id;
  const publicSheet = (await new User('anon').call('GET', 'sheets/' + sid)).json.sheet;
  ok(
    'public read works without sign-in',
    publicSheet?.title === 'Test sheet' &&
      publicSheet.author === 'ann' &&
      publicSheet.blocks.length === 3
  );
  ok(
    'off-site links are stripped',
    publicSheet.blocks[2].url === '' && publicSheet.blocks[0].url.startsWith('book.html?')
  );
  ok(
    'mine flag only for the owner',
    publicSheet.mine === false && (await A.call('GET', 'sheets/' + sid)).json.sheet.mine === true
  );
  ok('list my sheets', (await A.call('GET', 'sheets')).json.sheets.length === 1);
  ok('non-owner cannot delete', (await B.call('DELETE', 'sheets/' + sid)).status === 404);
  for (const u of [A, B, C]) await u.call('POST', 'sheets/' + sid + '/report', { reason: 'spam' });
  const afterReports = await new User('anon2').call('GET', 'sheets/' + sid);
  ok(
    'three reports hide the sheet (410 for the public)',
    afterReports.status === 410,
    'status ' + afterReports.status
  );
  ok(
    'the owner can still see it',
    (await A.call('GET', 'sheets/' + sid)).json.sheet?.hidden === true
  );
  ok(
    'admin API is closed without the key',
    (await new User('anon3').call('GET', 'admin/reports')).status === 404
  );
  const rep = await new User('adm').call('GET', 'admin/reports', undefined, {
    authorization: 'Bearer ' + ADMIN,
  });
  ok(
    'admin sees the reported sheet with reasons',
    rep.json.sheets?.some((s) => s.id === sid && s.reports.length >= 3),
    JSON.stringify(rep.json).slice(0, 120)
  );
  await new User('adm').call(
    'POST',
    'admin/sheets/' + sid,
    { action: 'restore' },
    { authorization: 'Bearer ' + ADMIN }
  );
  ok(
    'admin restore reopens it',
    (await new User('anon4').call('GET', 'sheets/' + sid)).status === 200
  );
  ok(
    'owner deletes it',
    (await A.call('DELETE', 'sheets/' + sid)).status === 200 &&
      (await new User('anon5').call('GET', 'sheets/' + sid)).status === 404
  );

  // a signed-out reporter can come back from new addresses, so only signed-in reports hide a sheet
  {
    const sid3 = (
      await A.call('POST', 'sheets', { title: 'Open report sheet', blocks: [{ type: 'note', text: 'x' }] })
    ).json.id;
    const anonReport = await new User('anonR').call('POST', 'sheets/' + sid3 + '/report', { reason: 'signed-out-report' });
    ok('a signed-out report is still accepted', anonReport.status === 200, JSON.stringify(anonReport));
    await B.call('POST', 'sheets/' + sid3 + '/report', { reason: 'spam' });
    await C.call('POST', 'sheets/' + sid3 + '/report', { reason: 'spam' });
    ok(
      'two signed-in reports and a signed-out one leave the sheet up',
      (await new User('anonR2').call('GET', 'sheets/' + sid3)).status === 200
    );
    await A.call('DELETE', 'sheets/' + sid3);
  }

  console.log('Groups, presence, live and room events');
  const room = (await A.call('POST', 'rooms', { name: 'Beit Test' })).json.room;
  ok('create group', !!room?.id);
  A.stream();
  await wait(700);
  B.stream();
  await wait(700);
  ok(
    'a new invite code is 10 easy characters with no hyphen',
    /^[a-hj-km-np-z2-9]{10}$/.test(room.code),
    room.code
  );
  const join = await B.call('POST', 'rooms/join', { code: room.code });
  ok('join with invite code', join.status === 200);
  // a sheet can carry a dedication and be limited to one class, a is in the class with b, c is not
  const cs = await A.call('POST', 'sheets', {
    title: 'Class only',
    dedication: '  In honor of the class  ',
    roomId: room.id,
    blocks: [{ type: 'note', text: 'for the class' }],
  });
  ok('a class-only sheet with a dedication is created', cs.status === 201);
  const csId = cs.json.id,
    csAnon = await new User('anon-cs').call('GET', 'sheets/' + csId),
    csC = await C.call('GET', 'sheets/' + csId),
    csB = await B.call('GET', 'sheets/' + csId),
    csA = await A.call('GET', 'sheets/' + csId);
  ok(
    'a class-only sheet is closed to signed-out visitors (401) and to people outside the class (403)',
    csAnon.status === 401 &&
      csC.status === 403 &&
      !JSON.stringify(csC.json).includes('for the class')
  );
  ok(
    'a class member and the author can open it, with the dedication trimmed and the class named',
    csB.status === 200 &&
      csA.status === 200 &&
      csB.json.sheet.dedication === 'In honor of the class' &&
      csB.json.sheet.classOnly === 'Beit Test'
  );
  ok(
    'a sheet cannot be limited to a class its author is not in',
    (
      await C.call('POST', 'sheets', {
        title: 'x',
        roomId: room.id,
        blocks: [{ type: 'note', text: 'x' }],
      })
    ).status === 403
  );
  ok(
    'my sheets list says which are class-only',
    (await A.call('GET', 'sheets')).json.sheets.some((x) => x.id === csId && x.room_id === room.id)
  );
  // the report route follows the same access rule as reading (BUG-18)
  const repOut = await C.call('POST', 'sheets/' + csId + '/report', { reason: 'x' }),
    repAnon = await new User('anon-rep').call('POST', 'sheets/' + csId + '/report', { reason: 'x' });
  ok(
    'a class-only sheet cannot be reported from outside the class, and the refusal says nothing about it',
    repOut.status === 404 && repAnon.status === 404 && !JSON.stringify([repOut.json, repAnon.json]).includes('Class only'),
    repOut.status + ' ' + repAnon.status
  );
  ok('a class member can report it', (await B.call('POST', 'sheets/' + csId + '/report', { reason: 'x' })).status === 200);
  await A.call('DELETE', 'sheets/' + csId);

  // questions on a sheet: the author opts in per sheet, only signed-in readers can ask, each reader sees only their own thread
  const qs = await A.call('POST', 'sheets', {
    title: 'With questions',
    allowQuestions: true,
    blocks: [{ type: 'note', text: 'ask me' }],
  });
  const qsId = qs.json.id,
    noQs = await A.call('POST', 'sheets', {
      title: 'No questions',
      blocks: [{ type: 'note', text: 'x' }],
    });
  ok(
    'the status says sheet questions are on, and the sheet says the author allows them',
    (await new User('anon-q').call('GET', 'status')).json.sheetQuestions === true &&
      (await new User('anon-q2').call('GET', 'sheets/' + qsId)).json.sheet.allowQuestions ===
        true &&
      (await new User('anon-q3').call('GET', 'sheets/' + noQs.json.id)).json.sheet
        .allowQuestions === false
  );
  ok(
    'a signed-out visitor cannot ask',
    (await new User('anon-q4').call('POST', 'sheets/' + qsId + '/questions', { body: 'hi?' }))
      .status === 401
  );
  ok(
    'nobody can ask on a sheet whose author did not allow it',
    (await C.call('POST', 'sheets/' + noQs.json.id + '/questions', { body: 'hi?' })).status === 403
  );
  ok(
    'the author cannot ask on their own sheet',
    (await A.call('POST', 'sheets/' + qsId + '/questions', { body: 'hi?' })).status === 400
  );
  ok(
    'an empty question is refused',
    (await C.call('POST', 'sheets/' + qsId + '/questions', { body: '   ' })).status === 400
  );
  const asked = await C.call('POST', 'sheets/' + qsId + '/questions', {
    body: 'What is the source of this?',
  });
  ok('a signed-in reader can ask', asked.status === 201 && asked.json.question.mine === true);
  const qid = asked.json.question.id;
  const authorView = (await A.call('GET', 'sheets/' + qsId + '/questions')).json.questions,
    otherView = (await B.call('GET', 'sheets/' + qsId + '/questions')).json.questions,
    askerView = (await C.call('GET', 'sheets/' + qsId + '/questions')).json.questions;
  ok(
    'the author sees every question with the asker’s name, another reader sees none, the asker sees their own',
    authorView.length === 1 &&
      !!authorView[0].name &&
      otherView.length === 0 &&
      askerView.length === 1 &&
      askerView[0].name === undefined
  );
  ok(
    'only the author can answer',
    (await B.call('POST', 'sheets/' + qsId + '/questions/' + qid + '/reply', { reply: 'x' }))
      .status === 403 &&
      (await C.call('POST', 'sheets/' + qsId + '/questions/' + qid + '/reply', { reply: 'x' }))
        .status === 403
  );
  ok(
    'the author answers and the asker sees it',
    (
      await A.call('POST', 'sheets/' + qsId + '/questions/' + qid + '/reply', {
        reply: 'Berakhot 2a',
      })
    ).status === 200 &&
      (await C.call('GET', 'sheets/' + qsId + '/questions')).json.questions[0].reply ===
        'Berakhot 2a'
  );
  ok(
    'a reader cannot delete someone else’s question',
    (await B.call('DELETE', 'sheets/' + qsId + '/questions/' + qid)).status === 403
  );
  for (let i = 0; i < 3; i++)
    await C.call('POST', 'sheets/' + qsId + '/questions', { body: 'more ' + i });
  ok(
    'at most three unanswered questions per reader per sheet',
    (await C.call('POST', 'sheets/' + qsId + '/questions', { body: 'one too many' })).status === 429
  );
  ok(
    'the asker can delete their own question',
    (await C.call('DELETE', 'sheets/' + qsId + '/questions/' + qid)).status === 200
  );
  ok(
    'the data export includes the questions a user asked',
    (await C.call('GET', 'account/export')).json.sheetQuestions?.length >= 3
  );
  await A.call('DELETE', 'sheets/' + qsId);
  await A.call('DELETE', 'sheets/' + noQs.json.id);
  await wait(700);
  ok(
    'A is told a member joined (roomchange event)',
    A.got('roomchange', (d) => d.roomId === room.id)
  );
  const mem = (await A.call('GET', 'rooms/' + room.id + '/members')).json.members;
  ok(
    'members list reports presence',
    mem.length === 2 && mem.find((m) => m.name === 'ben')?.online === true,
    JSON.stringify(mem)
  );
  ok(
    'non-member is refused',
    (await C.call('GET', 'rooms/' + room.id + '/members')).status === 403
  );
  const msg = await B.call('POST', 'rooms/' + room.id + '/messages', {
    ref: 'Shabbat 2a',
    body: 'hello',
  });
  await wait(500);
  ok(
    'message is delivered live to the other member',
    msg.status === 201 &&
      A.got('message', (d) => d.message?.body === 'hello' && d.message.userId === B.id)
  );
  const filtered = (
    await A.call('GET', 'rooms/' + room.id + '/messages?ref=' + encodeURIComponent('Shabbat 2a'))
  ).json.messages;
  ok(
    'messages can be filtered by passage',
    filtered.length === 1 &&
      (await A.call('GET', 'rooms/' + room.id + '/messages?ref=nothing')).json.messages.length === 0
  );
  await A.call('POST', 'rooms/' + room.id + '/live', {
    ref: 'Genesis.1',
    segment: 3,
    url: 'book.html?name=Genesis&category=Tanach&ref=1&seg=4',
  });
  await wait(500);
  ok(
    'live event carries a same-site link to follow',
    B.got(
      'live',
      (d) =>
        d.segment === 3 &&
        d.url === 'book.html?name=Genesis&category=Tanach&ref=1&seg=4' &&
        d.from === 'ann'
    )
  );
  await A.call('POST', 'rooms/' + room.id + '/live', {
    ref: 'x',
    segment: 1,
    url: 'https://evil.example/',
  });
  await wait(400);
  ok(
    'off-site live links are dropped',
    B.got('live', (d) => d.ref === 'x' && d.url === '')
  );
  console.log('Shiur rooms and assignments');
  const R = 'rooms/' + room.id + '/';
  const st = (await B.call('GET', R + 'state')).json;
  ok(
    "late joiner gets the owner's newest shared passage",
    st.current?.ref === 'x' && st.owner === false,
    JSON.stringify(st)
  );
  ok('state is private to members', (await C.call('GET', R + 'state')).status === 403);
  ok(
    'a student cannot move the pointer',
    (await B.call('POST', R + 'pointer', { ref: 'Berakhot.2a', start: 'g1', end: 'g3' })).status ===
      403
  );
  ok(
    'a bad pointer is refused',
    (await A.call('POST', R + 'pointer', { ref: 'Berakhot.2a' })).status === 400
  );
  await A.call('POST', R + 'pointer', {
    ref: 'Berakhot.2a',
    start: 'g1',
    end: 'g3',
    quote: 'מאימתי',
  });
  await wait(400);
  ok(
    "the owner's pointer reaches students live",
    B.got('pointer', (d) => d.start === 'g1' && d.end === 'g3' && d.from === 'ann')
  );
  const q = (
    await B.call('POST', R + 'questions', { ref: 'Berakhot.2a', body: '<b>why</b> ערבין?' })
  ).json.question;
  ok('a student can ask a question tied to a passage', !!q?.id && q.userId === B.id);
  await wait(300);
  ok(
    'the owner hears about it live',
    A.got('question', (d) => d.question?.id === q.id)
  );
  ok(
    'a blank question is refused',
    (await B.call('POST', R + 'questions', { body: '  ' })).status === 400
  );
  ok(
    'a student cannot mark it answered',
    (await B.call('POST', R + 'questions/' + q.id + '/answered')).status === 403
  );
  ok(
    'the owner marks it answered',
    (await A.call('POST', R + 'questions/' + q.id + '/answered')).status === 200
  );
  const q2 = (await B.call('POST', R + 'questions', { ref: 'Berakhot.2b', body: 'and here?' })).json
    .question;
  ok(
    'a student cannot attach a reply by marking it answered',
    (await B.call('POST', R + 'questions/' + q2.id + '/answered', { reply: 'x' })).status === 403
  );
  const replied = await A.call('POST', R + 'questions/' + q2.id + '/answered', {
    reply: '  See Rashi on the first line.  ' + 'x'.repeat(1200),
  });
  ok(
    'the owner can answer with a written reply, trimmed and capped at 1000 characters',
    replied.status === 200 &&
      replied.json.reply.startsWith('See Rashi') &&
      replied.json.reply.length === 1000,
    String(replied.json.reply?.length)
  );
  ok(
    'the reply shows with the question for the asker',
    (await B.call('GET', R + 'questions')).json.questions.some(
      (x) => x.id === q2.id && /^See Rashi/.test(x.reply || '')
    )
  );
  const firstAt = (await B.call('GET', R + 'questions')).json.questions.find(
    (x) => x.id === q2.id
  ).answered_at;
  const edited = await A.call('POST', R + 'questions/' + q2.id + '/answered', {
    reply: 'Better: see Tosafot too.',
  });
  const afterEdit = (await B.call('GET', R + 'questions')).json.questions.find(
    (x) => x.id === q2.id
  );
  ok(
    'the owner can edit the reply and the first answered time is kept',
    edited.status === 200 &&
      afterEdit.reply === 'Better: see Tosafot too.' &&
      afterEdit.answered_at === firstAt
  );
  await A.call('POST', R + 'questions/' + q2.id + '/answered');
  ok(
    'marking answered again without a reply key keeps the reply',
    (await B.call('GET', R + 'questions')).json.questions.find((x) => x.id === q2.id).reply ===
      'Better: see Tosafot too.'
  );
  await A.call('POST', R + 'questions/' + q2.id + '/answered', { reply: '' });
  const removed = (await B.call('GET', R + 'questions')).json.questions.find((x) => x.id === q2.id);
  ok(
    'an empty reply removes it but the question stays answered',
    removed.reply === null && !!removed.answered_at
  );
  ok(
    'a student cannot edit or remove a reply',
    (await B.call('POST', R + 'questions/' + q2.id + '/answered', { reply: 'mine' })).status === 403
  );
  await A.call('POST', R + 'questions/' + q2.id + '/answered', {
    reply: 'See Rashi on the first line.',
  });
  ok(
    'a plain Mark answered keeps working with no reply',
    (await B.call('GET', R + 'questions')).json.questions.find((x) => x.id === q.id).reply === null
  );
  const ql = (await B.call('GET', R + 'questions')).json.questions.filter((x) => x.id === q.id);
  ok(
    'the list shows it as answered, text kept as text',
    ql.length === 1 && !!ql[0].answered_at && ql[0].body === '<b>why</b> ערבין?'
  );
  ok('recap is owner only', (await B.call('GET', R + 'recap')).status === 403);
  const rc = (await A.call('GET', R + 'recap')).json;
  ok(
    'recap lists passages covered + questions asked',
    rc.passages.length >= 2 && rc.questions.length === 2
  );
  const asg = await B.call('POST', R + 'assignments', { ref: 'Berakhot.2a' });
  ok('a student cannot assign', asg.status === 403);
  ok(
    'a bad due date is refused',
    (await A.call('POST', R + 'assignments', { ref: 'Berakhot.2a', due_at: 'soon-ish' })).status ===
      400
  );
  const as1 = (
    await A.call('POST', R + 'assignments', {
      ref: 'Berakhot.2a',
      ref_end: 'Berakhot.3b',
      note: 'bring one question',
      due_at: '2031-01-05',
    })
  ).json.assignment;
  ok(
    'the owner assigns a range with a note + due date',
    !!as1?.id && as1.due_at.startsWith('2031-01-05')
  );
  await wait(300);
  ok(
    'students are told live',
    B.got('assignment', (d) => d.assignment?.id === as1.id)
  );
  ok(
    'students see it with no status of their own yet',
    (await B.call('GET', R + 'assignments')).json.assignments[0].mine === null
  );
  ok(
    'with no one sharing, the owner sees nobody',
    (await A.call('GET', R + 'assignments/' + as1.id + '/status')).json.shared.length === 0
  );
  ok(
    'the member count for an assignment does not include the teacher',
    (await A.call('GET', R + 'assignments/' + as1.id + '/status')).json.members === 1
  );
  ok(
    'students cannot read the roster',
    (await B.call('GET', R + 'assignments/' + as1.id + '/status')).status === 403
  );
  await B.call('POST', R + 'assignments/' + as1.id + '/status', { done: true });
  const shared = (await A.call('GET', R + 'assignments/' + as1.id + '/status')).json;
  ok(
    'after a student opts in the owner sees only their name + done',
    shared.shared.length === 1 && shared.shared[0].name === 'ben' && !!shared.shared[0].done_at
  );
  ok(
    'the student sees their own status',
    !!(await B.call('GET', R + 'assignments')).json.assignments[0].mine?.done_at
  );
  ok(
    'a student can undo done',
    (await B.call('POST', R + 'assignments/' + as1.id + '/status', { done: false })).json
      .done_at === null
  );
  await B.call('POST', R + 'assignments/' + as1.id + '/status', { done: true });
  ok(
    'a student cannot delete the assignment',
    (await B.call('DELETE', R + 'assignments/' + as1.id)).status === 403
  );
  // leaving the group takes the shared status with it
  ok('leaving the group works', (await B.call('DELETE', R + 'members/' + B.id)).status === 200);
  ok(
    'and removes their shared status',
    (await A.call('GET', R + 'assignments/' + as1.id + '/status')).json.shared.length === 0
  );
  await B.call('POST', 'rooms/join', { code: room.code });
  ok(
    'the owner deletes the assignment',
    (await A.call('DELETE', R + 'assignments/' + as1.id)).status === 200 &&
      (await A.call('GET', R + 'assignments')).json.assignments.length === 0
  );

  B.close();
  await wait(1200);
  const membersAfterClose = (await A.call('GET', 'rooms/' + room.id + '/members')).json.members;
  // the node server notices a closed stream at once, but the worker durable object only notices on its next probe, and local wrangler dev does not always pass the abort along, so against --base this check is only informational
  const benOffline = membersAfterClose.find((m) => m.name === 'ben')?.online === false;
  if (args.base && !benOffline)
    console.log(
      '  · presence: offline not yet reflected on this host (best-effort on Workers; clears on next keep-alive)'
    );
  else
    ok(
      'presence: B shows offline after disconnecting',
      benOffline,
      JSON.stringify(membersAfterClose)
    );
  ok(
    'non-owner cannot rename or delete',
    (await B.call('PATCH', 'rooms/' + room.id, { name: 'x' })).status === 403 &&
      (await B.call('DELETE', 'rooms/' + room.id)).status === 403
  );

  // closed classrooms are teacher-owned, protective by default, behind CLASSROOMS_ENABLED, off unless a site opts in
  console.log('Closed classrooms');
  const classStatus = (await new User('anon-st').call('GET', 'status')).json;
  if (!classStatus.classrooms) {
    const T0 = new User('tea0');
    await T0.signup();
    ok(
      'classrooms off: creating one is refused and no room is made',
      (await T0.call('POST', 'rooms', { name: 'Class', mode: 'class' })).status === 403 &&
        (await T0.call('GET', 'rooms')).json.rooms.length === 0
    );
  } else {
    const T = new User('teach'),
      S1 = new User('stu1'),
      S2 = new User('stu2'),
      S3 = new User('stu3');
    await T.signup();
    await S1.signup();
    await S2.signup();
    await S3.signup();
    const cr = await T.call('POST', 'rooms', { name: 'Gemara 11A', mode: 'class' });
    ok('a teacher can make a closed classroom', cr.status === 201 && cr.json.room.mode === 'class');
    const CR = 'rooms/' + cr.json.room.id + '/';
    ok(
      'a plain group is still open',
      (await T.call('POST', 'rooms', { name: 'chavrusa' })).json.room.mode === 'open'
    );
    await S1.call('POST', 'rooms/join', { code: cr.json.room.code });
    await S2.call('POST', 'rooms/join', { code: cr.json.room.code });
    T.stream();
    S1.stream();
    S2.stream();
    await wait(400);
    // questions on a class sheet: the person who wrote it learns the class's names only when they teach the class
    {
      const blocks = [{ type: 'note', text: 'x' }];
      const studentSheet = (await S1.call('POST', 'sheets', { title: 'Student sheet', blocks, roomId: cr.json.room.id, allowQuestions: true })).json.id,
        teacherSheet = (await T.call('POST', 'sheets', { title: 'Teacher sheet', blocks, roomId: cr.json.room.id, allowQuestions: true })).json.id;
      const q = (u, id, body) => u.call('POST', 'sheets/' + id + '/questions', { body });
      ok('a classmate can ask on a student-written class sheet', (await q(S2, studentSheet, 'why?')).status === 201);
      ok('a student can ask on a teacher-written class sheet', (await q(S1, teacherSheet, 'and this?')).status === 201);
      const seen = (await S1.call('GET', 'sheets/' + studentSheet + '/questions')).json.questions;
      ok('the student who wrote the sheet sees the question but not the classmate name', seen.length === 1 && seen[0].name === undefined && seen[0].mine === false, JSON.stringify(seen));
      ok('their response holds no name anywhere', !JSON.stringify(seen).includes('stu2') && !JSON.stringify(seen).includes(S2.id));
      const tview = (await T.call('GET', 'sheets/' + teacherSheet + '/questions')).json.questions;
      ok('the teacher who wrote a class sheet still sees who asked', tview.length === 1 && !!tview[0].name);
      ok('the asker still sees their own question without a name', (await S2.call('GET', 'sheets/' + studentSheet + '/questions')).json.questions[0].mine === true);
    }
    const tm = (await T.call('GET', CR + 'members')).json;
    ok('the teacher sees every member', tm.members.length === 3 && tm.count === 3);
    const sm = (await S1.call('GET', CR + 'members')).json;
    ok(
      'a student sees the teacher and themself, not other students',
      sm.members.length === 2 &&
        sm.members.some((x) => x.role === 'owner') &&
        sm.members.some((x) => x.id === S1.id) &&
        !sm.members.some((x) => x.id === S2.id)
    );
    ok('and still sees how many are in the class', sm.count === 3);
    ok(
      'a student cannot post to the class',
      (await S1.call('POST', CR + 'messages', { body: 'hi all', ref: '' })).status === 403
    );
    ok(
      'the teacher can, and students can read it',
      (await T.call('POST', CR + 'messages', { body: 'read 2a tonight', ref: '' })).status ===
        201 && (await S1.call('GET', CR + 'messages')).json.messages.length === 1
    );
    // x01 / ml-1: a student cannot lead the class, so their name and place never reach classmates
    ok(
      'a student cannot share their place with the class (403)',
      (await S1.call('POST', CR + 'live', { ref: 'Berakhot 2a', segment: 3 })).status === 403
    );
    await wait(300);
    ok(
      'and no classmate hears about it',
      !S2.got('live', (d) => d.fromId === S1.id) && !T.got('live', (d) => d.fromId === S1.id)
    );
    ok(
      'the teacher can share the place, and students follow it',
      (await T.call('POST', CR + 'live', { ref: 'Berakhot 2a', segment: 4 })).status === 200 &&
        (await wait(300), S1.got('live', (d) => d.fromId === T.id && d.segment === 4))
    );
    // x01 / ml-2: a class sheet a student wrote reaches classmates without the student's name
    const ss = await S1.call('POST', 'sheets', {
      title: 'My notes on 2a',
      blocks: [{ type: 'note', text: 'student work' }],
      roomId: cr.json.room.id,
    });
    const ssPath = 'sheets/' + ss.json.id;
    const ssS2 = await S2.call('GET', ssPath),
      ssT = await T.call('GET', ssPath),
      ssS1 = await S1.call('GET', ssPath);
    ok(
      'a classmate opens a student class sheet with no author name',
      ss.status === 201 && ssS2.status === 200 && ssS2.json.sheet.author === '' &&
        !JSON.stringify(ssS2.json).includes(S1.name),
      JSON.stringify(ssS2.json)
    );
    ok(
      'the teacher and the author still see the name',
      ssT.json.sheet.author === S1.name && ssS1.json.sheet.author === S1.name
    );
    const ts = await T.call('POST', 'sheets', {
      title: 'Teacher sheet',
      blocks: [{ type: 'note', text: 'from the rebbe' }],
      roomId: cr.json.room.id,
    });
    ok(
      "a teacher's class sheet keeps the teacher's name for students",
      (await S2.call('GET', 'sheets/' + ts.json.id)).json.sheet.author === T.name
    );
    const q = (await S1.call('POST', CR + 'questions', { ref: 'Berakhot.2a', body: 'why here?' }))
      .json.question;
    ok(
      'a student can still ask the teacher a question',
      !!q?.id && (await T.call('GET', CR + 'questions')).json.questions.length === 1
    );
    ok(
      'other students do not see that question',
      (await S2.call('GET', CR + 'questions')).json.questions.length === 0 &&
        (await S1.call('GET', CR + 'questions')).json.questions.length === 1
    );
    await wait(400);
    ok(
      'the question event reached only the teacher and the asker',
      T.got('question', (d) => d.question?.id === q.id) &&
        S1.got('question', (d) => d.question?.id === q.id) &&
        !S2.got('question', (d) => d.question?.id === q.id)
    );
    await T.call('POST', CR + 'questions/' + q.id + '/answered', {
      reply: 'Because of the Mishna.',
    });
    await wait(300);
    ok(
      'in a closed classroom the reply reaches the asker, not another student',
      (await S1.call('GET', CR + 'questions')).json.questions[0].reply ===
        'Because of the Mishna.' &&
        (await S2.call('GET', CR + 'questions')).json.questions.length === 0 &&
        S1.got('question', (d) => d.answered === q.id && d.reply === 'Because of the Mishna.') &&
        !S2.got('question', (d) => d.answered === q.id)
    );
    ok(
      'the answered event also stayed between teacher and asker',
      S1.got('question', (d) => d.answered === q.id) &&
        !S2.got('question', (d) => d.answered === q.id)
    );
    // presence: students never hear about each other, the teacher hears about students
    await S3.call('POST', 'rooms/join', { code: cr.json.room.code });
    S3.stream();
    await wait(700);
    ok(
      'the teacher is told when a student comes online',
      T.got('presence', (d) => d.userId === S3.id)
    );
    ok(
      'other students are not told who else is online',
      !S2.got('presence', (d) => d.userId === S3.id) &&
        !S2.got('presence', (d) => d.userId === S1.id)
    );
    ok(
      'a student cannot rotate the invite code',
      (await S1.call('POST', CR + 'code')).status === 403
    );
    const rot = await T.call('POST', CR + 'code');
    ok(
      'the teacher can rotate it, the old code stops working',
      rot.status === 200 &&
        rot.json.code !== cr.json.room.code &&
        (await new User('x1').call('POST', 'rooms/join', { code: cr.json.room.code })).status ===
          401
    );
    ok(
      'the new code works',
      (await S3.call('POST', 'rooms/join', { code: rot.json.code })).status === 200
    );
    ok(
      'an outsider cannot read the class',
      (await new User('out').call('GET', CR + 'members')).status === 401
    );
    const O = new User('outsider');
    await O.signup();
    ok(
      'a signed-in outsider is refused members, questions and messages',
      (await O.call('GET', CR + 'members')).status === 403 &&
        (await O.call('GET', CR + 'questions')).status === 403 &&
        (await O.call('GET', CR + 'messages')).status === 403
    );
    ok(
      'leaving removes a student from the class',
      (await S2.call('DELETE', CR + 'members/' + S2.id)).status === 200 &&
        (await S2.call('GET', CR + 'members')).status === 403
    );
    // s2 left the class earlier in this section, so s2 joins again with the current code
    await S2.call('POST', 'rooms/join', { code: (await T.call('POST', CR + 'code')).json.code });
    // grades: a teacher records one per student per assignment, the teachers see all, a student sees only their own, nobody else sees any
    ok(
      'the status says grades are on',
      (await new User('anon-g').call('GET', 'status')).json.grades === true
    );
    const gAsg = (
        await T.call('POST', CR + 'assignments', { ref: 'Berakhot.4a', note: 'for the grades' })
      ).json.assignment,
      G = CR + 'assignments/' + gAsg.id + '/grades/';
    ok(
      'a student cannot record a grade',
      (await S2.call('PUT', G + S3.id, { grade: '100' })).status === 403
    );
    ok(
      'an empty grade is refused with an example',
      (await T.call('PUT', G + S2.id, { grade: '   ' })).status === 400
    );
    ok(
      'a teacher cannot grade themself or someone who is not in the class',
      (await T.call('PUT', G + T.id, { grade: '100' })).status === 404 &&
        (await T.call('PUT', G + O.id, { grade: '100' })).status === 404
    );
    ok(
      'the teacher records a grade with a comment',
      (await T.call('PUT', G + S2.id, { grade: ' 95 ', comment: 'Careful reading of the Rashi.' }))
        .status === 200
    );
    await T.call('PUT', G + S3.id, { grade: 'x'.repeat(40) });
    const tAll = (await T.call('GET', CR + 'assignments/' + gAsg.id + '/grades')).json.grades,
      s2Own = (await S2.call('GET', CR + 'assignments/' + gAsg.id + '/grades')).json.grades,
      s1None = (await S1.call('GET', CR + 'assignments/' + gAsg.id + '/grades')).json.grades;
    ok(
      'the teacher sees every grade with names, a student sees only their own, a student with none sees none',
      tAll.length === 2 &&
        tAll.every((g) => !!g.name) &&
        s2Own.length === 1 &&
        s2Own[0].grade === '95' &&
        s2Own[0].comment === 'Careful reading of the Rashi.' &&
        s1None.length === 0
    );
    ok(
      'a grade is cut to twenty characters',
      tAll.find((g) => g.userId === S3.id).grade.length === 20
    );
    const s2List = (await S2.call('GET', CR + 'assignments')).json.assignments.find(
        (a) => a.id === gAsg.id
      ),
      s1List = (await S1.call('GET', CR + 'assignments')).json.assignments.find(
        (a) => a.id === gAsg.id
      );
    ok(
      'the assignment list shows a student their own grade and nobody else’s',
      s2List.grade?.grade === '95' && s1List.grade === null
    );
    await T.call('PUT', G + S2.id, { grade: '97' });
    ok(
      'grading again replaces the grade',
      (await S2.call('GET', CR + 'assignments/' + gAsg.id + '/grades')).json.grades[0].grade ===
        '97' &&
        (await T.call('GET', CR + 'assignments/' + gAsg.id + '/grades')).json.grades.length === 2
    );
    ok(
      'the data export includes a student’s own grades',
      (await S2.call('GET', 'account/export')).json.grades?.some((g) => g.grade === '97')
    );
    ok(
      'a student cannot delete a grade, the teacher can',
      (await S2.call('DELETE', G + S2.id)).status === 403 &&
        (await T.call('DELETE', G + S2.id)).status === 200 &&
        (await S2.call('GET', CR + 'assignments/' + gAsg.id + '/grades')).json.grades.length === 0
    );
    // a student who leaves takes their grades with them
    await S3.call('DELETE', CR + 'members/' + S3.id);
    await S3.call('POST', 'rooms/join', { code: (await T.call('POST', CR + 'code')).json.code });
    ok(
      'a student who leaves and comes back has no grade left',
      (await T.call('GET', CR + 'assignments/' + gAsg.id + '/grades')).json.grades.length === 0 &&
        (await S3.call('GET', CR + 'assignments')).json.assignments.find((a) => a.id === gAsg.id)
          .grade === null
    );
    ok(
      'deleting the assignment deletes its grades',
      (await (async () => {
        await T.call('PUT', G + S2.id, { grade: '88' });
        await T.call('DELETE', CR + 'assignments/' + gAsg.id);
        return (await S2.call('GET', CR + 'assignments')).json.assignments.some(
          (a) => a.id === gAsg.id
        );
      })()) === false
    );
    // co-teachers: the owner makes S1 a second teacher with the teacher's powers over students, but not over the class itself
    ok(
      'a student cannot make anyone a co-teacher',
      (await S2.call('POST', CR + 'members/' + S1.id + '/role', { role: 'coteacher' })).status ===
        403
    );
    ok(
      'a role other than coteacher or member is refused',
      (await T.call('POST', CR + 'members/' + S1.id + '/role', { role: 'owner' })).status === 400
    );
    ok(
      'the owner makes a student a co-teacher',
      (await T.call('POST', CR + 'members/' + S1.id + '/role', { role: 'coteacher' })).status ===
        200
    );
    const ctView = (await S2.call('GET', CR + 'members')).json.members;
    ok(
      'students now see both teachers and themself, still not other students',
      ctView.length === 3 &&
        ctView.filter((x) => x.role === 'owner' || x.role === 'coteacher').length === 2 &&
        !ctView.some((x) => x.id === S3.id) &&
        ctView.every((x) => x.joinedAt === undefined)
    );
    const ctTeacherView = (await S1.call('GET', CR + 'members')).json.members;
    ok(
      'a co-teacher sees every member with the date they joined, listed after the owner',
      ctTeacherView.length === 4 &&
        ctTeacherView[0].role === 'owner' &&
        ctTeacherView[1].role === 'coteacher' &&
        ctTeacherView.every((x) => /^\d{4}-\d\d-\d\dT/.test(x.joinedAt || ''))
    );
    ok(
      'a co-teacher can post to the class',
      (await S1.call('POST', CR + 'messages', { body: 'from the co-teacher', ref: '' })).status ===
        201
    );
    const q2 = (await S2.call('POST', CR + 'questions', { ref: 'Berakhot.2b', body: 'and here?' }))
      .json.question;
    ok(
      'a co-teacher sees every question, another student still sees only their own',
      (await S1.call('GET', CR + 'questions')).json.questions.length === 2 &&
        (await S3.call('GET', CR + 'questions')).json.questions.length === 0
    );
    ok(
      'a co-teacher can answer',
      (await S1.call('POST', CR + 'questions/' + q2.id + '/answered', { reply: 'Look at Rashi.' }))
        .status === 200 &&
        (await S2.call('GET', CR + 'questions')).json.questions[0].reply === 'Look at Rashi.'
    );
    const asg = await S1.call('POST', CR + 'assignments', {
      ref: 'Berakhot.3a',
      note: 'by Sunday',
    });
    ok(
      'a co-teacher can set an assignment and see who shared their progress',
      asg.status === 201 &&
        (await S1.call('GET', CR + 'assignments/' + asg.json.assignment.id + '/status')).status ===
          200
    );
    ok(
      'the assignment head count does not count either teacher as a student',
      (await S1.call('GET', CR + 'assignments/' + asg.json.assignment.id + '/status')).json
        .members === 2
    );
    ok(
      'a co-teacher cannot rename, delete, rotate the code or change roles',
      (await S1.call('PATCH', 'rooms/' + cr.json.room.id, { name: 'x' })).status === 403 &&
        (await S1.call('POST', CR + 'code')).status === 403 &&
        (await S1.call('POST', CR + 'members/' + S2.id + '/role', { role: 'coteacher' })).status ===
          403 &&
        (await S1.call('DELETE', 'rooms/' + cr.json.room.id)).status === 403
    );
    ok(
      'a co-teacher cannot remove the owner',
      (await S1.call('DELETE', CR + 'members/' + T.id)).status === 403 &&
        (await T.call('GET', CR + 'members')).json.members.some((x) => x.role === 'owner')
    );
    ok(
      'a student still cannot remove anyone',
      (await S2.call('DELETE', CR + 'members/' + S3.id)).status === 403
    );
    ok(
      'a co-teacher can remove a student',
      (await S1.call('DELETE', CR + 'members/' + S3.id)).status === 200 &&
        (await T.call('GET', CR + 'members')).json.count === 3
    );
    ok(
      'only the owner can remove a co-teacher, and the owner can',
      (await S2.call('DELETE', CR + 'members/' + S1.id)).status === 403 &&
        (await T.call('DELETE', CR + 'members/' + S1.id)).status === 200
    );
    ok(
      'a removed co-teacher is out of the class',
      (await S1.call('GET', CR + 'members')).status === 403
    );
    ok(
      'a co-teacher can be turned back into a plain member',
      (await S2.call('POST', 'rooms/join', { code: (await T.call('POST', CR + 'code')).json.code }))
        .status === 200 &&
        (await T.call('POST', CR + 'members/' + S2.id + '/role', { role: 'coteacher' })).status ===
          200 &&
        (await T.call('POST', CR + 'members/' + S2.id + '/role', { role: 'member' })).status ===
          200 &&
        (await S2.call('POST', CR + 'messages', { body: 'no', ref: '' })).status === 403
    );
    ok(
      'a plain open group cannot have co-teachers',
      (await (async () => {
        const g = (await T.call('POST', 'rooms', { name: 'open group' })).json.room;
        return (
          await T.call('POST', 'rooms/' + g.id + '/members/' + S2.id + '/role', {
            role: 'coteacher',
          })
        ).status;
      })()) === 400
    );
    T.close();
    S1.close();
    S2.close();
    S3.close();
  }
  if (!args.base) {
    // the flag really is off by default: a second server with no CLASSROOMS_ENABLED
    const p2 = await freePort(),
      d2 = fs.mkdtempSync(path.join(os.tmpdir(), 'api-off-')),
      env2 = { ...process.env, PORT: String(p2), HOST: '127.0.0.1', IYUN_DATA_DIR: d2 };
    delete env2.CLASSROOMS_ENABLED;
    delete env2.SHEET_QUESTIONS_ENABLED;
    delete env2.CO_TEACHERS_ENABLED;
    delete env2.GRADES_ENABLED;
    const off = spawn(process.execPath, ['server.js'], { cwd: root, env: env2, stdio: 'ignore' });
    for (let i = 0; i < 50; i++) {
      try {
        if ((await fetch('http://127.0.0.1:' + p2 + '/api/status')).ok) break;
      } catch {}
      await wait(200);
    }
    const status = await (await fetch('http://127.0.0.1:' + p2 + '/api/status')).json();
    const su = await fetch('http://127.0.0.1:' + p2 + '/api/auth/signup', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'off',
        email: 'off' + Date.now() + '@example.com',
        password: 'password-off1',
        ageConfirmed: true,
      }),
    });
    const ck = /iyun_session=([^;]*)/.exec(su.headers.get('set-cookie') || '')?.[1];
    const mk = await fetch('http://127.0.0.1:' + p2 + '/api/rooms', {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: 'iyun_session=' + ck },
      body: JSON.stringify({ name: 'Class', mode: 'class' }),
    });
    ok(
      'by default the status says classrooms and sheet questions are off',
      status.classrooms === false &&
        status.sheetQuestions === false &&
        status.coTeachers === false &&
        status.grades === false
    );
    ok('and a default server refuses to create one', mk.status === 403);
    off.kill();
    try {
      fs.rmSync(d2, { recursive: true, force: true });
    } catch {}
  }

  if (!args.base) {
    // IY-T010: classrooms on and grades off, a teacher can neither set nor clear a grade, and a grade recorded earlier is left alone
    console.log('Grades off, the local server');
    const p3 = await freePort(),
      d3 = fs.mkdtempSync(path.join(os.tmpdir(), 'api-grades-off-')),
      env3 = { ...process.env, PORT: String(p3), HOST: '127.0.0.1', IYUN_DATA_DIR: d3, CLASSROOMS_ENABLED: '1' };
    delete env3.GRADES_ENABLED;
    const gOff = spawn(process.execPath, ['server.js'], { cwd: root, env: env3, stdio: 'ignore' });
    const b3 = 'http://127.0.0.1:' + p3;
    for (let i = 0; i < 50; i++) {
      try {
        if ((await fetch(b3 + '/api/status')).ok) break;
      } catch {}
      await wait(200);
    }
    const who = async (tag) => {
      const r = await fetch(b3 + '/api/auth/signup', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: tag, email: tag + Date.now() + '@example.com', password: 'password-' + tag + '1', ageConfirmed: true }),
      });
      const cookie = 'iyun_session=' + /iyun_session=([^;]*)/.exec(r.headers.get('set-cookie') || '')[1];
      const call = async (m, route, body) => {
        const x = await fetch(b3 + '/api/' + route, { method: m, headers: { 'content-type': 'application/json', cookie }, body: body === undefined ? undefined : JSON.stringify(body) });
        return { status: x.status, json: await x.json().catch(() => ({})) };
      };
      return { call, id: (await call('GET', 'auth/me')).json.user.id };
    };
    const gT = await who('gteach'),
      gS = await who('gstud');
    const gRoom = (await gT.call('POST', 'rooms', { name: 'Class', mode: 'class' })).json.room;
    await gS.call('POST', 'rooms/join', { code: gRoom.code });
    const gA = (await gT.call('POST', 'rooms/' + gRoom.id + '/assignments', { ref: 'Berakhot.4a' })).json.assignment;
    const gPath = 'rooms/' + gRoom.id + '/assignments/' + gA.id + '/grades/';
    ok('the status says grades are off', (await (await fetch(b3 + '/api/status')).json()).grades === false);
    ok('with grades off, setting a grade is refused', (await gT.call('PUT', gPath + gS.id, { grade: '90' })).status === 403);
    // a grade recorded while grades were on, put in directly because the switch is off here
    const gdb = new DatabaseSync(path.join(d3, 'iyun.sqlite'));
    gdb.prepare('INSERT INTO assignment_grades(assignment_id,user_id,room_id,grade,comment,graded_at) VALUES(?,?,?,?,?,?)').run(gA.id, gS.id, gRoom.id, '88', 'earlier', new Date().toISOString());
    const del = await gT.call('DELETE', gPath + gS.id);
    ok('with grades off, clearing a grade is refused like setting one', del.status === 403 && /not switched on/.test(del.json.error || ''), JSON.stringify(del));
    ok('the grade recorded earlier is still stored', gdb.prepare('SELECT grade FROM assignment_grades WHERE assignment_id=? AND user_id=?').get(gA.id, gS.id)?.grade === '88');
    ok('the student still sees their own grade', ((await gS.call('GET', 'rooms/' + gRoom.id + '/assignments/' + gA.id + '/grades')).json.grades || [])[0]?.grade === '88');
    ok('the teacher still reads grades with grades off', ((await gT.call('GET', 'rooms/' + gRoom.id + '/assignments/' + gA.id + '/grades')).json.grades || []).length === 1);
    ok('a student cannot clear a grade either', (await gS.call('DELETE', gPath + gS.id)).status === 403);
    gdb.close();
    gOff.kill();
    try {
      fs.rmSync(d3, { recursive: true, force: true });
    } catch {}
  }

  console.log('Age statement at sign-up');
  {
    // one call only: sign-ups and wrong passwords share one small rate limit, and every other sign-up in this file sends the statement
    const anon = new User('anon9');
    const r = await anon.call('POST', 'auth/signup', {
      name: 'nobody',
      email: 'nobody' + Date.now() + '@example.com',
      password: 'password-nobody',
    });
    ok(
      'sign-up without the age statement is refused',
      r.status === 400 && /age statement/.test(r.json.error || ''),
      JSON.stringify(r)
    );
  }
  console.log('Private contact');
  {
    const anon = new User('anon8');
    const bad = await anon.call('POST', 'contact', { kind: 'safety', message: 'hi' });
    ok('a too-short message is refused', bad.status === 400);
    const sent = await anon.call('POST', 'contact', {
      kind: 'safety',
      message: 'A student was contacted by someone outside the class.',
      replyTo: 'parent@example.com',
    });
    ok('anyone can send a private message without signing in', sent.status === 200 && sent.json.ok);
    await wait(500);
    if (hook)
      ok(
        'the webhook is told a message arrived, with its kind but not its text or reply address',
        hookGot.length === 1 &&
          /\(safety\)/.test(hookGot[0]) &&
          !/outside the class|parent@example/.test(hookGot[0]),
        hookGot.join(' | ')
      );
    ok('the public cannot read them', (await anon.call('GET', 'admin/contact')).status === 404);
    const key = ADMIN;
    if (key) {
      const list = await anon.call('GET', 'admin/contact', undefined, {
        authorization: 'Bearer ' + key,
      });
      const mine = list.json.messages?.find((x) => /outside the class/.test(x.body));
      ok(
        'the admin key lists it with its kind and reply address',
        !!mine && mine.kind === 'safety' && mine.replyTo === 'parent@example.com'
      );
      ok(
        'the admin can mark it handled',
        mine &&
          (
            await anon.call(
              'POST',
              'admin/contact/' + mine.id,
              { action: 'handled' },
              { authorization: 'Bearer ' + key }
            )
          ).status === 200
      );
      ok(
        'and delete it',
        mine &&
          (
            await anon.call(
              'POST',
              'admin/contact/' + mine.id,
              { action: 'delete' },
              { authorization: 'Bearer ' + key }
            )
          ).status === 200
      );
    }
  }
  console.log('Study cards sync');
  {
    const K = 'iyun.daf.quiz.v1';
    await B.call('PUT', 'state', {
      key: K,
      value: { 'berakhot-2a': [{ segment: 0, question: 'Q1', answer: 'A1' }] },
    });
    const r = await B.call('PUT', 'state', {
      key: K,
      value: { 'berakhot-2a': [{ segment: 1, question: 'Q2', answer: 'A2' }] },
    });
    ok(
      'cards saved from a second device are joined with the first, not replaced',
      r.status === 200 && r.json.value['berakhot-2a'].length === 2,
      JSON.stringify(r.json).slice(0, 160)
    );
  }
  console.log('Account header on state requests');
  {
    const hdr = { 'x-iyun-owner': 'someone-else' };
    const r = await B.call('PUT', 'state', { key: 'iyun.test.owner', value: 1 }, hdr);
    ok('a state write from a tab that thinks it is another account is refused', r.status === 409, JSON.stringify(r));
    const g = await B.call('GET', 'state', undefined, hdr);
    ok('and so is a read', g.status === 409);
  }
  console.log('Notes sync (one note at a time)');
  {
    const post = (u, ops, hdr) => u.call('POST', 'notes', { ops }, hdr);
    const list = async (u) => (await u.call('GET', 'notes')).json.items;
    const ID = 'daf:2a';
    ok('notes need a sign-in', (await new User('anon-notes').call('GET', 'notes')).status === 401);
    ok('a new account has no notes', (await list(C)).length === 0);
    const made = await post(C, [{ id: ID, base: 0, value: 'first', writer: 'dev1' }]);
    ok('a note is created at revision 1', made.status === 200 && made.json.results[0].status === 'ok' && made.json.results[0].item.rev === 1, JSON.stringify(made.json));
    const edit = await post(C, [{ id: ID, base: 1, value: 'second', writer: 'dev1' }]);
    ok('an edit built on the saved revision moves it to 2', edit.json.results[0].item.rev === 2);
    const stale = await post(C, [{ id: ID, base: 1, value: 'other device', writer: 'dev2' }]);
    ok('a stale edit is kept beside the saved note', stale.json.results[0].status === 'conflict' && stale.json.results[0].item.value === 'second' && stale.json.results[0].item.alts[0].value === 'other device', JSON.stringify(stale.json));
    ok('the saved note did not change', (await list(C))[0].value === 'second');
    const replay = await post(C, [{ id: ID, base: 1, value: 'other device', writer: 'dev2' }]);
    ok('replaying that write adds nothing', replay.json.results[0].status === 'noop' && (await list(C))[0].alts.length === 1);
    const old = await post(C, [{ id: ID, base: 2, value: 'settled', resolve: true }]);
    ok('a resolution against an old revision is refused', old.json.results[0].status === 'stale' && (await list(C))[0].alts.length === 1);
    const cur = (await list(C))[0];
    const fixed = await post(C, [{ id: ID, base: cur.rev, value: 'settled', resolve: true }]);
    ok('a resolution on the current revision settles it', fixed.json.results[0].status === 'ok' && (await list(C))[0].alts.length === 0 && (await list(C))[0].value === 'settled');
    const gone = await post(C, [{ id: ID, base: (await list(C))[0].rev, deleted: true }]);
    ok('a deletion leaves a marker, not a hole', gone.json.results[0].status === 'ok' && (await list(C))[0].deleted === true);
    const back = await post(C, [{ id: ID, base: 1, value: 'zombie', writer: 'dev3' }]);
    ok('a device that never saw the deletion cannot bring the note back', back.json.results[0].status === 'conflict' && (await list(C))[0].deleted === true);
    ok('a bad id is refused for that note only', (await post(C, [{ id: 'nope', base: 0, value: 'x' }, { id: 'daf:9a', base: 0, value: 'fine' }])).json.results.map((r) => r.status).join() === 'invalid,ok');
    ok('a phrase note must match its id', (await post(C, [{ id: 'pn:a', base: 0, value: { id: 'b', dafId: '2a' } }])).json.results[0].status === 'invalid');
    ok('too many at once is refused', (await post(C, Array.from({ length: 51 }, (_, i) => ({ id: 'daf:' + i + 'a', base: 0, value: 'x' })))).status === 400);
    ok('an empty batch is refused', (await post(C, [])).status === 400);
    ok('another account sees none of it', (await list(A)).every((i) => i.id !== ID && i.id !== 'daf:9a'));
    ok('a tab for a different account is refused', (await C.call('GET', 'notes', undefined, { 'x-iyun-owner': 'someone-else' })).status === 409 && (await post(C, [{ id: 'daf:5a', base: 0, value: 'x' }], { 'x-iyun-owner': 'someone-else' })).status === 409);
    // the old routes: a page from before per-note sync keeps working and nothing is lost either way
    const PNK = 'iyun.daf.pnotes.v1';
    await C.call('PUT', 'state', { key: PNK, value: { '2a': [{ id: 'old1', dafId: '2a', text: 'from an old page', created: 1, updated: 1 }] } });
    ok('a note saved through the old route appears as a note', (await list(C)).some((i) => i.id === 'pn:old1' && i.value.text === 'from an old page'));
    const legacy = (await C.call('GET', 'state')).json.items.find((i) => i.key === 'iyun.daf.notes');
    ok('and the old route still shows notes saved the new way', legacy && legacy.value['2a'] === undefined && legacy.value['9a'] === 'fine', JSON.stringify(legacy));
    await post(C, [{ id: 'bk:iyun.book.Genesis.1.notes', base: 0, value: 'a book note' }]);
    const bk = (await C.call('GET', 'state')).json.items.find((i) => i.key === 'iyun.book.Genesis.1.notes');
    ok('a book note is mirrored under its own key', bk && bk.value === 'a book note');
    const exp = await C.call('GET', 'account/export');
    ok('the account export includes the notes and their open versions', exp.status === 200 && Array.isArray(exp.json.notes) && exp.json.notes.some((n) => n.id === 'pn:old1'));
    // six writes at once on one note leave one row with every different version kept
    await post(C, [{ id: 'daf:race', base: 0, value: 'seed', writer: 'seed' }]);
    await Promise.all(Array.from({ length: 6 }, (_, i) => post(C, [{ id: 'daf:race', base: 1, value: 'racer ' + i, writer: 'r' + i }])));
    const race = (await list(C)).filter((i) => i.id === 'daf:race');
    ok('simultaneous saves on one note never lose a version', race.length === 1 && [race[0].value, ...race[0].alts.map((x) => x.value)].filter((v) => /^racer/.test(v)).sort().join() === [0, 1, 2, 3, 4, 5].map((i) => 'racer ' + i).join(), JSON.stringify(race[0]).slice(0, 200));
    ok('notes are not in the plain state list twice over', (await C.call('GET', 'state')).json.items.every((i) => !String(i.key).startsWith('~')));
  }
  console.log('Device-only state keys');
  {
    const source = fs.readFileSync(clientPath(root, 'cloud.js'), 'utf8');
    const privateKeys = [...source.match(/const LOCAL_PRIVATE = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)]
      .map((m) => m[1]);
    const denied = privateKeys.concat([
      'iyun.localProfile',
      'iyun.zmanim.place',
      'iyun.cloud.owner',
      'iyun.cloud.probe',
      'iyun.stash.user-a.iyun.words.v1',
      'iyun.stash.guest.iyun.daf.notes',
    ]);
    ok('the server key rules cover all of the browser private keys', denied.every((k) => !stateKeys.isSyncKey(k)));
    const replies = await Promise.all(denied.map((key) => B.call('PUT', 'state', { key, value: 'fixture' })));
    ok('device-only keys cannot be saved on the server', replies.every((r) => r.status === 400));
    const sync = await B.call('GET', 'state');
    ok('device-only keys are absent from sync', sync.status === 200 &&
      Array.isArray(sync.json.items) && sync.json.items.every((x) => stateKeys.isSyncKey(x.key)));
    if (data) {
      // seed only the throwaway local database, b/c a key accepted by an older server must not be pulled into a browser again
      const oldKey = 'iyun.stash.user-a.iyun.words.v1';
      const db = new DatabaseSync(path.join(data, 'iyun.sqlite'));
      try {
        db.prepare('INSERT INTO user_state(user_id,key,value,updated_at) VALUES(?,?,?,?)')
          .run(B.id, oldKey, JSON.stringify('old fixture'), Date.now());
      } finally {
        db.close();
      }
      const current = await B.call('GET', 'state');
      ok('an old private row is not restored into live storage', current.status === 200 &&
        Array.isArray(current.json.items) && !current.json.items.some((x) => x.key === oldKey));
      const exported = await B.call('GET', 'account/export');
      ok('the owner can still export an old private row', exported.status === 200 &&
        Array.isArray(exported.json.synced) && exported.json.synced.some((x) => x.key === oldKey));
    }
  }
  console.log('Chazarah sync');
  {
    const K = 'iyun.chazarah.v1';
    const card = (id, front, last, reps) => ({ id, kind: 'manual', front, back: 'b', source: {}, created: '2026-12-01T00:00:00.000Z', sched: { due: '2026-12-20T00:00:00.000Z', state: reps ? 2 : 0, reps, lapses: 0, stability: 1, difficulty: 5, scheduled_days: 1, learning_steps: 0, last_review: last, box: 0 } });
    await B.call('PUT', 'state', { key: K, value: { v: 1, cards: { a: card('a', 'A', null, 0) }, log: [], migrated: {}, deleted: {} } });
    const r = await B.call('PUT', 'state', { key: K, value: { v: 1, cards: { a: card('a', 'A', '2026-12-10T00:00:00.000Z', 1), b: card('b', 'B', null, 0) }, log: [{ id: 'a', at: '2026-12-10T00:00:00.000Z', rating: 3 }], migrated: {}, deleted: {} } });
    ok('cards from two devices are joined, the reviewed copy wins', r.status === 200 && Object.keys(r.json.value.cards).length === 2 && r.json.value.cards.a.sched.reps === 1, JSON.stringify(r.json).slice(0, 160));
    const d = await B.call('PUT', 'state', { key: K, value: { v: 1, cards: {}, log: [], migrated: {}, deleted: { b: '2026-12-11T00:00:00.000Z' } } });
    ok('a card deleted on one device stays deleted after sync', d.status === 200 && !d.json.value.cards.b && !!d.json.value.cards.a);
  }
  console.log('Review days sync');
  {
    const K = 'iyun.progress.berakhot';
    await B.call('PUT', 'state', {
      key: K,
      value: {
        title: 'Berakhot',
        total: 64,
        learned: { '2a': 5 },
        cleared: {},
        reviews: { '2a': ['2026-12-01'] },
      },
    });
    const r = await B.call('PUT', 'state', {
      key: K,
      value: {
        title: 'Berakhot',
        total: 64,
        learned: { '2a': 5 },
        cleared: {},
        reviews: { '2a': ['2026-12-05'], '3a': ['2026-12-02'] },
      },
    });
    ok(
      'review days saved from a second device are joined with the first, not replaced',
      r.status === 200 &&
        JSON.stringify(r.json.value?.reviews) ===
          JSON.stringify({ '2a': ['2026-12-01', '2026-12-05'], '3a': ['2026-12-02'] }),
      JSON.stringify(r.json).slice(0, 200)
    );
  }
  console.log('Bookmark sync');
  {
    const K = 'iyun.bm.state.v1';
    await B.call('PUT', 'state', { key: K, value: { 'daf:2a': [10, 1], 'daf:3a': [10, 1] } });
    const r = await B.call('PUT', 'state', {
      key: K,
      value: { 'daf:3a': [20, 0], 'book:Genesis.1': [5, 1] },
    });
    const v = r.json.value || {};
    ok(
      'bookmark records from two devices are merged item by item, the later action wins',
      r.status === 200 &&
        v['daf:2a']?.[1] === 1 &&
        v['daf:3a']?.[1] === 0 &&
        v['book:Genesis.1']?.[1] === 1,
      JSON.stringify(r.json).slice(0, 200)
    );
    const late = await B.call('PUT', 'state', { key: K, value: { 'daf:3a': [15, 1] } });
    ok('an older add does not undo a newer removal', late.json.value?.['daf:3a']?.[1] === 0);
  }
  console.log('Data export');
  {
    const x = await B.call('GET', 'account/export');
    ok(
      'a signed-in user can download their data',
      x.status === 200 &&
        x.json.account &&
        x.json.account.name === 'ben' &&
        Array.isArray(x.json.sheets) &&
        Array.isArray(x.json.groups),
      JSON.stringify(x.json).slice(0, 120)
    );
    ok('the export has no password hash or salt', !/"(hash|salt)"/.test(JSON.stringify(x.json)));
    const mine = await B.call('POST', 'sheets', { title: 'export fields', dedication: 'for the export', allowQuestions: true, blocks: [{ type: 'note', text: 'x' }] });
    const exported = (await B.call('GET', 'account/export')).json.sheets.find((s) => s.id === mine.json.id);
    ok(
      'the export of a sheet carries its dedication, class, question and report settings',
      !!exported && exported.dedication === 'for the export' && exported.allow_questions === 1 && exported.room_id === null && exported.hidden === 0 && exported.report_count === 0,
      JSON.stringify(exported)
    );
    ok(
      'signed-out callers get nothing',
      (await new User('anon7').call('GET', 'account/export')).status === 401
    );
  }
  console.log('Join limit');
  {
    // existing users only from here on, b/c sign-ups share a small rate limit with account deletion below
    let last = 0;
    for (let i = 0; i < 21; i++) last = (await C.call('POST', 'rooms/join', { code: 'nope' + i })).status;
    ok('guessing invite codes is limited', last === 429, 'status ' + last);
  }
  console.log('Reviewer drafts');
  {
    const admin = { authorization: 'Bearer ' + ADMIN },
      adm = new User('adm-rev');
    // against wrangler dev the drafts are only in private storage after an upload, the node server reads the repo folder
    if (args['upload-key'])
      await fetch(BASE + '/__release?op=review&key=berakhot.json', {
        method: 'PUT',
        headers: { authorization: 'Bearer ' + args['upload-key'], 'content-type': 'application/json' },
        body: fs.readFileSync(path.join(root, 'annotations', 'berakhot.json')),
      });
    ok('signed out, drafts need an account', (await new User('anon-rev').call('GET', 'review/drafts/berakhot.json')).status === 401);
    ok('the static route never serves the private drafts', (await fetch(BASE + '/private/review/annotations/berakhot.json')).status === 404);
    ok('an account off the reviewer list is refused', (await C.call('GET', 'review/drafts/berakhot.json')).status === 403);
    ok('and is told it is not a reviewer', (await C.call('GET', 'review/me')).json?.reviewer === false);
    ok('the reviewer list is closed without the admin key', (await adm.call('GET', 'admin/reviewers')).status === 404);
    ok('adding someone without the key does nothing', (await adm.call('POST', 'admin/reviewers', { email: C.email })).status === 404);
    ok('an unknown email is refused', (await adm.call('POST', 'admin/reviewers', { email: 'nobody@example.test' }, admin)).status === 404);
    ok('the admin adds a reviewer by email', (await adm.call('POST', 'admin/reviewers', { email: C.email }, admin)).status === 200);
    const list = (await adm.call('GET', 'admin/reviewers', undefined, admin)).json?.reviewers || [];
    ok('the admin list shows the reviewer', list.some((r) => r.email === C.email.toLowerCase()), JSON.stringify(list).slice(0, 120));
    ok('the reviewer is told so', (await C.call('GET', 'review/me')).json?.reviewer === true);
    const draft = await C.call('GET', 'review/drafts/berakhot.json');
    ok('the reviewer loads a draft with its dapim', draft.status === 200 && !!draft.json?.dapim?.['2a'], 'status ' + draft.status);
    ok('the index and ledger files are not drafts', (await C.call('GET', 'review/drafts/index.json')).status === 404);
    ok('odd names are refused', (await C.call('GET', 'review/drafts/..%2Fusers.json')).status === 404);
    ok('a missing tractate is 404', (await C.call('GET', 'review/drafts/no-such-tractate.json')).status === 404);
    ok('the admin removes the reviewer', (await adm.call('DELETE', 'admin/reviewers', { email: C.email }, admin)).status === 200);
    ok('and the draft is closed again', (await C.call('GET', 'review/drafts/berakhot.json')).status === 403);
  }
  console.log('Sync storage ceiling');
  {
    const put = (key, value) => B.call('PUT', 'state', { key, value });
    const have = (await B.call('GET', 'state')).json.items.length;
    // the stored count can include rows the sync list leaves out, so fill most of the way in bulk and then one at a time until the ceiling answers
    const keys = Array.from({ length: stateKeys.MAX_KEYS - 10 - have }, (_, i) => 'iyun.test.q' + i);
    for (let i = 0; i < keys.length; i += 50) await Promise.all(keys.slice(i, i + 50).map((k) => put(k, 1)));
    let saved = keys.length + have,
      over = null;
    for (let i = 0; i < 20 && !over; i++) {
      const r = await put('iyun.test.tail' + i, 1);
      if (r.status === 200) saved++;
      else over = r;
    }
    ok('keys save up to the ceiling', saved >= stateKeys.MAX_KEYS - 10 && saved <= stateKeys.MAX_KEYS, 'saved ' + saved);
    ok('one key past the ceiling is refused with 413', over?.status === 413, JSON.stringify(over));
    ok('a key already saved can still change', (await put('iyun.test.q0', 2)).status === 200);
    const big = 'x'.repeat(149990),
      fit = Math.floor(stateKeys.MAX_BYTES / (big.length + 2));
    let status = 0;
    for (let i = 0; i < fit; i += 10)
      status = Math.max(...(await Promise.all(Array.from({ length: Math.min(10, fit - i) }, (_, j) => A.call('PUT', 'state', { key: 'iyun.test.big' + (i + j), value: big })))).map((r) => r.status));
    ok('items up to the size ceiling save', status === 200, 'status ' + status);
    const full = await A.call('PUT', 'state', { key: 'iyun.test.bigover', value: big });
    ok('one more large item is refused with 413', full.status === 413, JSON.stringify(full).slice(0, 160));
    let rate = 0;
    for (let i = 0; i < stateKeys.MAX_SAVES && rate !== 429; i += 50)
      rate = (await Promise.all(Array.from({ length: 50 }, () => put('iyun.test.q1', i)))).some((r) => r.status === 429) ? 429 : 200;
    ok('saving faster than the limit gets 429', rate === 429, 'status ' + rate);
  }
  // deleting an account needs the password and should take the user data with it
  console.log('Account deletion');
  const reportedByBen = (
    await A.call('POST', 'sheets', { title: 'Reported by Ben', blocks: [{ type: 'note', text: 'y' }] })
  ).json.id;
  await B.call('POST', 'sheets/' + reportedByBen + '/report', { reason: 'ben-report-reason' });
  const adminReports = async () =>
    JSON.stringify(
      (await new User('adm2').call('GET', 'admin/reports', undefined, { authorization: 'Bearer ' + ADMIN })).json
    );
  ok('the report shows in the admin queue', (await adminReports()).includes('ben-report-reason'));
  ok(
    'wrong password does not delete',
    (await B.call('DELETE', 'account', { password: 'nope-nope' })).status === 401
  );
  const sid2 = (
    await B.call('POST', 'sheets', { title: 'B sheet', blocks: [{ type: 'note', text: 'hi' }] })
  ).json.id;
  // The deleted account both owns a room and is a member of another room.
  const ownedByBen = (await B.call('POST', 'rooms', { name: 'Owned by Ben' })).json.room;
  ok('the account to delete owns another group', !!ownedByBen?.id);
  if (!ownedByBen) throw Error('Account deletion group setup failed');
  ok('the remaining account joins the group to be deleted',
    (await A.call('POST', 'rooms/join', { code: ownedByBen.code })).status === 200);
  await wait(300);
  const eventsBeforeDelete = A.events.length;
  ok(
    'delete account with the right password',
    (await B.call('DELETE', 'account', { password: 'password-ben' })).status === 200
  );
  ok('signed out afterwards', (await B.call('GET', 'auth/me')).json.user === null);
  ok('their reports are gone from the admin queue', !(await adminReports()).includes('ben-report-reason'));
  ok('their sheet is gone', (await new User('anon6').call('GET', 'sheets/' + sid2)).status === 404);
  ok(
    'their messages are gone from the group',
    (await A.call('GET', 'rooms/' + room.id + '/messages')).json.messages.length === 0
  );
  // Only events emitted after the successful deletion count. Earlier join/leave
  // events must not accidentally make this check pass.
  const saw = (type, rid) => A.events.slice(eventsBeforeDelete).some(
    e => e.type === type && e.data?.roomId === rid
  );
  for (let i = 0; i < 20 && !(saw('roomchange', room.id) && saw('roomgone', ownedByBen.id)); i++)
    await wait(150);
  ok('the joined group is told the member left', saw('roomchange', room.id));
  ok('members are told when a deleted account owned their group', saw('roomgone', ownedByBen.id));
  const remainingRooms = (await A.call('GET', 'rooms')).json.rooms;
  ok('the surviving group stays but the owned group disappears',
    remainingRooms.some(r => r.id === room.id) && !remainingRooms.some(r => r.id === ownedByBen.id));
  A.close();
} catch (e) {
  ok('api test completed', false, e.stack || String(e));
}
console.log(
  '\n' + (total - fail) + '/' + total + ' API checks passed' + (fail ? ', ' + fail + ' FAILED' : '')
);
srv?.kill();
if (data)
  try {
    fs.rmSync(data, { recursive: true, force: true });
  } catch {}
process.exit(fail ? 1 : 0);
