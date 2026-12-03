const express = require('express');
const pool = require('../db');
const { authenticate, allowRoles } = require('../middleware/auth');
const {
  asyncHandler, httpError, getActiveTerm, withTransaction, findSectionOfferings, addSubject,
  parseGrades, saveGrade, upload, removeFiles, DOCUMENT_FIELDS
} = require('../utils');
const router = express.Router();

router.use(authenticate, allowRoles('student', 'faculty'));

// Clearance is checked by the registrar from the uploaded document, so only
// unposted grades from earlier terms block a new application.
async function getEligibility(userId) {
  const term = await getActiveTerm(pool);
  if (!term) return { allowed: false, reason: 'No active academic term has been set by the administrator.', term: null };

  const [[row]] = await pool.query(
    `SELECT COUNT(*) AS total,
            SUM(CASE WHEN g.grade_status = 'posted' AND g.final_grade IS NOT NULL THEN 1 ELSE 0 END) AS completed
     FROM enrollments e
     JOIN enrollment_subjects es ON es.enrollment_id = e.enrollment_id
     LEFT JOIN grades g ON g.enrollment_subject_id = es.enrollment_subject_id
     JOIN academic_terms t ON t.term_id = e.term_id
     WHERE e.student_user_id = ? AND e.status = 'enrolled' AND t.starts_on < ?`,
    [userId, term.starts_on]
  );
  const allowed = Number(row.total || 0) === Number(row.completed || 0);
  return { allowed, reason: allowed ? '' : 'You cannot enroll yet. Please wait until your previous grades are posted.', term };
}

router.get('/dashboard', asyncHandler(async (req, res) => {
  if (req.user.role_name === 'faculty') {
    const [facultyRows] = await pool.query(
      `SELECT f.*, u.email FROM faculty f JOIN users u ON u.user_id=f.user_id WHERE f.user_id=?`,
      [req.user.user_id]
    );
    const [classRows] = await pool.query(
      `SELECT c.course_code, c.course_title, c.units, o.section_code, o.day_of_week, o.start_time, o.end_time, o.room,
              t.school_year, t.semester FROM course_offerings o JOIN courses c ON c.course_id=o.course_id
       JOIN academic_terms t ON t.term_id=o.term_id WHERE o.faculty_user_id=? ORDER BY o.day_of_week, o.start_time`,
      [req.user.user_id]
    );
    return res.json({ profile: facultyRows[0] || null, facultySchedule: classRows, role: 'faculty', eligibility: null, latestEnrollment: null, grades: null });
  }
  const [profileRows] = await pool.query(
    `SELECT s.*, p.program_code, p.program_name, u.email
     FROM students s JOIN programs p ON p.program_id = s.program_id
     JOIN users u ON u.user_id = s.user_id WHERE s.user_id = ?`, [req.user.user_id]
  );
  const [enrollmentRows] = await pool.query(
    `SELECT e.enrollment_id, e.status, e.submitted_at, e.review_remarks, t.school_year, t.semester
     FROM enrollments e JOIN academic_terms t ON t.term_id = e.term_id
     WHERE e.student_user_id = ? ORDER BY e.submitted_at DESC LIMIT 1`, [req.user.user_id]
  );
  const eligibility = await getEligibility(req.user.user_id);
  const [gradeRows] = await pool.query(
    `SELECT COUNT(*) AS total,
            COALESCE(SUM(CASE WHEN g.grade_status = 'posted' THEN 1 ELSE 0 END), 0) AS posted
     FROM enrollments e JOIN enrollment_subjects es ON es.enrollment_id = e.enrollment_id
     LEFT JOIN grades g ON g.enrollment_subject_id = es.enrollment_subject_id
     WHERE e.student_user_id = ? AND e.status = 'enrolled'`, [req.user.user_id]
  );
  res.json({ profile: profileRows[0], eligibility, latestEnrollment: enrollmentRows[0] || null, grades: gradeRows[0] });
}));

router.get('/account', asyncHandler(async (req, res) => {
  if (req.user.role_name === 'faculty') {
    const [facultyRows] = await pool.query(
      `SELECT u.email, f.employee_number, f.first_name, f.middle_name, f.last_name, f.department, f.contact_number
       FROM faculty f JOIN users u ON u.user_id=f.user_id WHERE f.user_id=?`, [req.user.user_id]
    );
    if (!facultyRows.length) return res.status(404).json({ message: 'Faculty profile was not found.' });
    return res.json(facultyRows[0]);
  }
  const [rows] = await pool.query(
    `SELECT u.email, s.student_number, s.first_name, s.middle_name, s.last_name,
            s.contact_number, s.address, s.birth_date, s.year_level, s.student_type,
            p.program_name, p.program_code
     FROM students s JOIN users u ON u.user_id = s.user_id
     JOIN programs p ON p.program_id = s.program_id WHERE s.user_id = ?`, [req.user.user_id]
  );
  if (!rows.length) return res.status(404).json({ message: 'Student profile was not found.' });
  res.json(rows[0]);
}));

// Only the fields that Account Settings leaves unlocked can be changed here.
router.put('/account', asyncHandler(async (req, res) => {
  if (req.user.role_name === 'faculty') {
    const { middle_name, department, contact_number } = req.body;
    if (!department || !department.trim()) return res.status(400).json({ message: 'Department is required.' });
    await pool.query('UPDATE faculty SET middle_name=?, department=?, contact_number=? WHERE user_id=?',
      [middle_name || null, department.trim(), contact_number || null, req.user.user_id]);
  } else {
    const { middle_name, contact_number, address, birth_date } = req.body;
    await pool.query(
      'UPDATE students SET middle_name=?, contact_number=?, address=?, birth_date=? WHERE user_id=?',
      [middle_name || null, contact_number || null, address || null, birth_date ? String(birth_date).slice(0, 10) : null, req.user.user_id]
    );
  }
  res.json({ message: 'Account information has been updated successfully.' });
}));

router.get('/clearance', asyncHandler(async (req, res) => {
  const term = await getActiveTerm(pool);
  if (!term) return res.json({ term: null, clearances: [] });
  const [rows] = await pool.query(
    `SELECT sc.student_clearance_id, ct.requirement_name, ct.description, sc.status, sc.cleared_at
     FROM student_clearances sc JOIN clearance_types ct ON ct.clearance_type_id = sc.clearance_type_id
     WHERE sc.student_user_id = ? AND sc.term_id = ? ORDER BY ct.requirement_name`,
    [req.user.user_id, term.term_id]
  );
  res.json({ term, clearances: rows });
}));

router.get('/eligibility', asyncHandler(async (req, res) => {
  const eligibility = await getEligibility(req.user.user_id);
  const [clearances] = await pool.query(
    `SELECT ct.requirement_name, sc.status FROM student_clearances sc
     JOIN clearance_types ct ON ct.clearance_type_id = sc.clearance_type_id
     WHERE sc.student_user_id = ? AND sc.term_id = ?`,
    [req.user.user_id, eligibility.term ? eligibility.term.term_id : 0]
  );
  res.json({ ...eligibility, clearances });
}));

router.get('/offerings', asyncHandler(async (req, res) => {
  const term = await getActiveTerm(pool);
  if (!term) return res.json({ offerings: [], term: null, section_code: null });
  const [[student]] = await pool.query(
    'SELECT program_id, year_level, student_type, section_code FROM students WHERE user_id = ?', [req.user.user_id]
  );
  if (!student) return res.status(404).json({ message: 'Student profile was not found.' });
  let [rows] = await pool.query(
    `SELECT o.offering_id, o.course_id, o.section_code, o.day_of_week, o.start_time, o.end_time, o.room, o.capacity,
            c.course_code, c.course_title, c.units, c.year_level,
            COALESCE(f.first_name, '') AS faculty_first_name, COALESCE(f.last_name, '') AS faculty_last_name,
            (SELECT COUNT(*) FROM enrollment_subjects es JOIN enrollments e ON e.enrollment_id=es.enrollment_id
             WHERE es.offering_id=o.offering_id AND e.status IN ('pending','enrolled')) AS enrolled_count
     FROM course_offerings o JOIN courses c ON c.course_id=o.course_id
     LEFT JOIN faculty f ON f.user_id=o.faculty_user_id
     WHERE o.term_id=? AND o.is_open=1 AND c.program_id=? ORDER BY c.year_level, c.course_code, o.section_code`,
    [term.term_id, student.program_id]
  );
  let sectionCode = null;
  if (student.student_type === 'regular') {
    const found = await findSectionOfferings(pool, {
      termId: term.term_id, programId: student.program_id,
      yearLevel: student.year_level, sectionCode: student.section_code
    });
    sectionCode = found.sectionCode;
    rows = rows.filter((row) => found.offeringIds.includes(row.offering_id));
  }
  res.json({ term, offerings: rows, section_code: sectionCode });
}));

router.get('/schedule', asyncHandler(async (req, res) => {
  if (req.user.role_name === 'faculty') {
    const [facultyRows] = await pool.query(
      `SELECT c.course_code, c.course_title, c.units, o.section_code, o.day_of_week, o.start_time, o.end_time, o.room,
              t.school_year, t.semester FROM course_offerings o JOIN courses c ON c.course_id=o.course_id
       JOIN academic_terms t ON t.term_id=o.term_id WHERE o.faculty_user_id=? ORDER BY o.day_of_week, o.start_time`,
      [req.user.user_id]
    );
    return res.json(facultyRows);
  }
  const [rows] = await pool.query(
    `SELECT e.status AS enrollment_status, t.school_year, t.semester,
            c.course_code, c.course_title, c.units, o.section_code, o.day_of_week,
            o.start_time, o.end_time, o.room, CONCAT(COALESCE(f.first_name,''),' ',COALESCE(f.last_name,'')) AS faculty_name
     FROM enrollments e JOIN academic_terms t ON t.term_id=e.term_id
     JOIN enrollment_subjects es ON es.enrollment_id=e.enrollment_id
     JOIN course_offerings o ON o.offering_id=es.offering_id
     JOIN courses c ON c.course_id=o.course_id
     LEFT JOIN faculty f ON f.user_id=o.faculty_user_id
     WHERE e.student_user_id=? AND e.status='enrolled'
     ORDER BY FIELD(o.day_of_week,'Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'), o.start_time`,
    [req.user.user_id]
  );
  res.json(rows);
}));

// Grades Ledger. Grade values stay hidden until they are posted.
router.get('/grades/terms', asyncHandler(async (req, res) => {
  const [terms] = await pool.query(
    `SELECT term_id, school_year, semester, is_active, DATE_FORMAT(starts_on,'%Y-%m-%d') AS starts_on,
            (is_active = 1 OR starts_on IS NULL OR starts_on <= CURDATE()) AS has_started
     FROM academic_terms ORDER BY starts_on DESC, term_id DESC`
  );
  const [grades] = await pool.query(
    `SELECT e.term_id, c.course_code, c.course_title, c.units,
            IF(g.grade_status='posted', g.prelim_grade, NULL) AS prelim_grade,
            IF(g.grade_status='posted', g.midterm_grade, NULL) AS midterm_grade,
            IF(g.grade_status='posted', g.final_grade, NULL) AS final_grade,
            COALESCE(g.grade_status,'pending') AS grade_status
     FROM enrollments e JOIN enrollment_subjects es ON es.enrollment_id=e.enrollment_id
     JOIN course_offerings o ON o.offering_id=es.offering_id
     JOIN courses c ON c.course_id=o.course_id
     LEFT JOIN grades g ON g.enrollment_subject_id=es.enrollment_subject_id
     WHERE e.student_user_id=? AND e.status='enrolled' ORDER BY c.course_code`,
    [req.user.user_id]
  );
  res.json({
    terms: terms.map((term) => ({
      ...term,
      is_active: Boolean(term.is_active),
      has_started: Boolean(term.has_started),
      grades: grades.filter((g) => g.term_id === term.term_id)
    }))
  });
}));

router.get('/enrollments/status', asyncHandler(async (req, res) => {
  const [rows] = await pool.query(
    `SELECT e.enrollment_id, e.status, e.submitted_at, e.reviewed_at, e.review_remarks,
            t.school_year, t.semester,
            (SELECT COUNT(*) FROM enrollment_subjects es WHERE es.enrollment_id=e.enrollment_id) AS subject_count
     FROM enrollments e JOIN academic_terms t ON t.term_id=e.term_id
     WHERE e.student_user_id=? ORDER BY e.submitted_at DESC`, [req.user.user_id]
  );
  res.json(rows);
}));

async function submitEnrollment(req) {
  if (req.user.role_name !== 'student') throw httpError(403, 'Only students can enroll.');
  const eligibility = await getEligibility(req.user.user_id);
  if (!eligibility.allowed) throw httpError(400, eligibility.reason);
  const termId = eligibility.term.term_id;
  const files = req.files || {};

  return withTransaction(pool, async (db) => {
    // Lock the student row so a double click cannot create two applications.
    const [[student]] = await db.query('SELECT * FROM students WHERE user_id=? FOR UPDATE', [req.user.user_id]);
    if (!student) throw httpError(404, 'Student profile was not found.');
    const irregular = student.student_type === 'irregular';

    if (!files.clearance_document || !files.grades_document) throw httpError(400, 'Upload your clearance and certificate of grades.');
    if (irregular && !files.prereg_document) throw httpError(400, 'Upload your pre-registration form.');

    const [[existing]] = await db.query(
      'SELECT enrollment_id, status FROM enrollments WHERE student_user_id=? AND term_id=?', [req.user.user_id, termId]
    );
    if (existing && ['pending', 'enrolled'].includes(existing.status)) {
      throw httpError(409, 'An enrollment application already exists for the active term.');
    }

    let offeringIds;
    if (irregular) {
      let picked = [];
      try { picked = JSON.parse(req.body.offering_ids || '[]'); } catch { picked = []; }
      offeringIds = Array.isArray(picked) ? [...new Set(picked.map(Number))].filter(Boolean) : [];
      if (!offeringIds.length) throw httpError(400, 'Select at least one subject.');
      const [valid] = await db.query(
        `SELECT o.offering_id, o.course_id, o.day_of_week, o.start_time, o.end_time
         FROM course_offerings o JOIN courses c ON c.course_id=o.course_id
         WHERE o.term_id=? AND o.is_open=1 AND c.program_id=? AND o.offering_id IN (?)`,
        [termId, student.program_id, offeringIds]
      );
      if (valid.length !== offeringIds.length) throw httpError(400, 'One or more selected subjects are no longer available.');
      const clash = valid.some((a, i) => valid.slice(i + 1).some((b) =>
        a.course_id === b.course_id ||
        (a.day_of_week === b.day_of_week && a.start_time < b.end_time && b.start_time < a.end_time)));
      if (clash) throw httpError(400, 'Your selection has a duplicate subject or overlapping schedules.');
    } else {
      const found = await findSectionOfferings(db, {
        termId, programId: student.program_id, yearLevel: student.year_level, sectionCode: student.section_code
      });
      offeringIds = found.offeringIds;
      if (!offeringIds.length) throw httpError(400, 'No open subjects are available for your program and year level. Please contact the administrator.');
      await db.query('UPDATE students SET section_code=? WHERE user_id=?', [found.sectionCode, req.user.user_id]);
    }

    let enrollmentId;
    let oldFiles = [];
    if (existing) {
      enrollmentId = existing.enrollment_id;
      const [docs] = await db.query('SELECT stored_name FROM enrollment_documents WHERE enrollment_id=?', [enrollmentId]);
      oldFiles = docs.map((d) => d.stored_name);
      await db.query(
        `UPDATE enrollments SET student_type_at_application=?, status='pending', submitted_at=NOW(),
         reviewed_by=NULL, reviewed_at=NULL, review_remarks=NULL WHERE enrollment_id=?`,
        [student.student_type, enrollmentId]
      );
      await db.query('DELETE FROM enrollment_documents WHERE enrollment_id=?', [enrollmentId]);
      await db.query('DELETE FROM enrollment_subjects WHERE enrollment_id=?', [enrollmentId]);
    } else {
      const [result] = await db.query(
        `INSERT INTO enrollments (student_user_id, term_id, student_type_at_application, status)
         VALUES (?, ?, ?, 'pending')`, [req.user.user_id, termId, student.student_type]
      );
      enrollmentId = result.insertId;
    }

    for (const offeringId of [...offeringIds].sort((a, b) => a - b)) {
      const [[offering]] = await db.query('SELECT capacity FROM course_offerings WHERE offering_id=? FOR UPDATE', [offeringId]);
      const [[used]] = await db.query(
        `SELECT COUNT(*) AS total FROM enrollment_subjects es JOIN enrollments e ON e.enrollment_id=es.enrollment_id
         WHERE es.offering_id=? AND e.status IN ('pending','enrolled')`, [offeringId]
      );
      if (Number(used.total) >= Number(offering.capacity)) throw httpError(400, 'A selected subject has reached its capacity.');
      await addSubject(db, enrollmentId, offeringId);
    }

    for (const [field, type] of Object.entries(DOCUMENT_FIELDS)) {
      const file = files[field]?.[0];
      if (!file || (type === 'prereg' && !irregular)) continue;
      await db.query(
        `INSERT INTO enrollment_documents (enrollment_id, document_type, original_name, stored_name, mime_type, file_size)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [enrollmentId, type, file.originalname.slice(0, 255), file.filename, file.mimetype, file.size]
      );
    }
    return { enrollmentId, oldFiles };
  });
}

router.post('/enrollments', upload, asyncHandler(async (req, res) => {
  const uploaded = Object.values(req.files || {}).flat().map((f) => f.filename);
  try {
    const { enrollmentId, oldFiles } = await submitEnrollment(req);
    removeFiles(oldFiles);
    res.status(201).json({ message: 'Enrollment application submitted. Please wait for administrator approval.', enrollment_id: enrollmentId, status: 'pending' });
  } catch (error) {
    removeFiles(uploaded);
    throw error;
  }
}));

router.get('/cor', asyncHandler(async (req, res) => {
  const [enrollmentRows] = await pool.query(
    `SELECT e.enrollment_id, e.status, t.school_year, t.semester,
            s.student_number, s.first_name, s.middle_name, s.last_name, s.year_level,
            s.student_type, p.program_name, p.program_code
     FROM enrollments e JOIN academic_terms t ON t.term_id=e.term_id
     JOIN students s ON s.user_id=e.student_user_id JOIN programs p ON p.program_id=s.program_id
     WHERE e.student_user_id=? AND e.status='enrolled' AND t.is_active=1 LIMIT 1`, [req.user.user_id]
  );
  if (!enrollmentRows.length) return res.status(404).json({ message: 'Your COR will be available after your enrollment application is approved.' });
  const [subjects] = await pool.query(
    `SELECT c.course_code, c.course_title, c.units, o.section_code, o.day_of_week,
            o.start_time, o.end_time, o.room
     FROM enrollment_subjects es JOIN course_offerings o ON o.offering_id=es.offering_id
     JOIN courses c ON c.course_id=o.course_id WHERE es.enrollment_id=? ORDER BY c.course_code`,
    [enrollmentRows[0].enrollment_id]
  );
  res.json({ enrollment: enrollmentRows[0], subjects });
}));

// Classes assigned to the logged-in faculty member
router.get('/classes', allowRoles('faculty'), asyncHandler(async (req, res) => {
  const [rows] = await pool.query(
    `SELECT o.offering_id, o.section_code, c.course_code, c.course_title, t.school_year, t.semester,
            (SELECT COUNT(*) FROM enrollment_subjects es JOIN enrollments e ON e.enrollment_id=es.enrollment_id
              WHERE es.offering_id=o.offering_id AND e.status='enrolled') AS student_count
     FROM course_offerings o JOIN courses c ON c.course_id=o.course_id JOIN academic_terms t ON t.term_id=o.term_id
     WHERE o.faculty_user_id=? ORDER BY t.term_id DESC, c.course_code, o.section_code`,
    [req.user.user_id]
  );
  res.json(rows);
}));

router.get('/classes/:offeringId/students', allowRoles('faculty'), asyncHandler(async (req, res) => {
  const [[owned]] = await pool.query(
    'SELECT offering_id FROM course_offerings WHERE offering_id=? AND faculty_user_id=?',
    [req.params.offeringId, req.user.user_id]
  );
  if (!owned) return res.status(403).json({ message: 'This class is not assigned to you.' });
  const [rows] = await pool.query(
    `SELECT es.enrollment_subject_id, s.student_number, s.first_name, s.last_name,
            g.prelim_grade, g.midterm_grade, g.final_grade, COALESCE(g.grade_status,'pending') AS grade_status
     FROM enrollment_subjects es JOIN enrollments e ON e.enrollment_id=es.enrollment_id
     JOIN students s ON s.user_id=e.student_user_id
     LEFT JOIN grades g ON g.enrollment_subject_id=es.enrollment_subject_id
     WHERE es.offering_id=? AND e.status='enrolled' ORDER BY s.last_name, s.first_name`,
    [req.params.offeringId]
  );
  res.json(rows);
}));

router.put('/grades/:enrollmentSubjectId', allowRoles('faculty'), asyncHandler(async (req, res) => {
  const [[owned]] = await pool.query(
    `SELECT es.enrollment_subject_id FROM enrollment_subjects es
     JOIN enrollments e ON e.enrollment_id=es.enrollment_id
     JOIN course_offerings o ON o.offering_id=es.offering_id
     WHERE es.enrollment_subject_id=? AND o.faculty_user_id=? AND e.status='enrolled'`,
    [req.params.enrollmentSubjectId, req.user.user_id]
  );
  if (!owned) return res.status(403).json({ message: 'You can only grade enrolled students in your own classes.' });
  const grades = parseGrades(req.body);
  await saveGrade(pool, req.params.enrollmentSubjectId, grades, req.user.user_id);
  res.json({ message: grades.status === 'posted' ? 'Grade posted. The student can now see it.' : 'Grade saved as draft.' });
}));

module.exports = router;