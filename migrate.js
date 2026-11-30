// Small automatic upgrades so an older database keeps working. Safe to run many times.
module.exports = async db => {
  const [c] = await db.query("SELECT COUNT(*) n FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'notices' AND column_name = 'window_id'");
  if (!c[0].n) await db.query('ALTER TABLE notices ADD COLUMN window_id INT NULL');   // links a fee notice to its registration
  // Link older fee notices to their registration (same title and last date).
  await db.query(`UPDATE notices n JOIN registration_windows w
    ON n.kind = 'fee' AND n.window_id IS NULL AND n.expires_on = w.end_date
   AND n.title = CONCAT(CASE w.reg_type WHEN 'sem' THEN 'Semester Registration' WHEN 'exam' THEN 'CU Examination Fee' ELSE 'CU Registration' END, ' - Semester ', w.semester)
    SET n.window_id = w.id`);
};
