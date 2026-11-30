require('dotenv').config();
const express = require('express'), helmet = require('helmet'), rateLimit = require('express-rate-limit'), cookieParser = require('cookie-parser'),
  jwt = require('jsonwebtoken'), bcrypt = require('bcryptjs'), path = require('path'), fs = require('fs');
const db = require('./lib/db'), migrate = require('./lib/migrate'), { rule, buildDept, COLS, toRows } = require('./lib/structure');
const { JWT_SECRET, PORT = 3000, NODE_ENV } = process.env;
if (!JWT_SECRET || JWT_SECRET.length < 32) { console.error('Set JWT_SECRET (32+ characters) in .env'); process.exit(1); }

migrate(db).catch(e => console.error('migrate', e.message));
const app = express();
if (NODE_ENV === 'production') app.set('trust proxy', 1);   // behind a hosting proxy (HTTPS): needed for rate limits and secure cookies
app.disable('x-powered-by');
app.use(helmet({
  contentSecurityPolicy: {
    useDefaults: false, directives: {
      defaultSrc: ["'self'"], scriptSrc: ["'self'"], scriptSrcAttr: ["'unsafe-inline'"], styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ['https://fonts.gstatic.com'], imgSrc: ["'self'", 'data:'], frameSrc: ["'self'"], objectSrc: ["'none'"], frameAncestors: ["'self'"], baseUri: ["'self'"], formAction: ["'self'"]
    }
  }
}));
app.use(express.json({ limit: '3mb' }));
app.use(cookieParser());
// CSRF defence: cookie is SameSite=Strict and every write must carry this custom header.
app.use('/api', (req, res, next) => (req.method === 'GET' || req.get('X-Requested-With') === 'vct') ? next() : res.status(403).json({ error: 'Request blocked' }));
const apiLimit = rateLimit({ windowMs: 15 * 60e3, limit: 600, standardHeaders: true, legacyHeaders: false });
const authLimit = rateLimit({ windowMs: 15 * 60e3, limit: 20, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many attempts from this device. Try again in a few minutes.' } });
app.use('/api', apiLimit);

const h = fn => (req, res, next) => fn(req, res, next).catch(next);
const q = async (sql, p = []) => (await db.query(sql, p))[0];
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const today = (n = 0) => { const d = new Date(); d.setDate(d.getDate() + n); return ymd(d); };
const isDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(new Date(s));
const PW = /^(?=.*[A-Za-z])(?=.*\d).{8,64}$/;
// A paper's fee cannot change while a registration that uses it is live (start date to end date, both included).
const liveEnd = async (sem, kinds) => { const t = today(); const [w] = await q('SELECT end_date FROM registration_windows WHERE semester = ? AND reg_type IN (?) AND start_date <= ? AND end_date >= ? ORDER BY end_date DESC LIMIT 1', [sem, kinds, t, t]); return w ? w.end_date : null; };
const lockMsg = (sem, end) => `Fees are locked: a registration for Semester ${sem} is live until ${end}. You can change them after it ends.`;

/* ---------- sessions ---------- */
const sign = (role, id) => jwt.sign({ role, id }, JWT_SECRET, { expiresIn: '2h' });
const setCookie = (res, t) => res.cookie('vct_token', t, { httpOnly: true, sameSite: 'strict', secure: NODE_ENV === 'production', maxAge: 2 * 3600e3 });
const auth = role => (req, res, next) => {
  try { const t = jwt.verify(req.cookies.vct_token || '', JWT_SECRET); if (role && t.role !== role) return res.status(403).json({ error: 'You are not allowed to do this' }); req.user = t; next(); }
  catch (e) { res.status(401).json({ error: 'Your session has ended. Please log in again.' }); }
};
const DUMMY = bcrypt.hashSync('not-a-real-password-1', 12);   // keeps timing equal when the user does not exist

app.post('/api/auth/login', authLimit, h(async (req, res) => {
  const { role, id, password } = req.body || {};
  if (typeof id !== 'string' || typeof password !== 'string' || !id.trim() || !password) return res.status(400).json({ error: 'Enter your ID and password' });
  const T = role === 'admin' ? { t: 'admins', k: 'username' } : { t: 'students', k: 'college_roll' };      // fixed names, never user input
  const [u] = await q(`SELECT *, (locked_until IS NOT NULL AND locked_until > NOW()) AS locked, CEIL(TIMESTAMPDIFF(SECOND, NOW(), locked_until)/60) AS mins FROM ${T.t} WHERE ${T.k} = ?`, [id.trim()]);
  if (u && u.locked) return res.status(429).json({ error: `Too many wrong attempts. This account is locked for ${Math.max(1, u.mins)} more minute(s).` });
  const ok = await bcrypt.compare(password, u ? u.password_hash : DUMMY);
  if (!u || !ok) {
    if (u) await q(`UPDATE ${T.t} SET failed_attempts = IF(failed_attempts >= 4, 0, failed_attempts + 1), locked_until = IF(failed_attempts >= 4, DATE_ADD(NOW(), INTERVAL 15 MINUTE), NULL) WHERE id = ?`, [u.id]);
    return res.status(401).json({ error: 'Invalid ID or password' });
  }
  await q(`UPDATE ${T.t} SET failed_attempts = 0, locked_until = NULL WHERE id = ?`, [u.id]);
  setCookie(res, sign(role === 'admin' ? 'admin' : 'student', u.id));
  res.json({ ok: true });
}));
app.post('/api/auth/logout', (req, res) => { res.clearCookie('vct_token'); res.json({ ok: true }); });

/* ---------- new student sign-up ---------- */
app.get('/api/public/departments', h(async (req, res) => res.json(await q('SELECT id, name FROM departments WHERE is_common = 0 ORDER BY name'))));
app.post('/api/auth/signup', authLimit, h(async (req, res) => {
  const b = req.body || {}, s = k => (typeof b[k] === 'string' ? b[k].trim() : ''), e = {};
  if (s('name').length < 2 || s('name').length > 100) e.name = 'Enter your full name';
  if (!/^[A-Za-z0-9-]{3,20}$/.test(s('roll'))) e.roll = 'College roll: 3 to 20 letters, numbers or hyphens';
  if (!/^[A-Za-z0-9-]{5,20}$/.test(s('cu'))) e.cu = 'Enter your CU roll number';
  if (!/^[A-Za-z0-9\/-]{5,20}$/.test(s('reg'))) e.reg = 'Enter your registration number';
  const sem = +b.sem; if (!Number.isInteger(sem) || sem < 1 || sem > 8) e.sem = 'Choose your semester';
  const dept = Number(b.dept), [d] = Number.isInteger(dept) ? await q('SELECT id FROM departments WHERE id = ? AND is_common = 0', [dept]) : []; if (!d) e.dept = 'Choose your department';
  if (typeof b.pw !== 'string' || !PW.test(b.pw)) e.pw = 'At least 8 characters with a letter and a number';
  const minors = {};
  for (const [k, slot] of [['m1', 'M-1'], ['m2', 'M-2']]) if (b[k]) {
    const m = Number(b[k]), [x] = Number.isInteger(m) ? await q('SELECT id FROM departments WHERE id = ? AND is_common = 0', [m]) : [];
    if (!x || m === dept) e[k] = 'Choose a different department'; else minors[slot] = m;
  }
  if (Object.keys(e).length) return res.status(400).json({ errors: e });
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const [r] = await conn.query('INSERT INTO students (college_roll,password_hash,name,cu_roll,reg_no,department_id,current_sem) VALUES (?,?,?,?,?,?,?)', [s('roll'), await bcrypt.hash(b.pw, 12), s('name'), s('cu'), s('reg'), dept, sem]);
    const rows = Object.entries(minors).map(([slot, m]) => [r.insertId, slot, m]);
    if (rows.length) await conn.query('INSERT INTO student_minors (student_id,minor_slot,department_id) VALUES ?', [rows]);
    await conn.commit(); res.json({ ok: true });
  } catch (x) {
    await conn.rollback();
    if (x.code === 'ER_DUP_ENTRY') { const f = /college_roll/.test(x.message) ? 'roll' : /cu_roll/.test(x.message) ? 'cu' : 'reg'; return res.status(409).json({ errors: { [f]: 'This number is already registered' } }); }
    throw x;
  } finally { conn.release(); }
}));

/* ---------- files (images and PDFs): type, size and content are all checked ---------- */
const MAGIC = { 'application/pdf': b => b.slice(0, 4).toString() === '%PDF', 'image/png': b => b.slice(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])), 'image/jpeg': b => b[0] === 0xff && b[1] === 0xd8, 'image/gif': b => b.slice(0, 3).toString() === 'GIF', 'image/webp': b => b.slice(0, 4).toString() === 'RIFF' };
function parseFile(f, only) {
  if (!f) return {};
  const m = typeof f.data === 'string' && /^data:([\w\/+.-]+);base64,([A-Za-z0-9+\/=]+)$/.exec(f.data);
  if (!m || !MAGIC[m[1]] || (only && m[1] !== only)) return { err: only ? 'Only a PDF file is allowed' : 'Only PDF, PNG, JPG, GIF or WEBP files are allowed' };
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > 1e6) return { err: 'The file must be under 1 MB' };
  if (!MAGIC[m[1]](buf)) return { err: 'The file content does not match its type' };
  return { buf, type: m[1], name: String(f.name || 'file').replace(/[^\w. -]/g, '_').slice(0, 150) };
}
const send = (res, buf, type, name) => { res.set({ 'Content-Type': type, 'Content-Disposition': `inline; filename="${name.replace(/"/g, '')}"`, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, max-age=60' }); res.send(buf); };
app.get('/api/notices/:id/file', auth(), h(async (req, res) => { const [n] = await q('SELECT file_name, file_type, file_data FROM notices WHERE id = ? AND file_data IS NOT NULL', [+req.params.id]); if (!n) return res.status(404).end(); send(res, n.file_data, n.file_type, n.file_name); }));
app.get('/api/payments/:id/pdf', auth(), h(async (req, res) => {
  const [p] = await q('SELECT student_id, exam_form_name, exam_form_pdf FROM payments WHERE id = ? AND exam_form_pdf IS NOT NULL', [+req.params.id]);
  if (!p || (req.user.role === 'student' && p.student_id !== req.user.id)) return res.status(404).end();
  send(res, p.exam_form_pdf, 'application/pdf', p.exam_form_name);
}));

/* ---------- notices expire: removed from the database when their work is over ---------- */
const cleanup = () => q('DELETE FROM notices WHERE expires_on < ?', [today()]).catch(e => console.error('cleanup', e.message));
setInterval(cleanup, 3600e3); cleanup();

/* ---------- state for the screens ---------- */
app.get('/api/state', auth(), h(async (req, res) => {
  await cleanup();
  const admin = req.user.role === 'admin';
  const depts = (await q('SELECT id, name, is_common, needs_review FROM departments ORDER BY is_common, id')).map(d => ({ id: d.id, name: d.name, common: !!d.is_common, review: !!d.needs_review }));
  const papers = (await q('SELECT id, department_id d, semester sem, paper_type type, code, title, minor_slot slot, alt_group grp, is_practical prac, reg_fee reg, exam_fee exam FROM papers ORDER BY semester, id')).map(p => ({ ...p, prac: !!p.prac }));
  const windows = await q('SELECT id, reg_type type, semester sem, start_date start, end_date `end`, flat_fee flat FROM registration_windows ORDER BY id');
  const out = { role: req.user.role, depts, papers, windows };
  const pay = 'SELECT p.id, p.txn_id txn, s.college_roll roll, p.window_id win, w.reg_type type, w.semester sem, p.amount amt, p.payment_method method, DATE(p.paid_on) date, p.alt_group alt, (p.exam_form_name IS NOT NULL) hasPdf FROM payments p JOIN students s ON s.id = p.student_id JOIN registration_windows w ON w.id = p.window_id';
  let pays;
  if (admin) {
    out.me = { name: 'Administrator' };
    out.notices = (await q('SELECT id, kind, title, body, posted_on date, expires_on exp, file_name fname, file_type ftype, window_id wid FROM notices ORDER BY id')).map(n => ({ ...n, file: n.fname ? { name: n.fname, type: n.ftype } : null }));
    const minors = await q('SELECT student_id, minor_slot, department_id FROM student_minors'), mm = {};
    minors.forEach(m => (mm[m.student_id] ||= {})[m.minor_slot] = m.department_id);
    out.students = (await q('SELECT id, college_roll roll, name, cu_roll cu, reg_no reg, department_id dept, current_sem sem FROM students ORDER BY department_id, current_sem, college_roll')).map(s => ({ ...s, minors: mm[s.id] || {} }));
    pays = await q(pay + ' ORDER BY p.id');
  } else {
    const [me] = await q('SELECT id, college_roll roll, name, cu_roll cu, reg_no reg, department_id dept, current_sem sem FROM students WHERE id = ?', [req.user.id]);
    if (!me) return res.status(401).json({ error: 'Account not found' });
    me.minors = {}; (await q('SELECT minor_slot, department_id FROM student_minors WHERE student_id = ?', [me.id])).forEach(m => me.minors[m.minor_slot] = m.department_id);
    out.me = me;
    out.notices = (await q('SELECT n.id, n.kind, n.title, n.body, n.posted_on date, n.expires_on exp, n.file_name fname, n.file_type ftype, (r.notice_id IS NOT NULL) isread FROM notices n LEFT JOIN notice_reads r ON r.notice_id = n.id AND r.student_id = ? ORDER BY n.id', [me.id])).map(n => ({ ...n, read: !!n.isread, file: n.fname ? { name: n.fname, type: n.ftype } : null }));
    pays = await q(pay + ' WHERE p.student_id = ? ORDER BY p.id', [me.id]);
  }
  if (pays.length) {
    const items = await q('SELECT payment_id, paper_code c, paper_title t, department_name d, fee f FROM payment_items WHERE payment_id IN (?) ORDER BY id', [pays.map(p => p.id)]);
    pays.forEach(p => { p.hasPdf = !!p.hasPdf; p.items = items.filter(i => i.payment_id === p.id).map(({ payment_id, ...i }) => i); });
  }
  out.payments = pays;
  res.json(out);
}));
app.post('/api/notices/read', auth('student'), h(async (req, res) => { await q('INSERT IGNORE INTO notice_reads (student_id, notice_id) SELECT ?, id FROM notices', [req.user.id]); res.json({ ok: true }); }));

/* ---------- payment: the server works out the amount itself, the browser is never trusted ---------- */
const ORD = ['CC', 'MIN', 'SEC', 'IDC', 'AEC', 'CVAC', 'SI', 'DISS', 'DSC'];
async function quoteFor(stu, win, sel) {
  const P = await q('SELECT p.*, d.name dname, d.is_common FROM papers p JOIN departments d ON d.id = p.department_id WHERE p.semester = ?', [win.semester]);
  const slots = [...new Set(P.filter(p => p.paper_type === 'MIN').map(p => p.minor_slot))].sort(), minors = {};
  const L = P.filter(p => !p.alt_group && ((p.department_id === stu.department_id && ['CC', 'SEC', 'SI'].includes(p.paper_type)) || p.is_common));
  for (const sl of slots) {
    const did = +(sel.min || {})[sl], p = did !== stu.department_id && P.find(x => x.department_id === did && x.minor_slot === sl);
    if (!p) return { err: `Choose a valid minor subject for ${sl}` };
    L.push(p); minors[sl] = did;
  }
  const groups = [...new Set(P.filter(p => p.department_id === stu.department_id && p.alt_group).map(p => p.alt_group))];
  if (groups.length) { if (!groups.includes(sel.alt)) return { err: 'Choose Dissertation or Additional DSC papers' }; L.push(...P.filter(p => p.department_id === stu.department_id && p.alt_group === sel.alt)); }
  L.sort((a, b) => ORD.indexOf(a.paper_type) - ORD.indexOf(b.paper_type) || a.code.localeCompare(b.code, undefined, { numeric: true }));
  const items = L.map(p => ({ c: p.code, t: p.title, d: p.dname, f: win.reg_type === 'sem' ? p.reg_fee : p.exam_fee }));
  return { items, total: items.reduce((a, x) => a + x.f, 0), minors };
}
app.post('/api/pay', auth('student'), h(async (req, res) => {
  const { windowId, min = {}, alt = '', method, pdf } = req.body || {};
  if (!['UPI QR', 'Debit / Credit Card', 'Net Banking'].includes(method)) return res.status(400).json({ error: 'Choose a payment method' });
  const [stu] = await q('SELECT * FROM students WHERE id = ?', [req.user.id]), [win] = await q('SELECT * FROM registration_windows WHERE id = ?', [+windowId]);
  if (!stu || !win) return res.status(404).json({ error: 'Registration not found' });
  const t = today();
  if (t < win.start_date || t > win.end_date) return res.status(400).json({ error: 'This registration is not open right now' });
  if (win.semester !== (win.reg_type === 'sem' ? stu.current_sem + 1 : stu.current_sem)) return res.status(400).json({ error: 'This registration is not for your semester' });
  let qt = { items: [{ c: 'CU', t: 'CU registration fee', d: '', f: win.flat_fee }], total: win.flat_fee, minors: {} };
  if (win.reg_type !== 'cu') { qt = await quoteFor(stu, win, { min, alt }); if (qt.err) return res.status(400).json({ error: qt.err }); }
  let file = {};
  if (win.reg_type === 'exam') { file = parseFile(pdf, 'application/pdf'); if (!file.buf) return res.status(400).json({ error: file.err || 'Upload your exam form PDF before paying' }); }
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const txn = 'TXN' + Date.now().toString().slice(-8) + Math.floor(10 + Math.random() * 90);
    const [r] = await conn.query('INSERT INTO payments (txn_id,student_id,window_id,amount,payment_method,alt_group,exam_form_name,exam_form_pdf) VALUES (?,?,?,?,?,?,?,?)', [txn, stu.id, win.id, qt.total, method, win.reg_type === 'cu' ? null : (alt || null), file.name || null, file.buf || null]);
    await conn.query('INSERT INTO payment_items (payment_id,paper_code,paper_title,department_name,fee) VALUES ?', [qt.items.map(i => [r.insertId, i.c, i.t, i.d, i.f])]);
    const rows = Object.entries(qt.minors).map(([sl, d]) => [stu.id, sl, d]);
    if (rows.length) await conn.query('INSERT INTO student_minors (student_id,minor_slot,department_id) VALUES ? ON DUPLICATE KEY UPDATE department_id = VALUES(department_id)', [rows]);
    await conn.commit(); res.json({ id: r.insertId, txn });
  } catch (x) { await conn.rollback(); if (x.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'You have already paid for this' }); throw x; }
  finally { conn.release(); }
}));

/* ---------- admin ---------- */
app.post('/api/windows', auth('admin'), h(async (req, res) => {
  const b = req.body || {}, e = {}, sem = +b.sem;
  if (!['sem', 'exam', 'cu'].includes(b.type)) e.type = 'Choose the registration type';
  if (!Number.isInteger(sem) || sem < 1 || sem > 8) e.sem = 'Choose a semester 1 to 8';
  if (!isDate(b.start)) e.start = 'Choose the start date'; if (!isDate(b.end)) e.end = 'Choose the end date'; else if (isDate(b.start) && b.end < b.start) e.end = 'End date must be after the start date';
  if (b.type === 'cu' && !(Number.isInteger(+b.flat) && +b.flat >= 0 && +b.flat <= 100000)) e.flat = 'Enter the fee';
  if (Object.keys(e).length) return res.status(400).json({ errors: e });
  const T = { sem: 'Semester Registration', exam: 'CU Examination Fee', cu: 'CU Registration' };
  const win = await q('INSERT INTO registration_windows (reg_type,semester,start_date,end_date,flat_fee) VALUES (?,?,?,?,?)', [b.type, sem, b.start, b.end, b.type === 'cu' ? +b.flat : null]);
  await q('INSERT INTO notices (kind,title,body,posted_on,expires_on,window_id) VALUES (?,?,?,?,?,?)', ['fee', `${T[b.type]} - Semester ${sem}`, `Open from ${b.start} to ${b.end}. Pay online before the last date.`, today(), b.end, win.insertId]);
  res.json({ ok: true });
}));
app.patch('/api/papers/:id', auth('admin'), h(async (req, res) => {
  const [p] = await q('SELECT * FROM papers WHERE id = ?', [req.params.id]); if (!p) return res.status(404).json({ error: 'Paper not found' });
  const b = req.body || {}; let title = p.title, prac = p.is_practical, reg = p.reg_fee, exam = p.exam_fee;
  if ('title' in b) { title = String(b.title).trim(); if (title.length < 2 || title.length > 150) return res.status(400).json({ error: 'Paper name must be 2 to 150 characters' }); }
  if ('prac' in b) { prac = b.prac ? 1 : 0; if (prac !== p.is_practical) [reg, exam] = rule(p.paper_type, prac); }
  for (const k of ['reg', 'exam']) if (k in b) { const n = Number(b[k]); if (!Number.isInteger(n) || n < 0 || n > 100000) return res.status(400).json({ error: 'Enter a fee between 0 and 100000' }); if (k === 'reg') reg = n; else exam = n; }
  const kinds = []; if (prac !== p.is_practical) kinds.push('sem', 'exam'); else { if (reg !== p.reg_fee) kinds.push('sem'); if (exam !== p.exam_fee) kinds.push('exam'); }
  const end = kinds.length ? await liveEnd(p.semester, kinds) : null; if (end) return res.status(409).json({ error: lockMsg(p.semester, end) });
  await q('UPDATE papers SET title = ?, is_practical = ?, reg_fee = ?, exam_fee = ? WHERE id = ?', [title, prac, reg, exam, p.id]); res.json({ ok: true });
}));
app.delete('/api/papers/:id', auth('admin'), h(async (req, res) => {
  const [p] = await q('SELECT semester FROM papers WHERE id = ?', [req.params.id]); if (!p) return res.status(404).json({ error: 'Paper not found' });
  const end = await liveEnd(p.semester, ['sem', 'exam']); if (end) return res.status(409).json({ error: lockMsg(p.semester, end) });
  await q('DELETE FROM papers WHERE id = ?', [req.params.id]); res.json({ ok: true });
}));
app.post('/api/departments', auth('admin'), h(async (req, res) => {
  const name = String((req.body || {}).name || '').trim();
  if (name.length < 2 || name.length > 80) return res.status(400).json({ errors: { name: 'Enter a department name (2 to 80 characters)' } });
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const [r] = await conn.query('INSERT INTO departments (name, needs_review) VALUES (?, 1)', [name]);
    await conn.query('INSERT INTO papers (' + COLS + ') VALUES ?', [toRows(buildDept(r.insertId, name))]);   // fees are placed automatically
    await conn.commit(); res.json({ id: r.insertId });
  } catch (x) { await conn.rollback(); if (x.code === 'ER_DUP_ENTRY') return res.status(409).json({ errors: { name: 'This department already exists' } }); throw x; }
  finally { conn.release(); }
}));
app.post('/api/departments/:id/reviewed', auth('admin'), h(async (req, res) => { await q('UPDATE departments SET needs_review = 0 WHERE id = ?', [+req.params.id]); res.json({ ok: true }); }));
app.post('/api/notices', auth('admin'), h(async (req, res) => {
  const b = req.body || {}, e = {}, title = String(b.title || '').trim(), body = String(b.body || '').trim(), exp = b.exp || today(14);
  if (!title) e.title = 'Enter a title'; else if (title.length > 200) e.title = 'Title is too long';
  if (body.length > 2000) e.body = 'Message is too long';
  if (!['normal', 'fee'].includes(b.kind)) e.kind = 'Choose the notice type';
  if (!isDate(exp) || exp < today()) e.exp = 'Choose a date from today onwards';
  const f = parseFile(b.file); if (f.err) e.file = f.err;
  if (Object.keys(e).length) return res.status(400).json({ errors: e });
  await q('INSERT INTO notices (kind,title,body,file_name,file_type,file_data,posted_on,expires_on) VALUES (?,?,?,?,?,?,?,?)', [b.kind, title, body, f.name || null, f.type || null, f.buf || null, today(), exp]);
  res.json({ ok: true });
}));
/* ---------- cancelling things: the database must follow what the admin does on the website ---------- */
const inTx = async fn => { const conn = await db.getConnection(); try { await conn.beginTransaction(); const r = await fn(conn); await conn.commit(); return r; } catch (x) { await conn.rollback(); throw x; } finally { conn.release(); } };
// A registration nobody paid for is removed. If students already paid it is closed (receipts stay valid). Either way its fees unlock.
async function dropWindow(conn, wid) {
  const [pc] = await conn.query('SELECT COUNT(*) c FROM payments WHERE window_id = ?', [wid]);
  if (pc[0].c) { const y = today(-1); await conn.query('UPDATE registration_windows SET end_date = LEAST(end_date, CAST(? AS DATE)), start_date = LEAST(start_date, CAST(? AS DATE)) WHERE id = ?', [y, y, wid]); return 'closed'; }
  await conn.query('DELETE FROM registration_windows WHERE id = ?', [wid]); return 'removed';
}
app.delete('/api/notices/:id', auth('admin'), h(async (req, res) => {
  const id = +req.params.id, [n] = await q('SELECT id, window_id FROM notices WHERE id = ?', [id]); if (!n) return res.status(404).json({ error: 'Notice not found' });
  const how = await inTx(async conn => { const r = n.window_id ? await dropWindow(conn, n.window_id) : null; await conn.query('DELETE FROM notices WHERE id = ?', [id]); return r; });
  res.json({ ok: true, window: how });
}));
app.delete('/api/windows/:id', auth('admin'), h(async (req, res) => {
  const id = +req.params.id, [w] = await q('SELECT id FROM registration_windows WHERE id = ?', [id]); if (!w) return res.status(404).json({ error: 'Registration not found' });
  const how = await inTx(async conn => { const r = await dropWindow(conn, id); await conn.query('DELETE FROM notices WHERE window_id = ?', [id]); return r; });
  res.json({ ok: true, window: how });
}));
app.delete('/api/students/:id', auth('admin'), h(async (req, res) => {
  const id = +req.params.id, [st] = await q('SELECT id FROM students WHERE id = ?', [id]); if (!st) return res.status(404).json({ error: 'Student not found' });
  await inTx(async conn => { await conn.query('DELETE FROM payments WHERE student_id = ?', [id]); await conn.query('DELETE FROM students WHERE id = ?', [id]); });   // receipts, minors and read-marks go with the student
  res.json({ ok: true });
}));

// The logo: any file called logo.png / logo.jpg / logo.webp / logo.svg ... inside public (even logo.png.png) is served at /logo
const findLogo = () => { try { return fs.readdirSync(path.join(__dirname, 'public')).find(f => /^logo(\.(png|jpe?g|webp|gif|svg|ico))+$/i.test(f)); } catch (e) { return null; } };
app.get('/logo', (req, res) => { const f = findLogo(); if (!f) return res.status(404).end(); res.set('Cache-Control', 'no-cache'); res.sendFile(path.join(__dirname, 'public', f)); });
app.use(express.static(path.join(__dirname, 'public')));
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));
app.use((err, req, res, next) => { console.error(err); res.status(500).json({ error: 'Something went wrong. Please try again.' }); });
app.listen(PORT, () => {
  console.log(`Portal running at http://localhost:${PORT}`);
  const lg = findLogo(); console.log(lg ? `Logo found: public/${lg}` : 'No logo found. Save your logo inside the public folder as logo.png');
});