const express = require('express');
const bcrypt = require('bcryptjs');
const pool = require('../db');
const { authenticate, allowRoles } = require('../middleware/auth');
const {
  asyncHandler, httpError, getActiveTerm, withTransaction, signDocumentPath,
  attachStandardSubjects, resyncSectionSubjects, parseGrades, saveGrade,
  findSectionOfferings, addSubject
} = require('../utils');
const router = express.Router();

router.use(authenticate, allowRoles('admin'));

router.get('/dashboard', asyncHandler(async (req, res) => {
  const term = await getActiveTerm(pool);
  const termId = term ? term.term_id : 0;
  const [[counts]] = await pool.query(
    `SELECT (SELECT COUNT(*) FROM students) AS students,
            (SELECT COUNT(*) FROM faculty) AS faculty,
            (SELECT COUNT(*) FROM courses) AS courses,
            (SELECT COUNT(*) FROM users u JOIN roles r ON r.role_id=u.role_id WHERE r.role_name='admin') AS registrars,
            (SELECT COUNT(*) FROM enrollments WHERE status='pending' AND term_id=?) AS pendingApplications,
            (SELECT COUNT(*) FROM enrollments WHERE status='enrolled' AND term_id=?) AS enrolled,
            (SELECT COUNT(DISTINCT student_user_id) FROM student_clearances WHERE status='pending' AND term_id=?) AS notCleared`,
    [termId, termId, termId]
  );
  const [recent] = await pool.query(
    `SELECT e.enrollment_id, e.status, e.submitted_at, s.student_number,
            CONCAT(s.first_name,' ',s.last_name) AS student_name, p.program_code
     FROM enrollments e JOIN students s ON s.user_id=e.student_user_id
     JOIN programs p ON p.program_id=s.program_id
     WHERE e.status='pending' AND e.term_id=? ORDER BY e.submitted_at DESC LIMIT 6`, [termId]
  );
  const [programBreakdown] = await pool.query(
    `SELECT p.program_id, p.program_name, COUNT(s.user_id) AS total_count, COUNT(e.enrollment_id) AS enrolled_count
     FROM programs p LEFT JOIN students s ON s.program_id=p.program_id
     LEFT JOIN enrollments e ON e.student_user_id=s.user_id AND e.term_id=? AND e.status='enrolled'
     GROUP BY p.program_id, p.program_name ORDER BY p.program_name`, [termId]
  );
  res.json({ counts, recentApplications: recent, programBreakdown });
}));

router.get('/applications', asyncHandler(async (req, res) => {
  const status = req.query.status || 'pending';
  const allowed = ['pending','enrolled','not_enrolled','all'];
  if (!allowed.includes(status)) return res.status(400).json({ message: 'Invalid application filter.' });
  const condition = status === 'all' ? '' : 'WHERE e.status = ?';
  const params = status === 'all' ? [] : [status];
  const [rows] = await pool.query(
    `SELECT e.enrollment_id, e.status, e.submitted_at, e.reviewed_at, e.review_remarks,
            s.student_number, s.first_name, s.middle_name, s.last_name, s.year_level,
            s.student_type, s.section_code, e.student_type_at_application,
            p.program_code, p.program_name, t.school_year, t.semester,
            (SELECT COUNT(*) FROM enrollment_subjects es WHERE es.enrollment_id=e.enrollment_id) AS subject_count,
            (SELECT COUNT(*) FROM enrollment_documents d WHERE d.enrollment_id=e.enrollment_id) AS document_count
     FROM enrollments e JOIN students s ON s.user_id=e.student_user_id
     JOIN programs p ON p.program_id=s.program_id JOIN academic_terms t ON t.term_id=e.term_id
     ${condition} ORDER BY e.submitted_at DESC`, params
  );
  res.json(rows);
}));

router.get('/applications/:id', asyncHandler(async (req, res) => {
  const [rows] = await pool.query(
    `SELECT e.*, s.student_number, s.first_name, s.middle_name, s.last_name, s.year_level,
            s.student_type, p.program_code, p.program_name, t.school_year, t.semester
     FROM enrollments e JOIN students s ON s.user_id=e.student_user_id
     JOIN programs p ON p.program_id=s.program_id JOIN academic_terms t ON t.term_id=e.term_id
     WHERE e.enrollment_id=?`, [req.params.id]
  );
  if (!rows.length) return res.status(404).json({ message: 'Enrollment application was not found.' });
  const [subjects] = await pool.query(
    `SELECT es.enrollment_subject_id, c.course_code, c.course_title, c.units,
            o.section_code, o.day_of_week, o.start_time, o.end_time, o.room
     FROM enrollment_subjects es JOIN course_offerings o ON o.offering_id=es.offering_id
     JOIN courses c ON c.course_id=o.course_id WHERE es.enrollment_id=?`, [req.params.id]
  );
  const [documents] = await pool.query(
    `SELECT document_type, original_name, mime_type, file_size, uploaded_at
     FROM enrollment_documents WHERE enrollment_id=?`, [req.params.id]
  );
  const application = { ...rows[0] };
  // Short-lived signed links so the files open in a new tab.
  if (documents.some((d) => d.document_type === 'clearance')) application.clearance_document_url = signDocumentPath(req.params.id, 'clearance');
  if (documents.some((d) => d.document_type === 'grades')) application.grades_document_url = signDocumentPath(req.params.id, 'grades');
  if (documents.some((d) => d.document_type === 'prereg')) application.prereg_document_url = signDocumentPath(req.params.id, 'prereg');
  res.json({ application, subjects, documents });
}));

router.patch('/applications/:id/review', asyncHandler(async (req, res) => {
  const approved = req.body.approved;
  if (typeof approved !== 'boolean') return res.status(400).json({ message: 'Choose approve or reject.' });
  await withTransaction(pool, async (db) => {
    const [[row]] = await db.query(
      'SELECT status, student_user_id, term_id FROM enrollments WHERE enrollment_id=? FOR UPDATE', [req.params.id]
    );
    if (!row) throw httpError(404, 'Enrollment application was not found.');
    if (row.status !== 'pending') throw httpError(409, 'This application has already been reviewed.');
    await db.query(
      'UPDATE enrollments SET status=?, reviewed_by=?, reviewed_at=NOW(), review_remarks=? WHERE enrollment_id=?',
      [approved ? 'enrolled' : 'not_enrolled', req.user.user_id, req.body.remarks || null, req.params.id]
    );
    if (approved) {
      await attachStandardSubjects(db, req.params.id); // does nothing when subjects already exist
      await db.query(
        "UPDATE student_clearances SET status='cleared', cleared_by=?, cleared_at=NOW() WHERE student_user_id=? AND term_id=? AND status='pending'",
        [req.user.user_id, row.student_user_id, row.term_id]
      );
    }
  });
  res.json({ message: approved ? 'Application approved. Student is now enrolled.' : 'Application rejected. Student is marked as not enrolled.' });
}));

router.get('/records', asyncHandler(async (req, res) => {
  const activeTerm = await getActiveTerm(pool);
  const [students] = await pool.query(
    `SELECT s.user_id, s.student_number, s.first_name, s.middle_name, s.last_name,
            s.year_level, s.student_type, s.contact_number, s.address, u.email, u.is_active,
            s.program_id, p.program_code, p.program_name,
            COALESCE(e.status, 'not_enrolled') AS enrollment_status,
            COALESCE(s.section_code, (SELECT o.section_code FROM enrollment_subjects es
               JOIN course_offerings o ON o.offering_id=es.offering_id
              WHERE es.enrollment_id=e.enrollment_id LIMIT 1)) AS section_code
     FROM students s JOIN users u ON u.user_id=s.user_id JOIN programs p ON p.program_id=s.program_id
     LEFT JOIN enrollments e ON e.student_user_id=s.user_id AND e.term_id=?
     ORDER BY s.last_name, s.first_name`,
    [activeTerm ? activeTerm.term_id : 0]
  );
  const [faculty] = await pool.query(
    `SELECT f.user_id, f.employee_number, f.first_name, f.last_name, f.department,
            f.contact_number, u.email, u.is_active
     FROM faculty f JOIN users u ON u.user_id=f.user_id ORDER BY f.last_name, f.first_name`
  );
  const term = activeTerm;
  let clearances = [];
  if (term) {
    [clearances] = await pool.query(
      `SELECT sc.student_clearance_id, sc.student_user_id, sc.status, sc.cleared_at,
              s.student_number, CONCAT(s.first_name,' ',s.last_name) AS student_name,
              ct.requirement_name
       FROM student_clearances sc JOIN students s ON s.user_id=sc.student_user_id
       JOIN clearance_types ct ON ct.clearance_type_id=sc.clearance_type_id
       WHERE sc.term_id=? ORDER BY s.last_name, ct.requirement_name`, [term.term_id]
    );
  }
  const [grades] = await pool.query(
    `SELECT es.enrollment_subject_id, g.grade_id, g.prelim_grade, g.midterm_grade, g.final_grade,
            COALESCE(g.grade_status,'pending') AS grade_status,
            s.student_number, CONCAT(s.first_name,' ',s.last_name) AS student_name,
            c.course_code, c.course_title, t.school_year, t.semester
     FROM enrollment_subjects es JOIN enrollments e ON e.enrollment_id=es.enrollment_id
     JOIN students s ON s.user_id=e.student_user_id
     JOIN academic_terms t ON t.term_id=e.term_id
     JOIN course_offerings o ON o.offering_id=es.offering_id JOIN courses c ON c.course_id=o.course_id
     LEFT JOIN grades g ON g.enrollment_subject_id=es.enrollment_subject_id
     WHERE e.status='enrolled' ORDER BY t.term_id DESC, s.last_name, c.course_code`
  );
  const [registrars] = await pool.query(
    `SELECT u.user_id, u.email, u.is_active, COALESCE(g.first_name, u.username) AS first_name,
            COALESCE(g.last_name,'') AS last_name, COALESCE(g.department, 'Registrar''s Office') AS department,
            g.contact_number
     FROM users u JOIN roles r ON r.role_id=u.role_id LEFT JOIN registrars g ON g.user_id=u.user_id
     WHERE r.role_name='admin' ORDER BY u.username`
  );
  const [programs] = await pool.query('SELECT * FROM programs ORDER BY program_code');
  res.json({ students, faculty, registrars, programs, clearances, grades, activeTerm: term });
}));

router.put('/students/:id', asyncHandler(async (req, res) => {
  const { first_name, middle_name, last_name, year_level, student_type, contact_number, address, email, program_id, enrollment_status, section_code } = req.body;
  if (!first_name || !last_name || !year_level || !['regular','irregular'].includes(student_type)) {
    return res.status(400).json({ message: 'Enter a first name, last name, year level, and valid student type.' });
  }
  if (enrollment_status && !['pending','enrolled','not_enrolled'].includes(enrollment_status)) {
    return res.status(400).json({ message: 'Choose a valid enrollment status.' });
  }
  const studentId = Number(req.params.id);
  const [[existing]] = await pool.query('SELECT user_id FROM students WHERE user_id=?', [studentId]);
  if (!existing) return res.status(404).json({ message: 'Student record was not found.' });

  await pool.query(
    `UPDATE students SET first_name=?, middle_name=?, last_name=?, year_level=?, student_type=?,
            contact_number=COALESCE(?, contact_number), address=COALESCE(?, address),
            program_id=COALESCE(?, program_id)
     WHERE user_id=?`,
    [first_name, middle_name || null, last_name, Number(year_level), student_type,
      contact_number || null, address || null, program_id ? Number(program_id) : null, studentId]
  );
  if (email) await pool.query('UPDATE users SET email=? WHERE user_id=?', [email, studentId]);

  const cleanSection = section_code ? String(section_code).trim().toUpperCase() : '';
  const [[before]] = await pool.query('SELECT section_code FROM students WHERE user_id=?', [studentId]);
  const sectionChanged = Boolean(cleanSection) && cleanSection !== (before.section_code || '');
  if (sectionChanged) await pool.query('UPDATE students SET section_code=? WHERE user_id=?', [cleanSection, studentId]);

  // Enrollment status lives in the `enrollments` table (one row per student per term).
  // Create the row for the active term if the student has not applied yet.
  let statusMessage = '';
  if (enrollment_status) {
    const term = await getActiveTerm(pool);
    if (!term) {
      return res.status(400).json({ message: 'Student details were saved, but there is no active academic term to set the enrollment status for.' });
    }
    const [[current]] = await pool.query(
      'SELECT status FROM enrollments WHERE student_user_id=? AND term_id=?', [studentId, term.term_id]
    );
    const currentStatus = current ? current.status : 'not_enrolled';
    if (enrollment_status !== currentStatus) {
      if (current) {
        await pool.query(
          `UPDATE enrollments SET status=?, reviewed_by=?, reviewed_at=?, review_remarks=?
           WHERE student_user_id=? AND term_id=?`,
          [enrollment_status, enrollment_status === 'pending' ? null : req.user.user_id,
            enrollment_status === 'pending' ? null : new Date(),
            'Status set by registrar in Profile & Records.', studentId, term.term_id]
        );
      } else if (enrollment_status !== 'not_enrolled') {
        await pool.query(
          `INSERT INTO enrollments (student_user_id, term_id, student_type_at_application, status, reviewed_by, reviewed_at, review_remarks)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [studentId, term.term_id, student_type, enrollment_status,
            enrollment_status === 'pending' ? null : req.user.user_id,
            enrollment_status === 'pending' ? null : new Date(),
            'Status set by registrar in Profile & Records.']
        );
      }
      statusMessage = ` Enrollment status for ${term.school_year} ${term.semester} is now ${enrollment_status.replace('_', ' ')}.`;
    }

    // Enrolled students always get the standard subjects and schedule of their section.
    const [[enr]] = await pool.query('SELECT enrollment_id, status FROM enrollments WHERE student_user_id=? AND term_id=?', [studentId, term.term_id]);
    if (enr && enr.status === 'enrolled') {
      const [[count]] = await pool.query('SELECT COUNT(*) AS total FROM enrollment_subjects WHERE enrollment_id=?', [enr.enrollment_id]);
      if (Number(count.total) === 0) {
        const added = await attachStandardSubjects(pool, enr.enrollment_id);
        statusMessage += added ? ` ${added} subject(s) and schedule were added.` : ' No open subjects were found for this student\'s program and year level, so no schedule was added.';
      } else if (sectionChanged) {
        const swapped = await resyncSectionSubjects(pool, enr.enrollment_id);
        statusMessage += swapped ? ' Subjects and schedule were updated to the new section.' : ' Grades are already recorded, so the existing subjects were kept.';
      }
    }
  }
  res.json({ message: `Student record updated successfully.${statusMessage}` });
}));

// Used by Profile & Records for both faculty and registrar rows.
router.put('/faculty/:id', asyncHandler(async (req, res) => {
  const { first_name, last_name, department, contact_number, email } = req.body;
  if (!first_name || !last_name || !department) return res.status(400).json({ message: 'Enter the name and department.' });
  const [[account]] = await pool.query(
    'SELECT r.role_name FROM users u JOIN roles r ON r.role_id=u.role_id WHERE u.user_id=?', [req.params.id]
  );
  if (!account || account.role_name === 'student') return res.status(404).json({ message: 'Record was not found.' });
  const values = [first_name, last_name, department, contact_number || null, req.params.id];
  if (account.role_name === 'admin') {
    await pool.query(
      `INSERT INTO registrars (first_name, last_name, department, contact_number, user_id) VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE first_name=VALUES(first_name), last_name=VALUES(last_name),
         department=VALUES(department), contact_number=VALUES(contact_number)`, values
    );
  } else {
    await pool.query('UPDATE faculty SET first_name=?, last_name=?, department=?, contact_number=? WHERE user_id=?', values);
  }
  if (email) await pool.query('UPDATE users SET email=? WHERE user_id=?', [email, req.params.id]);
  res.json({ message: 'Record updated successfully.' });
}));

router.patch('/clearances/:id', asyncHandler(async (req, res) => {
  const { status } = req.body;
  if (!['pending','cleared','not_required'].includes(status)) return res.status(400).json({ message: 'Select a valid clearance status.' });
  const [result] = await pool.query(
    `UPDATE student_clearances SET status=?, cleared_by=?, cleared_at=? WHERE student_clearance_id=?`,
    [status, status === 'cleared' ? req.user.user_id : null, status === 'cleared' ? new Date() : null, req.params.id]
  );
  if (!result.affectedRows) return res.status(404).json({ message: 'Clearance record was not found.' });
  res.json({ message: 'Clearance status updated successfully.' });
}));

router.put('/grades/:id', asyncHandler(async (req, res) => {
  const grades = parseGrades(req.body);
  await saveGrade(pool, req.params.id, grades, req.user.user_id);
  res.json({ message: grades.status === 'posted' ? 'Grades posted successfully.' : 'Grade changes saved as pending.' });
}));

// ---------------------------------------------------------------------------
// User & Access Control
// ---------------------------------------------------------------------------

// Builds the next student number (YYYY-0001, YYYY-0002, ...) from what is
// ACTUALLY in the database. Pass a connection inside a transaction to lock the
// rows so two admins creating accounts at the same time cannot get the same number.
async function getNextStudentNumber(db, { lock = false } = {}) {
  const year = new Date().getFullYear();
  const [rows] = await db.query(
    `SELECT student_number FROM students WHERE student_number REGEXP ? ${lock ? 'FOR UPDATE' : ''}`,
    [`^${year}-[0-9]+$`]
  );
  let maxSeq = 0;
  for (const row of rows) {
    const seq = Number(String(row.student_number).split('-')[1]);
    if (Number.isFinite(seq) && seq > maxSeq) maxSeq = seq;
  }
  return `${year}-${String(maxSeq + 1).padStart(4, '0')}`;
}

// Next employee number for the current year: FAC-YYYY-001, FAC-YYYY-002, ...
async function getNextEmployeeNumber(db, { lock = false } = {}) {
  const prefix = `FAC-${new Date().getFullYear()}-`;
  const [rows] = await db.query(
    `SELECT employee_number FROM faculty WHERE employee_number REGEXP ? ${lock ? 'FOR UPDATE' : ''}`,
    [`^${prefix}[0-9]+$`]
  );
  const maxSeq = rows.reduce((max, row) => Math.max(max, Number(row.employee_number.slice(prefix.length))), 0);
  return `${prefix}${String(maxSeq + 1).padStart(3, '0')}`;
}

router.get('/users/next-employee-number', asyncHandler(async (req, res) => {
  res.json({ employee_number: await getNextEmployeeNumber(pool) });
}));

router.get('/users/next-student-number', asyncHandler(async (req, res) => {
  res.json({ student_number: await getNextStudentNumber(pool) });
}));

router.get('/users', asyncHandler(async (req, res) => {
  const [rows] = await pool.query(
    `SELECT u.user_id, u.username, u.email, u.is_active, r.role_name,
            COALESCE(s.first_name, f.first_name) AS first_name,
            COALESCE(s.middle_name, f.middle_name) AS middle_name,
            COALESCE(s.last_name, f.last_name) AS last_name,
            s.student_number, s.program_id, s.year_level, s.student_type, s.address,
            f.employee_number, f.department,
            COALESCE(s.contact_number, f.contact_number) AS contact_number,
            COALESCE(CONCAT(s.first_name,' ',s.last_name), CONCAT(f.first_name,' ',f.last_name), u.username) AS display_name
     FROM users u JOIN roles r ON r.role_id=u.role_id
     LEFT JOIN students s ON s.user_id=u.user_id LEFT JOIN faculty f ON f.user_id=u.user_id
     ORDER BY r.role_name, display_name`
  );
  const [roles] = await pool.query('SELECT role_name FROM roles ORDER BY role_id');
  res.json({
    users: rows,
    roles: roles.map(row => row.role_name),
    next_student_number: await getNextStudentNumber(pool),
    next_employee_number: await getNextEmployeeNumber(pool)
  });
}));

// Enrolls a newly created student in every subject of the chosen section.
async function enrollInSection(db, { userId, term, programId, yearLevel, studentType, sectionCode, adminId }) {
  const found = await findSectionOfferings(db, { termId: term.term_id, programId, yearLevel, sectionCode });
  if (found.sectionCode !== sectionCode) {
    throw httpError(400, 'That section has no open subjects for this program and year level.');
  }
  const [result] = await db.query(
    `INSERT INTO enrollments (student_user_id, term_id, student_type_at_application, status, reviewed_by, reviewed_at, review_remarks)
     VALUES (?, ?, ?, 'enrolled', ?, NOW(), 'Enrolled by registrar on account creation.')`,
    [userId, term.term_id, studentType, adminId]
  );
  for (const offeringId of found.offeringIds) {
    const [[offering]] = await db.query('SELECT capacity FROM course_offerings WHERE offering_id=? FOR UPDATE', [offeringId]);
    const [[used]] = await db.query(
      `SELECT COUNT(*) AS total FROM enrollment_subjects es JOIN enrollments e ON e.enrollment_id=es.enrollment_id
       WHERE es.offering_id=? AND e.status IN ('pending','enrolled')`, [offeringId]
    );
    if (Number(used.total) >= Number(offering.capacity)) throw httpError(400, `Section ${sectionCode} is already full.`);
    await addSubject(db, result.insertId, offeringId);
  }
  await db.query('UPDATE students SET section_code=? WHERE user_id=?', [sectionCode, userId]);
  await db.query(
    "UPDATE student_clearances SET status='cleared', cleared_by=?, cleared_at=NOW() WHERE student_user_id=? AND term_id=?",
    [adminId, userId, term.term_id]
  );
  return found.offeringIds.length;
}

router.post('/users', asyncHandler(async (req, res) => {
  // The client sends a flat body; older callers may nest it under `profile`.
  const body = req.body || {};
  const data = { ...body, ...(body.profile || {}) };
  const role = String(data.role || '').toLowerCase();
  const username = String(data.username || '').trim();
  const email = String(data.email || '').trim();
  const password = String(data.password || '');

  if (!username || !email || password.length < 8 || !['student', 'faculty', 'admin'].includes(role)) {
    return res.status(400).json({ message: 'Provide a username, valid email, password with at least 8 characters, and role.' });
  }
  const connection = await pool.getConnection();
  let studentNumber = null;
  let employeeNumber = null;
  let subjectCount = 0;
  try {
    await connection.beginTransaction();
    const [[roleRow]] = await connection.query('SELECT role_id FROM roles WHERE role_name=?', [role]);
    const hash = await bcrypt.hash(password, 10);
    const [userResult] = await connection.query(
      'INSERT INTO users (username, email, password_hash, role_id) VALUES (?, ?, ?, ?)',
      [username, email, hash, roleRow.role_id]
    );
    const userId = userResult.insertId;
    if (role === 'student') {
      if (!data.first_name || !data.last_name || !data.program_id || !data.year_level) {
        throw new Error('For a student account, name, program, and year level are required.');
      }
      // Student number is always generated by the server from the database.
      studentNumber = await getNextStudentNumber(connection, { lock: true });
      await connection.query(
        `INSERT INTO students (user_id, student_number, first_name, middle_name, last_name, program_id, year_level, student_type, contact_number, address)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [userId, studentNumber, data.first_name, data.middle_name || null, data.last_name, Number(data.program_id),
          Number(data.year_level), data.student_type || 'regular', data.contact_number || null, data.address || null]
      );
      const [[term]] = await connection.query('SELECT term_id FROM academic_terms WHERE is_active=1 LIMIT 1');
      if (term) {
        const [types] = await connection.query('SELECT clearance_type_id FROM clearance_types');
        for (const item of types) {
          await connection.query(
            'INSERT INTO student_clearances (student_user_id, term_id, clearance_type_id) VALUES (?, ?, ?)',
            [userId, term.term_id, item.clearance_type_id]
          );
        }
      }
      const sectionCode = String(data.section_code || '').trim().toUpperCase();
      if (sectionCode) {
        const activeTerm = await getActiveTerm(connection);
        if (!activeTerm) throw httpError(400, 'There is no active academic term, so a section cannot be assigned yet.');
        subjectCount = await enrollInSection(connection, {
          userId, term: activeTerm, sectionCode, programId: Number(data.program_id), yearLevel: Number(data.year_level),
          studentType: data.student_type === 'irregular' ? 'irregular' : 'regular', adminId: req.user.user_id
        });
      }
    } else if (role === 'faculty') {
      if (!data.first_name || !data.last_name || !data.department) {
        throw new Error('For a faculty account, name and department are required.');
      }
      // Employee number is always generated by the server from the database.
      employeeNumber = await getNextEmployeeNumber(connection, { lock: true });
      await connection.query(
        `INSERT INTO faculty (user_id, employee_number, first_name, middle_name, last_name, department, contact_number)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [userId, employeeNumber, data.first_name, data.middle_name || null, data.last_name, data.department, data.contact_number || null]
      );
    } else if (data.first_name && data.last_name) {
      await connection.query(
        'INSERT INTO registrars (user_id, first_name, last_name, contact_number) VALUES (?, ?, ?, ?)',
        [userId, data.first_name, data.last_name, data.contact_number || null]
      );
    }
    await connection.commit();
    res.status(201).json({
      message: role === 'student'
        ? `Student account created. Student number: ${studentNumber}.${subjectCount ? ` Enrolled with ${subjectCount} subject(s).` : ''}`
        : role === 'faculty'
        ? `Faculty account created. Employee number: ${employeeNumber}.`
        : `${role} account created successfully.`,
      user_id: userId,
      student_number: studentNumber,
      employee_number: employeeNumber
    });
  } catch (error) {
    await connection.rollback();
    if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ message: 'Username, email, student number, or employee number is already in use.' });
    if (error.message && error.message.startsWith('For a')) return res.status(400).json({ message: error.message });
    throw error;
  } finally {
    connection.release();
  }
}));

// Edit an account: login details, role/status, and the student/faculty profile.
router.patch('/users/:id/access', asyncHandler(async (req, res) => {
  const userId = Number(req.params.id);
  const { role, is_active, username, email, contact_number, program_id, year_level, student_type, address, department } = req.body;
  if (!['student', 'faculty', 'admin'].includes(role) || typeof is_active !== 'boolean') {
    return res.status(400).json({ message: 'Provide a valid role and account status.' });
  }
  if (!username || !String(username).trim() || !email || !String(email).trim()) {
    return res.status(400).json({ message: 'Username and email are required.' });
  }
  if (userId === req.user.user_id && (role !== 'admin' || !is_active)) {
    return res.status(400).json({ message: 'You cannot remove your own administrator access or deactivate your own account.' });
  }
  const [[existing]] = await pool.query('SELECT user_id FROM users WHERE user_id=?', [userId]);
  if (!existing) return res.status(404).json({ message: 'Account was not found.' });

  const [[studentProfile]] = await pool.query('SELECT user_id FROM students WHERE user_id=?', [userId]);
  const [[facultyProfile]] = await pool.query('SELECT user_id FROM faculty WHERE user_id=?', [userId]);
  if (role === 'student' && !studentProfile) return res.status(400).json({ message: 'This account has no student profile. Create a student account with the required academic information instead.' });
  if (role === 'faculty' && !facultyProfile) return res.status(400).json({ message: 'This account has no faculty profile. Create a faculty account with the required information instead.' });

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [[roleRow]] = await connection.query('SELECT role_id FROM roles WHERE role_name=?', [role]);
    await connection.query(
      'UPDATE users SET username=?, email=?, role_id=?, is_active=? WHERE user_id=?',
      [String(username).trim(), String(email).trim(), roleRow.role_id, is_active ? 1 : 0, userId]
    );
    if (studentProfile) {
      await connection.query(
        `UPDATE students SET contact_number=?, program_id=COALESCE(?, program_id), year_level=?, student_type=?, address=? WHERE user_id=?`,
        [contact_number || null, program_id ? Number(program_id) : null, Number(year_level) || 1,
          student_type === 'irregular' ? 'irregular' : 'regular', address || null, userId]
      );
    }
    if (facultyProfile) {
      await connection.query(
        'UPDATE faculty SET contact_number=?, department=COALESCE(NULLIF(?, \'\'), department) WHERE user_id=?',
        [contact_number || null, department || '', userId]
      );
    }
    if (role === 'admin') {
      await connection.query('UPDATE registrars SET contact_number=? WHERE user_id=?', [contact_number || null, userId]);
    }
    // Middle name is optional; only touch it when the form sends it.
    if (req.body.middle_name !== undefined) {
      const middleName = String(req.body.middle_name || '').trim() || null;
      if (studentProfile) await connection.query('UPDATE students SET middle_name=? WHERE user_id=?', [middleName, userId]);
      if (facultyProfile) await connection.query('UPDATE faculty SET middle_name=? WHERE user_id=?', [middleName, userId]);
    }
    await connection.commit();
    res.json({ message: 'Account updated successfully.' });
  } catch (error) {
    await connection.rollback();
    if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ message: 'That username or email is already in use.' });
    throw error;
  } finally {
    connection.release();
  }
}));

router.delete('/users/:id', asyncHandler(async (req, res) => {
  const userId = Number(req.params.id);
  if (userId === req.user.user_id) return res.status(400).json({ message: 'You cannot delete your own account.' });
  try {
    const [result] = await pool.query('DELETE FROM users WHERE user_id=?', [userId]);
    if (!result.affectedRows) return res.status(404).json({ message: 'Account was not found.' });
    res.json({ message: 'Account deleted successfully.' });
  } catch (error) {
    if (error.code === 'ER_ROW_IS_REFERENCED_2') {
      return res.status(409).json({ message: 'This account has enrollment or grade records and cannot be deleted. Set it to Inactive instead.' });
    }
    throw error;
  }
}));

router.put('/users/:id', asyncHandler(async (req, res) => {
  const { role, is_active } = req.body;
  if (!['student','faculty','admin'].includes(role) || typeof is_active !== 'boolean') {
    return res.status(400).json({ message: 'Provide a valid role and account status.' });
  }
  if (Number(req.params.id) === req.user.user_id && (role !== 'admin' || !is_active)) {
    return res.status(400).json({ message: 'You cannot remove your own administrator access or deactivate your own account.' });
  }
  if (role === 'student') {
    const [[profile]] = await pool.query('SELECT user_id FROM students WHERE user_id=?', [req.params.id]);
    if (!profile) return res.status(400).json({ message: 'This account has no student profile. Create a student account with the required academic information instead.' });
  }
  if (role === 'faculty') {
    const [[profile]] = await pool.query('SELECT user_id FROM faculty WHERE user_id=?', [req.params.id]);
    if (!profile) return res.status(400).json({ message: 'This account has no faculty profile. Create a faculty account with the required information instead.' });
  }
  const [[roleRow]] = await pool.query('SELECT role_id FROM roles WHERE role_name=?', [role]);
  await pool.query('UPDATE users SET role_id=?, is_active=? WHERE user_id=?', [roleRow.role_id, is_active ? 1 : 0, req.params.id]);
  res.json({ message: 'User access settings updated successfully.' });
}));

router.get('/courses', asyncHandler(async (req, res) => {
  const [courses] = await pool.query(
    `SELECT c.*, p.program_code, p.program_name FROM courses c JOIN programs p ON p.program_id=c.program_id
     ORDER BY p.program_code, c.year_level, c.course_code`
  );
  const [offerings] = await pool.query(
    `SELECT o.*, c.course_code, c.course_title, c.units, c.year_level, c.program_id,
            p.program_code, p.program_name, t.school_year, t.semester,
            CONCAT(COALESCE(f.first_name,''),' ',COALESCE(f.last_name,'')) AS faculty_name
     FROM course_offerings o JOIN courses c ON c.course_id=o.course_id
     JOIN programs p ON p.program_id=c.program_id
     JOIN academic_terms t ON t.term_id=o.term_id LEFT JOIN faculty f ON f.user_id=o.faculty_user_id
     ORDER BY t.term_id DESC, c.course_code, o.section_code`
  );
  const [programs] = await pool.query('SELECT * FROM programs ORDER BY program_code');
  const [faculty] = await pool.query('SELECT user_id, first_name, last_name FROM faculty ORDER BY last_name');
  const [terms] = await pool.query('SELECT * FROM academic_terms ORDER BY term_id DESC');
  res.json({ courses, offerings, programs, faculty, terms });
}));

router.post('/courses', asyncHandler(async (req, res) => {
  const { course_code, course_title, description, units, program_id, year_level } = req.body;
  if (!course_code || !course_title || !program_id || !year_level || Number(units) <= 0) {
    return res.status(400).json({ message: 'Course code, title, program, year level, and units are required.' });
  }
  const [result] = await pool.query(
    `INSERT INTO courses (course_code, course_title, description, units, program_id, year_level)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [course_code.trim().toUpperCase(), course_title.trim(), description || null, Number(units), Number(program_id), Number(year_level)]
  );
  res.status(201).json({ message: 'Course created successfully.', course_id: result.insertId });
}));

router.put('/courses/:id', asyncHandler(async (req, res) => {
  const { course_code, course_title, description, units, program_id, year_level } = req.body;
  if (!course_code || !course_title || !program_id || !year_level || Number(units) <= 0) return res.status(400).json({ message: 'Complete all required course fields.' });
  await pool.query(
    `UPDATE courses SET course_code=?, course_title=?, description=?, units=?, program_id=?, year_level=? WHERE course_id=?`,
    [course_code.trim().toUpperCase(), course_title.trim(), description || null, Number(units), Number(program_id), Number(year_level), req.params.id]
  );
  res.json({ message: 'Course updated successfully.' });
}));

router.delete('/courses/:id', asyncHandler(async (req, res) => {
  try {
    const [result] = await pool.query('DELETE FROM courses WHERE course_id=?', [req.params.id]);
    if (!result.affectedRows) return res.status(404).json({ message: 'Course was not found.' });
    res.json({ message: 'Course deleted successfully.' });
  } catch (error) {
    if (error.code === 'ER_ROW_IS_REFERENCED_2') return res.status(409).json({ message: 'This course is already used in a schedule or enrollment and cannot be deleted.' });
    throw error;
  }
}));

router.post('/offerings', asyncHandler(async (req, res) => {
  const { course_id, term_id, faculty_user_id, section_code, day_of_week, start_time, end_time, room, capacity } = req.body;
  if (!course_id || !term_id || !section_code || !day_of_week || !start_time || !end_time || !room || Number(end_time.replace(':','')) <= Number(start_time.replace(':',''))) {
    return res.status(400).json({ message: 'Complete the schedule details and enter a valid time range.' });
  }
  const [result] = await pool.query(
    `INSERT INTO course_offerings (course_id, term_id, faculty_user_id, section_code, day_of_week, start_time, end_time, room, capacity)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [course_id, term_id, faculty_user_id || null, section_code.trim().toUpperCase(), day_of_week, start_time, end_time, room.trim(), Number(capacity || 40)]
  );
  res.status(201).json({ message: 'Class schedule created successfully.', offering_id: result.insertId });
}));

router.put('/offerings/:id', asyncHandler(async (req, res) => {
  const { course_id, units, faculty_user_id, section_code, day_of_week, start_time, end_time, room, capacity, is_open } = req.body;
  if (!section_code || !day_of_week || !start_time || !end_time || !room || Number(end_time.replace(':','')) <= Number(start_time.replace(':',''))) {
    return res.status(400).json({ message: 'Complete the schedule details and enter a valid time range.' });
  }
  await pool.query(
    `UPDATE course_offerings SET course_id=COALESCE(?, course_id), faculty_user_id=?, section_code=?, day_of_week=?, start_time=?, end_time=?, room=?, capacity=?, is_open=? WHERE offering_id=?`,
    [course_id ? Number(course_id) : null, faculty_user_id || null, section_code.trim().toUpperCase(), day_of_week, start_time, end_time, room.trim(), Number(capacity || 40), is_open ? 1 : 0, req.params.id]
  );
  // Units belong to the subject, so a change shows everywhere that subject appears.
  if (course_id && Number(units) > 0) await pool.query('UPDATE courses SET units=? WHERE course_id=?', [Number(units), Number(course_id)]);
  res.json({ message: 'Class schedule updated successfully.' });
}));

router.delete('/offerings/:id', asyncHandler(async (req, res) => {
  try {
    const [result] = await pool.query('DELETE FROM course_offerings WHERE offering_id=?', [req.params.id]);
    if (!result.affectedRows) return res.status(404).json({ message: 'Class schedule was not found.' });
    res.json({ message: 'Class schedule deleted successfully.' });
  } catch (error) {
    if (error.code === 'ER_ROW_IS_REFERENCED_2') return res.status(409).json({ message: 'This class schedule is already used by an enrollment and cannot be deleted.' });
    throw error;
  }
}));

module.exports = router;