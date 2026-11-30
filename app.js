/* Registration Portal, browser side. All data comes from the server (MySQL) through /api. */
const TYPES = { sem: 'Semester Registration', exam: 'CU Examination Fee', cu: 'CU Registration' };
const TT = { CC: 'Core (DSC)', MIN: 'Minor', SEC: 'SEC', IDC: 'IDC', AEC: 'AEC', CVAC: 'CVAC', SI: 'Summer Internship', DISS: 'Dissertation', DSC: 'Additional DSC' }, ORD = Object.keys(TT);
const iso = (o = 0) => { const d = new Date(); d.setDate(d.getDate() + o); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const fmt = d => d ? new Date(String(d).slice(0, 10) + 'T00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
const rs = n => '\u20B9' + Number(n || 0).toLocaleString('en-IN');
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const $ = s => document.querySelector(s);
let S = null, PUB = [], lr = 'student', tab = 'home', MSG = null, FE = {}, W = null, PS = { min: {}, alt: '', pdf: null }, sy = { d: 0, sem: 1 }, pt = { t: 'sem', d: '' }, sf = { q: '', d: '', s: '' };
const F = { login: { id: '', pw: '' }, su: { name: '', roll: '', cu: '', reg: '', dept: '', sem: '', m1: '', m2: '', pw: '', pw2: '' }, nf: { title: '', body: '', kind: 'normal', exp: iso(14), file: null }, nd: { name: '' } };

async function api(m, u, b) {
  try {
    const r = await fetch(u, { method: m, headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'vct' }, body: b ? JSON.stringify(b) : undefined, credentials: 'same-origin' });
    let d = {}; try { d = await r.json(); } catch (e) { }
    if (r.status === 401 && S) { S = null; flash('err', d.error || 'Your session has ended. Please log in again.'); }
    return { ok: r.ok, status: r.status, d };
  } catch (e) { return { ok: false, status: 0, d: { error: 'Cannot reach the server. Check that it is running.' } }; }
}
const flash = (t, x) => { MSG = { t, x }; };
async function load() { const r = await api('GET', '/api/state'); if (r.ok) { S = r.d; if (S.role === 'admin' && !sy.d) sy.d = NC()[0].id; } return r.ok; }
async function init() { if (!(await load())) PUB = (await api('GET', '/api/public/departments')).d || []; render(); }
const NC = () => S.depts.filter(d => !d.common), comId = () => (S.depts.find(d => d.common) || {}).id, dn = id => ((S.depts.find(d => d.id == id)) || PUB.find(d => d.id == id) || {}).name || '';
let NAV = [];
const snap = () => ({ tab, lr, step: S && tab == 'new' && W ? W.step : 0 });
function pushNav() { NAV.push(snap()); history.pushState({ n: NAV.length }, ''); }
function popNav() { const s = NAV.pop(); if (!s) return; tab = s.tab; lr = s.lr; MSG = null; FE = {}; if (s.tab != 'new') W = null; else if (W && s.step) W.step = s.step; render(); }
window.addEventListener('popstate', popNav);
const go = t => { tab = t; MSG = null; FE = {}; W = null; render(); };
const goL = x => { lr = x; FE = {}; MSG = null; render(); };
const banner = () => MSG ? `<div class="al ${MSG.t} sticky" role="alert"><span>${esc(MSG.x)}</span><button class="x" aria-label="Dismiss" onclick="MSG=null;render()">&times;</button></div>` : '';
const err = k => FE[k] ? `<div class="fe" role="alert">${esc(FE[k])}</div>` : '';
const EYE = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
const EYEOFF = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.94 10.94 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';
function eye(b) { const i = b.previousElementSibling, show = i.type == 'password'; i.type = show ? 'text' : 'password'; b.innerHTML = show ? EYEOFF : EYE; const t = show ? 'Hide password' : 'Show password'; b.title = t; b.setAttribute('aria-label', t); }
const STAR = '<span class="star" title="Future feature: this will be filled automatically from a PDF uploaded by the admin">*</span>';
const FUT = t => `<p class="fut"><span class="star">*</span> Future feature: ${t}</p>`;
const fld = (o, k, label, type = 'text', x = '') => `<label for="${o}_${k}">${label}</label>${type == 'password' ? '<div class="pw">' : ''}<input id="${o}_${k}" type="${type}" class="${FE[o + '.' + k] ? 'bad' : ''}" value="${esc(F[o][k])}" oninput="F['${o}']['${k}']=this.value" ${x}>${type == 'password' ? `<button type="button" class="eye" title="Show password" aria-label="Show password" onclick="eye(this)">${EYE}</button></div>` : ''}${err(o + '.' + k)}`;
const sel = (o, k, label, opts) => `<label for="${o}_${k}">${label}</label><select id="${o}_${k}" class="${FE[o + '.' + k] ? 'bad' : ''}" onchange="F['${o}']['${k}']=this.value">${opts.map(a => `<option value="${a[0]}" ${String(F[o][k]) === String(a[0]) ? 'selected' : ''}>${esc(a[1])}</option>`).join('')}</select>${err(o + '.' + k)}`;
const setErrs = (o, e) => { FE = {}; Object.entries(e || {}).forEach(([k, v]) => FE[o + '.' + k] = v); };
const SEMS = [1, 2, 3, 4, 5, 6, 7, 8];

const regFor = (s, t) => S.windows.filter(r => r.type == t && (t == 'sem' ? r.sem == s.sem + 1 : r.sem == s.sem)).pop();
const liveWin = (sem, types) => S.windows.filter(r => r.sem == sem && types.includes(r.type) && stOf(r) == 'open').sort((x, y) => (x.end < y.end ? 1 : -1))[0];
const stOf = r => { const t = iso(); return t < r.start ? 'up' : t > r.end ? 'closed' : 'open'; };
const paidRec = (s, r) => S.payments.find(p => p.roll == s.roll && p.win == r.id);
const byType = L => [...L].sort((a, b) => ORD.indexOf(a.type) - ORD.indexOf(b.type) || a.code.localeCompare(b.code, undefined, { numeric: true }));
const slotsOf = sem => [...new Set(S.papers.filter(p => p.sem == sem && p.type == 'MIN').map(p => p.slot))].sort();
const grpsOf = (d, sem) => [...new Set(S.papers.filter(p => p.d == d && p.sem == sem && p.grp).map(p => p.grp))];
const minDepts = (s, sem, sl) => NC().filter(d => d.id != s.dept && S.papers.some(p => p.d == d.id && p.sem == sem && p.slot == sl));
function items(s, sem, sel) {
  const L = S.papers.filter(p => p.sem == sem && !p.grp && ((p.d == s.dept && ['CC', 'SEC', 'SI'].includes(p.type)) || p.d == comId()));
  slotsOf(sem).forEach(sl => { const p = S.papers.find(x => x.d == sel.min[sl] && x.sem == sem && x.slot == sl); if (p) L.push(p); });
  if (sel.alt) L.push(...S.papers.filter(p => p.d == s.dept && p.sem == sem && p.grp == sel.alt)); return L;
}
function quote(s, r, sel) {
  if (r.type == 'cu') return { L: [{ c: 'CU', t: 'CU registration fee', d: '', f: r.flat }], total: r.flat };
  const L = byType(items(s, r.sem, sel)).map(x => ({ c: x.code, t: x.title, d: dn(x.d), f: r.type == 'sem' ? x.reg : x.exam })); return { L, total: L.reduce((a, x) => a + x.f, 0) };
}
function defSel(s, sem) { const min = {}; slotsOf(sem).forEach(sl => { const d = s.minors[sl]; min[sl] = minDepts(s, sem, sl).some(x => x.id == d) ? d : ''; }); return { min, alt: grpsOf(s.dept, sem)[0] || '', pdf: null }; }

function render() {
  if (!(S && tab == 'new' && W && W.step > 1)) NAV = [];   // the back arrow exists only on inner pages
  const vk = S ? S.role + tab + (tab == 'new' && W ? W.step : '') : 'login' + lr, enter = vk !== render.vk; render.vk = vk;
  const un = S && S.role == 'student' ? S.notices.filter(n => !n.read).length : 0;
  const html = `<header>${NAV.length ? '<button class="back" onclick="history.back()" aria-label="Go back to the previous page" title="Back"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M12 19l-7-7 7-7"/></svg></button>' : ''}<div class="logo" title="ABC College"><span>A</span><img src="/logo" alt="College logo" onerror="this.remove()"></div><div><b>ABC College</b><small>Online Registration Portal</small></div><div class="sp"></div>${S ? `${S.role == 'student' ? `<button class="g sm" style="color:#fff;border-color:#fff6" onclick="bell()">&#128276; ${un ? un + ' new' : 'Notices'}</button><span class="chip">${esc(S.me.name)}</span>` : '<span class="chip">Administrator</span>'}<button class="y sm" onclick="logout()">Logout</button>` : ''}</header>
 <div class="wrap ${S ? '' : 'narrow'} ${enter ? 'enter' : ''}">${banner()}${!S ? loginV() : S.role == 'student' ? studentV() : adminV()}</div><footer><b>ABC College</b><small>&copy; ${new Date().getFullYear()} ABC College. All rights reserved.</small><small>Online Registration Portal | Secure portal. Payments are simulated in this prototype.</small></footer>`;
  const tpl = document.createElement('template'); tpl.innerHTML = html;
  const nh = tpl.content.querySelector('header'), nw = tpl.content.querySelector('.wrap'), nf = tpl.content.querySelector('footer'), tok = render.n = (render.n || 0) + 1;
  const after = () => {
    pwMeter(F.su.pw); clearTimeout(render.mt);
    if (MSG && MSG.t == 'ok') { const m = MSG; render.mt = setTimeout(() => { if (MSG !== m) return; const b = document.querySelector('.al.sticky'); if (b) { b.classList.add('out'); setTimeout(() => { if (MSG === m) { MSG = null; b.remove(); } }, 350); } }, 5000); }
  };
  const apply = () => {
    if (tok !== render.n) return;
    const app = $('#app'), ow = app.querySelector('.wrap');
    if (!ow) { app.innerHTML = html; render.hd = nh.outerHTML; render.ft = nf.outerHTML; after(); return; }
    if (render.hd !== nh.outerHTML) { app.querySelector('header').replaceWith(nh); render.hd = nh.outerHTML; }
    ow.className = nw.className; ow.innerHTML = nw.innerHTML;
    if (render.ft !== nf.outerHTML) { app.querySelector('footer').replaceWith(nf); render.ft = nf.outerHTML; }
    after();
  };
  if (enter && $('#app').firstChild && document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) document.startViewTransition(apply); else apply();
}
async function logout() { await api('POST', '/api/auth/logout'); NAV = []; S = null; tab = 'home'; lr = 'student'; FE = {}; MSG = null; F.login = { id: '', pw: '' }; PUB = (await api('GET', '/api/public/departments')).d || []; render(); }

/* ---------- login and new student ---------- */
function loginV() {
  const tabs = [['student', 'Student Login'], ['new', 'New Student'], ['admin', 'Admin Login']];
  return `<div class="card"><h2>Welcome</h2><p class="mut">Register for your semester and pay your fees online. No more queues.</p>
 <div class="tabs">${tabs.map(t => `<button class="${lr == t[0] ? 'on' : ''}" onclick="goL('${t[0]}')">${t[1]}</button>`).join('')}</div>${lr == 'new' ? signupV() : `<form onsubmit="doLogin(event)" novalidate>${err('login._') ? `<div class="al err" role="alert">${esc(FE['login._'])}</div>` : ''}${fld('login', 'id', lr == 'admin' ? 'Admin user ID' : 'College roll no.', 'text', 'autocomplete="username"')}${fld('login', 'pw', 'Password', 'password', 'autocomplete="current-password"')}<p style="margin-top:14px"><button class="y" style="width:100%">Login</button></p></form>
 <p class="mut" style="font-size:13px">${lr == 'student' ? 'First time here? Choose New Student to create your account.' : 'Administrator access only.'}</p>`}</div>`;
}
async function doLogin(e) {
  e.preventDefault(); FE = {}; const v = F.login; if (!v.id.trim()) FE['login.id'] = lr == 'admin' ? 'Enter your admin user ID' : 'Enter your college roll number'; if (!v.pw) FE['login.pw'] = 'Enter your password';
  if (Object.keys(FE).length) return render();
  const bt = e.submitter; if (bt) { bt.disabled = true; bt.textContent = 'Signing in...'; }
  const r = await api('POST', '/api/auth/login', { role: lr == 'admin' ? 'admin' : 'student', id: v.id, password: v.pw });
  if (!r.ok) { FE['login._'] = r.d.error || 'Login failed'; F.login.pw = ''; return render(); }
  NAV = []; F.login = { id: '', pw: '' }; await load(); tab = 'home'; MSG = null; render();
}
function signupV() {
  const D = [['', 'Choose department'], ...PUB.map(d => [d.id, d.name])], M = [['', 'None'], ...PUB.map(d => [d.id, d.name])];
  return `<form onsubmit="doSignup(event)" novalidate>${err('su._') ? `<div class="al err" role="alert">${esc(FE['su._'])}</div>` : ''}${fld('su', 'name', 'Full name' + STAR)}${fld('su', 'roll', 'College roll no. (your login ID)' + STAR)}<div class="row"><div>${fld('su', 'cu', 'CU roll no.' + STAR)}</div><div>${fld('su', 'reg', 'Registration no.' + STAR)}</div></div>
 <div class="row"><div>${sel('su', 'dept', 'Department', D)}</div><div>${sel('su', 'sem', 'Current semester', [['', 'Choose'], ...SEMS.map(n => [n, 'Semester ' + n])])}</div></div>
 <div class="row"><div>${sel('su', 'm1', 'Minor M-1 (optional)', M)}</div><div>${sel('su', 'm2', 'Minor M-2 (optional)', M)}</div></div>
 ${fld('su', 'pw', 'Create password (8+ characters, a letter and a number)', 'password', 'autocomplete="new-password"')}<div class="meter"><i id="pwm"></i></div><small id="pwt" class="mut"></small>${fld('su', 'pw2', 'Confirm password', 'password', 'autocomplete="new-password"')}<p style="margin-top:14px"><button class="y" style="width:100%">Create my account</button></p></form>${FUT('student details will be filled in automatically from the college records (a PDF uploaded by the admin and read through an API). Typing them is temporary.')}`;
}
function validSu() {
  const v = F.su, e = {};
  if (v.name.trim().length < 2) e.name = 'Enter your full name';
  if (!/^[A-Za-z0-9-]{3,20}$/.test(v.roll.trim())) e.roll = 'College roll: 3 to 20 letters, numbers or hyphens';
  if (!/^[A-Za-z0-9-]{5,20}$/.test(v.cu.trim())) e.cu = 'Enter your CU roll number';
  if (!/^[A-Za-z0-9\/-]{5,20}$/.test(v.reg.trim())) e.reg = 'Enter your registration number';
  if (!v.dept) e.dept = 'Choose your department'; if (!v.sem) e.sem = 'Choose your semester';
  if (v.m1 && v.m1 == v.dept) e.m1 = 'Minor cannot be your own department'; if (v.m2 && v.m2 == v.dept) e.m2 = 'Minor cannot be your own department';
  if (!/^(?=.*[A-Za-z])(?=.*\d).{8,64}$/.test(v.pw)) e.pw = 'At least 8 characters with a letter and a number';
  if (v.pw2 !== v.pw) e.pw2 = 'The passwords do not match'; return e;
}
async function doSignup(ev) {
  ev.preventDefault(); const e = validSu(); if (Object.keys(e).length) { setErrs('su', e); return render(); }
  const bt = ev.submitter; if (bt) { bt.disabled = true; bt.textContent = 'Creating account...'; }
  const r = await api('POST', '/api/auth/signup', F.su);
  if (!r.ok) { setErrs('su', r.d.errors); if (!r.d.errors) FE['su._'] = r.d.error || 'Could not create the account'; return render(); }
  F.login = { id: F.su.roll.trim(), pw: '' }; F.su = { name: '', roll: '', cu: '', reg: '', dept: '', sem: '', m1: '', m2: '', pw: '', pw2: '' }; lr = 'student'; FE = {}; flash('ok', 'Your account is ready. Log in with your college roll number and password.'); render();
}

/* ---------- notices ---------- */
function nHTML(x, adm, isNew) {
  const f = x.file;
  return `<div class="nt" style="${isNew ? 'background:rgba(255,194,51,.28)' : ''}"><div style="flex:1"><span class="b ${x.kind == 'fee' ? 'wait' : ''}">${x.kind == 'fee' ? 'Fee payment' : 'Notice'}</span> ${isNew ? '<span class="b new">NEW</span>' : ''} <b>${esc(x.title)}</b><br>${esc(x.body || '')}<small>Posted ${fmt(x.date)}${adm ? ' | removed automatically after ' + fmt(x.exp) : ''}</small>${f ? (f.type.startsWith('image') ? `<img src="/api/notices/${x.id}/file" alt="${esc(f.name)}">` : `<button class="g sm" onclick="viewU('/api/notices/${x.id}/file','${esc(f.name)}')">View PDF: ${esc(f.name)}</button>`) : ''}</div>${adm ? `<button class="x" onclick="delN(${x.id})">Delete</button>` : ''}</div>`;
}
const notices = adm => `<div class="card"><h3>Notice Board</h3>${[...S.notices].reverse().map(x => nHTML(x, adm, !adm && !x.read)).join('') || '<p class="mut">No notices right now.</p>'}</div>`;
async function bell() { modal(`<h3>Notices</h3>${[...S.notices].reverse().map(x => nHTML(x, false, !x.read)).join('') || '<p class="mut">No notices right now.</p>'}<p><button onclick="modal()">Close</button></p>`); await api('POST', '/api/notices/read'); S.notices.forEach(n => n.read = true); render(); }
function viewU(u, name) { modal(`<h3>${esc(name)}</h3><iframe src="${u}" title="${esc(name)}" style="width:100%;height:60vh;border:1px solid var(--bd);border-radius:8px"></iframe><p><button onclick="modal()">Close</button></p>`); }
function modal(h) {
  if (!h) { const o = $('#modal .ov'); if (o && !o.classList.contains('out')) { o.classList.add('out'); setTimeout(() => { if ($('#modal .ov') === o) $('#modal').innerHTML = ''; }, 190); } else if (!o) $('#modal').innerHTML = ''; return; }
  const had = !!$('#modal').firstChild; $('#modal').innerHTML = h ? `<div class="ov ${had ? 'still' : ''}" onclick="if(event.target==this)modal()"><div class="mb">${h}</div></div>` : '';
}
function delN(id) {
  const n = S.notices.find(x => x.id == id), np = n.wid ? S.payments.filter(p => p.win == n.wid).length : 0;
  modal(`<h3>Delete notice?</h3><p>${esc(n.title)}</p>${n.wid ? `<p class="mut">This notice announces a registration. Deleting it also ${np ? `closes that registration (${np} student(s) already paid; their receipts are kept)` : 'removes that registration'}, so the fees can be changed again.</p>` : ''}<button class="y" onclick="doDelN(${id})">Delete</button> <button class="g" onclick="modal()">Cancel</button>`);
}
async function doDelN(id) { const r = await api('DELETE', '/api/notices/' + id); modal(); flash(r.ok ? 'ok' : 'err', r.ok ? 'Notice deleted.' : r.d.error); await load(); render(); }
function regList() {
  const L = [...S.windows].reverse();
  return `<div class="card"><h3>Posted registrations</h3><p class="mut">Every registration announced so far. Cancel one to remove it and unlock its fees.</p><div class="tw"><table><tr><th>Type</th><th>Semester</th><th>Dates</th><th>Status</th><th>Paid</th><th></th></tr>${L.map(r => { const st = stOf(r), np = S.payments.filter(p => p.win == r.id).length; return `<tr><td>${TYPES[r.type]}</td><td>${r.sem}</td><td>${fmt(r.start)} to ${fmt(r.end)}</td><td><span class="b ${st == 'open' ? 'ok' : st == 'up' ? 'wait' : ''}">${st == 'open' ? 'Live' : st == 'up' ? 'Upcoming' : 'Ended'}</span></td><td>${np}</td><td><button class="x" onclick="delW(${r.id})">Cancel</button></td></tr>`; }).join('') || '<tr><td colspan="6">No registrations posted yet.</td></tr>'}</table></div></div>`;
}
function delW(id) {
  const r = S.windows.find(x => x.id == id), np = S.payments.filter(p => p.win == id).length;
  modal(`<h3>Cancel this registration?</h3><p>${TYPES[r.type]} (Semester ${r.sem})</p><p class="mut">${np ? `${np} student(s) have already paid, so it is closed now and their receipts are kept.` : 'No one has paid, so it is removed completely.'} Its notice is deleted and the fees can be changed again.</p><button class="y" onclick="doDelW(${id})">Yes, cancel it</button> <button class="g" onclick="modal()">Keep it</button>`);
}
async function doDelW(id) { const r = await api('DELETE', '/api/windows/' + id); modal(); flash(r.ok ? 'ok' : 'err', r.ok ? 'Registration cancelled.' : r.d.error); await load(); render(); }
function delS(id) {
  const s = S.students.find(x => x.id == id), np = S.payments.filter(p => p.roll == s.roll).length;
  modal(`<h3>Delete student?</h3><p><b>${esc(s.name)}</b> (${esc(s.roll)})</p><p class="mut">The account${np ? ` and ${np} payment record(s) with their receipts` : ''} will be permanently removed from the database. This cannot be undone.</p><button class="y" onclick="doDelS(${id})">Delete permanently</button> <button class="g" onclick="modal()">Cancel</button>`);
}
async function doDelS(id) { const r = await api('DELETE', '/api/students/' + id); modal(); flash(r.ok ? 'ok' : 'err', r.ok ? 'Student deleted.' : r.d.error); await load(); render(); }
function readF(inp, key, cb) {
  const f = inp.files[0]; if (!f) return; const bad = m => { FE[key] = m; inp.value = ''; render(); };
  if (!/^(application\/pdf|image\/(png|jpeg|gif|webp))$/.test(f.type)) return bad('Choose a PDF, PNG, JPG, GIF or WEBP file');
  if (f.size > 1e6) return bad('The file must be under 1 MB');
  const r = new FileReader(); r.onload = () => { delete FE[key]; cb({ name: f.name, type: f.type, data: r.result }); }; r.readAsDataURL(f);
}

/* ---------- student ---------- */
function studentV() {
  const s = S.me, due = [], un = S.notices.filter(n => !n.read).length;
  ['sem', 'exam', 'cu'].forEach(t => { const r = regFor(s, t); if (r && stOf(r) == 'open' && !paidRec(s, r)) due.push([t, r]); });
  const cards = ['sem', 'exam', 'cu'].map(t => {
    const r = regFor(s, t); let b, sub;
    if (!r) { b = '<span class="b">Not announced</span>'; sub = 'Waiting for the college notice'; } else { const p = paidRec(s, r), st = stOf(r); b = p ? '<span class="b ok">Paid</span>' : st == 'open' ? '<span class="b wait">Open - pay now</span>' : st == 'up' ? '<span class="b">Opens soon</span>' : '<span class="b bad">Closed</span>'; sub = `Semester ${r.sem} | ${fmt(r.start)} to ${fmt(r.end)}`; }
    return `<div class="card rc" onclick="openFee('${t}')"><h3>${TYPES[t]}</h3><p class="mut">${sub}</p>${b}</div>`;
  }).join('');
  const my = [...S.payments].reverse();
  return `${un ? `<div class="al info" role="alert"><span><b>${un} new notice${un > 1 ? 's' : ''}</b> from the college.</span><button class="y sm" onclick="bell()">Read now</button></div>` : ''}
 <div class="card"><p class="mut" style="margin:0">${greet()},</p><h2>${esc(s.name)}</h2><div class="chips"><span class="pill">Fees due now: <b>${due.length}</b></span><span class="pill">Payments made: <b>${S.payments.length}</b></span></div><div class="row"><div><span class="mut">College Roll</span><br><b>${esc(s.roll)}</b></div><div><span class="mut">CU Roll</span><br><b>${esc(s.cu)}</b></div><div><span class="mut">Registration No.</span><br><b>${esc(s.reg)}</b></div><div><span class="mut">Department</span><br><b>${esc(dn(s.dept))}</b></div><div><span class="mut">Semester</span><br><b>${s.sem}</b></div><div><span class="mut">Minors</span><br><b>${[...new Set(Object.values(s.minors))].map(dn).join(', ') || '-'}</b></div></div></div>
 ${due.length ? `<div class="card" style="border-color:var(--yel);border-width:2px"><h3>Fees to pay now</h3>${due.map(d => `<p style="margin:6px 0"><b>${TYPES[d[0]]}</b> (Semester ${d[1].sem}) until ${fmt(d[1].end)} <button class="y sm" onclick="openFee('${d[0]}')">Pay</button></p>`).join('')}</div>` : '<div class="card"><b>No fees due right now.</b></div>'}
 <div class="grid">${cards}</div><div style="height:14px"></div>${notices(false)}
 <div class="card"><h3>My Payments</h3>${my.length ? `<div class="tw"><table><tr><th>Txn</th><th>For</th><th>Amount</th><th>Date</th><th></th></tr>${my.map(p => `<tr><td>${p.txn}</td><td>${TYPES[p.type]} (Sem ${p.sem})</td><td>${rs(p.amt)}</td><td>${fmt(p.date)}</td><td><button class="g sm" onclick="receiptV(${p.id})">Receipt</button></td></tr>`).join('')}</table></div>` : '<p class="mut">No payments yet.</p>'}</div>`;
}
function openFee(t) {
  const s = S.me, r = regFor(s, t);
  if (!r) return modal(`<h3>${TYPES[t]}</h3><div class="al info">The college has not announced this for your semester yet. Please check the notice board.</div><button onclick="modal()">Close</button>`);
  PS = defSel(s, r.sem); FE = {}; feeV(t);
}
function feeV(t) {
  const s = S.me, r = regFor(s, t), p = paidRec(s, r), st = stOf(r); let sl = '', ok = true; const q = p ? { L: p.items, total: p.amt } : quote(s, r, PS);
  if (!p && t != 'cu') {
    const grp = grpsOf(s.dept, r.sem);
    sl = slotsOf(r.sem).map(k => { ok = ok && !!PS.min[k]; return `<label>Choose your minor (${k})</label><select onchange="PS.min['${k}']=this.value;feeV('${t}')"><option value="">Choose subject</option>${minDepts(s, r.sem, k).map(d => `<option value="${d.id}" ${PS.min[k] == d.id ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}</select>`; }).join('');
    if (grp.length) { ok = ok && !!PS.alt; sl += `<label>Choose one for this semester</label>${grp.map(g => `<label style="font-weight:400"><input type="radio" name="al" style="width:auto" ${PS.alt == g ? 'checked' : ''} onchange="PS.alt='${g}';feeV('${t}')"> ${g == 'DISS' ? 'Dissertation / Research Work' : 'Additional DSC papers'}</label>`).join('')}`; }
    if (t == 'exam') { ok = ok && !!PS.pdf; sl += `<label>Upload your CU exam form (PDF) before paying</label><input type="file" accept="application/pdf" onchange="readF(this,'pdf',f=>{PS.pdf=f;feeV('exam')})">${PS.pdf ? `<small class="mut">Attached: ${esc(PS.pdf.name)}</small>` : ''}${err('pdf')}`; }
  }
  modal(`<h3>${TYPES[t]}</h3><p class="mut">Semester ${r.sem} | ${fmt(r.start)} to ${fmt(r.end)}</p>${sl}<table style="margin-top:10px">${q.L.map(x => `<tr><td><span class="pill">${esc(x.c)}</span> ${esc(x.t)} <small class="mut">${esc(x.d)}</small></td><td style="text-align:right">${rs(x.f)}</td></tr>`).join('')}</table>
 <div class="tot"><span>Total</span><span>${rs(q.total)}</span></div><p style="margin-top:14px">${p ? `<span class="b ok">Paid on ${fmt(p.date)}</span> <button class="g" onclick="receiptV(${p.id})">Receipt</button>` : st == 'open' ? `<button class="y" ${ok ? '' : 'disabled style="opacity:.5"'} onclick="payV(${r.id})">Proceed to Pay</button>${ok ? '' : ' <span class="mut">Complete the choices above to continue</span>'}` : `<span class="b bad">${st == 'up' ? 'Not started yet' : 'Window closed'}</span>`} <button class="g" onclick="modal()">Close</button></p>`);
}
function qr(k) {
  let h = 0; for (const c of k) h = (h * 31 + c.charCodeAt(0)) >>> 0; const N = 25; let o = '';
  const fin = (x, y, ox, oy) => { const a = x - ox, b = y - oy; if (a < 0 || b < 0 || a > 6 || b > 6) return null; return a == 0 || a == 6 || b == 0 || b == 6 || (a >= 2 && a <= 4 && b >= 2 && b <= 4); };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let v = fin(x, y, 0, 0); if (v === null) v = fin(x, y, 18, 0); if (v === null) v = fin(x, y, 0, 18); if (v === null) { if ((x < 8 && y < 8) || (x > 16 && y < 8) || (x < 8 && y > 16)) v = false; else { h = (h * 1664525 + 1013904223) >>> 0; v = (h >>> 16) % 2 == 0; } } if (v) o += `<rect x="${x}" y="${y}" width="1" height="1"/>`; }
  return `<svg viewBox="-2 -2 29 29" width="190" height="190" style="background:#fff;border-radius:8px"><g fill="#000">${o}</g></svg>`;
}
function payV(id) {
  const s = S.me, r = S.windows.find(x => x.id == id), q = quote(s, r, PS);
  modal(`<h3>Pay ${rs(q.total)}</h3><p class="mut">${TYPES[r.type]} | Semester ${r.sem}</p><div id="perr"></div><label>Payment method</label><select id="pm"><option>UPI QR</option><option>Debit / Credit Card</option><option>Net Banking</option></select>
 <div style="text-align:center;margin:14px 0">${qr(s.roll + r.id + q.total)}<p class="mut" style="font-size:13px">Scan with any UPI app<br>Pay to: <b>abc.college@upi</b> (simulated)</p></div><button class="y" id="pbtn" onclick="confirmPay(${id})">I have paid (simulate success)</button> <button class="g" onclick="feeV('${r.type}')">Back</button>`);
}
async function confirmPay(id) {
  const b = $('#pbtn'); b.disabled = true; b.textContent = 'Processing...';
  const r = await api('POST', '/api/pay', { windowId: id, min: PS.min, alt: PS.alt, pdf: PS.pdf, method: $('#pm').value });
  if (!r.ok) { if (!S) return render(); b.disabled = false; b.textContent = 'I have paid (simulate success)'; $('#perr').innerHTML = `<div class="al err" role="alert">${esc(r.d.error || 'Payment failed. Please try again.')}</div>`; return; }
  await load(); render(); receiptV(r.d.id);
}
function receiptV(id) {
  const p = S.payments.find(x => x.id == id), s = S.role == 'student' ? S.me : S.students.find(x => x.roll == p.roll), R = (a, b) => `<tr><td class="mut">${a}</td><td><b>${esc(b)}</b></td></tr>`;
  modal(`<div class="rcpt"><div class="stamp">PAID</div><img class="rlogo" src="/logo" alt="" onerror="this.remove()"><h3 style="text-align:center;margin:0">ABC College</h3><p style="text-align:center" class="mut">Fee Receipt</p><table>${R('Student', s.name)}${R('College Roll', s.roll)}${R('CU Roll', s.cu)}${R('Registration No.', s.reg)}${R('Department', dn(s.dept))}${R('Semester (now)', s.sem)}${R('Payment for', TYPES[p.type] + ' (Semester ' + p.sem + ')')}${R('Transaction', p.txn + ' | ' + p.method)}${R('Date', fmt(p.date))}</table>
 <table style="margin-top:8px"><tr><th>Paper</th><th style="text-align:right">Fee</th></tr>${p.items.map(x => `<tr><td>${esc(x.c)} ${esc(x.t)}</td><td style="text-align:right">${rs(x.f)}</td></tr>`).join('')}</table><div class="tot"><span>Total paid</span><span>${rs(p.amt)}</span></div></div>
 <p class="noprint" style="margin-top:12px"><button class="y" onclick="window.print()">Download receipt (PDF)</button> <button class="g" onclick="modal()">Close</button></p><p class="mut noprint" style="font-size:12px">In the print window choose Save as PDF.</p>`);
}

/* ---------- admin ---------- */
function adminV() {
  const tabs = [['home', 'Home'], ['new', 'New Registration Notice'], ['syl', 'Syllabus & Fees'], ['pay', 'Payments'], ['stu', 'Students']];
  return `<div class="tabs">${tabs.map(t => `<button class="${tab == t[0] ? 'on' : ''}" onclick="go('${t[0]}')">${t[1]}</button>`).join('')}</div>${{ home: aHome, new: aNew, syl: aSyl, pay: aPay, stu: aStu }[tab]()}`;
}
function aHome() {
  const rv = S.depts.filter(d => d.review), tot = S.payments.reduce((a, p) => a + p.amt, 0);
  return `${rv.map(d => `<div class="al info" role="alert"><span><b>Review the fees:</b> prices for ${esc(d.name)} were placed automatically. Check them in Syllabus & Fees.</span><button class="y sm" onclick="reviewD(${d.id})">Review</button></div>`).join('')}
 <div class="grid"><div class="card"><div class="stat">${S.students.length}</div>Students</div><div class="card"><div class="stat">${S.papers.length}</div>Papers</div><div class="card"><div class="stat">${S.payments.length}</div>Payments</div><div class="card"><div class="stat">${rs(tot)}</div>Collected</div></div>
 <div class="card"><h3>Post a notice</h3><form onsubmit="postN(event)" novalidate><div class="row"><div>${fld('nf', 'title', 'Title')}</div><div>${sel('nf', 'kind', 'Type', [['normal', 'Normal notice'], ['fee', 'Fee payment notice']])}</div></div>${fld('nf', 'body', 'Message (optional)')}
 <div class="row"><div>${fld('nf', 'exp', 'Remove automatically after', 'date')}</div><div><label>Attach image or PDF (optional, under 1 MB)</label><input type="file" accept="image/*,application/pdf" class="${FE['nf.file'] ? 'bad' : ''}" onchange="readF(this,'nf.file',f=>F.nf.file=f)">${F.nf.file ? `<small class="mut">Attached: ${esc(F.nf.file.name)}</small>` : ''}${err('nf.file')}</div></div><p><button class="y">Post notice</button></p></form></div>${notices(true)}${recentPay()}`;
}
async function reviewD(id) { await api('POST', `/api/departments/${id}/reviewed`); await load(); sy.d = id; sy.sem = 1; tab = 'syl'; MSG = null; render(); }
async function postN(e) {
  e.preventDefault(); FE = {}; if (!F.nf.title.trim()) { FE['nf.title'] = 'Enter a title for the notice'; return render(); }
  const r = await api('POST', '/api/notices', F.nf); if (!r.ok) { setErrs('nf', r.d.errors); if (!r.d.errors) flash('err', r.d.error); return render(); }
  F.nf = { title: '', body: '', kind: 'normal', exp: iso(14), file: null }; flash('ok', 'Notice posted. Students are notified on their dashboard.'); await load(); render();
}
function sync() { if (!W) return; if ($('#w_sem')) { W.sem = +$('#w_sem').value; W.start = $('#w_s').value; W.end = $('#w_e').value; } if ($('#cuf')) W.flat = $('#cuf').value; }
const HINT = t => t == 'sem' ? 'Semester = the semester students are moving UP to (choose 3 for students now in Semester 2).' : 'Semester = the current semester of the students.';
function selT(el, t) { sync(); W.type = t; document.querySelectorAll('.opt').forEach(o => o.classList.toggle('on', o === el)); const h = $('#whint'); if (h) h.textContent = HINT(t); }
function aNew() {
  if (!W) W = { step: 1, type: 'sem', sem: 4, start: iso(), end: iso(14), flat: 600 };
  const bar = `<div class="step"><span class="on"></span><span class="${W.step > 1 ? 'on' : ''}"></span></div>`;
  if (W.step == 1) return `<div class="card"><h3>New Registration Notice</h3><p class="mut">Step 1 of 2: choose what and when</p>${bar}<div class="grid">${Object.keys(TYPES).map(t => `<div class="opt ${W.type == t ? 'on' : ''}" onclick="selT(this,'${t}')"><b>${TYPES[t]}</b></div>`).join('')}</div>
 <div class="row"><div><label>Semester</label><select id="w_sem">${SEMS.map(n => `<option ${W.sem == n ? 'selected' : ''}>${n}</option>`).join('')}</select></div><div><label>Starts on</label><input type="date" id="w_s" value="${W.start}" class="${FE.start ? 'bad' : ''}">${err('start')}</div><div><label>Ends on</label><input type="date" id="w_e" value="${W.end}" class="${FE.end ? 'bad' : ''}">${err('end')}</div></div>
 <p class="mut" id="whint" style="font-size:13px;margin-top:12px">${HINT(W.type)}</p><p><button class="y" onclick="sync();FE={};if(!W.start)FE.start='Choose the start date';if(!W.end)FE.end='Choose the end date';else if(W.end<W.start)FE.end='End date must be after the start date';if(Object.keys(FE).length)return render();pushNav();W.step=2;render()">Next: check fees</button></p></div>${regList()}`;
  const k = W.type == 'exam' ? 'exam' : 'reg'; let body; const lockW = W.type != 'cu' ? liveWin(W.sem, [W.type]) : null;
  if (W.type == 'cu') body = `<label>CU registration fee (same for all students)</label><input id="cuf" type="number" min="0" value="${esc(W.flat)}" class="${FE.flat ? 'bad' : ''}">${err('flat')}`;
  else body = `${lockW ? `<div class="al info" role="alert"><span><b>Fees are locked.</b> The ${TYPES[W.type]} for Semester ${W.sem} is live until ${fmt(lockW.end)}. Fees can be changed after it ends.</span></div>` : ''}<p class="mut">${W.type == 'sem' ? 'Registration' : 'Exam'} fee of every paper in Semester ${W.sem}. A changed fee is saved to the database immediately.</p><div class="tw"><table>${S.depts.map(d => { const L = byType(S.papers.filter(p => p.d == d.id && p.sem == W.sem)); return L.length ? `<tr><th colspan="2">${d.common ? 'College-wide' : esc(d.name)}</th></tr>` + L.map(p => `<tr><td>${esc(p.code)} ${esc(p.title)}</td><td><input type="number" min="0" style="width:90px" value="${p[k]}" ${lockW ? 'disabled' : ''} onchange="setF('${p.id}','${k}',this.value)"></td></tr>`).join('') : ''; }).join('')}</table></div>`;
  return `<div class="card"><h3>New Registration Notice</h3><p class="mut"><b>Step 2 of 2:</b> Fees for ${TYPES[W.type]} (Sem ${W.sem}) ${STAR}</p>${bar}<p class="mut">${fmt(W.start)} to ${fmt(W.end)}</p>${body}${W.type == 'cu' ? '' : FUT('fees can also be filled in automatically from an uploaded PDF instead of typing them by hand.')}<p><button class="g" onclick="sync();history.back()">Back</button> <button class="y" onclick="postReg()">Post and notify students</button></p></div>`;
}
async function postReg() {
  sync(); FE = {}; if (W.type == 'cu' && (W.flat === '' || !(+W.flat >= 0))) { FE.flat = 'Enter the fee'; return render(); }
  const r = await api('POST', '/api/windows', { type: W.type, sem: W.sem, start: W.start, end: W.end, flat: W.flat }); if (!r.ok) { setErrs('', r.d.errors); W.step = 1; if (!r.d.errors) flash('err', r.d.error); return render(); }
  W = null; tab = 'home'; flash('ok', 'Registration posted. Students are notified.'); await load(); render();
}
async function setF(id, k, v) {
  const n = Number(v); if (v === '' || !Number.isInteger(n) || n < 0 || n > 100000) { flash('err', 'Enter a whole-rupee fee between 0 and 100000.'); return render(); }
  S.papers.find(x => x.id == id)[k] = n; const r = await api('PATCH', '/api/papers/' + id, { [k]: n }); flash(r.ok ? 'ok' : 'err', r.ok ? 'Fee saved.' : r.d.error); if (!r.ok) await load(); render();
}
async function setP(id, k, v) { const r = await api('PATCH', '/api/papers/' + id, { [k]: v }); flash(r.ok ? 'ok' : 'err', r.ok ? (k == 'prac' ? 'Saved. Fees were reset by the practical rule.' : 'Saved.') : r.d.error); await load(); render(); }
function delP(id) { const p = S.papers.find(x => x.id == id); modal(`<h3>Delete paper?</h3><p>${esc(p.title)} (${esc(p.code)}, Semester ${p.sem})</p><p class="mut">Old receipts are not affected.</p><button class="y" onclick="doDelP('${id}')">Delete</button> <button class="g" onclick="modal()">Cancel</button>`); }
async function doDelP(id) { const r = await api('DELETE', '/api/papers/' + id); modal(); flash(r.ok ? 'ok' : 'err', r.ok ? 'Paper deleted.' : r.d.error); await load(); render(); }
function aSyl() {
  const sem = sy.sem, L = byType(S.papers.filter(p => p.d == sy.d && p.sem == sem)), lkS = liveWin(sem, ['sem']), lkE = liveWin(sem, ['exam']), lk = lkS || lkE;
  const lockBanner = lk ? `<div class="al info" role="alert"><span><b>Fees are locked for Semester ${sem}.</b> A registration for this semester is live until ${fmt(lk.end)}, so fees, the practical option and Delete are locked. You can change them after it ends. Paper names can still be edited.</span></div>` : '';
  return `<div class="card"><h3>Syllabus and Fee Structure ${STAR}</h3><p class="mut">Change any paper name or fee. Every change is saved to the database immediately.</p>${FUT('the fee structure and paper details can also be updated automatically from an uploaded PDF, instead of typing them by hand.')}${lockBanner}<div class="row"><select aria-label="Department" onchange="sy.d=+this.value;render()">${S.depts.map(d => `<option value="${d.id}" ${sy.d == d.id ? 'selected' : ''}>${d.common ? 'College-wide (AEC, IDC, CVAC)' : esc(d.name)}</option>`).join('')}</select>
 <select aria-label="Semester" onchange="sy.sem=+this.value;render()">${SEMS.map(n => `<option value="${n}" ${sem == n ? 'selected' : ''}>Semester ${n}</option>`).join('')}</select></div></div>
 <div class="card"><div class="tw"><table><tr><th>Code</th><th>Paper</th><th>Type</th><th>Practical</th><th>Reg fee</th><th>Exam fee</th><th></th></tr>${L.map(p => `<tr><td>${esc(p.code)}</td><td><input value="${esc(p.title)}" style="min-width:210px" onchange="setP('${p.id}','title',this.value)"></td><td>${TT[p.type]}</td><td><input type="checkbox" style="width:auto" ${p.prac ? 'checked' : ''} ${lk ? 'disabled' : ''} onchange="setP('${p.id}','prac',this.checked)"></td>
 <td><input type="number" min="0" style="width:80px" value="${p.reg}" ${lkS ? 'disabled' : ''} onchange="setF('${p.id}','reg',this.value)"></td><td><input type="number" min="0" style="width:80px" value="${p.exam}" ${lkE ? 'disabled' : ''} onchange="setF('${p.id}','exam',this.value)"></td><td><button class="x" ${lk ? 'disabled' : ''} onclick="delP('${p.id}')">Delete</button></td></tr>`).join('') || '<tr><td colspan="7">No papers in this semester.</td></tr>'}</table></div></div>
 <div class="card"><h3>Add a department ${STAR}</h3><p class="mut">The full course structure is created with fees placed automatically. You will get a reminder to review them.</p>${FUT('departments and their papers can also be created automatically from an uploaded PDF.')}<form onsubmit="addD(event)" novalidate><div class="row"><div>${fld('nd', 'name', 'Department name')}</div></div><button class="y">Add department</button></form></div>`;
}
async function addD(e) {
  e.preventDefault(); FE = {}; if (F.nd.name.trim().length < 2) { FE['nd.name'] = 'Enter a department name'; return render(); }
  const r = await api('POST', '/api/departments', { name: F.nd.name }); if (!r.ok) { setErrs('nd', r.d.errors); if (!r.d.errors) flash('err', r.d.error); return render(); }
  F.nd.name = ''; sy.d = r.d.id; sy.sem = 1; flash('ok', 'Department added. Please review the automatic fees.'); await load(); render();
}
function aPay() {
  const rows = S.students.filter(s => !pt.d || s.dept == pt.d).map(s => { const r = regFor(s, pt.t); return { s, r, p: r && paidRec(s, r) }; }), paid = rows.filter(x => x.p).length;
  return `<div class="card"><h3>Payments</h3><div class="row"><select aria-label="Type" onchange="pt.t=this.value;render()">${Object.keys(TYPES).map(t => `<option value="${t}" ${pt.t == t ? 'selected' : ''}>${TYPES[t]}</option>`).join('')}</select><select aria-label="Department" onchange="pt.d=this.value;render()"><option value="">All departments</option>${NC().map(d => `<option value="${d.id}" ${pt.d == d.id ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}</select></div><p><b>${paid} of ${rows.length}</b> students have paid. <button class="g sm" style="margin-left:8px" onclick="expPay()">Download CSV</button></p>
 <div class="tw"><table><tr><th>Name</th><th>Roll</th><th>Dept</th><th>Sem</th><th>Status</th><th>Amount</th><th></th></tr>${rows.map(x => `<tr><td>${esc(x.s.name)}</td><td>${esc(x.s.roll)}</td><td>${esc(dn(x.s.dept))}</td><td>${x.s.sem}</td><td>${x.p ? '<span class="b ok">Paid</span>' : x.r ? '<span class="b wait">Pending</span>' : '<span class="b">No window</span>'}</td><td>${x.p ? rs(x.p.amt) : '-'}</td><td>${x.p ? `<button class="g sm" onclick="receiptV(${x.p.id})">Receipt</button> ${x.p.hasPdf ? `<button class="g sm" onclick="viewU('/api/payments/${x.p.id}/pdf','Exam form')">Exam PDF</button>` : ''}` : ''}</td></tr>`).join('') || '<tr><td colspan="7">No students match.</td></tr>'}</table></div></div>`;
}
function aStu() {
  const L = S.students.filter(s => (!sf.d || s.dept == sf.d) && (!sf.s || s.sem == sf.s) && (!sf.q || (s.name + s.roll).toLowerCase().includes(sf.q.toLowerCase())));
  return `<div class="card"><h3>Students ${STAR}</h3><p class="mut">New students create their own account from the home page and appear here under their department and semester.</p>${FUT('student details will be added and updated here automatically from a PDF uploaded by the admin (read through an API).')}<p><button class="g sm" onclick="expStu()">Download CSV</button></p>
 <div class="chips">${NC().map(d => `<span class="pill">${esc(d.name)}: <b>${S.students.filter(s => s.dept == d.id).length}</b></span>`).join('')}</div>
 <div class="row"><input placeholder="Search name or roll" value="${esc(sf.q)}" oninput="sf.q=this.value;stuList()"><select aria-label="Department" onchange="sf.d=this.value;stuList()"><option value="">All departments</option>${NC().map(d => `<option value="${d.id}" ${sf.d == d.id ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}</select><select aria-label="Semester" onchange="sf.s=this.value;stuList()"><option value="">All semesters</option>${SEMS.map(n => `<option value="${n}" ${sf.s == n ? 'selected' : ''}>Semester ${n}</option>`).join('')}</select></div><div id="lst" style="margin-top:10px">${stuTable(L)}</div></div>`;
}
const stuTable = L => `<p class="mut">Showing ${L.length} of ${S.students.length} students</p><div class="tw"><table><tr><th>Name</th><th>College Roll</th><th>CU Roll</th><th>Reg No.</th><th>Department</th><th>Sem</th><th>Minors</th><th></th></tr>${L.map(s => `<tr><td>${esc(s.name)}</td><td>${esc(s.roll)}</td><td>${esc(s.cu)}</td><td>${esc(s.reg)}</td><td>${esc(dn(s.dept))}</td><td>${s.sem}</td><td>${[...new Set(Object.values(s.minors))].map(dn).join(', ') || '-'}</td><td><button class="x" onclick="delS(${s.id})">Delete</button></td></tr>`).join('') || '<tr><td colspan="8">No students match.</td></tr>'}</table></div>`;
function stuList() { const L = S.students.filter(s => (!sf.d || s.dept == sf.d) && (!sf.s || s.sem == sf.s) && (!sf.q || (s.name + s.roll).toLowerCase().includes(sf.q.toLowerCase()))); $('#lst').innerHTML = stuTable(L); }
const greet = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };
function pwMeter(v) {
  const m = $('#pwm'), t = $('#pwt'); if (!m) return; v = v || '';
  let sc = 0; if (v.length >= 8) sc++; if (v.length >= 12) sc++; if (/[a-z]/.test(v) && /[A-Z]/.test(v)) sc++; if (/\d/.test(v)) sc++; if (/[^A-Za-z0-9]/.test(v)) sc++;
  const lv = !v ? 0 : sc <= 2 ? 1 : sc <= 3 ? 2 : 3;
  m.style.width = [0, 33, 66, 100][lv] + '%'; m.className = ['', 'weak', 'mid', 'strong'][lv]; t.textContent = ['', 'Weak password', 'Okay password', 'Strong password'][lv];
}
document.addEventListener('input', e => { if (e.target.id == 'su_pw') pwMeter(e.target.value); });
function recentPay() {
  const L = [...S.payments].reverse().slice(0, 6);
  return `<div class="card"><h3>Recent payments</h3>${L.length ? `<div class="tw"><table><tr><th>Student</th><th>For</th><th>Amount</th><th>Date</th><th></th></tr>${L.map(p => { const st = S.students.find(x => x.roll == p.roll) || { name: p.roll }; return `<tr><td>${esc(st.name)}</td><td>${TYPES[p.type]} (Sem ${p.sem})</td><td>${rs(p.amt)}</td><td>${fmt(p.date)}</td><td><button class="g sm" onclick="receiptV(${p.id})">Receipt</button></td></tr>`; }).join('')}</table></div>` : '<p class="mut">No payments yet.</p>'}</div>`;
}
function csv(name, rows) {   // values that start with = + - @ are neutralised so Excel cannot run them as formulas
  const safe = v => { v = String(v ?? ''); return /^[=+\-@\t\r]/.test(v) ? "'" + v : v; };
  const t = rows.map(r => r.map(c => '"' + safe(c).replace(/"/g, '""') + '"').join(',')).join('\r\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + t], { type: 'text/csv;charset=utf-8' })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function expPay() {
  const rows = S.students.filter(s => !pt.d || s.dept == pt.d).map(s => { const r = regFor(s, pt.t), p = r && paidRec(s, r); return [s.name, s.roll, s.cu, s.reg, dn(s.dept), s.sem, p ? 'Paid' : r ? 'Pending' : 'No window', p ? p.amt : '', p ? p.txn : '', p ? p.date : '']; });
  csv('payments-' + pt.t + '-' + iso() + '.csv', [['Name', 'College Roll', 'CU Roll', 'Reg No', 'Department', 'Semester', 'Status', 'Amount', 'Transaction', 'Date'], ...rows]);
}
function expStu() {
  const L = S.students.filter(s => (!sf.d || s.dept == sf.d) && (!sf.s || s.sem == sf.s) && (!sf.q || (s.name + s.roll).toLowerCase().includes(sf.q.toLowerCase())));
  csv('students-' + iso() + '.csv', [['Name', 'College Roll', 'CU Roll', 'Reg No', 'Department', 'Semester', 'Minors'], ...L.map(s => [s.name, s.roll, s.cu, s.reg, dn(s.dept), s.sem, [...new Set(Object.values(s.minors))].map(dn).join(', ')])]);
}
init();