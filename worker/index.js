// cloudflare worker for the iyun site, the hosted counterpart of server.js, data lives in d1, live events go through a durable object (hub), and /api/* is the api, every other path is served from the r2 bucket bound as site, keep the api behaviour in step with server.js
import progress from '../src/js/progress.js';
import itemMerge from '../src/js/item-merge.js';
import notesStore from './notes-store.js';
import { limited, reserveAi, aiEnabled } from './limits.js';
import { listenStatus, listen } from './listen.js';
import budget from './ai-budget.js';
import stateKeys from './state-keys.js';
import reviewAccess from './review-access.js';
import { activeRelease, activeReleaseId, releaseFile, stageManifest, stageFile, stagedFilePresent, carryFiles, listBlobs, activateRelease, readReleaseBody, readReleaseJSON } from './release-store.js';
import { edgePlan, readEdge, writeEdge } from './release-edge.js';
const { isSyncKey } = stateKeys;
import shiur from '../src/js/shiur.js';
const enc = new TextEncoder();
// small helpers: json responses, hex and base64url encoding, hashing and random tokens, invite codes: lowercase letters and digits with no look-alikes (no 0 o 1 l i) and no hyphen, so they are easy to read out and paste
const CODE_CHARS = 'abcdefghjkmnpqrstuvwxyz23456789';
const inviteCode = () =>
  [...crypto.getRandomValues(new Uint8Array(10))]
    .map((b) => CODE_CHARS[b % CODE_CHARS.length])
    .join('');
const json = (status, data, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      ...headers,
    },
  });
const fail = (status, message) => json(status, { error: message });
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const unhex = (h) => Uint8Array.from(h.match(/../g) || [], (x) => parseInt(x, 16));
const sha = async (v) => hex(await crypto.subtle.digest('SHA-256', enc.encode(v)));
const rand = (n) => hex(crypto.getRandomValues(new Uint8Array(n)).buffer);
const b64url = (bytes) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
// workers have no scrypt, so passwords are hashed with PBKDF2 here, server.js uses scrypt, so a hash made by one server cannot be checked by the other
async function hashPw(pw, saltHex) {
  const key = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
  return hex(
    await crypto.subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt: unhex(saltHex), iterations: 100000 },
      key,
      512
    )
  );
}
// compares strings in constant time, so a timing attack cannot reveal a secret
function same(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
// reads and parses the json body, bodies over about 256 kb are rejected
async function body(req) {
  const limit = 256000;
  const tooLarge = () => Object.assign(Error('Request too large.'), { status: 413 });
  if (Number(req.headers.get('content-length')) > limit) throw tooLarge();
  const reader = req.body && req.body.getReader();
  let text = '';
  if (reader) {
    const decoder = new TextDecoder();
    let size = 0;
    try {
      for (;;) {
        const part = await reader.read();
        if (part.done) break;
        size += part.value.byteLength;
        if (size > limit) {
          await reader.cancel().catch(() => {});
          throw tooLarge();
        }
        text += decoder.decode(part.value, { stream: true });
      }
      text += decoder.decode();
    } finally {
      reader.releaseLock();
    }
  }
  try {
    return JSON.parse(text || '{}');
  } catch {
    throw Object.assign(Error('Invalid JSON.'), { status: 400 });
  }
}
function cookie(req, name) {
  for (const part of (req.headers.get('cookie') || '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return null;
}
const COOKIE = 'iyun_session';
async function currentUser(env, req) {
  const t = cookie(req, COOKIE);
  if (!t) return null;
  return (
    (await env.DB.prepare(
      'SELECT u.id,u.email,u.name FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?'
    )
      .bind(await sha(t), Date.now())
      .first()) || null
  );
}
// creates a 30-day session and returns the sign-in response with the cookie set, only a hash of the token is stored, so a leaked database cannot be used to sign in
async function startSession(env, u) {
  const token = b64url(crypto.getRandomValues(new Uint8Array(32))),
    expires = Date.now() + 30 * 86400e3;
  await env.DB.prepare('INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)')
    .bind(await sha(token), u.id, expires)
    .run();
  return json(
    200,
    { user: u },
    {
      'set-cookie':
        COOKIE + '=' + token + '; HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000; Secure',
    }
  );
}
const bad = (m) => Object.assign(Error(m), { status: 400 });
// sheets are stored as plain text b/c the client renders them with textContent, passage links are limited to our own book and gemara pages, so a sheet cannot send readers elsewhere
function cleanSheet(d) {
  const title = String(d.title || '')
    .trim()
    .slice(0, 120);
  if (!title) throw bad('Give the sheet a title.');
  const blocks = (Array.isArray(d.blocks) ? d.blocks.slice(0, 60) : [])
    .map((b) => {
      if (b && b.type === 'note') {
        const text = String(b.text || '')
          .trim()
          .slice(0, 4000);
        return text ? { type: 'note', text } : null;
      }
      if (b && b.type === 'passage') {
        const ref = String(b.ref || '')
            .trim()
            .slice(0, 160),
          he = String(b.he || '').slice(0, 4000),
          en = String(b.en || '').slice(0, 4000);
        if (!ref || (!he && !en)) return null;
        let url = String(b.url || '').slice(0, 400);
        if (!/^(book|gemara)\.html\?/.test(url)) url = '';
        return {
          type: 'passage',
          ref,
          he,
          en,
          url,
          license: String(b.license || '').slice(0, 240),
        };
      }
      return null;
    })
    .filter(Boolean);
  if (!blocks.length) throw bad('Add at least one note or passage.');
  const serialized = JSON.stringify(blocks);
  if (serialized.length > 120000) throw bad('This sheet is too large.');
  return { title, json: serialized };
}
// admin routes accept only the ADMIN_KEY secret, sent as a bearer token
const adminOk = (env, req) =>
  !!env.ADMIN_KEY && same(req.headers.get('authorization') || '', 'Bearer ' + env.ADMIN_KEY);
// only our own book and gemara pages may be linked from shared content
const safeUrl = (s) => (/^(book|gemara)\.html\?/.test(s) ? s : '');
// true when at least one of the user's tabs has an open event stream
async function isOnline(env, userId) {
  try {
    const r = await env.HUB.get(env.HUB.idFromName(userId)).fetch('https://hub/status');
    return (await r.json()).online === true;
  } catch {
    return false;
  }
}
// pushes one event to every open tab of a user, failures are ignored: a missed live update is acceptable
async function emit(env, userId, type, data) {
  const stub = env.HUB.get(env.HUB.idFromName(userId));
  await stub
    .fetch('https://hub/emit', { method: 'POST', body: JSON.stringify({ type, data }) })
    .catch(() => {});
}
const isMember = (env, rid, uid) =>
  env.DB.prepare('SELECT 1 AS x FROM room_members WHERE room_id=? AND user_id=?')
    .bind(rid, uid)
    .first();
const isOwner = (env, rid, uid) =>
  env.DB.prepare('SELECT 1 AS x FROM rooms WHERE id=? AND owner_id=?').bind(rid, uid).first();
// a teacher is the owner or a co-teacher: they can post, see every question and everyone's shared progress, answer, set assignments and remove students
const isTeacher = async (env, rid, uid) =>
  (await isOwner(env, rid, uid)) ||
  (await env.DB.prepare(
    "SELECT 1 AS x FROM room_members WHERE room_id=? AND user_id=? AND role='coteacher'"
  )
    .bind(rid, uid)
    .first());
const teacherIds = async (env, rid) => {
  const owner = (await env.DB.prepare('SELECT owner_id FROM rooms WHERE id=?').bind(rid).first())
      ?.owner_id,
    co = (
      await env.DB.prepare("SELECT user_id FROM room_members WHERE room_id=? AND role='coteacher'")
        .bind(rid)
        .all()
    ).results.map((r) => r.user_id);
  return owner ? [owner, ...co] : co;
};
const roomUsers = async (env, rid) =>
  (
    await env.DB.prepare('SELECT user_id FROM room_members WHERE room_id=?').bind(rid).all()
  ).results.map((x) => x.user_id);

// d1 requests from 2 saves can interleave, so the write only lands if updated_at is still what was read, otherwise the merge runs again on the newer copy (node server does not need this b/c it reads and writes in one sync step)
async function saveMerged(env, userId, key, incoming, delta) {
  for (let attempt = 0; attempt < 30; attempt++) {
    const row = await env.DB.prepare(
      'SELECT value,updated_at FROM user_state WHERE user_id=? AND key=?'
    )
      .bind(userId, key)
      .first();
    const saved = row ? JSON.parse(row.value) : null,
      joined = itemMerge.mergeSave(key, saved, incoming, delta),
      merged = joined ? joined.value : progress.mergeStateValue(key, saved, incoming),
      value = JSON.stringify(merged);
    if (value === undefined || value.length > 150000)
      return { status: 400, error: 'State item is too large.' };
    // always move updated_at forward so 2 saves in the same ms still tell apart
    const now = row ? Math.max(Date.now(), row.updated_at + 1) : Date.now();
    const result = row
      ? await env.DB.prepare(
          'UPDATE user_state SET value=?,updated_at=? WHERE user_id=? AND key=? AND updated_at=?'
        )
          .bind(value, now, userId, key, row.updated_at)
          .run()
      : await env.DB.prepare(
          'INSERT INTO user_state(user_id,key,value,updated_at) VALUES(?,?,?,?) ON CONFLICT(user_id,key) DO NOTHING'
        )
          .bind(userId, key, value, now)
          .run();
    if (result.meta && result.meta.changes === 1) return { value: merged, updatedAt: now, ...(joined ? { merged: true, clashes: joined.clashes } : {}) };
    await new Promise((r) => setTimeout(r, 5 + Math.random() * Math.min(100, 15 * (attempt + 1))));
  }
  return { status: 503, error: 'Too many saves at once. Please try again.' };
}

// notes, one row per note (notes-store.js has the rules), this is the d1 side of them
function noteDb(env) {
  const D = env.DB;
  return {
    get: (uid, id) => D.prepare('SELECT * FROM user_notes WHERE user_id=? AND id=?').bind(uid, id).first(),
    all: async (uid) => (await D.prepare('SELECT * FROM user_notes WHERE user_id=?').bind(uid).all()).results,
    count: async (uid) => (await D.prepare("SELECT COUNT(*) AS n FROM user_notes WHERE user_id=? AND id NOT LIKE '~%'").bind(uid).first()).n,
    family: async (uid, prefix, exact) =>
      (exact
        ? await D.prepare('SELECT * FROM user_notes WHERE user_id=? AND id=?').bind(uid, prefix).all()
        : await D.prepare('SELECT * FROM user_notes WHERE user_id=? AND id LIKE ?').bind(uid, prefix + '%').all()
      ).results,
    insert: async (uid, r) =>
      (
        await D.prepare('INSERT INTO user_notes(user_id,id,rev,value,deleted,alts,writer,wbase,updated_at) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(user_id,id) DO NOTHING')
          .bind(uid, r.id, r.rev, r.value, r.deleted, r.alts, r.writer, r.wbase, r.updated_at)
          .run()
      ).meta.changes === 1,
    cas: async (uid, r, expect) =>
      (
        await D.prepare('UPDATE user_notes SET rev=?,value=?,deleted=?,alts=?,writer=?,wbase=?,updated_at=? WHERE user_id=? AND id=? AND rev=?')
          .bind(r.rev, r.value, r.deleted, r.alts, r.writer, r.wbase, r.updated_at, uid, r.id, expect)
          .run()
      ).meta.changes === 1,
    legacyRows: async (uid) =>
      (
        await D.prepare("SELECT key,value,updated_at FROM user_state WHERE user_id=? AND (key IN ('iyun.daf.notes','iyun.daf.pnotes.v1') OR key LIKE 'iyun.book.%')").bind(uid).all()
      ).results,
    setLegacy: async (uid, key, value) => {
      if (value == null) {
        await D.prepare('DELETE FROM user_state WHERE user_id=? AND key=?').bind(uid, key).run();
        return 0;
      }
      const prev = await D.prepare('SELECT updated_at FROM user_state WHERE user_id=? AND key=?').bind(uid, key).first(),
        now = Math.max(Date.now(), prev ? prev.updated_at + 1 : 0);
      await D.prepare('INSERT INTO user_state(user_id,key,value,updated_at) VALUES(?,?,?,?) ON CONFLICT(user_id,key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at').bind(uid, key, value, now).run();
      return now;
    },
    getMark: async (uid, id) => ((await D.prepare('SELECT value FROM user_notes WHERE user_id=? AND id=?').bind(uid, id).first()) || {}).value || null,
    setMark: (uid, id, value) =>
      D.prepare('INSERT INTO user_notes(user_id,id,rev,value,updated_at) VALUES(?,?,1,?,?) ON CONFLICT(user_id,id) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at').bind(uid, id, value, Date.now()).run(),
  };
}

// handles /api/* requests, each route is matched by path and method, in the order below
async function api(req, env) {
  const url = new URL(req.url),
    p = url.pathname,
    m = req.method;
  if (p === '/api/status' && m === 'GET')
    return json(200, {
      server: true,
      ai: aiEnabled(env),
      classrooms: env.CLASSROOMS_ENABLED === '1',
      sheetQuestions: env.SHEET_QUESTIONS_ENABLED === '1',
      coTeachers: env.CO_TEACHERS_ENABLED === '1',
      grades: env.GRADES_ENABLED === '1',
    });
  if (p === '/api/listen' && m === 'GET') return json(200, { enabled: listenStatus(env) });
  if (p === '/api/auth/me' && m === 'GET') return json(200, { user: await currentUser(env, req) });
  if (p === '/api/auth/signup' && m === 'POST') {
    if (await limited(env, req, 'auth')) return fail(429, 'Try again shortly.');
    const d = await body(req),
      email = String(d.email || '')
        .trim()
        .toLowerCase(),
      name = String(d.name || '').trim(),
      password = String(d.password || '');
    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      email.length > 254 ||
      name.length < 1 ||
      name.length > 80 ||
      password.length < 8 ||
      password.length > 200
    )
      return fail(400, 'Enter a name, valid email, and password of at least eight characters.');
    if (d.ageConfirmed !== true)
      return fail(400, 'Please confirm the age statement to create an account.');
    if (await env.DB.prepare('SELECT 1 AS x FROM users WHERE email=?').bind(email).first())
      return fail(409, 'An account with this email already exists.');
    const salt = rand(24),
      hash = await hashPw(password, salt),
      u = { id: crypto.randomUUID(), email, name };
    await env.DB.prepare(
      'INSERT INTO users(id,email,name,salt,hash,created_at) VALUES(?,?,?,?,?,?)'
    )
      .bind(u.id, email, name, salt, hash, new Date().toISOString())
      .run();
    return startSession(env, u);
  }
  if (p === '/api/auth/signin' && m === 'POST') {
    if (await limited(env, req, 'auth')) return fail(429, 'Try again shortly.');
    const d = await body(req),
      email = String(d.email || '')
        .trim()
        .toLowerCase(),
      password = String(d.password || '');
    const row = await env.DB.prepare('SELECT * FROM users WHERE email=?').bind(email).first();
    // hash even when the email is unknown, so response time does not reveal which accounts exist
    const actual = await hashPw(password, row?.salt || '00'.repeat(24)),
      expected = row?.hash || '00'.repeat(64);
    if (!row || !same(actual, expected)) return fail(401, 'Invalid email or password.');
    return startSession(env, { id: row.id, email: row.email, name: row.name });
  }
  if (p === '/api/auth/signout' && m === 'POST') {
    const t = cookie(req, COOKIE);
    if (t)
      await env.DB.prepare('DELETE FROM sessions WHERE token_hash=?')
        .bind(await sha(t))
        .run();
    return json(
      200,
      { ok: true },
      { 'set-cookie': COOKIE + '=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0; Secure' }
    );
  }
  // sheets are public: anyone with the link can read one, and anyone can report one
  const sheetMatch = /^\/api\/sheets\/([0-9a-f]{12,40})(\/report)?$/.exec(p);
  if (sheetMatch && m === 'GET' && !sheetMatch[2]) {
    const row = await env.DB.prepare(
      'SELECT s.id,s.title,s.body,s.created_at,s.hidden,s.user_id,s.room_id,s.dedication,s.allow_questions,u.name,(SELECT name FROM rooms WHERE id=s.room_id) AS room_name FROM sheets s JOIN users u ON u.id=s.user_id WHERE s.id=?'
    )
      .bind(sheetMatch[1])
      .first();
    if (!row) return fail(404, 'This sheet does not exist or was deleted.');
    const me = await currentUser(env, req);
    // a class-only sheet opens for its author, members of that class and the admin, nobody else (also not after the class is deleted)
    if (
      row.room_id &&
      !(me && me.id === row.user_id) &&
      !adminOk(env, req) &&
      !(me && row.room_name && (await isMember(env, row.room_id, me.id)))
    )
      return fail(
        me ? 403 : 401,
        me
          ? 'This sheet is shared with a class you are not in.'
          : 'This sheet is shared with a class. Sign in to open it.'
      );
    // hidden sheets stay visible to their author and to the admin
    if (row.hidden && !(me && me.id === row.user_id) && !adminOk(env, req))
      return fail(410, 'This sheet was hidden after reports and is waiting for review.');
    // students in a class do not see each other's names, so a class sheet a student wrote carries no byline for classmates, its author, the class teachers and the admin still see it
    const byline =
      !row.room_id ||
      (me && me.id === row.user_id) ||
      adminOk(env, req) ||
      !!(await isTeacher(env, row.room_id, row.user_id)) ||
      !!(me && (await isTeacher(env, row.room_id, me.id)));
    return json(200, {
      sheet: {
        id: row.id,
        title: row.title,
        author: byline ? row.name : '',
        created_at: row.created_at,
        blocks: JSON.parse(row.body),
        hidden: !!row.hidden,
        mine: !!(me && me.id === row.user_id),
        dedication: row.dedication || '',
        allowQuestions: !!row.allow_questions && env.SHEET_QUESTIONS_ENABLED === '1',
        classOnly: row.room_id ? row.room_name || 'a class that no longer exists' : '',
      },
    });
  }
  if (sheetMatch && sheetMatch[2] && m === 'POST') {
    // signed-out reporters are keyed by a hash of their ip, so one person can report a sheet only once
    const me = await currentUser(env, req),
      who = me
        ? 'u:' + me.id
        : 'ip:' + (await sha(req.headers.get('cf-connecting-ip') || 'local')).slice(0, 16);
    if (await limited(env, req, 'report', 10, 3600e3, who))
      return fail(429, 'Too many reports. Try again later.');
    const row = await env.DB.prepare('SELECT id,hidden,user_id,room_id,(SELECT name FROM rooms WHERE id=sheets.room_id) AS room_name FROM sheets WHERE id=?')
      .bind(sheetMatch[1])
      .first();
    if (!row || (row.room_id && !(me && me.id === row.user_id) && !adminOk(env, req) && !(me && row.room_name && (await isMember(env, row.room_id, me.id))))) return fail(404, 'This sheet does not exist.');
    const d = await body(req),
      reason = String(d.reason || '')
        .trim()
        .slice(0, 300);
    const ins = await env.DB.prepare(
      'INSERT OR IGNORE INTO sheet_reports(sheet_id,reporter,reason,created_at) VALUES(?,?,?,?)'
    )
      .bind(row.id, who, reason || '(no reason given)', new Date().toISOString())
      .run();
    if (ins.meta && ins.meta.changes) {
      await env.DB.prepare('UPDATE sheets SET report_count=report_count+1 WHERE id=?')
        .bind(row.id)
        .run();
      // three distinct signed-in reports hide the sheet until someone reviews it, a signed-out report only goes to the admin queue b/c anyone can come back from three addresses
      await env.DB.prepare(
        "UPDATE sheets SET hidden=1 WHERE id=?1 AND (SELECT COUNT(*) FROM sheet_reports WHERE sheet_id=?1 AND reporter LIKE 'u:%')>=3"
      )
        .bind(row.id)
        .run();
    }
    return json(200, { ok: true });
  }
  // the contact form is private: a safety report or a parent or school request, no sign-in needed, and only the admin key reads it
  if (p === '/api/contact' && m === 'POST') {
    const who = 'ip:' + (await sha(req.headers.get('cf-connecting-ip') || 'local')).slice(0, 16);
    if (await limited(env, req, 'contact', 5, 3600e3, who))
      return fail(429, 'Too many messages. Try again later.');
    const d = await body(req),
      kind = ['question', 'bug', 'suggestion', 'account', 'safety', 'parent-school', 'other'].includes(d.kind) ? d.kind : 'other',
      text = String(d.message || '')
        .trim()
        .slice(0, 3000),
      replyTo = String(d.replyTo || '')
        .trim()
        .slice(0, 200);
    if (text.length < 10) return fail(400, 'Please write a few words about what you need.');
    await env.DB.prepare(
      'INSERT INTO contact_messages(id,kind,body,reply_to,created_at) VALUES(?,?,?,?,?)'
    )
      .bind(
        [...crypto.getRandomValues(new Uint8Array(12))]
          .map((x) => x.toString(16).padStart(2, '0'))
          .join(''),
        kind,
        text,
        replyTo,
        new Date().toISOString()
      )
      .run();
    // an optional ping so someone notices a new private message: only the kind goes out, never the text or the reply address
    if (/^https?:\/\//.test(env.CONTACT_WEBHOOK_URL || '')) {
      const text =
        'New private message on Iyun (' +
        kind +
        '). Read it with the admin key at /api/admin/contact.';
      try {
        await fetch(env.CONTACT_WEBHOOK_URL, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ text, content: text }),
          signal: AbortSignal.timeout(3000),
        });
      } catch {
        /* the message is saved either way */
      }
    }
    return json(200, { ok: true });
  }
  // admin routes return 404 without the ADMIN_KEY secret, so they look absent to everyone else
  if (p === '/api/admin/contact' && m === 'GET') {
    if (!adminOk(env, req)) return fail(404, 'API route not found.');
    return json(200, {
      messages: (
        await env.DB.prepare(
          'SELECT id,kind,body,reply_to AS replyTo,created_at AS createdAt,handled FROM contact_messages ORDER BY handled ASC,created_at DESC LIMIT 200'
        ).all()
      ).results,
    });
  }
  const contactAdmin = /^\/api\/admin\/contact\/([0-9a-f]{12,40})$/.exec(p);
  if (contactAdmin && m === 'POST') {
    if (!adminOk(env, req)) return fail(404, 'API route not found.');
    const action = String((await body(req)).action || '');
    if (action === 'handled')
      await env.DB.prepare('UPDATE contact_messages SET handled=1 WHERE id=?')
        .bind(contactAdmin[1])
        .run();
    else if (action === 'delete')
      await env.DB.prepare('DELETE FROM contact_messages WHERE id=?').bind(contactAdmin[1]).run();
    else return fail(400, 'Action must be handled or delete.');
    return json(200, { ok: true });
  }
  // the admin names reviewers by the email of an existing account, the list answers with names and emails b/c only the admin key reads it
  if (p === '/api/admin/reviewers') {
    if (!adminOk(env, req)) return fail(404, 'API route not found.');
    if (m === 'GET')
      return json(200, {
        reviewers: (
          await env.DB.prepare(
            'SELECT u.name,u.email,r.added_at FROM reviewers r JOIN users u ON u.id=r.user_id ORDER BY r.added_at'
          ).all()
        ).results,
      });
    if (m !== 'POST' && m !== 'DELETE') return fail(405, 'Method not allowed.');
    const d = await body(req),
      email = String(d.email || '').trim().toLowerCase(),
      row = await env.DB.prepare('SELECT id FROM users WHERE email=?').bind(email).first();
    if (!row) return fail(404, 'No account with that email.');
    if (m === 'POST')
      await env.DB.prepare('INSERT OR IGNORE INTO reviewers(user_id,added_at) VALUES(?,?)')
        .bind(row.id, new Date().toISOString())
        .run();
    else await env.DB.prepare('DELETE FROM reviewers WHERE user_id=?').bind(row.id).run();
    return json(200, { ok: true });
  }
  if (p === '/api/admin/reports' && m === 'GET') {
    if (!adminOk(env, req)) return fail(404, 'API route not found.');
    const rows = (
      await env.DB.prepare(
        'SELECT s.id,s.title,s.hidden,s.report_count,s.created_at,u.name AS author FROM sheets s JOIN users u ON u.id=s.user_id WHERE s.report_count>0 ORDER BY s.report_count DESC,s.created_at DESC LIMIT 100'
      ).all()
    ).results;
    for (const r of rows)
      r.reports = (
        await env.DB.prepare(
          'SELECT reason,created_at FROM sheet_reports WHERE sheet_id=? ORDER BY created_at DESC LIMIT 20'
        )
          .bind(r.id)
          .all()
      ).results;
    return json(200, { sheets: rows });
  }
  const adminMatch = /^\/api\/admin\/sheets\/([0-9a-f]{12,40})$/.exec(p);
  if (adminMatch && m === 'POST') {
    if (!adminOk(env, req)) return fail(404, 'API route not found.');
    const d = await body(req),
      action = String(d.action || '');
    if (action === 'hide')
      await env.DB.prepare('UPDATE sheets SET hidden=1 WHERE id=?').bind(adminMatch[1]).run();
    else if (action === 'restore')
      await env.DB.batch([
        env.DB.prepare('UPDATE sheets SET hidden=0,report_count=0 WHERE id=?').bind(adminMatch[1]),
        env.DB.prepare('DELETE FROM sheet_reports WHERE sheet_id=?').bind(adminMatch[1]),
      ]);
    else if (action === 'delete')
      await env.DB.prepare('DELETE FROM sheets WHERE id=?').bind(adminMatch[1]).run();
    else return fail(400, 'Action must be hide, restore or delete.');
    return json(200, { ok: true });
  }
  // everything below needs a signed-in user
  const u = await currentUser(env, req);
  if (!u) return fail(401, 'Sign in to use this feature.');
  // x08/if-042: a reviewer loads draft ranges from private storage the deploy fills, the public site never carries them
  if (p === '/api/review/me' && m === 'GET')
    return json(200, { reviewer: !!(await env.DB.prepare('SELECT 1 AS x FROM reviewers WHERE user_id=?').bind(u.id).first()) });
  const draftMatch = /^\/api\/review\/drafts\/([^/]+)$/.exec(p);
  if (draftMatch && m === 'GET') {
    if (!(await env.DB.prepare('SELECT 1 AS x FROM reviewers WHERE user_id=?').bind(u.id).first()))
      return fail(403, 'This account is not on the reviewer list.');
    if (!reviewAccess.isDraftFile(draftMatch[1])) return fail(404, 'No draft file with that name.');
    const o = await env.SITE.get(reviewAccess.draftKey(draftMatch[1]));
    if (!o) return fail(404, 'No draft file with that name.');
    return new Response(o.body, {
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'private, no-store', ...SECURITY },
    });
  }
  // everything the site holds about the signed-in user, as one json download, no password hash or salt
  if (p === '/api/account/export' && m === 'GET') {
    const all = async (sql) => (await env.DB.prepare(sql).bind(u.id).all()).results,
      acct = await env.DB.prepare('SELECT email,name,created_at FROM users WHERE id=?')
        .bind(u.id)
        .first();
    return json(
      200,
      {
        exportedAt: new Date().toISOString(),
        account: { email: acct.email, name: acct.name, createdAt: acct.created_at },
        synced: await all('SELECT key,value,updated_at FROM user_state WHERE user_id=?'),
        notes: await all("SELECT id,rev,value,deleted,alts,updated_at FROM user_notes WHERE user_id=? AND id NOT LIKE '~%'"),
        sheets: await all('SELECT id,title,body,created_at,hidden,dedication,room_id,allow_questions,report_count FROM sheets WHERE user_id=?'),
        groups: await all(
          "SELECT r.id,r.name,r.mode,r.created_at,CASE WHEN r.owner_id=m.user_id THEN 'owner' WHEN m.role='coteacher' THEN 'coteacher' ELSE 'member' END AS role FROM room_members m JOIN rooms r ON r.id=m.room_id WHERE m.user_id=?"
        ),
        messages: await all('SELECT room_id,ref,body,created_at FROM messages WHERE user_id=?'),
        sheetQuestions: await all(
          'SELECT sheet_id,body,created_at,reply,replied_at FROM sheet_questions WHERE user_id=?'
        ),
        grades: await all(
          'SELECT assignment_id,room_id,grade,comment,graded_at FROM assignment_grades WHERE user_id=?'
        ),
        questions: await all(
          'SELECT room_id,ref,body,created_at,answered_at,reply FROM room_questions WHERE user_id=?'
        ),
        assignmentProgress: await all(
          'SELECT assignment_id,room_id,opened_at,done_at FROM assignment_status WHERE user_id=?'
        ),
        assignmentsSet: await all('SELECT id,room_id,ref,ref_end,note,due_at,created_at FROM assignments WHERE owner_id=?'),
        sheetReports: await all("SELECT sheet_id,reason,created_at FROM sheet_reports WHERE reporter='u:'||?"),
        reviewer: await all('SELECT added_at FROM reviewers WHERE user_id=?'),
        sessions: await all('SELECT expires_at FROM sessions WHERE user_id=?'),
      },
      { 'content-disposition': 'attachment; filename="iyun-my-data.json"' }
    );
  }
  if (p === '/api/account' && m === 'PATCH') {
    const d = await body(req),
      name = String(d.name || '').trim();
    if (name.length < 1 || name.length > 80) return fail(400, 'Enter a name of up to 80 characters.');
    await env.DB.prepare('UPDATE users SET name=? WHERE id=?').bind(name, u.id).run();
    return json(200, { user: { id: u.id, email: u.email, name } });
  }
  // changes the password after checking the current one, every other signed-in device is signed out
  if (p === '/api/account/password' && m === 'POST') {
    if (await limited(env, req, 'auth')) return fail(429, 'Try again shortly.');
    const d = await body(req),
      next = String(d.newPassword || ''),
      row = await env.DB.prepare('SELECT * FROM users WHERE id=?').bind(u.id).first();
    if (!row || !same(await hashPw(String(d.password || ''), row.salt), row.hash))
      return fail(401, 'Your current password is incorrect.');
    if (next.length < 8 || next.length > 200)
      return fail(400, 'The new password needs at least eight characters.');
    const salt = rand(24),
      hash = await hashPw(next, salt),
      keep = cookie(req, COOKIE);
    await env.DB.batch([
      env.DB.prepare('UPDATE users SET salt=?,hash=? WHERE id=?').bind(salt, hash, u.id),
      env.DB.prepare('DELETE FROM sessions WHERE user_id=? AND token_hash<>?').bind(
        u.id,
        keep ? await sha(keep) : ''
      ),
    ]);
    return json(200, { ok: true });
  }
  if (p === '/api/account' && m === 'DELETE') {
    if (await limited(env, req, 'auth')) return fail(429, 'Try again shortly.');
    const d = await body(req),
      row = await env.DB.prepare('SELECT * FROM users WHERE id=?').bind(u.id).first();
    if (!row || !same(await hashPw(String(d.password || ''), row.salt), row.hash))
      return fail(401, 'Password is incorrect.');
    // find the other members of rooms this user owns, so they can be told once the delete succeeds
    const owned = (
      await env.DB.prepare('SELECT id FROM rooms WHERE owner_id=?').bind(u.id).all()
    ).results.map((x) => x.id);
    // lookups run in parallel b/c one query per owned room in turn adds a round trip each for a teacher with many rooms
    const memberLists = await Promise.all(owned.map((rid) => roomUsers(env, rid))),
      mates = [];
    owned.forEach((rid, i) => {
      for (const x of memberLists[i]) if (x !== u.id) mates.push([x, rid]);
    });
    // messages and owned rooms are not removed by a cascade from users, so delete them by hand, batch() runs the deletes in one transaction
    // the person's reports go too, and the sheets they reported get their count back so the admin queue does not show a reporter who no longer exists
    const reported = (
      await env.DB.prepare('SELECT sheet_id FROM sheet_reports WHERE reporter=?').bind('u:' + u.id).all()
    ).results.map((x) => x.sheet_id);
    await env.DB.batch([
      env.DB.prepare('DELETE FROM sheet_reports WHERE reporter=?').bind('u:' + u.id),
      ...reported.map((sid) =>
        env.DB.prepare(
          'UPDATE sheets SET report_count=(SELECT COUNT(*) FROM sheet_reports WHERE sheet_id=?1) WHERE id=?1'
        ).bind(sid)
      ),
      env.DB.prepare('DELETE FROM messages WHERE user_id=?').bind(u.id),
      env.DB.prepare('DELETE FROM rooms WHERE owner_id=?').bind(u.id),
      env.DB.prepare('DELETE FROM users WHERE id=?').bind(u.id),
    ]);
    await Promise.all(mates.map(([x, rid]) => emit(env, x, 'roomgone', { roomId: rid })));
    return json(
      200,
      { ok: true },
      { 'set-cookie': COOKIE + '=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0; Secure' }
    );
  }
  if (p === '/api/sheets' && m === 'GET')
    return json(200, {
      sheets: (
        await env.DB.prepare(
          'SELECT id,title,created_at,hidden,report_count,room_id,dedication FROM sheets WHERE user_id=? ORDER BY created_at DESC LIMIT 200'
        )
          .bind(u.id)
          .all()
      ).results,
    });
  if (p === '/api/sheets' && m === 'POST') {
    if (await limited(env, req, 'sheet', 20, 3600e3, u.id))
      return fail(429, 'You have published many sheets recently. Try again later.');
    if ((await env.DB.prepare('SELECT COUNT(*) AS n FROM sheets WHERE user_id=?').bind(u.id).first()).n >= stateKeys.MAX_SHEETS)
      return fail(413, stateKeys.SHEETS_FULL);
    const d = await body(req),
      clean = cleanSheet(d),
      id = rand(8),
      dedication = String(d.dedication || '')
        .trim()
        .slice(0, 200),
      roomId = d.roomId ? String(d.roomId) : null,
      allowQuestions = d.allowQuestions && env.SHEET_QUESTIONS_ENABLED === '1' ? 1 : 0;
    // a class-only sheet can only go to a class the author belongs to
    if (roomId && !(await isMember(env, roomId, u.id)))
      return fail(403, 'You are not in that class.');
    await env.DB.prepare(
      'INSERT INTO sheets(id,user_id,title,body,created_at,room_id,dedication,allow_questions) VALUES(?,?,?,?,?,?,?,?)'
    )
      .bind(
        id,
        u.id,
        clean.title,
        clean.json,
        new Date().toISOString(),
        roomId,
        dedication,
        allowQuestions
      )
      .run();
    return json(201, { id, url: '/s/' + id });
  }
  // questions from signed-in readers to a sheet's author (off unless the site opts in, and per sheet the author opts in too), the author sees every question on the sheet, a reader sees only their own and the replies to them
  const sheetQ =
    /^\/api\/sheets\/([0-9a-f]{12,40})\/questions(?:\/([0-9a-f-]{36})(\/reply)?)?$/.exec(p);
  if (sheetQ) {
    if (env.SHEET_QUESTIONS_ENABLED !== '1')
      return fail(404, 'Questions on sheets are not switched on.');
    const sheetId = sheetQ[1],
      qid = sheetQ[2],
      isReply = !!sheetQ[3],
      sheet = await env.DB.prepare(
        'SELECT id,user_id,hidden,room_id,allow_questions FROM sheets WHERE id=?'
      )
        .bind(sheetId)
        .first();
    if (!sheet || sheet.hidden) return fail(404, 'This sheet does not exist or is hidden.');
    const author = sheet.user_id === u.id;
    // a class-only sheet is only open to its author and class members, so only they can ask
    if (sheet.room_id && !author && !(await isMember(env, sheet.room_id, u.id)))
      return fail(403, 'This sheet is shared with a class you are not in.');
    // a student who wrote a class sheet must not learn their classmates' names from the questions (privacy page: students do not see each other's names), only a sheet outside a class, or one by a teacher of its class, shows them
    const showNames = author && (!sheet.room_id || !!(await isTeacher(env, sheet.room_id, u.id)));
    const shape = (r) => ({
      id: r.id,
      body: r.body,
      created_at: r.created_at,
      reply: r.reply,
      replied_at: r.replied_at,
      name: showNames ? r.name : undefined,
      mine: r.user_id === u.id,
    });
    if (!qid && m === 'GET') {
      const rows = (
        author
          ? await env.DB.prepare(
              'SELECT q.*,u.name FROM sheet_questions q JOIN users u ON u.id=q.user_id WHERE q.sheet_id=? ORDER BY q.created_at DESC LIMIT 200'
            )
              .bind(sheetId)
              .all()
          : await env.DB.prepare(
              'SELECT * FROM sheet_questions WHERE sheet_id=? AND user_id=? ORDER BY created_at DESC LIMIT 50'
            )
              .bind(sheetId, u.id)
              .all()
      ).results;
      return json(200, { questions: rows.map(shape), allowQuestions: !!sheet.allow_questions });
    }
    if (!qid && m === 'POST') {
      if (author) return fail(400, 'This is your own sheet.');
      if (!sheet.allow_questions)
        return fail(403, 'The author has not turned on questions for this sheet.');
      if (await limited(env, req, 'sheetq', 5, 3600e3, u.id))
        return fail(429, 'You have asked several questions recently. Try again later.');
      const text = String((await body(req)).body || '')
        .trim()
        .slice(0, 500);
      if (!text) return fail(400, 'Write your question first.');
      const open = (
        await env.DB.prepare(
          'SELECT COUNT(*) AS n FROM sheet_questions WHERE sheet_id=? AND user_id=? AND reply IS NULL'
        )
          .bind(sheetId, u.id)
          .first()
      ).n;
      if (open >= 3) return fail(429, 'You already have three unanswered questions on this sheet.');
      const id = crypto.randomUUID(),
        at = new Date().toISOString();
      await env.DB.prepare(
        'INSERT INTO sheet_questions(id,sheet_id,user_id,body,created_at) VALUES(?,?,?,?,?)'
      )
        .bind(id, sheetId, u.id, text, at)
        .run();
      return json(201, {
        question: shape({
          id,
          body: text,
          created_at: at,
          reply: null,
          replied_at: null,
          user_id: u.id,
        }),
      });
    }
    const q = qid
      ? await env.DB.prepare('SELECT * FROM sheet_questions WHERE id=? AND sheet_id=?')
          .bind(qid, sheetId)
          .first()
      : null;
    if (!q) return fail(404, 'No such question.');
    if (isReply && m === 'POST') {
      if (!author) return fail(403, 'Only the sheet’s author can answer.');
      const reply = String((await body(req)).reply || '')
        .trim()
        .slice(0, 1000);
      if (!reply) return fail(400, 'Write an answer first.');
      await env.DB.prepare('UPDATE sheet_questions SET reply=?,replied_at=? WHERE id=?')
        .bind(reply, new Date().toISOString(), qid)
        .run();
      return json(200, { ok: true });
    }
    if (!isReply && m === 'DELETE') {
      if (!author && q.user_id !== u.id) return fail(403, 'That is not your question.');
      await env.DB.prepare('DELETE FROM sheet_questions WHERE id=?').bind(qid).run();
      return json(200, { ok: true });
    }
    return fail(404, 'Not found.');
  }
  const ownSheetMatch = /^\/api\/sheets\/([0-9a-f]{12,40})$/.exec(p);
  if (ownSheetMatch && m === 'DELETE') {
    const r = await env.DB.prepare('DELETE FROM sheets WHERE id=? AND user_id=?')
      .bind(ownSheetMatch[1], u.id)
      .run();
    return r.meta && r.meta.changes
      ? json(200, { ok: true })
      : fail(404, 'No such sheet of yours.');
  }
  // a tab left open after a sign-in change would read or write another account, so the owner header is checked first b/c the state is per user
  if (p === '/api/state' && req.headers.get('x-iyun-owner') && req.headers.get('x-iyun-owner') !== u.id)
    return fail(409, 'This browser is signed in as a different account now. Reload the page.');
  if (p === '/api/state' && m === 'GET') {
    const rows = (
      await env.DB.prepare('SELECT key,value,updated_at FROM user_state WHERE user_id=?')
        .bind(u.id)
        .all()
    ).results;
    return json(200, {
      items: rows
        .filter((x) => isSyncKey(x.key))
        .map((x) => ({ key: x.key, value: JSON.parse(x.value), updatedAt: x.updated_at })),
    });
  }
  if (p === '/api/notes' && m === 'GET') {
    if (req.headers.get('x-iyun-owner') && req.headers.get('x-iyun-owner') !== u.id)
      return fail(409, 'This browser is signed in as a different account now. Reload the page.');
    return json(200, { items: await notesStore.list(noteDb(env), u.id) });
  }
  if (p === '/api/notes' && m === 'POST') {
    if (req.headers.get('x-iyun-owner') && req.headers.get('x-iyun-owner') !== u.id)
      return fail(409, 'This browser is signed in as a different account now. Reload the page.');
    const d = await body(req),
      ops = Array.isArray(d?.ops) ? d.ops : null;
    if (!ops || !ops.length || ops.length > notesStore.MAX_OPS) return fail(400, 'Send between 1 and ' + notesStore.MAX_OPS + ' notes at a time.');
    if (await limited(env, req, 'state', stateKeys.MAX_SAVES, stateKeys.SAVE_WINDOW, u.id))
      return fail(429, 'Syncing too often. Try again in a few minutes.');
    return json(200, { results: await notesStore.apply(noteDb(env), u.id, ops) });
  }
  if (p === '/api/state' && m === 'PUT') {
    const d = await body(req),
      key = d?.key;
    if (!isSyncKey(key)) return fail(400, 'Invalid state key.');
    if (JSON.stringify(d.value) === undefined) return fail(400, 'State item is too large.');
    if (await limited(env, req, 'state', stateKeys.MAX_SAVES, stateKeys.SAVE_WINDOW, u.id))
      return fail(429, 'Syncing too often. Try again in a few minutes.');
    const usage = await env.DB.prepare(
      'SELECT COUNT(*) AS n, COALESCE(SUM(LENGTH(value)),0) AS bytes FROM user_state WHERE user_id=? AND key<>?'
    )
      .bind(u.id, key)
      .first();
    const full = stateKeys.overQuota(usage || {}, JSON.stringify(d.value).length);
    if (full) return fail(413, full);
    // progress and study cards get merged with the saved copy (see progress.js), marks, collections and the like are joined item by item when the page says what it changed (see item-merge.js), everything else is replaced
    if (progress.isMergedKey(key) || itemMerge.mergeSave(key, null, d.value, d.delta)) {
      const saved = await saveMerged(env, u.id, key, d.value, d.delta);
      if (saved.error) return fail(saved.status, saved.error);
      return json(200, { ok: true, ...saved });
    }
    const merged = d.value,
      value = JSON.stringify(merged);
    if (value === undefined || value.length > 150000) return fail(400, 'State item is too large.');
    const now = Date.now();
    await env.DB.prepare(
      'INSERT INTO user_state(user_id,key,value,updated_at) VALUES(?,?,?,?) ON CONFLICT(user_id,key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at'
    )
      .bind(u.id, key, value, now)
      .run();
    return json(200, { ok: true, updatedAt: now, value: merged });
  }
  if (p === '/api/rooms' && m === 'GET') {
    const rows = (
      await env.DB.prepare(
        "SELECT r.id,r.name,r.mode,r.code,r.created_at,CASE WHEN r.owner_id=m.user_id THEN 'owner' WHEN m.role='coteacher' THEN 'coteacher' ELSE 'member' END AS role,(SELECT COUNT(*) FROM room_members x WHERE x.room_id=r.id) AS members FROM rooms r JOIN room_members m ON r.id=m.room_id WHERE m.user_id=? ORDER BY r.created_at DESC"
      )
        .bind(u.id)
        .all()
    ).results;
    return json(200, { rooms: rows });
  }
  if (p === '/api/rooms' && m === 'POST') {
    const d = await body(req),
      name = String(d.name || '').trim();
    if (name.length < 1 || name.length > 80)
      return fail(400, 'Enter a group name up to 80 characters.');
    // closed classrooms are legally sensitive (minors, schools), so the site has to opt in, see docs/CLASSROOMS.md
    const mode = d.mode === 'class' ? 'class' : 'open';
    if (mode === 'class' && env.CLASSROOMS_ENABLED !== '1')
      return fail(403, 'Closed classrooms are not turned on for this site.');
    const id = crypto.randomUUID(),
      code = inviteCode(),
      now = new Date().toISOString();
    await env.DB.batch([
      env.DB.prepare(
        'INSERT INTO rooms(id,name,code,owner_id,created_at,mode) VALUES(?,?,?,?,?,?)'
      ).bind(id, name, code, u.id, now, mode),
      env.DB.prepare('INSERT INTO room_members(room_id,user_id,joined_at) VALUES(?,?,?)').bind(
        id,
        u.id,
        new Date().toISOString()
      ),
    ]);
    return json(201, { room: { id, name, code, created_at: now, mode } });
  }
  if (p === '/api/rooms/join' && m === 'POST') {
    // invite codes are short, so trying codes is limited per account
    if (await limited(env, req, 'join', 20, 600e3, u.id))
      return fail(429, 'Too many tries. Wait a few minutes and check the invite code.');
    const d = await body(req),
      room = await env.DB.prepare('SELECT * FROM rooms WHERE code=?')
        .bind(String(d.code || '').trim())
        .first();
    if (!room) return fail(404, 'Invite code not found.');
    if (
      !(await isMember(env, room.id, u.id)) &&
      (
        await env.DB.prepare('SELECT COUNT(*) AS n FROM room_members WHERE room_id=?')
          .bind(room.id)
          .first()
      ).n >= shiur.MAX_MEMBERS
    )
      return fail(403, 'This group is full.');
    await env.DB.prepare(
      'INSERT OR IGNORE INTO room_members(room_id,user_id,joined_at) VALUES(?,?,?)'
    )
      .bind(room.id, u.id, new Date().toISOString())
      .run();
    await Promise.all(
      (await roomUsers(env, room.id)).map((x) => emit(env, x, 'roomchange', { roomId: room.id }))
    );
    return json(200, { room: { id: room.id, name: room.name, code: room.code, mode: room.mode } });
  }
  // shiur routes (same as server.js): state, pointer, questions, recap, assignments and opt-in progress
  const shiurMatch =
    /^\/api\/rooms\/([0-9a-f-]+)\/(state|pointer|questions|recap|assignments)(?:\/([0-9a-f-]+))?(?:\/(answered|status|grades)(?:\/([0-9a-f-]+))?)?$/.exec(
      p
    );
  if (shiurMatch) {
    const [, rid, kind, itemId, action, target] = shiurMatch;
    if (!(await isMember(env, rid, u.id))) return fail(403, 'This group is private.');
    const owner = !!(await isTeacher(env, rid, u.id)),
      only = () => fail(403, 'Only a teacher of the group can do that.'),
      teachers = await teacherIds(env, rid),
      roomRow = await env.DB.prepare('SELECT mode,owner_id FROM rooms WHERE id=?')
        .bind(rid)
        .first(),
      classRoom = roomRow?.mode === 'class',
      fanOut = async (type, data, only2) =>
        Promise.all(
          (await roomUsers(env, rid))
            .filter((x) => !only2 || only2.includes(x))
            .map((x) => emit(env, x, type, { roomId: rid, ...data }))
        );
    if (kind === 'state' && m === 'GET') {
      const cur = await env.DB.prepare(
        'SELECT ref,segment,url,shared_at FROM room_passages WHERE room_id=? ORDER BY shared_at DESC LIMIT 1'
      )
        .bind(rid)
        .first();
      return json(200, { current: cur || null, owner });
    }
    if (kind === 'pointer' && m === 'POST') {
      if (!owner) return only();
      if (await limited(env, req, 'pointer', 60, 10000, u.id)) return fail(429, 'Slow down.');
      const c = shiur.cleanPointer(await body(req));
      if (c.error) return fail(400, c.error);
      await fanOut('pointer', { ...c.value, from: u.name });
      return json(200, { ok: true });
    }
    if (kind === 'questions' && !itemId && m === 'GET') {
      const rows = (
        await env.DB.prepare(
          'SELECT q.id,q.ref,q.body,q.created_at,q.answered_at,q.reply,u.name,q.user_id AS userId FROM room_questions q JOIN users u ON u.id=q.user_id WHERE q.room_id=? ORDER BY q.created_at DESC LIMIT 200'
        )
          .bind(rid)
          .all()
      ).results;
      // in a closed classroom a student sees only their own questions
      const visible = classRoom && !owner ? rows.filter((q) => q.userId === u.id) : rows;
      return json(200, { questions: visible.reverse() });
    }
    if (kind === 'questions' && !itemId && m === 'POST') {
      if (await limited(env, req, 'question', 10, 60000, u.id)) return fail(429, 'Slow down.');
      const c = shiur.cleanQuestion(await body(req));
      if (c.error) return fail(400, c.error);
      const q = {
        id: crypto.randomUUID(),
        ...c.value,
        name: u.name,
        userId: u.id,
        created_at: new Date().toISOString(),
        answered_at: null,
        reply: null,
      };
      await env.DB.prepare(
        'INSERT INTO room_questions(id,room_id,user_id,ref,body,created_at) VALUES(?,?,?,?,?,?)'
      )
        .bind(q.id, rid, u.id, q.ref, q.body, q.created_at)
        .run();
      await fanOut('question', { question: q }, classRoom ? [...teachers, u.id] : null);
      return json(201, { question: q });
    }
    if (kind === 'questions' && itemId && action === 'answered' && m === 'POST') {
      if (!owner) return only();
      // an optional written reply goes with it; only the teacher and the one who asked see it in a closed classroom, calling this again edits the reply (an empty one removes it) and keeps the first answered time; leaving the reply key out keeps whatever reply is there
      const d = await body(req),
        hasReply = 'reply' in d,
        sent = String(d.reply || '')
          .trim()
          .slice(0, 1000),
        prev = await env.DB.prepare(
          'SELECT answered_at,reply FROM room_questions WHERE id=? AND room_id=?'
        )
          .bind(itemId, rid)
          .first();
      if (!prev) return fail(404, 'Question not found.');
      const reply = hasReply ? sent : prev.reply || '',
        at = prev.answered_at || new Date().toISOString();
      await env.DB.prepare(
        'UPDATE room_questions SET answered_at=?, reply=? WHERE id=? AND room_id=?'
      )
        .bind(at, reply || null, itemId, rid)
        .run();
      const asker = (
        await env.DB.prepare('SELECT user_id FROM room_questions WHERE id=?').bind(itemId).first()
      )?.user_id;
      await fanOut(
        'question',
        { answered: itemId, answered_at: at, reply: reply || null },
        classRoom ? [...teachers, asker] : null
      );
      return json(200, { ok: true, answered_at: at, reply: reply || null });
    }
    if (kind === 'recap' && m === 'GET') {
      if (!owner) return only();
      return json(200, {
        passages: (
          await env.DB.prepare(
            'SELECT ref,segment,shared_at FROM room_passages WHERE room_id=? ORDER BY shared_at'
          )
            .bind(rid)
            .all()
        ).results,
        questions: (
          await env.DB.prepare(
            'SELECT q.ref,q.body,q.created_at,q.answered_at,u.name FROM room_questions q JOIN users u ON u.id=q.user_id WHERE q.room_id=? ORDER BY q.created_at'
          )
            .bind(rid)
            .all()
        ).results,
      });
    }
    if (kind === 'assignments' && !itemId && m === 'GET') {
      const rows = (
        await env.DB.prepare(
          'SELECT id,ref,ref_end,note,due_at,created_at FROM assignments WHERE room_id=? ORDER BY created_at DESC LIMIT 100'
        )
          .bind(rid)
          .all()
      ).results;
      const mine = Object.fromEntries(
        (
          await env.DB.prepare(
            'SELECT assignment_id,opened_at,done_at FROM assignment_status WHERE room_id=? AND user_id=?'
          )
            .bind(rid, u.id)
            .all()
        ).results.map((x) => [x.assignment_id, x])
      );
      // a student sees their own grade on each assignment, nobody else's
      const myGrades = Object.fromEntries(
        (
          await env.DB.prepare(
            'SELECT assignment_id,grade,comment,graded_at FROM assignment_grades WHERE room_id=? AND user_id=?'
          )
            .bind(rid, u.id)
            .all()
        ).results.map((x) => [x.assignment_id, x])
      );
      return json(200, {
        assignments: rows.map((a) => ({
          ...a,
          mine: mine[a.id] || null,
          grade: myGrades[a.id] || null,
        })),
      });
    }
    if (kind === 'assignments' && !itemId && m === 'POST') {
      if (!owner) return only();
      const c = shiur.cleanAssignment(await body(req));
      if (c.error) return fail(400, c.error);
      const a = { id: crypto.randomUUID(), ...c.value, created_at: new Date().toISOString() };
      await env.DB.prepare(
        'INSERT INTO assignments(id,room_id,owner_id,ref,ref_end,note,due_at,created_at) VALUES(?,?,?,?,?,?,?,?)'
      )
        .bind(a.id, rid, u.id, a.ref, a.ref_end, a.note, a.due_at, a.created_at)
        .run();
      await fanOut('assignment', { assignment: a });
      return json(201, { assignment: a });
    }
    if (kind === 'assignments' && itemId && !action && m === 'DELETE') {
      if (!owner) return only();
      // status rows go with it (d1 does not always enforce the cascade, so delete them by hand)
      await env.DB.batch([
        env.DB.prepare('DELETE FROM assignment_status WHERE assignment_id=?').bind(itemId),
        env.DB.prepare('DELETE FROM assignments WHERE id=? AND room_id=?').bind(itemId, rid),
      ]);
      return json(200, { ok: true });
    }
    if (kind === 'assignments' && itemId && action === 'status' && m === 'POST') {
      if (
        !(await env.DB.prepare('SELECT 1 AS x FROM assignments WHERE id=? AND room_id=?')
          .bind(itemId, rid)
          .first())
      )
        return fail(404, 'Assignment not found.');
      const d = await body(req),
        now = new Date().toISOString(),
        cur = await env.DB.prepare(
          'SELECT opened_at,done_at FROM assignment_status WHERE assignment_id=? AND user_id=?'
        )
          .bind(itemId, u.id)
          .first();
      const opened = cur?.opened_at || (d.opened || d.done ? now : null),
        done =
          d.done === true ? cur?.done_at || now : d.done === false ? null : cur?.done_at || null;
      await env.DB.prepare(
        'INSERT INTO assignment_status(assignment_id,user_id,room_id,opened_at,done_at) VALUES(?,?,?,?,?) ON CONFLICT(assignment_id,user_id) DO UPDATE SET opened_at=excluded.opened_at,done_at=excluded.done_at'
      )
        .bind(itemId, u.id, rid, opened, done)
        .run();
      return json(200, { ok: true, opened_at: opened, done_at: done });
    }
    // grades: a teacher of a closed classroom records one per student per assignment, the teachers see all of them, a student sees only their own
    if (kind === 'assignments' && itemId && action === 'grades') {
      if (
        !(await env.DB.prepare('SELECT 1 AS x FROM assignments WHERE id=? AND room_id=?')
          .bind(itemId, rid)
          .first())
      )
        return fail(404, 'Assignment not found.');
      if (m === 'GET') {
        const rows = (
          await env.DB.prepare(
            'SELECT g.user_id AS userId,u.name,g.grade,g.comment,g.graded_at FROM assignment_grades g JOIN users u ON u.id=g.user_id WHERE g.assignment_id=? AND g.room_id=? ORDER BY u.name'
          )
            .bind(itemId, rid)
            .all()
        ).results;
        return json(200, { grades: owner ? rows : rows.filter((g) => g.userId === u.id) });
      }
      if (!owner) return only();
      // grades off blocks every write, a delete included, and leaves the ones already recorded where they are
      if (env.GRADES_ENABLED !== '1')
        return fail(403, 'Grades are not switched on for this site.');
      if (!classRoom) return fail(400, 'Grades are for closed classrooms.');
      if (!target || !(await isMember(env, rid, target)) || (await isTeacher(env, rid, target)))
        return fail(404, 'That student is not in this class.');
      if (m === 'DELETE') {
        await env.DB.prepare('DELETE FROM assignment_grades WHERE assignment_id=? AND user_id=?')
          .bind(itemId, target)
          .run();
        return json(200, { ok: true });
      }
      if (m === 'PUT') {
        const d = await body(req),
          grade = String(d.grade || '')
            .trim()
            .slice(0, 20),
          comment = String(d.comment || '')
            .trim()
            .slice(0, 300);
        if (!grade) return fail(400, 'Write a grade, for example 95 or A-.');
        await env.DB.prepare(
          'INSERT INTO assignment_grades(assignment_id,user_id,room_id,grade,comment,graded_at) VALUES(?,?,?,?,?,?) ON CONFLICT(assignment_id,user_id) DO UPDATE SET grade=excluded.grade,comment=excluded.comment,graded_at=excluded.graded_at'
        )
          .bind(itemId, target, rid, grade, comment, new Date().toISOString())
          .run();
        await emit(env, target, 'grade', { roomId: rid, assignmentId: itemId });
        return json(200, { ok: true });
      }
      return fail(404, 'Not found.');
    }
    if (kind === 'assignments' && itemId && action === 'status' && m === 'GET') {
      if (!owner) return only();
      const rows = (
        await env.DB.prepare(
          'SELECT u.name,s.opened_at,s.done_at FROM assignment_status s JOIN users u ON u.id=s.user_id WHERE s.assignment_id=? AND s.room_id=? ORDER BY u.name'
        )
          .bind(itemId, rid)
          .all()
      ).results;
      // students only: the owner is a member of the room but is not one of the people being counted
      return json(200, {
        shared: rows,
        members: Math.max(0, (await roomUsers(env, rid)).length - teachers.length),
      });
    }
    return fail(404, 'Not found.');
  }
  // group routes: /api/rooms/:id, with optional /members, /live or /messages below it
  const roomMatch =
    /^\/api\/rooms\/([0-9a-f-]+)(?:\/(members|live|messages|code)(?:\/([0-9a-f-]+)(?:\/(role))?)?)?$/.exec(
      p
    );
  if (roomMatch) {
    const [, rid, sub, uid, act] = roomMatch;
    if (!(await isMember(env, rid, u.id))) return fail(403, 'This group is private.');
    if (!sub && m === 'PATCH') {
      if (!(await isOwner(env, rid, u.id))) return fail(403, 'Only the group owner can rename it.');
      const d = await body(req),
        name = String(d.name || '').trim();
      if (name.length < 1 || name.length > 80)
        return fail(400, 'Enter a group name up to 80 characters.');
      await env.DB.prepare('UPDATE rooms SET name=? WHERE id=?').bind(name, rid).run();
      return json(200, { ok: true, name });
    }
    if (!sub && m === 'DELETE') {
      if (!(await isOwner(env, rid, u.id))) return fail(403, 'Only the group owner can delete it.');
      const users = await roomUsers(env, rid);
      await env.DB.prepare('DELETE FROM rooms WHERE id=?').bind(rid).run();
      await Promise.all(users.map((x) => emit(env, x, 'roomgone', { roomId: rid })));
      return json(200, { ok: true });
    }
    if (sub === 'members' && !uid && m === 'GET') {
      const mode = (await env.DB.prepare('SELECT mode FROM rooms WHERE id=?').bind(rid).first())
          ?.mode,
        teacher = !!(await isTeacher(env, rid, u.id)),
        rank = { owner: 0, coteacher: 1, member: 2 };
      let rows = (
        await env.DB.prepare(
          "SELECT u.id,u.name,CASE WHEN r.owner_id=u.id THEN 'owner' WHEN m.role='coteacher' THEN 'coteacher' ELSE 'member' END AS role,m.joined_at AS joinedAt FROM room_members m JOIN users u ON u.id=m.user_id JOIN rooms r ON r.id=m.room_id WHERE m.room_id=? ORDER BY u.name"
        )
          .bind(rid)
          .all()
      ).results;
      rows.sort((a, b) => rank[a.role] - rank[b.role]);
      const count = rows.length,
        hide = mode === 'class' && !teacher;
      // a student in a closed classroom sees the teachers and themself, not the other students (names or presence)
      if (hide) rows = rows.filter((r) => r.role !== 'member' || r.id === u.id);
      return json(200, {
        mode,
        count,
        members: await Promise.all(
          rows.map(async (r) => ({
            id: r.id,
            name: r.name,
            role: r.role,
            // only a teacher sees when someone joined (the roster)
            joinedAt: teacher ? r.joinedAt || null : undefined,
            online:
              hide && r.id !== u.id && r.role === 'member' ? false : await isOnline(env, r.id),
          }))
        ),
      });
    }
    // the owner can replace the invite code (stops a leaked code from adding anyone new), members stay
    if (sub === 'code' && m === 'POST') {
      if (!(await isOwner(env, rid, u.id)))
        return fail(403, 'Only the group owner can change the invite code.');
      if (await limited(env, req, 'rotate', 10, 60000, u.id)) return fail(429, 'Slow down.');
      const code = inviteCode();
      await env.DB.prepare('UPDATE rooms SET code=? WHERE id=?').bind(code, rid).run();
      return json(200, { ok: true, code });
    }
    // the owner of a closed classroom can make a member a co-teacher, or a plain member again, making one needs the site's CO_TEACHERS_ENABLED
    if (sub === 'members' && uid && act === 'role' && m === 'POST') {
      if (!(await isOwner(env, rid, u.id)))
        return fail(403, 'Only the group owner can change roles.');
      const mode = (await env.DB.prepare('SELECT mode FROM rooms WHERE id=?').bind(rid).first())
        ?.mode;
      if (mode !== 'class') return fail(400, 'Co-teachers are for closed classrooms.');
      const role = (await body(req)).role;
      if (role !== 'coteacher' && role !== 'member')
        return fail(400, 'Choose coteacher or member.');
      if (role === 'coteacher' && env.CO_TEACHERS_ENABLED !== '1')
        return fail(403, 'Co-teachers are not switched on for this site.');
      if (await isOwner(env, rid, uid)) return fail(400, 'The owner is already the teacher.');
      const r = await env.DB.prepare('UPDATE room_members SET role=? WHERE room_id=? AND user_id=?')
        .bind(role, rid, uid)
        .run();
      if (!r.meta || !r.meta.changes) return fail(404, 'That person is not in this group.');
      await Promise.all(
        (await roomUsers(env, rid)).map((x) => emit(env, x, 'roomchange', { roomId: rid }))
      );
      return json(200, { ok: true, role });
    }
    if (sub === 'members' && uid && !act && m === 'DELETE') {
      if (uid !== u.id && !(await isTeacher(env, rid, u.id)))
        return fail(403, 'Only a teacher of the group can remove other members.');
      if (uid !== u.id && !(await isOwner(env, rid, u.id)) && (await isTeacher(env, rid, uid)))
        return fail(403, 'Only the group owner can remove a co-teacher.');
      if (await isOwner(env, rid, uid))
        return fail(400, 'The owner cannot leave; delete the group instead.');
      await env.DB.prepare('DELETE FROM room_members WHERE room_id=? AND user_id=?')
        .bind(rid, uid)
        .run();
      // leaving also withdraws the shared progress
      await env.DB.prepare('DELETE FROM assignment_status WHERE room_id=? AND user_id=?')
        .bind(rid, uid)
        .run();
      // a student who leaves, or is removed, takes their grades with them
      await env.DB.prepare('DELETE FROM assignment_grades WHERE room_id=? AND user_id=?')
        .bind(rid, uid)
        .run();
      await emit(env, uid, 'roomgone', { roomId: rid });
      await Promise.all(
        (await roomUsers(env, rid)).map((x) => emit(env, x, 'roomchange', { roomId: rid }))
      );
      return json(200, { ok: true });
    }
    // tells every group member which passage the sender is reading
    if (sub === 'live' && m === 'POST') {
      // in a closed class only a teacher leads, a student's position would carry their name to every classmate and move anyone following
      if (
        (await env.DB.prepare('SELECT mode FROM rooms WHERE id=?').bind(rid).first())?.mode ===
          'class' &&
        !(await isTeacher(env, rid, u.id))
      )
        return fail(403, 'Only the teacher can share the place in a class.');
      const d = await body(req),
        ref = String(d.ref || '').slice(0, 160),
        segment = Number(d.segment);
      if (!ref || !Number.isInteger(segment) || segment < 0 || segment > 100000)
        return fail(400, 'Invalid passage.');
      const link = safeUrl(String(d.url || '').slice(0, 400)),
        users = await roomUsers(env, rid);
      // only the owner's shares are logged (late joiners + recap)
      if (await isTeacher(env, rid, u.id)) {
        const last = await env.DB.prepare(
          'SELECT ref,segment FROM room_passages WHERE room_id=? ORDER BY shared_at DESC LIMIT 1'
        )
          .bind(rid)
          .first();
        if (!last || last.ref !== ref || last.segment !== segment)
          await env.DB.prepare(
            'INSERT INTO room_passages(id,room_id,ref,segment,url,shared_at) VALUES(?,?,?,?,?,?)'
          )
            .bind(crypto.randomUUID(), rid, ref, segment, link, new Date().toISOString())
            .run();
      }
      await Promise.all(
        users.map((x) =>
          emit(env, x, 'live', { ref, segment, roomId: rid, from: u.name, fromId: u.id, url: link })
        )
      );
      return json(200, { ok: true });
    }
    // newest 100 messages, filtered by passage ref when one is given, returned oldest first
    if (sub === 'messages' && m === 'GET') {
      const ref = new URL(req.url).searchParams.get('ref'),
        rows = (
          await (
            ref
              ? env.DB.prepare(
                  'SELECT m.id,m.ref,m.body,m.created_at,u.name,m.user_id AS userId FROM messages m JOIN users u ON u.id=m.user_id WHERE m.room_id=? AND m.ref=? ORDER BY m.created_at DESC LIMIT 100'
                ).bind(rid, ref.slice(0, 160))
              : env.DB.prepare(
                  'SELECT m.id,m.ref,m.body,m.created_at,u.name,m.user_id AS userId FROM messages m JOIN users u ON u.id=m.user_id WHERE m.room_id=? ORDER BY m.created_at DESC LIMIT 100'
                ).bind(rid)
          ).all()
        ).results.reverse();
      return json(200, { messages: rows });
    }
    if (sub === 'messages' && m === 'POST') {
      if (
        (await env.DB.prepare('SELECT mode FROM rooms WHERE id=?').bind(rid).first())?.mode ===
          'class' &&
        !(await isTeacher(env, rid, u.id))
      )
        return fail(
          403,
          'Only the teacher can post here. Use the question queue to ask something.'
        );
      const d = await body(req),
        ref = String(d.ref || '').slice(0, 160),
        message = String(d.body || '').trim();
      if (!message || message.length > 4000) return fail(400, 'Message must be 1–4000 characters.');
      const item = {
        id: crypto.randomUUID(),
        ref,
        body: message,
        name: u.name,
        userId: u.id,
        created_at: new Date().toISOString(),
      };
      await env.DB.prepare(
        'INSERT INTO messages(id,room_id,user_id,ref,body,created_at) VALUES(?,?,?,?,?,?)'
      )
        .bind(item.id, rid, u.id, ref, message, item.created_at)
        .run();
      const users = await roomUsers(env, rid);
      await Promise.all(users.map((x) => emit(env, x, 'message', { roomId: rid, message: item })));
      return json(201, { message: item });
    }
  }
  if (p === '/api/events' && m === 'GET')
    return env.HUB.get(env.HUB.idFromName(u.id)).fetch('https://hub/subscribe', {
      signal: req.signal,
      headers: { 'x-user-id': u.id },
    });
  // sends a reading position to the user's own open tabs
  if (p === '/api/live' && m === 'POST') {
    const d = await body(req),
      ref = String(d.ref || '').slice(0, 160),
      segment = Number(d.segment);
    if (!ref || !Number.isInteger(segment) || segment < 0 || segment > 100000)
      return fail(400, 'Invalid passage.');
    await emit(env, u.id, 'live', { ref, segment });
    return json(200, { ok: true });
  }
  // turns a short piece of a shiur into timed words, off unless LISTEN_ENABLED is 1 and the AI binding exists
  if (p === '/api/listen' && m === 'POST') {
    const r = await listen(env, req, u.id);
    return r.words ? json(200, { words: r.words }) : fail(r.status, r.message);
  }
  // optional ai answer about a passage, off unless OPENAI_API_KEY is set
  if (p === '/api/ai' && m === 'POST') {
    if (!env.OPENAI_API_KEY) return fail(503, 'AI is not configured on this server.');
    const d = await body(req),
      question = String(d.question || '')
        .trim()
        .slice(0, 1000),
      passage = String(d.passage || '')
        .trim()
        .slice(0, 12000);
    if (!question || !passage) return fail(400, 'Provide a question and passage.');
    // every answer is billed to the site's key: hourly and daily request limits plus a monthly money budget, all counted before the call (worker/limits.js)
    const gate = await reserveAi(env, req, u.id, question.length + passage.length);
    if (gate.refused) return fail(gate.refused.status, gate.refused.message);
    const l = budget.limits((k) => env[k]);
    const r = await fetch((env.AI_BASE_URL || 'https://api.openai.com/v1') + '/responses', {
      method: 'POST',
      headers: {
        authorization: 'Bearer ' + env.OPENAI_API_KEY,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model: env.OPENAI_MODEL || 'gpt-4.1-mini',
        instructions:
          'Answer questions about the supplied Torah passage. Ground the answer in that passage. State uncertainty clearly and do not invent quotations or citations.',
        input: 'Passage:\n' + passage + '\n\nQuestion:\n' + question,
        max_output_tokens: budget.MAX_OUTPUT_TOKENS,
      }),
      // a slow provider must not hold the request open
      signal: AbortSignal.timeout(20000),
    }).catch(() => null);
    const out = r && r.ok ? await r.json().catch(() => null) : null;
    // a provider that answered with an error did not bill, so the money is given back; a timeout or lost connection might have been billed, so it stays counted
    await gate.settle(r && !r.ok ? 0 : budget.actualMicro(l, out && out.usage));
    if (!out) return fail(502, 'AI service is unavailable.');
    const answer =
      out.output_text ||
      (out.output || [])
        .flatMap((x) => x.content || [])
        .filter((x) => x.type === 'output_text')
        .map((x) => x.text)
        .join('\n');
    return json(200, { answer: answer || 'No answer returned.' });
  }
  return fail(404, 'API route not found.');
}
// static site: files live in the r2 bucket bound as site, content types for uploads, keyed by file extension
const TYPES = {
  html: 'text/html; charset=utf-8',
  css: 'text/css; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  json: 'application/json; charset=utf-8',
  woff2: 'font/woff2',
  svg: 'image/svg+xml',
  png: 'image/png',
  ico: 'image/x-icon',
  webp: 'image/webp',
  txt: 'text/plain; charset=utf-8',
  webmanifest: 'application/manifest+json',
  xml: 'application/xml; charset=utf-8',
  wasm: 'application/wasm',
};
// keep the index with the release it belongs to, never use an old index for a new release
let NAMES = null,
  NAMES_AT = 0,
  NAMES_RELEASE = null;
async function libraryIndex(env, release) {
  const id = release?.manifest.release ?? null;
  if (NAMES && NAMES_RELEASE === id && (id || Date.now() - NAMES_AT < 600000)) return NAMES;
  const o = release ? await releaseFile(env.SITE, release, 'texts/names.json') : await env.SITE.get('texts/names.json');
  if (!o) return !id && NAMES_RELEASE === null ? NAMES : null;
  const raw =
    o.httpMetadata && o.httpMetadata.contentEncoding === 'gzip'
      ? o.body.pipeThrough(new DecompressionStream('gzip'))
      : o.body;
  const names = await new Response(raw).json();
  NAMES = names;
  NAMES_RELEASE = id;
  NAMES_AT = Date.now();
  return names;
}
const stripHash = (f) => f.replace(/-[0-9a-f]{6}$/, '');
const jsonHeaders = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'public, max-age=300',
  'access-control-allow-origin': '*',
};
// directory urls under /texts/ have no file behind them, so answer with a small json index instead of a 404
async function textsIndex(key, env, release) {
  const n = await libraryIndex(env, release);
  if (!n) return null;
  if (key === 'texts/')
    return {
      name: 'Torah study library',
      files: {
        index: '/texts/names.json',
        calendar: '/texts/calendar.json',
        books: '/texts/b/',
        tractates: '/texts/daf/',
      },
      books: Object.keys(n.books).length,
      tractates: Object.keys(n.dafs || {}).length,
      source: n.source,
      generated: n.generated,
      note: 'Hebrew text with the license of each edition recorded inside each file; English only where the dataset has an openly licensed translation. See /about.html#credits.',
    };
  if (key === 'texts/b/')
    return {
      count: Object.keys(n.books).length,
      books: Object.entries(n.books).map(([title, file]) => ({
        title,
        file: '/texts/b/' + file + '.json',
        alias: '/texts/b/' + stripHash(file) + '.json',
      })),
    };
  if (key === 'texts/daf/')
    return {
      count: Object.keys(n.dafs || {}).length,
      tractates: Object.entries(n.dafs || {}).map(([title, file]) => ({
        title,
        file: '/texts/daf/' + file + '.json',
        alias: '/texts/daf/' + stripHash(file) + '.json',
      })),
    };
  return null;
}
const SECURITY = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'x-frame-options': 'SAMEORIGIN',
  'permissions-policy': 'camera=(), microphone=(), geolocation=()',
  'content-security-policy':
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self' data:; connect-src 'self'; worker-src 'self'; manifest-src 'self'; frame-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'",
};
// the voice finder is the one script that runs WebAssembly; a worker has its own policy, so no page is loosened
const VOICE_SECURITY = {
  ...SECURITY,
  'content-security-policy': SECURITY['content-security-policy'].replace("script-src 'self'", "script-src 'self' 'wasm-unsafe-eval'"),
};
// friendly 404 page for browsers, inline, so serving it needs no r2 read, the page for an address that does not exist: the same top bar as the rest of the site (name, main pages), a way to search, and the way home
const NOT_FOUND_PAGE =
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Page not found · Iyun</title>' +
  '<style>body{margin:0;min-height:100vh;display:flex;flex-direction:column;background:#fffdf8;color:#222b35;font:16px/1.6 "Open Sans",system-ui,sans-serif}a{color:#175d98}' +
  'header{display:flex;flex-wrap:wrap;align-items:center;gap:8px 22px;padding:14px 22px;border-bottom:1px solid #dedbd2}' +
  '.brand{font:700 20px/1 "Frank Ruhl Libre",Georgia,serif;color:#112442;text-decoration:none}' +
  'nav{display:flex;flex-wrap:wrap;gap:6px 18px;font-size:14px}nav a{color:#222b35;text-decoration:none}nav a:hover,nav a:focus-visible{text-decoration:underline}' +
  'footer{margin-top:auto;padding:18px 22px;border-top:1px solid #dedbd2}footer nav{justify-content:center}@media(prefers-color-scheme:dark){body{background:#192838;color:#e8eaf0}a{color:#8ac4f7}.brand,nav a{color:#e8eaf0}header,footer{border-color:#354354}}' +
  'main{max-width:620px;margin:0 auto;padding:64px 22px;text-align:center}h1{font-weight:400;font-size:2rem;margin:0 0 .5rem}' +
  '.btn{display:inline-block;margin:10px 0 4px;padding:11px 22px;border-radius:6px;background:#175d98;color:#fff;text-decoration:none;font-weight:600}</style></head><body>' +
  '<header><a class="brand" href="/">Iyun</a><nav aria-label="Site"><a href="/#library">Library</a><a href="/tools.html">Study tools</a><a href="/limud-yomi.html">Daily Learning</a><a href="/notes.html">Notes</a><a href="/chavruta.html">Chavruta</a></nav></header>' +
  '<main id="main"><h1>We couldn’t find that page</h1><p>The address may be mistyped, or the text isn’t in the open library.</p>' +
  '<p><a class="btn" href="/#search">Search the library</a></p><p><a href="/">Home</a> · <a href="/#library">Browse the library</a> · <a href="/limud-yomi.html">Daily Learning</a></p></main><footer><nav aria-label="Footer"><a href="/about.html">About</a><a href="/privacy.html">Privacy</a><a href="/terms.html">Terms</a><a href="/contact.html">Contact</a></nav></footer></body></html>';
// serves files from r2, plus the json index and lookups under /texts/
async function serveStatic(req, env, ctx) {
  if (req.method !== 'GET' && req.method !== 'HEAD')
    return new Response('Method not allowed.', { status: 405 });
  let key;
  try {
    key = decodeURIComponent(new URL(req.url).pathname.slice(1));
  } catch {
    return new Response('Bad request.', { status: 400 });
  }
  // keys starting with __ are reserved for internal routes like /__upload
  if (key.includes('..') || key.startsWith('__')) return new Response('Not found', { status: 404 });
  // Model binaries are available only at the two known public voice-finder paths.
  if (/\.(wasm|onnx)$/i.test(key) && key !== 'vendor/voice/ort.wasm' && key !== 'vendor/voice/speaker.onnx')
    return new Response('Not found', { status: 404 });
  // reviewer-only drafts live under private/, the api hands them out after its own checks, the static route never does
  if (key.startsWith('private/')) return new Response('Not found', { status: 404 });
  const release = await activeRelease(env.SITE);
  const get = (name) => release
    ? releaseFile(env.SITE, release, name, { onlyIf: req.headers })
    : env.SITE.get(name, { onlyIf: req.headers });
  if (key === 'texts/' || key === 'texts/b/' || key === 'texts/daf/' || key === 'texts') {
    const idx = await textsIndex(key === 'texts' ? 'texts/' : key, env, release);
    if (idx)
      return new Response(req.method === 'HEAD' ? null : JSON.stringify(idx), {
        headers: { ...jsonHeaders, ...SECURITY, ...(release ? { 'cache-control': 'no-cache' } : {}) },
      });
  }
  if (key.startsWith('s/') && key.length > 2) key = 'sheet.html'; // /s/<id> is a shared sheet
  if (key === '' || key.endsWith('/')) key += 'index.html';
  const edge = edgePlan(req, env, ctx, release, key),
    security = key === 'shiur-voices.js' ? VOICE_SECURITY : SECURITY;
  const hit = await readEdge(edge, security);
  if (hit) return hit;
  let obj = await get(key);
  // /about -> about.html
  if (!obj && !/\.[a-z0-9]+$/i.test(key))
    obj = await get(key + '.html');
  // /texts/b/genesis.json -> the hashed filename it really lives under
  if (!obj) {
    const m = /^texts\/(b|daf)\/([a-z0-9-]+)\.json$/.exec(key);
    if (m) {
      const n = await libraryIndex(env, release);
      const file =
        m[1] === 'b'
          ? n?.aliases?.[m[2]]
          : Object.values(n?.dafs || {}).find((f) => stripHash(f) === m[2]);
      if (file)
        obj = await get('texts/' + m[1] + '/' + file + '.json');
    }
  }
  if (!obj) {
    // unknown texts paths get a json 404 that points at the index
    if (key.startsWith('texts/'))
      return new Response(
        JSON.stringify({
          error: 'not-found',
          message: 'No such text file. The index of available texts is at /texts/.',
          index: '/texts/',
        }),
        { status: 404, headers: { ...jsonHeaders, ...SECURITY, 'cache-control': 'no-store' } }
      );
    // browsers asking for a page get the html 404, other requests get plain text
    const wantsHtml =
      /text\/html/.test(req.headers.get('accept') || '') || !/\.[a-z0-9]+$/i.test(key);
    return new Response(wantsHtml ? NOT_FOUND_PAGE : 'Not found', {
      status: 404,
      headers: {
        'content-type': wantsHtml ? 'text/html; charset=utf-8' : 'text/plain; charset=utf-8',
        'cache-control': 'no-store',
        ...SECURITY,
      },
    });
  }
  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set('etag', obj.httpEtag);
  headers.append('vary', 'accept-encoding');
  for (const [k, v] of Object.entries(security)) headers.set(k, v);
  if (!('body' in obj)) return new Response(null, { status: 304, headers });
  // Cache only verified public release objects; preserve raw gzip bytes in both paths.
  const body = writeEdge(edge, obj, headers);
  // files are uploaded already gzipped, encodeBody 'manual' stops cloudflare from compressing them again
  return new Response(req.method === 'HEAD' ? null : body, {
    headers,
    encodeBody: 'manual',
  });
}
// used by scripts/release/upload-site.mjs to push the site into r2, does nothing unless the UPLOAD_KEY secret is set
async function upload(req, env) {
  const auth = req.headers.get('authorization') || '';
  if (!env.UPLOAD_KEY || !same(auth, 'Bearer ' + env.UPLOAD_KEY))
    return new Response('Not found', { status: 404 });
  if (await activeReleaseId(env.SITE)) return fail(409, 'Use the release upload route.');
  const url = new URL(req.url),
    key = url.searchParams.get('key') || '';
  if (!key || key.includes('..') || key.startsWith('/') || key.startsWith('__'))
    return fail(400, 'Bad key.');
  if (req.method === 'GET') {
    const o = await env.SITE.head(key);
    return o ? json(200, { sha1: o.customMetadata?.sha1 || '', size: o.size }) : json(404, {});
  }
  if (req.method === 'PUT') {
    const ext = key.split('.').pop().toLowerCase(),
      contentType = TYPES[ext] || 'application/octet-stream',
      contentEncoding = url.searchParams.get('enc') || undefined;
    // sw.js must not be cached for long, or service worker updates stall
    const cacheControl =
      key === 'sw.js'
        ? 'no-cache'
        : /^(texts|fonts|icons)\//.test(key)
          ? 'public, max-age=86400'
          : 'public, max-age=300';
    await env.SITE.put(key, await req.arrayBuffer(), {
      httpMetadata: { contentType, contentEncoding, cacheControl },
      customMetadata: { sha1: url.searchParams.get('sha1') || '' },
    });
    return json(200, { ok: true });
  }
  if (req.method === 'DELETE') {
    // only annotation files can be removed this way: the deploy uses it to take down drafts an older build had shipped
    if (!key.startsWith('annotations/')) return fail(400, 'Only annotation files can be removed.');
    await env.SITE.delete(key);
    return json(200, { ok: true });
  }
  return fail(405, 'Method not allowed.');
}
// the same one-off upload secret protects all release operations
async function releaseUpload(req, env) {
  const auth = req.headers.get('authorization') || '';
  if (!env.UPLOAD_KEY || !same(auth, 'Bearer ' + env.UPLOAD_KEY))
    return new Response('Not found', { status: 404 });
  const params = new URL(req.url).searchParams;
  const op = params.get('op'), id = params.get('release'), key = params.get('key');
  if (op === 'active' && req.method === 'GET') {
    // blobs says whether the live release already keeps its files by checksum (nothing to copy from it then)
    const live = await activeRelease(env.SITE);
    return json(200, { release: live ? live.manifest.release : null, blobs: !!live?.blobs });
  }
  if (op === 'manifest' && req.method === 'POST')
    return json(200, { release: await stageManifest(env.SITE, await readReleaseJSON(req)) });
  // the objects a content-addressed release can already reuse, a page at a time
  if (op === 'blobs' && req.method === 'GET')
    return json(200, await listBlobs(env.SITE, params.get('cursor') || undefined));
  if (op === 'file' && req.method === 'GET')
    return json(200, { present: await stagedFilePresent(env.SITE, id, key) });
  if (op === 'file' && req.method === 'PUT') {
    if (!key) return fail(400, 'Missing release file.');
    const type = TYPES[key.split('.').pop().toLowerCase()] || 'application/octet-stream';
    await stageFile(env.SITE, id, key, await readReleaseBody(req), type, params.get('enc') || undefined);
    return json(200, { ok: true });
  }
  // copy files the active release already holds, so a deploy only sends what changed, a small batch b/c every file is 3 or 4 bucket calls and one request has a call limit
  if (op === 'carry' && req.method === 'POST') {
    const data = await readReleaseJSON(req, 64 * 1024);
    if (!data || typeof data.from !== 'string' || !Array.isArray(data.keys) || data.keys.length > 20 || !data.keys.every((k) => typeof k === 'string'))
      return fail(400, 'Invalid carry body.');
    return json(200, await carryFiles(env.SITE, id, data.from, data.keys));
  }
  // draft annotation files for reviewers go to private storage, outside any release, the static route refuses private/
  if (op === 'review' && req.method === 'PUT') {
    if (!reviewAccess.isDraftFile(key)) return fail(400, 'Not a draft annotation file.');
    await env.SITE.put(reviewAccess.draftKey(key), await readReleaseBody(req), {
      httpMetadata: { contentType: 'application/json; charset=utf-8' },
    });
    return json(200, { ok: true });
  }
  if (op === 'activate' && req.method === 'POST') {
    const data = await readReleaseJSON(req, 4096);
    if (!data || typeof data !== 'object') return fail(400, 'Invalid activation body.');
    if (data.expectedCurrent !== null && typeof data.expectedCurrent !== 'string')
      return fail(400, 'Missing expected active release.');
    return json(200, { release: await activateRelease(env.SITE, id, data.expectedCurrent) });
  }
  return fail(400, 'Invalid release operation.');
}
// entry point, api calls, the upload hook and static files are routed from here
export default {
  async fetch(req, env, ctx) {
    const p = new URL(req.url).pathname;
    try {
      if (p.startsWith('/api/')) return await api(req, env);
      if (p === '/__upload') return await upload(req, env);
      if (p === '/__release') return await releaseUpload(req, env);
      return await serveStatic(req, env, ctx);
    } catch (e) {
      if (!e.status) console.error('Error:', e.message);
      return fail(e.status || 500, e.status ? e.message : 'Server error.');
    }
  },
};
// one hub per user, it pushes server-sent events to all of that user's open tabs
export class Hub {
  constructor(state, env) {
    // open event streams for this user, one per tab
    this.clients = new Set();
    this.env = env;
    this.uid = null;
  }
  // tell everyone who shares a group with this user that they came online or went offline
  async announce(online) {
    if (!this.uid) return;
    try {
      const rows = (
        await this.env.DB.prepare(
          'SELECT DISTINCT m2.user_id AS id,r.mode,r.owner_id,m2.role AS role2,m1.role AS role1 FROM room_members m1 JOIN room_members m2 ON m1.room_id=m2.room_id JOIN rooms r ON r.id=m1.room_id WHERE m1.user_id=? AND m2.user_id<>?'
        )
          .bind(this.uid, this.uid)
          .all()
      ).results.filter(
        // in a closed classroom students never learn who else is online, only the teacher sees students and students see the teacher
        (r) =>
          r.mode !== 'class' ||
          r.id === r.owner_id ||
          r.role2 === 'coteacher' ||
          this.uid === r.owner_id ||
          r.role1 === 'coteacher'
      );
      await Promise.all(
        rows.map((r) =>
          this.env.HUB.get(this.env.HUB.idFromName(r.id))
            .fetch('https://hub/emit', {
              method: 'POST',
              body: JSON.stringify({ type: 'presence', data: { userId: this.uid, online } }),
            })
            .catch(() => {})
        )
      );
    } catch {
      /* presence is best effort, so a failure here must not break the request */
    }
  }
  // forgets a closed stream, when the last tab closes, the user is announced as offline
  drop(client) {
    clearInterval(client.ping);
    if (this.clients.delete(client) && this.clients.size === 0) this.announce(false);
  }
  // internal routes called by the worker: /status, /subscribe (event stream) and /emit
  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === '/status') {
      // ping every open stream now, so dead connections are noticed here and not at the next keep-alive
      await Promise.all(
        [...this.clients].map((c) => c.w.write(enc.encode(': ping\n\n')).catch(() => this.drop(c)))
      );
      return new Response(JSON.stringify({ online: this.clients.size > 0 }), {
        headers: { 'content-type': 'application/json' },
      });
    }
    if (url.pathname === '/subscribe') {
      this.uid = req.headers.get('x-user-id') || this.uid;
      const { readable, writable } = new TransformStream(),
        w = writable.getWriter(),
        client = { w },
        firstClient = this.clients.size === 0;
      this.clients.add(client);
      const send = (text) => w.write(enc.encode(text)).catch(() => this.drop(client));
      // keep-alive, so proxies do not close an idle stream
      const ping = setInterval(() => send(': ping\n\n'), 25000);
      client.ping = ping;
      send(': connected\n\n');
      if (firstClient) this.announce(true);
      req.signal?.addEventListener('abort', () => {
        this.drop(client);
        w.close().catch(() => {});
      });
      return new Response(readable, {
        headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-cache,no-transform' },
      });
    }
    if (url.pathname === '/emit') {
      const { type, data } = await req.json(),
        msg = 'event: ' + type + '\ndata: ' + JSON.stringify(data) + '\n\n';
      for (const c of [...this.clients])
        c.w.write(enc.encode(msg)).catch(() => this.clients.delete(c));
      return new Response('ok');
    }
    return new Response('not found', { status: 404 });
  }
}
