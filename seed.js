// Fills the database with the three departments, all papers, 5 sample students, registrations and notices.
//   npm run seed            (only when the database is empty)
//   npm run seed -- --reset (deletes everything first)
require('dotenv').config();
const bcrypt = require('bcryptjs'), db = require('./lib/db'), { buildDept, buildCommon, COLS, toRows } = require('./lib/structure');
const local = (n = 0) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
(async () => {
  const q = async (s, p) => (await db.query(s, p))[0];
  await require('./lib/migrate')(db);
  if (process.argv.includes('--reset')) {
    await q('SET FOREIGN_KEY_CHECKS=0');
    for (const t of ['notice_reads', 'notices', 'payment_items', 'payments', 'registration_windows', 'student_minors', 'students', 'admins', 'papers', 'departments']) await q('TRUNCATE TABLE ' + t);
    await q('SET FOREIGN_KEY_CHECKS=1');
  }
  if ((await q('SELECT id FROM departments LIMIT 1')).length) { console.log('Database already has data. Use: npm run seed -- --reset'); process.exit(0); }
  const ids = {};
  for (const n of ['Computer Science', 'Mathematics', 'Electronics']) { ids[n] = (await q('INSERT INTO departments (name) VALUES (?)', [n])).insertId; await q('INSERT INTO papers (' + COLS + ') VALUES ?', [toRows(buildDept(ids[n], n))]); }
  const cid = (await q('INSERT INTO departments (name,is_common) VALUES (?,1)', ['Common'])).insertId;
  await q('INSERT INTO papers (' + COLS + ') VALUES ?', [toRows(buildCommon(cid))]);
  const adminPass = process.env.ADMIN_PASSWORD || '';
  if (adminPass.length < 8) { console.error('Set ADMIN_PASSWORD (8+ characters) in .env first'); process.exit(1); }
  await q('INSERT INTO admins (username,password_hash) VALUES (?,?)', [process.env.ADMIN_USERNAME || 'admin', await bcrypt.hash(adminPass, 12)]);
  const hash = await bcrypt.hash('Pass@1234', 12), M = ids.Mathematics, E = ids.Electronics;
  const stu = [['Aritra Das', 'CS101', '220101001', '2022-0451', 3, M, E], ['Sneha Roy', 'CS102', '220101002', '2022-0452', 3, E, M], ['Rahul Sen', 'CS103', '220101003', '2022-0453', 4, M, M], ['Priya Ghosh', 'CS104', '220101004', '2022-0454', 5, E, M], ['Sourav Dey', 'CS105', '220101005', '2022-0455', 6, M, E]];
  for (const s of stu) {
    const id = (await q('INSERT INTO students (college_roll,password_hash,name,cu_roll,reg_no,department_id,current_sem) VALUES (?,?,?,?,?,?,?)', [s[1], hash, s[0], s[2], s[3], ids['Computer Science'], s[4]])).insertId;
    await q('INSERT INTO student_minors (student_id,minor_slot,department_id) VALUES (?,?,?),(?,?,?)', [id, 'M-1', s[5], id, 'M-2', s[6]]);
  }
  const T = { sem: 'Semester Registration', exam: 'CU Examination Fee', cu: 'CU Registration' };
  for (const [t, s] of [['sem', 4], ['sem', 5], ['sem', 6], ['sem', 7], ['exam', 3], ['exam', 4], ['exam', 5], ['exam', 6], ['cu', 3]]) {
    const w = await q('INSERT INTO registration_windows (reg_type,semester,start_date,end_date,flat_fee) VALUES (?,?,?,?,?)', [t, s, local(-2), local(14), t === 'cu' ? 600 : null]);
    await q('INSERT INTO notices (kind,title,body,posted_on,expires_on,window_id) VALUES (?,?,?,?,?,?)', ['fee', `${T[t]} - Semester ${s}`, `Open until ${local(14)}. Pay online before the last date.`, local(), local(14), w.insertId]);
  }
  await q('INSERT INTO notices (kind,title,body,posted_on,expires_on) VALUES (?,?,?,?,?)', ['normal', 'Welcome to the online registration portal', 'No more queues. Check this board for dates and pay your fees online.', local(), local(30)]);
  console.log('Done. Admin login:', process.env.ADMIN_USERNAME || 'admin', '| Student logins: CS101 to CS105, password Pass@1234');
  process.exit(0);
})().catch(e => { console.error(e.message); process.exit(1); });
