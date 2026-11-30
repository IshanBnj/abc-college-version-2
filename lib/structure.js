// CU course structure (CCF) and the automatic fee rule.
const STRUCT = [
  { cc: [1], m: ['M-1'], sec: [1] }, { cc: [2], m: ['M-1'], sec: [2] }, { cc: [3, 4], m: ['M-2'], sec: [3] },
  { cc: [5, 6, 7, 8], m: ['M-2'] }, { cc: [9, 10, 11, 12], m: ['M-1', 'M-2'] }, { cc: [13, 14, 15], m: ['M-1', 'M-2'], si: 1 },
  { cc: [16, 17, 18, 19], alt: [['DISS', ['DISS']], ['DSC', ['DSC-1']]] }, { cc: [20, 21, 22], alt: [['DISS', ['DISS']], ['DSC', ['DSC-2', 'DSC-3']]] }
];
const PRAC = ['CC-12', 'CC-17'];                    // practical papers (P column of the CU table)
const TI = {
  'Computer Science': { cc: 'Programming in C,Discrete Mathematics,Data Structures,Computer Organisation,Operating Systems,Database Management,Object Oriented Programming,Design and Analysis of Algorithms,Computer Networks,Theory of Computation,Software Engineering,Web Technologies,Artificial Intelligence,Compiler Design,Computer Graphics,Machine Learning,Data Mining,Cryptography,Cloud Computing,Distributed Systems,Big Data Analytics,Information Retrieval', mn: 'Intro to Programming,Web Basics,Data Structures Basics,Database Basics,Python for Science,Networks Basics,Software Basics,Intro to AI', sec: 'HTML & Web Design,Python Programming,Data Analysis Lab' },
  Mathematics: { cc: 'Calculus,Algebra,Real Analysis I,Differential Equations,Linear Algebra,Probability,Group Theory,Numerical Methods,Complex Analysis,Ring Theory,Real Analysis II,Mechanics,Topology,Metric Spaces,Mathematical Statistics,Operations Research,Functional Analysis,Graph Theory,Number Theory,Differential Geometry,Fluid Dynamics,Mathematical Modelling', mn: 'Calculus Basics,Algebra Basics,Differential Equations Basics,Statistics Basics,Linear Algebra Basics,Numerical Methods Basics,Probability Basics,Discrete Maths Basics', sec: 'Mathematical Software,LaTeX Typesetting,Data Handling Lab' },
  Electronics: { cc: 'Circuit Theory,Network Analysis,Analog Electronics,Digital Electronics,Semiconductor Devices,Electromagnetics,Signals and Systems,Microprocessors,Communication Systems,Control Systems,Embedded Systems,Analog Circuits Lab,VLSI Design,Digital Signal Processing,Microcontrollers,Antennas,Optoelectronics,Power Electronics,Mobile Communication,Biomedical Electronics,IoT Systems,Robotics', mn: 'Basic Electronics,Circuit Basics,Digital Electronics Basics,Analog Basics,Microprocessor Basics,Communication Basics,Embedded Basics,Instrumentation', sec: 'PCB Design,Electronic Troubleshooting,Arduino Projects' }
};
// Fee rule: core, minor and additional DSC = 400 (600 practical); others = 300. Exam: 100 (200 practical); others = 80.
const rule = (type, prac) => ['CC', 'MIN', 'DSC'].includes(type) ? (prac ? [600, 200] : [400, 100]) : [300, 80];
function row(dept, sem, type, code, title, prac, x = {}) {
  const [reg, exam] = rule(type, prac);
  return { id: `D${dept}-${sem}-${code.replace(/[^A-Za-z0-9]/g, '')}`, department_id: dept, semester: sem, paper_type: type, code, title,
    minor_slot: x.slot || null, alt_group: x.grp || null, is_practical: prac ? 1 : 0, reg_fee: reg, exam_fee: exam };
}
function buildDept(id, name) {                     // all papers of one department; fees come from the rule
  const T = TI[name] ? { cc: TI[name].cc.split(','), mn: TI[name].mn.split(','), sec: TI[name].sec.split(',') } : {};
  const g = (a, i, d) => (a && a[i]) || d, out = []; let mi = 0;
  STRUCT.forEach((st, i) => {
    const sem = i + 1;
    st.cc.forEach(n => out.push(row(id, sem, 'CC', 'CC-' + n, g(T.cc, n - 1, `${name} Core Paper ${n}`), PRAC.includes('CC-' + n))));
    (st.m || []).forEach(sl => out.push(row(id, sem, 'MIN', sl, g(T.mn, mi++, `${name} Minor ${sl}`), false, { slot: sl })));
    (st.sec || []).forEach(n => out.push(row(id, sem, 'SEC', 'SEC-' + n, g(T.sec, n - 1, `${name} Skill Course ${n}`), false)));
    if (st.si) out.push(row(id, sem, 'SI', 'SI', `Summer Internship (${name})`, true));
    (st.alt || []).forEach(a => a[1].forEach(c => out.push(row(id, sem, a[0], c, c === 'DISS' ? 'Dissertation / Research Work' : `Additional ${c.replace('-', ' ')} (${name})`, c === 'DISS', { grp: a[0] }))));
  });
  return out;
}
function buildCommon(id) {                         // English, IDC and CVAC papers shared by everyone
  const o = [];
  for (let s = 1; s <= 4; s++) o.push(row(id, s, 'AEC', 'AEC', 'English (AEC)', false));
  for (let s = 1; s <= 3; s++) o.push(row(id, s, 'IDC', 'IDC', 'Interdisciplinary Course (IDC)', false));
  for (let s = 1; s <= 2; s++) { o.push(row(id, s, 'CVAC', 'CVAC-1', 'Environmental Studies (CVAC)', false)); o.push(row(id, s, 'CVAC', 'CVAC-2', 'Understanding India (CVAC)', false)); }
  return o;
}
const COLS = ['id', 'department_id', 'semester', 'paper_type', 'code', 'title', 'minor_slot', 'alt_group', 'is_practical', 'reg_fee', 'exam_fee'];
const toRows = list => list.map(p => COLS.map(c => p[c]));
module.exports = { rule, buildDept, buildCommon, COLS, toRows };
