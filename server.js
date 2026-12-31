// node server for iyun, it mirrors the cloudflare worker api so the site can run on a plain machine: it serves the static files and the /api routes, and keeps its data in one sqlite file, settings come from host, port, IYUN_DATA_DIR, ADMIN_KEY, OPENAI_API_KEY and OPENAI_MODEL
'use strict';
const http = require('node:http'),
  fs = require('node:fs'),
  path = require('node:path'),
  crypto = require('node:crypto'),
  zlib = require('node:zlib');
const { promisify } = require('node:util'),
  { DatabaseSync } = require('node:sqlite');
const { mergeStateValue } = require('./src/js/progress.js');
const { mergeSave } = require('./src/js/item-merge.js');
const budget = require('./worker/ai-budget.js');
const stateKeys = require('./worker/state-keys.js');
const { isSyncKey, overQuota } = stateKeys;
const notesStore = require('./worker/notes-store.js');
const reviewAccess = require('./worker/review-access.js');
const golemLocal = require('./worker/golem-local.js');
const golemEvidence = require('./src/js/golem-evidence.js');
const { clientPath } = require('./scripts/lib/client-paths.cjs');
const shiur = require('./src/js/shiur.js');
const shiurV1Preview = require('./worker/shiur-v1-preview.js');
const scrypt = promisify(crypto.scrypt),
  root = __dirname,
  host = process.env.HOST || '127.0.0.1',
  port = Number(process.env.PORT || 8000);
// Keep source-mode development available, but make public self-hosting explicit.
const publicOnly = process.env.IYUN_SERVE_DIST === '1' || process.env.NODE_ENV === 'production';
const staticRoot = publicOnly ? path.join(root, 'dist') : root;
if (publicOnly) {
  const manifest = JSON.parse(fs.readFileSync(path.join(staticRoot, 'texts', 'rights-manifest.json'), 'utf8'));
  if (manifest.production !== true || !['allow-nc', 'open'].includes(manifest.policy))
    throw Error('Build a rights-filtered dist before serving in production.');
}
const storeDir = process.env.IYUN_DATA_DIR || path.join(root, 'data');
fs.mkdirSync(storeDir, { recursive: true, mode: 0o700 });
const db = new DatabaseSync(path.join(storeDir, 'iyun.sqlite'));
db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON');
// every statement uses if not exists, so running them on each start is safe
[
  'CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,email TEXT NOT NULL UNIQUE,name TEXT NOT NULL,salt TEXT NOT NULL,hash TEXT NOT NULL,created_at TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,expires_at INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS user_state(user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,key TEXT NOT NULL,value TEXT NOT NULL,updated_at INTEGER NOT NULL,PRIMARY KEY(user_id,key))',
  "CREATE TABLE IF NOT EXISTS user_notes(user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,id TEXT NOT NULL,rev INTEGER NOT NULL,value TEXT,deleted INTEGER NOT NULL DEFAULT 0,alts TEXT NOT NULL DEFAULT '[]',writer TEXT NOT NULL DEFAULT '',wbase INTEGER NOT NULL DEFAULT 0,updated_at INTEGER NOT NULL,PRIMARY KEY(user_id,id))",
  'CREATE TABLE IF NOT EXISTS rooms(id TEXT PRIMARY KEY,name TEXT NOT NULL,code TEXT NOT NULL UNIQUE,owner_id TEXT NOT NULL REFERENCES users(id),created_at TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS room_members(room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,PRIMARY KEY(room_id,user_id))',
  'CREATE TABLE IF NOT EXISTS messages(id TEXT PRIMARY KEY,room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,user_id TEXT NOT NULL REFERENCES users(id),ref TEXT NOT NULL,body TEXT NOT NULL,created_at TEXT NOT NULL)',
  'CREATE INDEX IF NOT EXISTS messages_room_idx ON messages(room_id,created_at)',
  'CREATE TABLE IF NOT EXISTS sheets(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,title TEXT NOT NULL,body TEXT NOT NULL,created_at TEXT NOT NULL,hidden INTEGER NOT NULL DEFAULT 0,report_count INTEGER NOT NULL DEFAULT 0)',
  'CREATE INDEX IF NOT EXISTS sheets_user_idx ON sheets(user_id,created_at)',
  'CREATE TABLE IF NOT EXISTS sheet_reports(sheet_id TEXT NOT NULL REFERENCES sheets(id) ON DELETE CASCADE,reporter TEXT NOT NULL,reason TEXT NOT NULL,created_at TEXT NOT NULL,PRIMARY KEY(sheet_id,reporter))',
  'CREATE INDEX IF NOT EXISTS room_members_user_idx ON room_members(user_id)',
  // estimated ai spending per month in millionths of a dollar (same as migrations/0011_ai_spend.sql)
  'CREATE TABLE IF NOT EXISTS ai_spend(month TEXT PRIMARY KEY, micro INTEGER NOT NULL DEFAULT 0)',
  // reviewers of the draft argument maps (same as migrations/0012_reviewers.sql)
  'CREATE TABLE IF NOT EXISTS reviewers(user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, added_at TEXT NOT NULL)',
  // private contact messages (same as migrations/0005_contact.sql)
  "CREATE TABLE IF NOT EXISTS contact_messages(id TEXT PRIMARY KEY,kind TEXT NOT NULL,body TEXT NOT NULL,reply_to TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL,handled INTEGER NOT NULL DEFAULT 0)",
  // shiur rooms + teacher tools (same tables as migrations/0003_shiur_assignments.sql)
  'CREATE TABLE IF NOT EXISTS room_passages(id TEXT PRIMARY KEY,room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,ref TEXT NOT NULL,segment INTEGER NOT NULL,url TEXT NOT NULL,shared_at TEXT NOT NULL)',
  'CREATE INDEX IF NOT EXISTS room_passages_idx ON room_passages(room_id,shared_at)',
  'CREATE TABLE IF NOT EXISTS room_questions(id TEXT PRIMARY KEY,room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,ref TEXT NOT NULL,body TEXT NOT NULL,created_at TEXT NOT NULL,answered_at TEXT)',
  'CREATE INDEX IF NOT EXISTS room_questions_idx ON room_questions(room_id,created_at)',
  "CREATE TABLE IF NOT EXISTS assignments(id TEXT PRIMARY KEY,room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,ref TEXT NOT NULL,ref_end TEXT NOT NULL DEFAULT '',note TEXT NOT NULL DEFAULT '',due_at TEXT,created_at TEXT NOT NULL)",
  'CREATE INDEX IF NOT EXISTS assignments_idx ON assignments(room_id,created_at)',
  "CREATE TABLE IF NOT EXISTS assignment_grades(assignment_id TEXT NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,grade TEXT NOT NULL,comment TEXT NOT NULL DEFAULT '',graded_at TEXT NOT NULL,PRIMARY KEY(assignment_id,user_id))",
  'CREATE TABLE IF NOT EXISTS assignment_status(assignment_id TEXT NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,opened_at TEXT,done_at TEXT,PRIMARY KEY(assignment_id,user_id))',
].forEach((sql) => db.exec(sql));
// older databases predate closed classrooms (migrations/0004): add the one column, existing rooms stay 'open'
if (
  !db
    .prepare('PRAGMA table_info(rooms)')
    .all()
    .some((c) => c.name === 'mode')
)
  db.exec("ALTER TABLE rooms ADD COLUMN mode TEXT NOT NULL DEFAULT 'open'");
// older databases predate class-only sheets and dedications (migrations/0007)
['room_id TEXT', "dedication TEXT NOT NULL DEFAULT ''"].forEach((col) => {
  if (
    !db
      .prepare('PRAGMA table_info(sheets)')
      .all()
      .some((c) => c.name === col.split(' ')[0])
  )
    db.exec('ALTER TABLE sheets ADD COLUMN ' + col);
});
// older databases predate questions on sheets (migrations/0008)
if (
  !db
    .prepare('PRAGMA table_info(sheets)')
    .all()
    .some((c) => c.name === 'allow_questions')
)
  db.exec('ALTER TABLE sheets ADD COLUMN allow_questions INTEGER NOT NULL DEFAULT 0');
db.exec(
  'CREATE TABLE IF NOT EXISTS sheet_questions(id TEXT PRIMARY KEY,sheet_id TEXT NOT NULL REFERENCES sheets(id) ON DELETE CASCADE,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,body TEXT NOT NULL,created_at TEXT NOT NULL,reply TEXT,replied_at TEXT)'
);
db.exec(
  'CREATE INDEX IF NOT EXISTS sheet_questions_sheet_idx ON sheet_questions(sheet_id,created_at)'
);
// older databases predate co-teachers (migrations/0009): add the two columns, every existing member stays a plain member
["role TEXT NOT NULL DEFAULT 'member'", 'joined_at TEXT'].forEach((col) => {
  if (
    !db
      .prepare('PRAGMA table_info(room_members)')
      .all()
      .some((c) => c.name === col.split(' ')[0])
  )
    db.exec('ALTER TABLE room_members ADD COLUMN ' + col);
});
// older databases predate teacher replies (migrations/0006): add the one nullable column
if (
  !db
    .prepare('PRAGMA table_info(room_questions)')
    .all()
    .some((c) => c.name === 'reply')
)
  db.exec('ALTER TABLE room_questions ADD COLUMN reply TEXT');
// closed classrooms are legally sensitive (minors, schools), so creating one needs the site to opt in, see docs/CLASSROOMS.md
const classroomsEnabled = () => process.env.CLASSROOMS_ENABLED === '1';
// questions from readers to a sheet's author reach people who are not in any class, so the site has to opt in to them as well
const sheetQuestionsEnabled = () => process.env.SHEET_QUESTIONS_ENABLED === '1';
// co-teachers give another adult the teacher's powers over a class, so making one needs the site to opt in too (existing ones keep working if it is turned off)
const coTeachersEnabled = () => process.env.CO_TEACHERS_ENABLED === '1';
// grades are assessment data about students, so recording one needs the site to opt in (existing grades stay visible to their student if it is turned off)
const gradesEnabled = () => process.env.GRADES_ENABLED === '1';

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};
const CLEAR_SESSION_COOKIE = 'iyun_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0';

// kept in memory: open event streams per user, and recent request times for rate limits
const events = new Map(),
  attempts = new Map();

// runs the work in one sqlite transaction, any error rolls everything back and is rethrown
function inTransaction(work) {
  db.exec('BEGIN');
  try {
    work();
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}
// invite codes: lowercase letters and digits with no look-alikes (no 0 o 1 l i) and no hyphen, so they are easy to read out and paste
const CODE_CHARS = 'abcdefghjkmnpqrstuvwxyz23456789';
function inviteCode() {
  let c = '';
  for (const b of crypto.randomBytes(10)) c += CODE_CHARS[b % CODE_CHARS.length];
  return c;
}
function send(res, status, data, headers = {}) {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    ...headers,
  });
  res.end(JSON.stringify(data));
}
function error(res, status, message) {
  send(res, status, { error: message });
}
// reads the request body as json, an empty body counts as {}, reading stops as soon as the body passes 256 kb, so a large upload is refused early
async function body(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 256000) throw Object.assign(Error('Request too large.'), { status: 413 });
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString() || '{}');
  } catch {
    throw Object.assign(Error('Invalid JSON.'), { status: 400 });
  }
}
// session tokens are stored only as sha-256 hashes, so a copy of the database cannot be used to sign in
function sha(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}
function cookie(req) {
  return Object.fromEntries(
    (req.headers.cookie || '')
      .split(';')
      .map((x) => x.trim().split('=').map(decodeURIComponent))
      .filter((x) => x.length === 2)
  );
}
// returns the signed-in user for this request, or null, expired sessions do not count
function user(req) {
  const token = cookie(req).iyun_session;
  if (!token) return null;
  return (
    db
      .prepare(
        'SELECT u.id,u.email,u.name FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?'
      )
      .get(sha(token), Date.now()) || null
  );
}
// like user(), but sends a 401 when nobody is signed in
function requireUser(req, res) {
  const u = user(req);
  if (!u) error(res, 401, 'Sign in to use this feature.');
  return u;
}
// starts a 30-day session and sets its cookie
function setSession(req, res, u) {
  const token = crypto.randomBytes(32).toString('base64url'),
    expires = Date.now() + 30 * 86400e3;
  db.prepare('INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)').run(
    sha(token),
    u.id,
    expires
  );
  const secure = req.socket.encrypted || req.headers['x-forwarded-proto'] === 'https';
  send(
    res,
    200,
    { user: u },
    {
      'set-cookie':
        'iyun_session=' +
        token +
        '; HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000' +
        (secure ? '; Secure' : ''),
    }
  );
}
// sends an event to every open stream of one user, a stream that fails to write is skipped here, and its close handler removes it
function emit(userId, type, data) {
  for (const res of events.get(userId) || []) {
    try {
      res.write('event: ' + type + '\ndata: ' + JSON.stringify(data) + '\n\n');
    } catch {}
  }
}
function roomMember(roomId, userId) {
  return db.prepare('SELECT 1 FROM room_members WHERE room_id=? AND user_id=?').get(roomId, userId);
}
// the groups a user belongs to, with their role and member count
function roomList(userId) {
  return db
    .prepare(
      "SELECT r.id,r.name,r.mode,r.code,r.created_at,CASE WHEN r.owner_id=m.user_id THEN 'owner' WHEN m.role='coteacher' THEN 'coteacher' ELSE 'member' END AS role,(SELECT COUNT(*) FROM room_members x WHERE x.room_id=r.id) AS members FROM rooms r JOIN room_members m ON r.id=m.room_id WHERE m.user_id=? ORDER BY r.created_at DESC"
    )
    .all(userId);
}
const roomMode = (roomId) =>
  db.prepare('SELECT mode FROM rooms WHERE id=?').get(roomId)?.mode || 'open';
function roomOwner(roomId, userId) {
  return db.prepare('SELECT 1 FROM rooms WHERE id=? AND owner_id=?').get(roomId, userId);
}
// a teacher is the owner or a co-teacher: they can post, see every question and everyone's shared progress, answer, set assignments and remove students
function roomTeacher(roomId, userId) {
  return (
    roomOwner(roomId, userId) ||
    db
      .prepare("SELECT 1 FROM room_members WHERE room_id=? AND user_id=? AND role='coteacher'")
      .get(roomId, userId)
  );
}
// the owner first, then the co-teachers
function teacherIds(roomId) {
  const owner = db.prepare('SELECT owner_id FROM rooms WHERE id=?').get(roomId)?.owner_id;
  const co = db
    .prepare("SELECT user_id FROM room_members WHERE room_id=? AND role='coteacher'")
    .all(roomId)
    .map((r) => r.user_id);
  return owner ? [owner, ...co] : co;
}
function roomUsers(roomId) {
  return db
    .prepare('SELECT user_id FROM room_members WHERE room_id=?')
    .all(roomId)
    .map((x) => x.user_id);
}
// sliding-window rate limit, each allowed hit is kept as a timestamp, and once `max` hits fall inside the window, further hits are refused
function limiter(key, max = 12, windowMs = 60000) {
  const now = Date.now(),
    recent = (attempts.get(key) || []).filter((t) => now - t < windowMs);
  if (recent.length >= max) return false;
  recent.push(now);
  attempts.set(key, recent);
  return true;
}
// builds a validation error, api() sends any error with a status as that http status
const bad = (message) => Object.assign(Error(message), { status: 400 });
// passage links may only point at our own book or gemara pages, so a shared sheet cannot send readers to another site
function passageUrl(value) {
  return /^(book|gemara)\.html\?/.test(value) ? value : '';
}
// sheets are stored as plain text, b/c the client renders them with textContent
function cleanNote(b) {
  const text = String(b.text || '')
    .trim()
    .slice(0, 4000);
  return text ? { type: 'note', text } : null;
}
function cleanPassage(b) {
  const ref = String(b.ref || '')
      .trim()
      .slice(0, 160),
    he = String(b.he || '').slice(0, 4000),
    en = String(b.en || '').slice(0, 4000);
  if (!ref || (!he && !en)) return null;
  return {
    type: 'passage',
    ref,
    he,
    en,
    url: passageUrl(String(b.url || '').slice(0, 400)),
    license: String(b.license || '').slice(0, 240),
  };
}
function cleanBlock(b) {
  if (b && b.type === 'note') return cleanNote(b);
  if (b && b.type === 'passage') return cleanPassage(b);
  return null;
}
function cleanSheet(d) {
  const title = String(d.title || '')
    .trim()
    .slice(0, 120);
  if (!title) throw bad('Give the sheet a title.');
  const blocks = (Array.isArray(d.blocks) ? d.blocks.slice(0, 60) : [])
    .map(cleanBlock)
    .filter(Boolean);
  if (!blocks.length) throw bad('Add at least one note or passage.');
  const json = JSON.stringify(blocks);
  if (json.length > 120000) throw bad('This sheet is too large.');
  return { title, json };
}
// checks the ref and segment of a passage position, returns null when either is invalid
function passagePosition(d) {
  const ref = String(d.ref || '').slice(0, 160),
    segment = Number(d.segment);
  if (!ref || !Number.isInteger(segment) || segment < 0 || segment > 100000) return null;
  return { ref, segment };
}
// a user counts as online while they have at least one open event stream, when that changes, everyone who shares a group with them is told
const isOnline = (id) => (events.get(id)?.size || 0) > 0;
function announcePresence(userId, online) {
  const groupmates = db
    .prepare(
      'SELECT DISTINCT m2.user_id AS id,r.mode,m1.room_id AS rid FROM room_members m1 JOIN room_members m2 ON m1.room_id=m2.room_id JOIN rooms r ON r.id=m1.room_id WHERE m1.user_id=? AND m2.user_id<>?'
    )
    .all(userId, userId);
  // in a closed classroom students never learn who else is online, only the teacher sees students and students see the teacher
  for (const row of groupmates)
    if (row.mode !== 'class' || roomTeacher(row.rid, row.id) || roomTeacher(row.rid, userId))
      emit(row.id, 'presence', { userId, online });
}
// admin routes need ADMIN_KEY to be set and sent as a bearer token, without a key they answer 404, so they do not reveal that they exist, compares sha256 digests with timingSafeEqual, b/c a plain === leaks how many leading characters matched
const adminOk = (req) => {
  if (!process.env.ADMIN_KEY) return false;
  const want = crypto.createHash('sha256').update('Bearer ' + process.env.ADMIN_KEY).digest(),
    got = crypto.createHash('sha256').update(req.headers.authorization || '').digest();
  return crypto.timingSafeEqual(want, got);
};

// routes everything under /api/, public routes come first, the rest need a signed-in user
async function api(req, res, url) {
  const method = req.method,
    pathname = url.pathname;
  // Frozen V1 synthetic player is a local opt-in preview, not an upload or production API.
  if (pathname === '/api/shiur-v1' || pathname.startsWith('/api/shiur-v1/'))
    return shiurV1Preview.serve(req, res, { pathname, root, publicOnly, host, env: process.env, lookupUser: () => user(req) });
  // automatic listening needs the hosted speech service (worker/listen.js), so this server always says it is off
  if (pathname === '/api/listen' && method === 'GET') return send(res, 200, { enabled: false });
  if (pathname === '/api/status' && method === 'GET')
    return send(res, 200, {
      server: true,
      ai: !!process.env.OPENAI_API_KEY && budget.enabled(budget.limits((k) => process.env[k])),
      classrooms: classroomsEnabled(),
      sheetQuestions: sheetQuestionsEnabled(),
      coTeachers: coTeachersEnabled(),
      grades: gradesEnabled(),
    });
  if (pathname === '/api/auth/me' && method === 'GET') return send(res, 200, { user: user(req) });
  if (pathname === '/api/auth/signup' && method === 'POST') return signUp(req, res);
  if (pathname === '/api/auth/signin' && method === 'POST') return signIn(req, res);
  if (pathname === '/api/auth/signout' && method === 'POST') return signOut(req, res);

  // shared sheets are public: anyone with the link can read one, and anyone can report one
  const sheetRoute = /^\/api\/sheets\/([0-9a-f]{12,40})(\/report)?$/.exec(pathname);
  if (sheetRoute && method === 'GET' && !sheetRoute[2]) return readSheet(req, res, sheetRoute[1]);
  if (sheetRoute && sheetRoute[2] && method === 'POST') return reportSheet(req, res, sheetRoute[1]);
  if (pathname === '/api/contact' && method === 'POST') return sendContact(req, res);
  if (pathname === '/api/admin/contact' && method === 'GET') return listContact(req, res);
  const contactAdmin = /^\/api\/admin\/contact\/([0-9a-f]{12,40})$/.exec(pathname);
  if (contactAdmin && method === 'POST') return handleContact(req, res, contactAdmin[1]);
  if (pathname === '/api/admin/reports' && method === 'GET') return listReports(req, res);
  if (pathname === '/api/admin/reviewers') return adminReviewers(req, res, method);
  const adminSheetRoute = /^\/api\/admin\/sheets\/([0-9a-f]{12,40})$/.exec(pathname);
  if (adminSheetRoute && method === 'POST') return moderateSheet(req, res, adminSheetRoute[1]);

  // the model on this computer, before the sign-in check so a server with it off gives nothing away
  if (pathname === '/api/golem/local') return askLocalGolem(req, res, method);

  const u = requireUser(req, res);
  if (!u) return;
  if (pathname === '/api/review/me' && method === 'GET') return send(res, 200, { reviewer: isReviewer(u.id) });
  const draftRoute = /^\/api\/review\/drafts\/([^/]+)$/.exec(pathname);
  if (draftRoute && method === 'GET') return readDraft(res, u, draftRoute[1]);
  if (pathname === '/api/account' && method === 'DELETE') return deleteAccount(req, res, u);
  if (pathname === '/api/account' && method === 'PATCH') return renameAccount(req, res, u);
  if (pathname === '/api/account/password' && method === 'POST') return changePassword(req, res, u);
  if (pathname === '/api/account/export' && method === 'GET') return exportAccount(res, u);
  if (pathname === '/api/sheets' && method === 'GET') return listMySheets(res, u);
  if (pathname === '/api/sheets' && method === 'POST') return createSheet(req, res, u);
  const sheetQ =
    /^\/api\/sheets\/([0-9a-f]{12,40})\/questions(?:\/([0-9a-f-]{36})(\/reply)?)?$/.exec(pathname);
  if (sheetQ) return sheetQuestions(req, res, u, method, sheetQ[1], sheetQ[2], !!sheetQ[3]);
  const ownSheetRoute = /^\/api\/sheets\/([0-9a-f]{12,40})$/.exec(pathname);
  if (ownSheetRoute && method === 'DELETE') return deleteMySheet(res, u, ownSheetRoute[1]);
  if ((pathname === '/api/state' || pathname === '/api/notes') && u && req.headers['x-iyun-owner'] && req.headers['x-iyun-owner'] !== u.id)
    return error(res, 409, 'This browser is signed in as a different account now. Reload the page.');
  if (pathname === '/api/state' && method === 'GET') return listState(res, u);
  if (pathname === '/api/notes' && method === 'GET') return listNotes(res, u);
  if (pathname === '/api/notes' && method === 'POST') return saveNotes(req, res, u);
  if (pathname === '/api/state' && method === 'PUT') return saveState(req, res, u);
  if (pathname === '/api/rooms' && method === 'GET')
    return send(res, 200, { rooms: roomList(u.id) });
  if (pathname === '/api/rooms' && method === 'POST') return createRoom(req, res, u);
  if (pathname === '/api/rooms/join' && method === 'POST') return joinRoom(req, res, u);
  const shiurPath =
    /^\/api\/rooms\/([0-9a-f-]+)\/(state|pointer|questions|recap|assignments)(?:\/([0-9a-f-]+))?(?:\/(answered|status|grades)(?:\/([0-9a-f-]+))?)?$/.exec(
      pathname
    );
  if (shiurPath) return shiurRoute(req, res, u, method, shiurPath);
  const rolePath = /^\/api\/rooms\/([0-9a-f-]+)\/members\/([0-9a-f-]+)\/role$/.exec(pathname);
  if (rolePath && method === 'POST') return setMemberRole(req, res, u, rolePath[1], rolePath[2]);
  const roomPath = /^\/api\/rooms\/([0-9a-f-]+)(?:\/(members|live|code)(?:\/([0-9a-f-]+))?)?$/.exec(
    pathname
  );
  if (roomPath && (await roomRoute(req, res, u, method, roomPath))) return;
  const messagesPath = /^\/api\/rooms\/([0-9a-f-]+)\/messages$/.exec(pathname);
  if (messagesPath && method === 'GET') return listMessages(res, u, messagesPath[1], url);
  if (messagesPath && method === 'POST') return postMessage(req, res, u, messagesPath[1]);
  if (pathname === '/api/events' && method === 'GET') return openEventStream(req, res, u);
  if (pathname === '/api/live' && method === 'POST') return publishLive(req, res, u);
  if (pathname === '/api/ai' && method === 'POST') return askAi(req, res, u);
  return error(res, 404, 'API route not found.');
}

async function signUp(req, res) {
  if (!limiter('auth:' + req.socket.remoteAddress)) return error(res, 429, 'Try again shortly.');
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
    return error(res, 400, 'Enter a name, valid email, and password of at least eight characters.');
  if (d.ageConfirmed !== true)
    return error(res, 400, 'Please confirm the age statement to create an account.');
  if (db.prepare('SELECT 1 FROM users WHERE email=?').get(email))
    return error(res, 409, 'An account with this email already exists.');
  const salt = crypto.randomBytes(24).toString('hex'),
    hash = (await scrypt(password, salt, 64)).toString('hex'),
    u = { id: crypto.randomUUID(), email, name };
  db.prepare('INSERT INTO users(id,email,name,salt,hash,created_at) VALUES(?,?,?,?,?,?)').run(
    u.id,
    email,
    name,
    salt,
    hash,
    new Date().toISOString()
  );
  return setSession(req, res, u);
}

async function signIn(req, res) {
  if (!limiter('auth:' + req.socket.remoteAddress)) return error(res, 429, 'Try again shortly.');
  const d = await body(req),
    email = String(d.email || '')
      .trim()
      .toLowerCase(),
    password = String(d.password || '');
  const row = db.prepare('SELECT * FROM users WHERE email=?').get(email),
    // an unknown email still runs scrypt, against a dummy salt, so response time does not reveal whether the account exists
    salt = row?.salt || '00000000000000000000000000000000',
    expected = row?.hash || '00'.repeat(64),
    actual = (await scrypt(password, salt, 64)).toString('hex');
  if (!row || !crypto.timingSafeEqual(Buffer.from(actual, 'hex'), Buffer.from(expected, 'hex')))
    return error(res, 401, 'Invalid email or password.');
  return setSession(req, res, { id: row.id, email: row.email, name: row.name });
}

function signOut(req, res) {
  const token = cookie(req).iyun_session;
  if (token) db.prepare('DELETE FROM sessions WHERE token_hash=?').run(sha(token));
  return send(res, 200, { ok: true }, { 'set-cookie': CLEAR_SESSION_COOKIE });
}

// returns a shared sheet, hidden sheets are visible only to their author and the admin
function readSheet(req, res, id) {
  const row = db
    .prepare(
      'SELECT s.id,s.title,s.body,s.created_at,s.hidden,s.user_id,s.room_id,s.dedication,s.allow_questions,u.name,(SELECT name FROM rooms WHERE id=s.room_id) AS room_name FROM sheets s JOIN users u ON u.id=s.user_id WHERE s.id=?'
    )
    .get(id);
  if (!row) return error(res, 404, 'This sheet does not exist or was deleted.');
  const me = user(req);
  // a class-only sheet opens for its author, members of that class and the admin, nobody else (also not after the class is deleted)
  if (
    row.room_id &&
    !(me && me.id === row.user_id) &&
    !adminOk(req) &&
    !(me && row.room_name && roomMember(row.room_id, me.id))
  )
    return error(
      res,
      me ? 403 : 401,
      me
        ? 'This sheet is shared with a class you are not in.'
        : 'This sheet is shared with a class. Sign in to open it.'
    );
  if (row.hidden && !(me && me.id === row.user_id) && !adminOk(req))
    return error(res, 410, 'This sheet was hidden after reports and is waiting for review.');
  // students in a class do not see each other's names, so a class sheet a student wrote carries no byline for classmates, its author, the class teachers and the admin still see it
  const byline =
    !row.room_id ||
    (me && me.id === row.user_id) ||
    adminOk(req) ||
    !!roomTeacher(row.room_id, row.user_id) ||
    !!(me && roomTeacher(row.room_id, me.id));
  return send(res, 200, {
    sheet: {
      id: row.id,
      title: row.title,
      author: byline ? row.name : '',
      created_at: row.created_at,
      blocks: JSON.parse(row.body),
      hidden: !!row.hidden,
      mine: !!(me && me.id === row.user_id),
      dedication: row.dedication || '',
      allowQuestions: !!row.allow_questions && sheetQuestionsEnabled(),
      classOnly: row.room_id ? row.room_name || 'a class that no longer exists' : '',
    },
  });
}

// anyone can report a sheet, three distinct signed-in reporters hide it until an admin reviews it
async function reportSheet(req, res, id) {
  const me = user(req),
    // signed-out reporters are keyed by a hashed ip, so one person can only report a sheet once
    who = me ? 'u:' + me.id : 'ip:' + sha(String(req.socket.remoteAddress || '')).slice(0, 16);
  if (!limiter('report:' + who, 10, 3600e3))
    return error(res, 429, 'Too many reports. Try again later.');
  const row = db.prepare('SELECT id,hidden,user_id,room_id,(SELECT name FROM rooms WHERE id=sheets.room_id) AS room_name FROM sheets WHERE id=?').get(id);
  if (!row || (row.room_id && !(me && me.id === row.user_id) && !adminOk(req) && !(me && row.room_name && roomMember(row.room_id, me.id)))) return error(res, 404, 'This sheet does not exist.');
  const d = await body(req),
    reason = String(d.reason || '')
      .trim()
      .slice(0, 300);
  const ins = db
    .prepare(
      'INSERT OR IGNORE INTO sheet_reports(sheet_id,reporter,reason,created_at) VALUES(?,?,?,?)'
    )
    .run(row.id, who, reason || '(no reason given)', new Date().toISOString());
  if (ins.changes) {
    db.prepare('UPDATE sheets SET report_count=report_count+1 WHERE id=?').run(row.id);
    // only signed-in reporters count toward hiding, a signed-out report just goes to the admin queue b/c anyone can come back from three addresses
    db.prepare(
      "UPDATE sheets SET hidden=1 WHERE id=?1 AND (SELECT COUNT(*) FROM sheet_reports WHERE sheet_id=?1 AND reporter LIKE 'u:%')>=3"
    ).run(row.id);
  }
  return send(res, 200, { ok: true });
}

// private contact form: a safety report or a parent or school request, no sign-in needed, only the admin key reads it
const CONTACT_KINDS = ['question', 'bug', 'suggestion', 'account', 'safety', 'parent-school', 'other'];
async function sendContact(req, res) {
  const who = 'ip:' + sha(String(req.socket.remoteAddress || '')).slice(0, 16);
  if (!limiter('contact:' + who, 5, 3600e3))
    return error(res, 429, 'Too many messages. Try again later.');
  const d = await body(req),
    kind = CONTACT_KINDS.includes(d.kind) ? d.kind : 'other',
    text = String(d.message || '')
      .trim()
      .slice(0, 3000),
    replyTo = String(d.replyTo || '')
      .trim()
      .slice(0, 200);
  if (text.length < 10) return error(res, 400, 'Please write a few words about what you need.');
  db.prepare(
    'INSERT INTO contact_messages(id,kind,body,reply_to,created_at) VALUES(?,?,?,?,?)'
  ).run(crypto.randomBytes(12).toString('hex'), kind, text, replyTo, new Date().toISOString());
  notifyContact(kind);
  return send(res, 200, { ok: true });
}
// an optional ping so someone notices a new private message: posts a short notice (the kind only, never the message text or the reply address) to CONTACT_WEBHOOK_URL, which can be a slack, discord or ntfy address, failures are ignored
function notifyContact(kind) {
  const url = process.env.CONTACT_WEBHOOK_URL;
  if (!url || !/^https?:\/\//.test(url)) return;
  const text =
    'New private message on Iyun (' + kind + '). Read it with the admin key at /api/admin/contact.';
  fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text, content: text }),
    signal: AbortSignal.timeout(5000),
  }).catch(() => {});
}
function listContact(req, res) {
  if (!adminOk(req)) return error(res, 404, 'API route not found.');
  return send(res, 200, {
    messages: db
      .prepare(
        'SELECT id,kind,body,reply_to AS replyTo,created_at AS createdAt,handled FROM contact_messages ORDER BY handled ASC,created_at DESC LIMIT 200'
      )
      .all(),
  });
}
async function handleContact(req, res, id) {
  if (!adminOk(req)) return error(res, 404, 'API route not found.');
  const d = await body(req),
    action = String(d.action || '');
  if (action === 'handled') db.prepare('UPDATE contact_messages SET handled=1 WHERE id=?').run(id);
  else if (action === 'delete') db.prepare('DELETE FROM contact_messages WHERE id=?').run(id);
  else return error(res, 400, 'Action must be handled or delete.');
  return send(res, 200, { ok: true });
}

function listReports(req, res) {
  if (!adminOk(req)) return error(res, 404, 'API route not found.');
  return send(res, 200, {
    sheets: db
      .prepare(
        'SELECT s.id,s.title,s.hidden,s.report_count,s.created_at,u.name AS author FROM sheets s JOIN users u ON u.id=s.user_id WHERE s.report_count>0 ORDER BY s.report_count DESC,s.created_at DESC LIMIT 100'
      )
      .all()
      .map((r) => ({
        ...r,
        reports: db
          .prepare(
            'SELECT reason,created_at FROM sheet_reports WHERE sheet_id=? ORDER BY created_at DESC LIMIT 20'
          )
          .all(r.id),
      })),
  });
}

// the admin names reviewers by the email of an existing account, list answers with names and emails b/c only the admin key reads it
const isReviewer = (id) => !!db.prepare('SELECT 1 AS x FROM reviewers WHERE user_id=?').get(id);
async function adminReviewers(req, res, method) {
  if (!adminOk(req)) return error(res, 404, 'API route not found.');
  if (method === 'GET')
    return send(res, 200, {
      reviewers: db
        .prepare('SELECT u.name,u.email,r.added_at FROM reviewers r JOIN users u ON u.id=r.user_id ORDER BY r.added_at')
        .all(),
    });
  if (method !== 'POST' && method !== 'DELETE') return error(res, 405, 'Method not allowed.');
  const d = await body(req),
    email = String(d.email || '').trim().toLowerCase(),
    row = db.prepare('SELECT id FROM users WHERE email=?').get(email);
  if (!row) return error(res, 404, 'No account with that email.');
  if (method === 'POST')
    db.prepare('INSERT OR IGNORE INTO reviewers(user_id,added_at) VALUES(?,?)').run(row.id, new Date().toISOString());
  else db.prepare('DELETE FROM reviewers WHERE user_id=?').run(row.id);
  return send(res, 200, { ok: true });
}
// a reviewer loads a tractate's draft ranges here, the dev server reads the repo's annotations folder, the public pages never carry drafts
function readDraft(res, u, name) {
  if (!isReviewer(u.id)) return error(res, 403, 'This account is not on the reviewer list.');
  if (!reviewAccess.isDraftFile(name)) return error(res, 404, 'No draft file with that name.');
  const file = path.join(root, 'annotations', name);
  if (!fs.existsSync(file)) return error(res, 404, 'No draft file with that name.');
  res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'private, no-store' });
  return res.end(fs.readFileSync(file));
}

async function moderateSheet(req, res, id) {
  if (!adminOk(req)) return error(res, 404, 'API route not found.');
  const d = await body(req),
    action = String(d.action || '');
  if (action === 'hide') db.prepare('UPDATE sheets SET hidden=1 WHERE id=?').run(id);
  else if (action === 'restore') {
    db.prepare('UPDATE sheets SET hidden=0,report_count=0 WHERE id=?').run(id);
    db.prepare('DELETE FROM sheet_reports WHERE sheet_id=?').run(id);
  } else if (action === 'delete') db.prepare('DELETE FROM sheets WHERE id=?').run(id);
  else return error(res, 400, 'Action must be hide, restore or delete.');
  return send(res, 200, { ok: true });
}

async function renameAccount(req, res, u) {
  const d = await body(req),
    name = String(d.name || '').trim();
  if (name.length < 1 || name.length > 80) return error(res, 400, 'Enter a name of up to 80 characters.');
  db.prepare('UPDATE users SET name=? WHERE id=?').run(name, u.id);
  return send(res, 200, { user: { id: u.id, email: u.email, name } });
}
// changes the password after checking the current one, every other signed-in device is signed out
async function changePassword(req, res, u) {
  if (!limiter('auth:' + req.socket.remoteAddress)) return error(res, 429, 'Try again shortly.');
  const d = await body(req),
    next = String(d.newPassword || ''),
    row = db.prepare('SELECT * FROM users WHERE id=?').get(u.id),
    actual = (await scrypt(String(d.password || ''), row.salt, 64)).toString('hex');
  if (!crypto.timingSafeEqual(Buffer.from(actual, 'hex'), Buffer.from(row.hash, 'hex')))
    return error(res, 401, 'Your current password is incorrect.');
  if (next.length < 8 || next.length > 200) return error(res, 400, 'The new password needs at least eight characters.');
  const salt = crypto.randomBytes(24).toString('hex'),
    hash = (await scrypt(next, salt, 64)).toString('hex'),
    keep = cookie(req).iyun_session;
  inTransaction(() => {
    db.prepare('UPDATE users SET salt=?,hash=? WHERE id=?').run(salt, hash, u.id);
    db.prepare('DELETE FROM sessions WHERE user_id=? AND token_hash<>?').run(u.id, keep ? sha(keep) : '');
  });
  return send(res, 200, { ok: true });
}
async function deleteAccount(req, res, u) {
  if (!limiter('auth:' + req.socket.remoteAddress)) return error(res, 429, 'Try again shortly.');
  const d = await body(req),
    row = db.prepare('SELECT * FROM users WHERE id=?').get(u.id),
    actual = (await scrypt(String(d.password || ''), row.salt, 64)).toString('hex');
  if (!crypto.timingSafeEqual(Buffer.from(actual, 'hex'), Buffer.from(row.hash, 'hex')))
    return error(res, 401, 'Password is incorrect.');
  // the other people of their groups, read before the rows are gone: an owned group closes, in the others only a member leaves
  const groups = db
    .prepare('SELECT r.id,r.owner_id FROM rooms r JOIN room_members m ON m.room_id=r.id WHERE m.user_id=?')
    .all(u.id)
    .map((r) => ({ id: r.id, event: r.owner_id === u.id ? 'roomgone' : 'roomchange', users: roomUsers(r.id).filter((x) => x !== u.id) }));
  // messages and owned groups do not cascade from the user row, so remove them by hand
  inTransaction(() => {
    // their reports go too, and the reported sheets get their count back
    const reported = db.prepare('SELECT sheet_id FROM sheet_reports WHERE reporter=?').all('u:' + u.id);
    db.prepare('DELETE FROM sheet_reports WHERE reporter=?').run('u:' + u.id);
    for (const x of reported)
      db.prepare('UPDATE sheets SET report_count=(SELECT COUNT(*) FROM sheet_reports WHERE sheet_id=?1) WHERE id=?1').run(x.sheet_id);
    db.prepare('DELETE FROM messages WHERE user_id=?').run(u.id);
    db.prepare('DELETE FROM rooms WHERE owner_id=?').run(u.id);
    db.prepare('DELETE FROM users WHERE id=?').run(u.id);
  });
  for (const g of groups) g.users.forEach((x) => emit(x, g.event, { roomId: g.id }));
  return send(res, 200, { ok: true }, { 'set-cookie': CLEAR_SESSION_COOKIE });
}

// everything the site holds about the signed-in user, as one json download, no password hash or salt
function exportAccount(res, u) {
  const q = (sql) => db.prepare(sql).all(u.id),
    acct = db.prepare('SELECT email,name,created_at FROM users WHERE id=?').get(u.id);
  const data = {
    exportedAt: new Date().toISOString(),
    account: { email: acct.email, name: acct.name, createdAt: acct.created_at },
    synced: q('SELECT key,value,updated_at FROM user_state WHERE user_id=?'),
    notes: q("SELECT id,rev,value,deleted,alts,updated_at FROM user_notes WHERE user_id=? AND id NOT LIKE '~%'"),
    sheets: q('SELECT id,title,body,created_at,hidden,dedication,room_id,allow_questions,report_count FROM sheets WHERE user_id=?'),
    groups: q(
      "SELECT r.id,r.name,r.mode,r.created_at,CASE WHEN r.owner_id=m.user_id THEN 'owner' WHEN m.role='coteacher' THEN 'coteacher' ELSE 'member' END AS role FROM room_members m JOIN rooms r ON r.id=m.room_id WHERE m.user_id=?"
    ),
    messages: q('SELECT room_id,ref,body,created_at FROM messages WHERE user_id=?'),
    sheetQuestions: q(
      'SELECT sheet_id,body,created_at,reply,replied_at FROM sheet_questions WHERE user_id=?'
    ),
    grades: q(
      'SELECT assignment_id,room_id,grade,comment,graded_at FROM assignment_grades WHERE user_id=?'
    ),
    questions: q(
      'SELECT room_id,ref,body,created_at,answered_at,reply FROM room_questions WHERE user_id=?'
    ),
    assignmentProgress: q(
      'SELECT assignment_id,room_id,opened_at,done_at FROM assignment_status WHERE user_id=?'
    ),
    assignmentsSet: q('SELECT id,room_id,ref,ref_end,note,due_at,created_at FROM assignments WHERE owner_id=?'),
    sheetReports: q("SELECT sheet_id,reason,created_at FROM sheet_reports WHERE reporter='u:'||?"),
    reviewer: q('SELECT added_at FROM reviewers WHERE user_id=?'),
    sessions: q('SELECT expires_at FROM sessions WHERE user_id=?'),
  };
  return send(res, 200, data, {
    'content-disposition': 'attachment; filename="iyun-my-data.json"',
  });
}

function listMySheets(res, u) {
  return send(res, 200, {
    sheets: db
      .prepare(
        'SELECT id,title,created_at,hidden,report_count,room_id,dedication FROM sheets WHERE user_id=? ORDER BY created_at DESC LIMIT 200'
      )
      .all(u.id),
  });
}

async function createSheet(req, res, u) {
  if (!limiter('sheet:' + u.id, 20, 3600e3))
    return error(res, 429, 'You have published many sheets recently. Try again later.');
  if (db.prepare('SELECT COUNT(*) AS n FROM sheets WHERE user_id=?').get(u.id).n >= stateKeys.MAX_SHEETS)
    return error(res, 413, stateKeys.SHEETS_FULL);
  const d = await body(req),
    clean = cleanSheet(d),
    id = crypto.randomBytes(8).toString('hex'),
    dedication = String(d.dedication || '')
      .trim()
      .slice(0, 200),
    roomId = d.roomId ? String(d.roomId) : null,
    allowQuestions = d.allowQuestions && sheetQuestionsEnabled() ? 1 : 0;
  // a class-only sheet can only go to a class the author belongs to
  if (roomId && !roomMember(roomId, u.id)) return error(res, 403, 'You are not in that class.');
  db.prepare(
    'INSERT INTO sheets(id,user_id,title,body,created_at,room_id,dedication,allow_questions) VALUES(?,?,?,?,?,?,?,?)'
  ).run(
    id,
    u.id,
    clean.title,
    clean.json,
    new Date().toISOString(),
    roomId,
    dedication,
    allowQuestions
  );
  return send(res, 201, { id, url: '/s/' + id });
}

// questions from signed-in readers to a sheet's author (off unless the site opts in, and per sheet the author opts in too), the author sees every question on the sheet, a reader sees only their own and the replies to them
async function sheetQuestions(req, res, u, method, sheetId, qid, isReply) {
  if (!sheetQuestionsEnabled()) return error(res, 404, 'Questions on sheets are not switched on.');
  const sheet = db
    .prepare('SELECT id,user_id,hidden,room_id,allow_questions FROM sheets WHERE id=?')
    .get(sheetId);
  if (!sheet || sheet.hidden) return error(res, 404, 'This sheet does not exist or is hidden.');
  const author = sheet.user_id === u.id;
  // a class-only sheet is only open to its author and class members, so only they can ask
  if (sheet.room_id && !author && !roomMember(sheet.room_id, u.id))
    return error(res, 403, 'This sheet is shared with a class you are not in.');
  // a student who wrote a class sheet must not learn their classmates' names from the questions (privacy page: students do not see each other's names), only a sheet outside a class, or one by a teacher of its class, shows them
  const showNames = author && (!sheet.room_id || !!roomTeacher(sheet.room_id, u.id));
  const shape = (r) => ({
    id: r.id,
    body: r.body,
    created_at: r.created_at,
    reply: r.reply,
    replied_at: r.replied_at,
    name: showNames ? r.name : undefined,
    mine: r.user_id === u.id,
  });
  if (!qid && method === 'GET') {
    const rows = author
      ? db
          .prepare(
            'SELECT q.*,u.name FROM sheet_questions q JOIN users u ON u.id=q.user_id WHERE q.sheet_id=? ORDER BY q.created_at DESC LIMIT 200'
          )
          .all(sheetId)
      : db
          .prepare(
            'SELECT * FROM sheet_questions WHERE sheet_id=? AND user_id=? ORDER BY created_at DESC LIMIT 50'
          )
          .all(sheetId, u.id);
    return send(res, 200, { questions: rows.map(shape), allowQuestions: !!sheet.allow_questions });
  }
  if (!qid && method === 'POST') {
    if (author) return error(res, 400, 'This is your own sheet.');
    if (!sheet.allow_questions)
      return error(res, 403, 'The author has not turned on questions for this sheet.');
    if (!limiter('sheetq:' + u.id, 5, 3600e3))
      return error(res, 429, 'You have asked several questions recently. Try again later.');
    const text = String((await body(req)).body || '')
      .trim()
      .slice(0, 500);
    if (!text) return error(res, 400, 'Write your question first.');
    const open = db
      .prepare(
        'SELECT COUNT(*) AS n FROM sheet_questions WHERE sheet_id=? AND user_id=? AND reply IS NULL'
      )
      .get(sheetId, u.id).n;
    if (open >= 3)
      return error(res, 429, 'You already have three unanswered questions on this sheet.');
    const id = crypto.randomUUID(),
      at = new Date().toISOString();
    db.prepare(
      'INSERT INTO sheet_questions(id,sheet_id,user_id,body,created_at) VALUES(?,?,?,?,?)'
    ).run(id, sheetId, u.id, text, at);
    return send(res, 201, {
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
  const q =
    qid && db.prepare('SELECT * FROM sheet_questions WHERE id=? AND sheet_id=?').get(qid, sheetId);
  if (!q) return error(res, 404, 'No such question.');
  if (isReply && method === 'POST') {
    if (!author) return error(res, 403, 'Only the sheet’s author can answer.');
    const reply = String((await body(req)).reply || '')
      .trim()
      .slice(0, 1000);
    if (!reply) return error(res, 400, 'Write an answer first.');
    db.prepare('UPDATE sheet_questions SET reply=?,replied_at=? WHERE id=?').run(
      reply,
      new Date().toISOString(),
      qid
    );
    return send(res, 200, { ok: true });
  }
  if (!isReply && method === 'DELETE') {
    if (!author && q.user_id !== u.id) return error(res, 403, 'That is not your question.');
    db.prepare('DELETE FROM sheet_questions WHERE id=?').run(qid);
    return send(res, 200, { ok: true });
  }
  return error(res, 404, 'Not found.');
}

function deleteMySheet(res, u, id) {
  const r = db.prepare('DELETE FROM sheets WHERE id=? AND user_id=?').run(id, u.id);
  return r.changes ? send(res, 200, { ok: true }) : error(res, 404, 'No such sheet of yours.');
}

function listState(res, u) {
  const rows = db.prepare('SELECT key,value,updated_at FROM user_state WHERE user_id=?').all(u.id);
  return send(res, 200, {
    items: rows
      .filter((x) => isSyncKey(x.key))
      .map((x) => ({ key: x.key, value: JSON.parse(x.value), updatedAt: x.updated_at })),
  });
}

// notes, one row per note (worker/notes-store.js has the rules), this is the sqlite side of them
const noteDb = {
  get: (uid, id) => db.prepare('SELECT * FROM user_notes WHERE user_id=? AND id=?').get(uid, id) || null,
  all: (uid) => db.prepare('SELECT * FROM user_notes WHERE user_id=?').all(uid),
  count: (uid) => db.prepare("SELECT COUNT(*) AS n FROM user_notes WHERE user_id=? AND id NOT LIKE '~%'").get(uid).n,
  family: (uid, prefix, exact) =>
    exact
      ? db.prepare('SELECT * FROM user_notes WHERE user_id=? AND id=?').all(uid, prefix)
      : db.prepare('SELECT * FROM user_notes WHERE user_id=? AND id LIKE ?').all(uid, prefix + '%'),
  insert: (uid, r) =>
    db
      .prepare('INSERT INTO user_notes(user_id,id,rev,value,deleted,alts,writer,wbase,updated_at) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(user_id,id) DO NOTHING')
      .run(uid, r.id, r.rev, r.value, r.deleted, r.alts, r.writer, r.wbase, r.updated_at).changes === 1,
  cas: (uid, r, expect) =>
    db
      .prepare('UPDATE user_notes SET rev=?,value=?,deleted=?,alts=?,writer=?,wbase=?,updated_at=? WHERE user_id=? AND id=? AND rev=?')
      .run(r.rev, r.value, r.deleted, r.alts, r.writer, r.wbase, r.updated_at, uid, r.id, expect).changes === 1,
  legacyRows: (uid) =>
    db.prepare("SELECT key,value,updated_at FROM user_state WHERE user_id=? AND (key IN ('iyun.daf.notes','iyun.daf.pnotes.v1') OR key LIKE 'iyun.book.%')").all(uid),
  setLegacy: (uid, key, value) => {
    if (value == null) {
      db.prepare('DELETE FROM user_state WHERE user_id=? AND key=?').run(uid, key);
      return 0;
    }
    const prev = db.prepare('SELECT updated_at FROM user_state WHERE user_id=? AND key=?').get(uid, key),
      now = Math.max(Date.now(), prev ? prev.updated_at + 1 : 0);
    db.prepare('INSERT INTO user_state(user_id,key,value,updated_at) VALUES(?,?,?,?) ON CONFLICT(user_id,key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at').run(uid, key, value, now);
    return now;
  },
  getMark: (uid, id) => (db.prepare('SELECT value FROM user_notes WHERE user_id=? AND id=?').get(uid, id) || {}).value || null,
  setMark: (uid, id, value) =>
    db.prepare("INSERT INTO user_notes(user_id,id,rev,value,updated_at) VALUES(?,?,1,?,?) ON CONFLICT(user_id,id) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at").run(uid, id, value, Date.now()),
};
function listNotes(res, u) {
  return notesStore.list(noteDb, u.id).then((items) => send(res, 200, { items }));
}
async function saveNotes(req, res, u) {
  const d = await body(req),
    ops = Array.isArray(d?.ops) ? d.ops : null;
  if (!ops || !ops.length || ops.length > notesStore.MAX_OPS) return error(res, 400, 'Send between 1 and ' + notesStore.MAX_OPS + ' notes at a time.');
  if (!limiter('state:' + u.id, stateKeys.MAX_SAVES, stateKeys.SAVE_WINDOW)) return error(res, 429, 'Syncing too often. Try again in a few minutes.');
  return send(res, 200, { results: await notesStore.apply(noteDb, u.id, ops) });
}

async function saveState(req, res, u) {
  const d = await body(req),
    key = d?.key;
  if (!isSyncKey(key)) return error(res, 400, 'Invalid state key.');
  if (JSON.stringify(d.value) === undefined) return error(res, 400, 'State item is too large.');
  if (!limiter('state:' + u.id, stateKeys.MAX_SAVES, stateKeys.SAVE_WINDOW))
    return error(res, 429, 'Syncing too often. Try again in a few minutes.');
  const usage = db
    .prepare('SELECT COUNT(*) AS n, COALESCE(SUM(LENGTH(value)),0) AS bytes FROM user_state WHERE user_id=? AND key<>?')
    .get(u.id, key);
  const full = overQuota(usage || {}, JSON.stringify(d.value).length);
  if (full) return error(res, 413, full);
  // progress gets merged with the saved copy (see progress.js), marks, collections and the like are joined item by item when the page says what it changed (see item-merge.js), everything else is replaced
  const row = db.prepare('SELECT value FROM user_state WHERE user_id=? AND key=?').get(u.id, key),
    saved = row ? JSON.parse(row.value) : null,
    joined = mergeSave(key, saved, d.value, d.delta),
    merged = joined ? joined.value : mergeStateValue(key, saved, d.value),
    value = JSON.stringify(merged);
  if (value === undefined || value.length > 150000)
    return error(res, 400, 'State item is too large.');
  const now = Date.now();
  db.prepare(
    'INSERT INTO user_state(user_id,key,value,updated_at) VALUES(?,?,?,?) ON CONFLICT(user_id,key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at'
  ).run(u.id, key, value, now);
  return send(res, 200, { ok: true, updatedAt: now, value: merged, ...(joined ? { merged: true, clashes: joined.clashes } : {}) });
}

async function createRoom(req, res, u) {
  const d = await body(req),
    name = String(d.name || '').trim();
  if (name.length < 1 || name.length > 80)
    return error(res, 400, 'Enter a group name up to 80 characters.');
  const mode = d.mode === 'class' ? 'class' : 'open';
  if (mode === 'class' && !classroomsEnabled())
    return error(res, 403, 'Closed classrooms are not turned on for this site.');
  const id = crypto.randomUUID(),
    code = inviteCode(),
    now = new Date().toISOString();
  inTransaction(() => {
    db.prepare('INSERT INTO rooms(id,name,code,owner_id,created_at,mode) VALUES(?,?,?,?,?,?)').run(
      id,
      name,
      code,
      u.id,
      now,
      mode
    );
    db.prepare('INSERT INTO room_members(room_id,user_id,joined_at) VALUES(?,?,?)').run(
      id,
      u.id,
      new Date().toISOString()
    );
  });
  return send(res, 201, { room: { id, name, code, created_at: now, mode } });
}

async function joinRoom(req, res, u) {
  // invite codes are short, so trying codes is limited per account
  if (!limiter('join:' + u.id, 20, 600e3))
    return error(res, 429, 'Too many tries. Wait a few minutes and check the invite code.');
  const d = await body(req),
    room = db.prepare('SELECT * FROM rooms WHERE code=?').get(String(d.code || '').trim());
  if (!room) return error(res, 404, 'Invite code not found.');
  if (
    !roomMember(room.id, u.id) &&
    db.prepare('SELECT COUNT(*) AS n FROM room_members WHERE room_id=?').get(room.id).n >=
      shiur.MAX_MEMBERS
  )
    return error(res, 403, 'This group is full.');
  db.prepare('INSERT OR IGNORE INTO room_members(room_id,user_id,joined_at) VALUES(?,?,?)').run(
    room.id,
    u.id,
    new Date().toISOString()
  );
  roomUsers(room.id).forEach((x) => emit(x, 'roomchange', { roomId: room.id }));
  return send(res, 200, {
    room: { id: room.id, name: room.name, code: room.code, mode: room.mode },
  });
}

// group routes: rename or delete a group, list or remove members, and share a live position, returns false when no route matches, so api() can keep looking
async function roomRoute(req, res, u, method, match) {
  const [, rid, sub, uid] = match;
  if (!roomMember(rid, u.id)) {
    error(res, 403, 'This group is private.');
    return true;
  }
  if (!sub && method === 'PATCH') await renameRoom(req, res, u, rid);
  else if (!sub && method === 'DELETE') deleteRoom(res, u, rid);
  else if (sub === 'members' && !uid && method === 'GET') listMembers(res, u, rid);
  else if (sub === 'code' && method === 'POST') rotateCode(res, u, rid);
  else if (sub === 'members' && uid && method === 'DELETE') removeMember(res, u, rid, uid);
  else if (sub === 'live' && method === 'POST') await shareLive(req, res, u, rid);
  else return false;
  return true;
}

async function renameRoom(req, res, u, rid) {
  if (!roomOwner(rid, u.id)) return error(res, 403, 'Only the group owner can rename it.');
  const d = await body(req),
    name = String(d.name || '').trim();
  if (name.length < 1 || name.length > 80)
    return error(res, 400, 'Enter a group name up to 80 characters.');
  db.prepare('UPDATE rooms SET name=? WHERE id=?').run(name, rid);
  return send(res, 200, { ok: true, name });
}

function deleteRoom(res, u, rid) {
  if (!roomOwner(rid, u.id)) return error(res, 403, 'Only the group owner can delete it.');
  const users = roomUsers(rid);
  db.prepare('DELETE FROM rooms WHERE id=?').run(rid);
  users.forEach((x) => emit(x, 'roomgone', { roomId: rid }));
  return send(res, 200, { ok: true });
}

function listMembers(res, u, rid) {
  const mode = roomMode(rid),
    teacher = !!roomTeacher(rid, u.id),
    rank = { owner: 0, coteacher: 1, member: 2 };
  let rows = db
    .prepare(
      "SELECT u.id,u.name,CASE WHEN r.owner_id=u.id THEN 'owner' WHEN m.role='coteacher' THEN 'coteacher' ELSE 'member' END AS role,m.joined_at AS joinedAt FROM room_members m JOIN users u ON u.id=m.user_id JOIN rooms r ON r.id=m.room_id WHERE m.room_id=? ORDER BY u.name"
    )
    .all(rid)
    .sort((a, b) => rank[a.role] - rank[b.role]);
  const count = rows.length;
  // a student in a closed classroom sees the teachers and themself, not the other students (names or presence)
  if (mode === 'class' && !teacher) rows = rows.filter((m) => m.role !== 'member' || m.id === u.id);
  return send(res, 200, {
    mode,
    count,
    members: rows.map((m) => ({
      id: m.id,
      name: m.name,
      role: m.role,
      // only a teacher sees when someone joined (the roster)
      joinedAt: teacher ? m.joinedAt || null : undefined,
      online:
        mode === 'class' && !teacher && m.id !== u.id && m.role === 'member'
          ? false
          : isOnline(m.id),
    })),
  });
}

// the owner can replace the invite code (stops a leaked code from adding anyone new), members stay
function rotateCode(res, u, rid) {
  if (!roomOwner(rid, u.id))
    return error(res, 403, 'Only the group owner can change the invite code.');
  if (!limiter('rotate:' + u.id, 10, 60000)) return error(res, 429, 'Slow down.');
  const code = inviteCode();
  db.prepare('UPDATE rooms SET code=? WHERE id=?').run(code, rid);
  return send(res, 200, { ok: true, code });
}

// the owner of a closed classroom can make a member a co-teacher, or a plain member again, making one needs the site's CO_TEACHERS_ENABLED
async function setMemberRole(req, res, u, rid, uid) {
  if (!roomOwner(rid, u.id)) return error(res, 403, 'Only the group owner can change roles.');
  if (roomMode(rid) !== 'class') return error(res, 400, 'Co-teachers are for closed classrooms.');
  const role = (await body(req)).role;
  if (role !== 'coteacher' && role !== 'member')
    return error(res, 400, 'Choose coteacher or member.');
  if (role === 'coteacher' && !coTeachersEnabled())
    return error(res, 403, 'Co-teachers are not switched on for this site.');
  if (roomOwner(rid, uid)) return error(res, 400, 'The owner is already the teacher.');
  const r = db
    .prepare('UPDATE room_members SET role=? WHERE room_id=? AND user_id=?')
    .run(role, rid, uid);
  if (!r.changes) return error(res, 404, 'That person is not in this group.');
  roomUsers(rid).forEach((x) => emit(x, 'roomchange', { roomId: rid }));
  return send(res, 200, { ok: true, role });
}

// members may leave on their own, the owner may remove anyone, but cannot leave
function removeMember(res, u, rid, uid) {
  const owner = roomOwner(rid, u.id);
  if (uid !== u.id && !roomTeacher(rid, u.id))
    return error(res, 403, 'Only a teacher of the group can remove other members.');
  if (uid !== u.id && !owner && roomTeacher(rid, uid))
    return error(res, 403, 'Only the group owner can remove a co-teacher.');
  if (roomOwner(rid, uid))
    return error(res, 400, 'The owner cannot leave; delete the group instead.');
  db.prepare('DELETE FROM room_members WHERE room_id=? AND user_id=?').run(rid, uid);
  // leaving also withdraws the shared progress (proposal: students can always leave and take their status with them)
  db.prepare('DELETE FROM assignment_status WHERE room_id=? AND user_id=?').run(rid, uid);
  // a student who leaves, or is removed, takes their grades with them
  db.prepare('DELETE FROM assignment_grades WHERE room_id=? AND user_id=?').run(rid, uid);
  emit(uid, 'roomgone', { roomId: rid });
  roomUsers(rid).forEach((x) => emit(x, 'roomchange', { roomId: rid }));
  return send(res, 200, { ok: true });
}

// shiur routes: /api/rooms/:id/(state|pointer|questions|recap|assignments), every one needs group membership, the teacher-only ones (pointer, answered, recap, creating/deleting assignments, seeing who is done) need a teacher, the owner or a co-teacher
async function shiurRoute(req, res, u, method, match) {
  const [, rid, kind, itemId, action, target] = match;
  if (!roomMember(rid, u.id)) return error(res, 403, 'This group is private.');
  const owner = !!roomTeacher(rid, u.id),
    only = () => error(res, 403, 'Only a teacher of the group can do that.');
  const classRoom = roomMode(rid) === 'class';
  const teachers = teacherIds(rid);
  const fanOut = (type, data, only2) =>
    roomUsers(rid).forEach((x) => {
      if (!only2 || only2.includes(x)) emit(x, type, { roomId: rid, ...data });
    });
  if (kind === 'state' && method === 'GET') {
    const cur = db
      .prepare(
        'SELECT ref,segment,url,shared_at FROM room_passages WHERE room_id=? ORDER BY shared_at DESC LIMIT 1'
      )
      .get(rid);
    return send(res, 200, { current: cur || null, owner });
  }
  if (kind === 'pointer' && method === 'POST') {
    if (!owner) return only();
    if (!limiter('pointer:' + u.id, 60, 10000)) return error(res, 429, 'Slow down.');
    const c = shiur.cleanPointer(await body(req));
    if (c.error) return error(res, 400, c.error);
    fanOut('pointer', { ...c.value, from: u.name });
    return send(res, 200, { ok: true });
  }
  if (kind === 'questions' && !itemId && method === 'GET') {
    const rows = db
      .prepare(
        'SELECT q.id,q.ref,q.body,q.created_at,q.answered_at,q.reply,u.name,q.user_id AS userId FROM room_questions q JOIN users u ON u.id=q.user_id WHERE q.room_id=? ORDER BY q.created_at DESC LIMIT 200'
      )
      .all(rid);
    // in a closed classroom a student sees only their own questions
    const visible = classRoom && !owner ? rows.filter((q) => q.userId === u.id) : rows;
    return send(res, 200, { questions: visible.reverse() });
  }
  if (kind === 'questions' && !itemId && method === 'POST') {
    if (!limiter('question:' + u.id, 10, 60000)) return error(res, 429, 'Slow down.');
    const c = shiur.cleanQuestion(await body(req));
    if (c.error) return error(res, 400, c.error);
    const q = {
      id: crypto.randomUUID(),
      ...c.value,
      name: u.name,
      userId: u.id,
      created_at: new Date().toISOString(),
      answered_at: null,
      reply: null,
    };
    db.prepare(
      'INSERT INTO room_questions(id,room_id,user_id,ref,body,created_at) VALUES(?,?,?,?,?,?)'
    ).run(q.id, rid, u.id, q.ref, q.body, q.created_at);
    fanOut('question', { question: q }, classRoom ? [...teachers, u.id] : null);
    return send(res, 201, { question: q });
  }
  if (kind === 'questions' && itemId && action === 'answered' && method === 'POST') {
    if (!owner) return only();
    // an optional written reply goes with it; only the teacher and the one who asked see it in a closed classroom, calling this again edits the reply (an empty one removes it) and keeps the first answered time; leaving the reply key out keeps whatever reply is there
    const d = await body(req),
      hasReply = 'reply' in d,
      sent = String(d.reply || '')
        .trim()
        .slice(0, 1000),
      prev = db
        .prepare('SELECT answered_at,reply FROM room_questions WHERE id=? AND room_id=?')
        .get(itemId, rid);
    if (!prev) return error(res, 404, 'Question not found.');
    const reply = hasReply ? sent : prev.reply || '',
      at = prev.answered_at || new Date().toISOString();
    db.prepare('UPDATE room_questions SET answered_at=?, reply=? WHERE id=? AND room_id=?').run(
      at,
      reply || null,
      itemId,
      rid
    );
    const asker = db.prepare('SELECT user_id FROM room_questions WHERE id=?').get(itemId)?.user_id;
    fanOut(
      'question',
      { answered: itemId, answered_at: at, reply: reply || null },
      classRoom ? [...teachers, asker] : null
    );
    return send(res, 200, { ok: true, answered_at: at, reply: reply || null });
  }
  if (kind === 'recap' && method === 'GET') {
    if (!owner) return only();
    return send(res, 200, {
      passages: db
        .prepare(
          'SELECT ref,segment,shared_at FROM room_passages WHERE room_id=? ORDER BY shared_at'
        )
        .all(rid),
      questions: db
        .prepare(
          'SELECT q.ref,q.body,q.created_at,q.answered_at,u.name FROM room_questions q JOIN users u ON u.id=q.user_id WHERE q.room_id=? ORDER BY q.created_at'
        )
        .all(rid),
    });
  }
  if (kind === 'assignments' && !itemId && method === 'GET') {
    const rows = db
      .prepare(
        'SELECT id,ref,ref_end,note,due_at,created_at FROM assignments WHERE room_id=? ORDER BY created_at DESC LIMIT 100'
      )
      .all(rid);
    // each student sees only their own status, a teacher's list shows who chose to share (see the status route)
    const mineRows = db
      .prepare(
        'SELECT assignment_id,opened_at,done_at FROM assignment_status WHERE room_id=? AND user_id=?'
      )
      .all(rid, u.id);
    const mine = Object.fromEntries(mineRows.map((x) => [x.assignment_id, x]));
    // a student sees their own grade on each assignment, nobody else's
    const myGrades = Object.fromEntries(
      db
        .prepare(
          'SELECT assignment_id,grade,comment,graded_at FROM assignment_grades WHERE room_id=? AND user_id=?'
        )
        .all(rid, u.id)
        .map((x) => [x.assignment_id, x])
    );
    return send(res, 200, {
      assignments: rows.map((a) => ({ ...a, mine: mine[a.id] || null, grade: myGrades[a.id] || null })),
    });
  }
  if (kind === 'assignments' && !itemId && method === 'POST') {
    if (!owner) return only();
    const c = shiur.cleanAssignment(await body(req));
    if (c.error) return error(res, 400, c.error);
    const a = { id: crypto.randomUUID(), ...c.value, created_at: new Date().toISOString() };
    db.prepare(
      'INSERT INTO assignments(id,room_id,owner_id,ref,ref_end,note,due_at,created_at) VALUES(?,?,?,?,?,?,?,?)'
    ).run(a.id, rid, u.id, a.ref, a.ref_end, a.note, a.due_at, a.created_at);
    fanOut('assignment', { assignment: a });
    return send(res, 201, { assignment: a });
  }
  if (kind === 'assignments' && itemId && !action && method === 'DELETE') {
    if (!owner) return only();
    db.prepare('DELETE FROM assignments WHERE id=? AND room_id=?').run(itemId, rid);
    return send(res, 200, { ok: true });
  }
  // a student's own choice to share: body { opened?: true, done?: true|false }, no row is made until they do
  if (kind === 'assignments' && itemId && action === 'status' && method === 'POST') {
    if (!db.prepare('SELECT 1 FROM assignments WHERE id=? AND room_id=?').get(itemId, rid))
      return error(res, 404, 'Assignment not found.');
    const d = await body(req),
      now = new Date().toISOString(),
      cur = db
        .prepare(
          'SELECT opened_at,done_at FROM assignment_status WHERE assignment_id=? AND user_id=?'
        )
        .get(itemId, u.id);
    const opened = cur?.opened_at || (d.opened || d.done ? now : null),
      done = d.done === true ? cur?.done_at || now : d.done === false ? null : cur?.done_at || null;
    db.prepare(
      'INSERT INTO assignment_status(assignment_id,user_id,room_id,opened_at,done_at) VALUES(?,?,?,?,?) ON CONFLICT(assignment_id,user_id) DO UPDATE SET opened_at=excluded.opened_at,done_at=excluded.done_at'
    ).run(itemId, u.id, rid, opened, done);
    return send(res, 200, { ok: true, opened_at: opened, done_at: done });
  }
  // grades: a teacher of a closed classroom records one per student per assignment, the teachers see all of them, a student sees only their own
  if (kind === 'assignments' && itemId && action === 'grades') {
    if (!db.prepare('SELECT 1 FROM assignments WHERE id=? AND room_id=?').get(itemId, rid))
      return error(res, 404, 'Assignment not found.');
    if (method === 'GET') {
      const rows = db
        .prepare(
          'SELECT g.user_id AS userId,u.name,g.grade,g.comment,g.graded_at FROM assignment_grades g JOIN users u ON u.id=g.user_id WHERE g.assignment_id=? AND g.room_id=? ORDER BY u.name'
        )
        .all(itemId, rid);
      return send(res, 200, { grades: owner ? rows : rows.filter((g) => g.userId === u.id) });
    }
    if (!owner) return only();
    // grades off blocks every write, a delete included, and leaves the ones already recorded where they are
    if (!gradesEnabled())
      return error(res, 403, 'Grades are not switched on for this site.');
    if (roomMode(rid) !== 'class') return error(res, 400, 'Grades are for closed classrooms.');
    if (!target || !roomMember(rid, target) || roomTeacher(rid, target))
      return error(res, 404, 'That student is not in this class.');
    if (method === 'DELETE') {
      db.prepare('DELETE FROM assignment_grades WHERE assignment_id=? AND user_id=?').run(itemId, target);
      return send(res, 200, { ok: true });
    }
    if (method === 'PUT') {
      const d = await body(req),
        grade = String(d.grade || '').trim().slice(0, 20),
        comment = String(d.comment || '').trim().slice(0, 300);
      if (!grade) return error(res, 400, 'Write a grade, for example 95 or A-.');
      db.prepare(
        'INSERT INTO assignment_grades(assignment_id,user_id,room_id,grade,comment,graded_at) VALUES(?,?,?,?,?,?) ON CONFLICT(assignment_id,user_id) DO UPDATE SET grade=excluded.grade,comment=excluded.comment,graded_at=excluded.graded_at'
      ).run(itemId, target, rid, grade, comment, new Date().toISOString());
      emit(target, 'grade', { roomId: rid, assignmentId: itemId });
      return send(res, 200, { ok: true });
    }
    return error(res, 404, 'Not found.');
  }
  // a teacher sees only students who chose to share, never anyone else
  if (kind === 'assignments' && itemId && action === 'status' && method === 'GET') {
    if (!owner) return only();
    const rows = db
      .prepare(
        'SELECT u.name,s.opened_at,s.done_at FROM assignment_status s JOIN users u ON u.id=s.user_id WHERE s.assignment_id=? AND s.room_id=? ORDER BY u.name'
      )
      .all(itemId, rid);
    // students only: the teachers are members of the room too, but they are not counted
    return send(res, 200, {
      shared: rows,
      members: Math.max(0, roomUsers(rid).length - teachers.length),
    });
  }
  return error(res, 404, 'Not found.');
}

// tells everyone in the group which passage a member is reading
async function shareLive(req, res, u, rid) {
  // in a closed class only a teacher leads, a student's position would carry their name to every classmate and move anyone following
  if (roomMode(rid) === 'class' && !roomTeacher(rid, u.id))
    return error(res, 403, 'Only the teacher can share the place in a class.');
  const d = await body(req),
    position = passagePosition(d);
  if (!position) return error(res, 400, 'Invalid passage.');
  const link = passageUrl(String(d.url || '').slice(0, 400));
  // only a teacher's shares are logged, they are the shiur's "current passage" for late joiners and the recap
  if (roomTeacher(rid, u.id)) {
    const last = db
      .prepare(
        'SELECT ref,segment FROM room_passages WHERE room_id=? ORDER BY shared_at DESC LIMIT 1'
      )
      .get(rid);
    if (!last || last.ref !== position.ref || last.segment !== position.segment)
      db.prepare(
        'INSERT INTO room_passages(id,room_id,ref,segment,url,shared_at) VALUES(?,?,?,?,?,?)'
      ).run(
        crypto.randomUUID(),
        rid,
        position.ref,
        position.segment,
        link,
        new Date().toISOString()
      );
  }
  roomUsers(rid).forEach((x) =>
    emit(x, 'live', {
      ref: position.ref,
      segment: position.segment,
      roomId: rid,
      from: u.name,
      fromId: u.id,
      url: link,
    })
  );
  return send(res, 200, { ok: true });
}

function listMessages(res, u, roomId, url) {
  if (!roomMember(roomId, u.id)) return error(res, 403, 'This group is private.');
  const ref = url.searchParams.get('ref'),
    rows = (
      ref
        ? db
            .prepare(
              'SELECT m.id,m.ref,m.body,m.created_at,u.name,m.user_id AS userId FROM messages m JOIN users u ON u.id=m.user_id WHERE m.room_id=? AND m.ref=? ORDER BY m.created_at DESC LIMIT 100'
            )
            .all(roomId, ref.slice(0, 160))
        : db
            .prepare(
              'SELECT m.id,m.ref,m.body,m.created_at,u.name,m.user_id AS userId FROM messages m JOIN users u ON u.id=m.user_id WHERE m.room_id=? ORDER BY m.created_at DESC LIMIT 100'
            )
            .all(roomId)
    ).reverse();
  return send(res, 200, { messages: rows });
}

async function postMessage(req, res, u, roomId) {
  if (!roomMember(roomId, u.id)) return error(res, 403, 'This group is private.');
  if (roomMode(roomId) === 'class' && !roomTeacher(roomId, u.id))
    return error(
      res,
      403,
      'Only the teacher can post here. Use the question queue to ask something.'
    );
  const d = await body(req),
    ref = String(d.ref || '').slice(0, 160),
    message = String(d.body || '').trim();
  if (!message || message.length > 4000)
    return error(res, 400, 'Message must be 1–4000 characters.');
  const item = {
    id: crypto.randomUUID(),
    ref,
    body: message,
    name: u.name,
    userId: u.id,
    created_at: new Date().toISOString(),
  };
  db.prepare(
    'INSERT INTO messages(id,room_id,user_id,ref,body,created_at) VALUES(?,?,?,?,?,?)'
  ).run(item.id, roomId, u.id, ref, message, item.created_at);
  roomUsers(roomId).forEach((x) => emit(x, 'message', { roomId, message: item }));
  return send(res, 201, { message: item });
}

// opens a server-sent event stream for this user, a ping every 25 seconds keeps proxies from closing an idle connection
function openEventStream(req, res, u) {
  res.writeHead(200, {
    'content-type': 'text/event-stream',
    'cache-control': 'no-cache,no-transform',
    connection: 'keep-alive',
  });
  res.write(': connected\n\n');
  if (!events.has(u.id)) events.set(u.id, new Set());
  const isFirstStream = events.get(u.id).size === 0;
  events.get(u.id).add(res);
  if (isFirstStream) announcePresence(u.id, true);
  const timer = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {}
  }, 25000);
  req.on('close', () => {
    clearInterval(timer);
    events.get(u.id)?.delete(res);
    if (!isOnline(u.id)) announcePresence(u.id, false);
  });
}

// sends a passage position to the user's own streams, so other tabs can follow along
async function publishLive(req, res, u) {
  const d = await body(req),
    position = passagePosition(d);
  if (!position) return error(res, 400, 'Invalid passage.');
  emit(u.id, 'live', { ref: position.ref, segment: position.segment });
  return send(res, 200, { ok: true });
}

// one tester asks a model on this same computer about exact places in the bundled text, nothing is stored or logged
let checkedPages = null;
function localGolemPages() {
  if (checkedPages) return checkedPages;
  const bytes = fs.readFileSync(path.join(root, 'src/js/daf-data.js'));
  if ('sha384-' + crypto.createHash('sha384').update(bytes).digest('base64') !== golemEvidence.integrity) throw bad('The text could not be checked.');
  const box = { window: {} };
  require('node:vm').runInNewContext(bytes.toString('utf8'), box);
  return (checkedPages = box.window.IYUN_DAFS);
}
// the other tractates come from the built library, the same file the reader opens, one is kept b/c questions come in runs
let libraryTractate = null;
function localGolemText(tractate) {
  if (tractate === 'Berakhot') return localGolemPages();
  try {
    const file = JSON.parse(fs.readFileSync(path.join(staticRoot, 'texts/names.json'), 'utf8')).dafs[tractate];
    const from = path.join(staticRoot, 'texts/daf', path.basename(file) + '.json'), changed = fs.statSync(from).mtimeMs;
    // read again after the library is rebuilt, the reader shows the new words then
    if (libraryTractate && libraryTractate.from === from && libraryTractate.changed === changed) return libraryTractate.dapim;
    const data = JSON.parse(fs.readFileSync(from, 'utf8'));
    if (data.tractate !== tractate || !Array.isArray(data.dapim)) return null;
    libraryTractate = { from, changed, dapim: data.dapim };
    return data.dapim;
  } catch {
    return null;
  }
}
async function askLocalGolem(req, res, method) {
  const nothing = () => error(res, 404, 'API route not found.');
  const on = () => golemLocal.configured({ env: process.env, publicOnly, host, peer: req.socket.remoteAddress });
  if (method !== 'POST' || !on()) return nothing();
  const u = user(req);
  if (!u || u.id !== process.env.IYUN_GOLEM_LOCAL_TESTER_ID) return nothing();
  const input = await body(req);
  if (!limiter('golem-local:' + u.id, 30, 3600e3)) return error(res, 429, 'You have asked a lot of questions this hour. Try again in a little while.');
  const out = await golemLocal.answer({ pages: localGolemText, env: process.env, input });
  return out.error ? error(res, 400, out.error) : send(res, 200, out);
}
// answers a question about a passage with openai, needs OPENAI_API_KEY on the server
async function askAi(req, res, u) {
  if (!process.env.OPENAI_API_KEY) return error(res, 503, 'AI is not configured on this server.');
  // every answer is billed to the server's key, so each signed-in user gets a small hourly allowance
  const d = await body(req),
    question = String(d.question || '')
      .trim()
      .slice(0, 1000),
    passage = String(d.passage || '')
      .trim()
      .slice(0, 12000);
  if (!question || !passage) return error(res, 400, 'Provide a question and passage.');
  // same three gates as the worker (worker/limits.js): hourly and daily request limits, then the monthly money budget, all counted before the call (fnd-02)
  const l = budget.limits((k) => process.env[k]);
  if (!budget.enabled(l)) return error(res, 503, 'The AI helper is turned off on this server.');
  if (!limiter('ai:' + u.id, l.perUser, 3600e3))
    return error(res, 429, 'You have asked a lot of questions this hour. Try again in a little while.');
  const giveBack = () => attempts.get('ai:' + u.id)?.pop();
  if (!limiter('ai-site', l.perDay, 86400e3)) {
    giveBack();
    return error(res, 503, 'The AI helper has reached its limit for today. Search and reading still work.');
  }
  const month = budget.monthKey();
  let est = 0;
  if (l.capMicro !== null) {
    est = budget.estimateMicro(l, question.length + passage.length);
    db.prepare('INSERT OR IGNORE INTO ai_spend(month,micro) VALUES(?,0)').run(month);
    const r = db.prepare('UPDATE ai_spend SET micro=micro+?1 WHERE month=?2 AND micro+?1<=?3').run(est, month, l.capMicro);
    if (!Number(r.changes)) {
      giveBack();
      attempts.get('ai-site')?.pop();
      return error(res, 503, 'The AI helper has reached its budget for this month. Search and reading still work.');
    }
  }
  const response = await fetch((process.env.AI_BASE_URL || 'https://api.openai.com/v1') + '/responses', {
    method: 'POST',
    headers: {
      authorization: 'Bearer ' + process.env.OPENAI_API_KEY,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL || 'gpt-4.1-mini',
      instructions:
        'Answer questions about the supplied Torah passage. Ground the answer in that passage. State uncertainty clearly and do not invent quotations or citations.',
      input: 'Passage:\n' + passage + '\n\nQuestion:\n' + question,
      max_output_tokens: budget.MAX_OUTPUT_TOKENS,
    }),
    // a slow provider must not hold the request open
    signal: AbortSignal.timeout(20000),
  }).catch(() => null);
  const out = response && response.ok ? await response.json().catch(() => null) : null;
  // an error answer from the provider did not bill, so the money is given back; a timeout might have been billed, so it stays counted
  if (l.capMicro !== null) {
    const actual = response && !response.ok ? 0 : budget.actualMicro(l, out && out.usage);
    if (actual != null) db.prepare('UPDATE ai_spend SET micro=MAX(0,micro+?) WHERE month=?').run(actual - est, month);
  }
  if (!out) return error(res, 502, 'AI service is unavailable.');
  return send(res, 200, { answer: answerText(out) || 'No answer returned.' });
}

// pulls the text out of a responses api reply
function answerText(out) {
  return (
    out.output_text ||
    (out.output || [])
      .flatMap((x) => x.content || [])
      .filter((x) => x.type === 'output_text')
      .map((x) => x.text)
      .join('\n')
  );
}

// directory listings the deployed worker also serves under /texts/
const libraryPaths = new Set(['/texts/', '/texts/b/', '/texts/daf/']);
function libraryListing(names, pathname) {
  if (pathname === '/texts/')
    return {
      name: 'Torah study library',
      files: {
        index: '/texts/names.json',
        calendar: '/texts/calendar.json',
        books: '/texts/b/',
        tractates: '/texts/daf/',
      },
      books: Object.keys(names.books).length,
      tractates: Object.keys(names.dafs || {}).length,
    };
  if (pathname === '/texts/b/')
    return {
      count: Object.keys(names.books).length,
      books: Object.entries(names.books).map(([title, file]) => ({
        title,
        file: '/texts/b/' + file + '.json',
      })),
    };
  return {
    count: Object.keys(names.dafs || {}).length,
    tractates: Object.entries(names.dafs || {}).map(([title, file]) => ({
      title,
      file: '/texts/daf/' + file + '.json',
    })),
  };
}
function sendLibraryListing(res, pathname) {
  let listing;
  try {
    listing = libraryListing(
      JSON.parse(fs.readFileSync(path.join(staticRoot, 'texts', 'names.json'), 'utf8')),
      pathname
    );
  } catch {
    return error(res, 404, 'The text library has not been built. Run: npm run build');
  }
  return send(res, 200, listing);
}

// Only browser assets are eligible in source mode. Private registry and ledger
// files remain unavailable even when editorial preview data is present.
function isBlockedPath(decoded) {
  if (decoded.includes('\0') || decoded.includes('\\') ||
      decoded.split('/').some((x) => x.startsWith('.'))) return true;
  if (/^\/annotations\/(reviewers|review-ledger)\.json$/.test(decoded)) return true;
  if (/^\/(fonts|icons|vendor|texts|annotations|punctuation|nikud|margins)\//.test(decoded))
    return !/\.(html|css|js|json|svg|png|ico|webp|woff2|webmanifest|txt|xml)$/.test(decoded);
  return decoded === '/server.js' ||
    !/^\/[^/]+\.(html|css|js|svg|png|ico|webp|webmanifest|txt|xml)$/.test(decoded);
}
// streams a file from disk, head gets the headers only
function sendFile(req, res, file) {
  fs.stat(file, (err, stat) => {
    if (err || !stat.isFile()) return error(res, 404, 'Not found.');
    // gzip the text types when the browser takes it, the big json/js files shrink about 5x (production gets this from cloudflare)
    const gz =
      stat.size > 1024 &&
      /\.(html|css|js|mjs|json|svg|webmanifest|txt)$/.test(file) &&
      /\bgzip\b/.test(req.headers['accept-encoding'] || '');
    res.writeHead(200, {
      'content-type': mime[path.extname(file)] || 'application/octet-stream',
      ...(gz
        ? { 'content-encoding': 'gzip', vary: 'Accept-Encoding' }
        : { 'content-length': stat.size }),
      'cache-control': 'no-cache',
      'x-content-type-options': 'nosniff',
      // same set the production worker sends (worker/index.js security)
      'referrer-policy': 'strict-origin-when-cross-origin',
      'x-frame-options': 'SAMEORIGIN',
      'permissions-policy': 'camera=(), microphone=(), geolocation=()',
      'content-security-policy': CSP,
    });
    if (req.method === 'HEAD') res.end();
    else if (gz)
      fs.createReadStream(file)
        .pipe(zlib.createGzip({ level: 5 }))
        .pipe(res);
    else fs.createReadStream(file).pipe(res);
  });
}
// inline scripts are not allowed (they live in .js files); inline styles are, since some pages set style attributes
const CSP =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self' data:; connect-src 'self'; worker-src 'self'; manifest-src 'self'; frame-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'";
// serves the site's files, short urls such as /about and /s/<id> are mapped to their html pages first
function staticFile(req, res, url) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return error(res, 405, 'Method not allowed.');
  let decoded;
  try {
    decoded = decodeURIComponent(url.pathname);
  } catch {
    return error(res, 400, 'Invalid path.');
  }
  if (decoded === '/' || decoded === '/app/') decoded = '/index.html';
  else if (/^\/s\/[0-9a-f]{12,40}$/.test(decoded))
    decoded = '/sheet.html'; // /s/<id> is a shared sheet
  else if (/^\/(about|privacy|terms|notes|chavruta|sheet|book|gemara|markup)$/.test(decoded))
    decoded += '.html'; // so /about works without the extension
  else if (libraryPaths.has(decoded)) return sendLibraryListing(res, decoded);
  if (isBlockedPath(decoded)) return error(res, 404, 'Not found.');
  const file = publicOnly ? path.resolve(staticRoot, '.' + decoded) : clientPath(staticRoot, decoded);
  // stop path traversal out of the project folder
  if (!file.startsWith(staticRoot + path.sep)) return error(res, 404, 'Not found.');
  // Refuse symlinks that escape the public tree.
  let real;
  try { real = fs.realpathSync(file); } catch { return error(res, 404, 'Not found.'); }
  if (!real.startsWith(fs.realpathSync(staticRoot) + path.sep)) return error(res, 404, 'Not found.');
  sendFile(req, res, real);
}
http
  .createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/api/'))
      api(req, res, url).catch((e) => {
        console.error('API error:', e.message);
        if (!res.headersSent) error(res, e.status || 500, e.status ? e.message : 'Server error.');
      });
    else staticFile(req, res, url);
  })
  .listen(port, host, () => console.log('Iyun listening on http://' + host + ':' + port));
