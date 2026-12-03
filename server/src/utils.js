const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');
const jwt = require('jsonwebtoken');

const UNSAFE_SECRETS = ['development-secret', 'change-this-secret-before-deployment'];

// There is no fallback: a secret that others can read would let them forge a login.
function jwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || UNSAFE_SECRETS.includes(secret)) {
    throw new Error(
      'Set a private JWT_SECRET in your .env file. Generate one with: ' +
      'node -e "console.log(require(\'crypto\').randomBytes(48).toString(\'hex\'))"'
    );
  }
  return secret;
}

function asyncHandler(fn) {
  return function wrapped(req, res, next) {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

async function getActiveTerm(db) {
  const [rows] = await db.query('SELECT * FROM academic_terms WHERE is_active = 1 ORDER BY term_id DESC LIMIT 1');
  return rows[0] || null;
}

async function withTransaction(pool, work) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const result = await work(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

// Short-lived link so an uploaded file can open in a new tab without a header token.
// The path is relative to the API base URL (".../api").
function signDocumentPath(enrollmentId, type) {
  const token = jwt.sign({ doc: `${enrollmentId}:${type}` }, jwtSecret(), { expiresIn: '15m' });
  return `/files/enrollments/${enrollmentId}/${type}?token=${token}`;
}

function verifyDocumentToken(token, enrollmentId, type) {
  try {
    return jwt.verify(String(token || ''), jwtSecret()).doc === `${enrollmentId}:${type}`;
  } catch {
    return false;
  }
}

// The student's own section if it has open classes, otherwise the first section that does.
async function findSectionOfferings(db, { termId, programId, yearLevel, sectionCode }) {
  const [rows] = await db.query(
    `SELECT o.offering_id, o.section_code FROM course_offerings o JOIN courses c ON c.course_id=o.course_id
     WHERE o.term_id=? AND o.is_open=1 AND c.program_id=? AND c.year_level=?
     ORDER BY o.section_code, c.course_code`,
    [termId, programId, yearLevel]
  );
  if (!rows.length) return { sectionCode: null, offeringIds: [] };
  const chosen = rows.some((r) => r.section_code === sectionCode) ? sectionCode : rows[0].section_code;
  return { sectionCode: chosen, offeringIds: rows.filter((r) => r.section_code === chosen).map((r) => r.offering_id) };
}

async function addSubject(db, enrollmentId, offeringId) {
  const [result] = await db.query(
    'INSERT INTO enrollment_subjects (enrollment_id, offering_id) VALUES (?, ?)', [enrollmentId, offeringId]
  );
  await db.query("INSERT INTO grades (enrollment_subject_id, grade_status) VALUES (?, 'pending')", [result.insertId]);
}

async function getEnrollmentStudent(db, enrollmentId) {
  const [[row]] = await db.query(
    `SELECT e.term_id, s.user_id, s.program_id, s.year_level, s.section_code
     FROM enrollments e JOIN students s ON s.user_id=e.student_user_id WHERE e.enrollment_id=?`,
    [enrollmentId]
  );
  return row;
}

// Adds the section's standard subjects when the enrollment has none. Returns how many were added.
async function attachStandardSubjects(db, enrollmentId) {
  const [[count]] = await db.query('SELECT COUNT(*) AS total FROM enrollment_subjects WHERE enrollment_id=?', [enrollmentId]);
  if (Number(count.total) > 0) return 0;
  const student = await getEnrollmentStudent(db, enrollmentId);
  if (!student) return 0;
  const { sectionCode, offeringIds } = await findSectionOfferings(db, {
    termId: student.term_id, programId: student.program_id,
    yearLevel: student.year_level, sectionCode: student.section_code
  });
  for (const offeringId of offeringIds) await addSubject(db, enrollmentId, offeringId);
  if (sectionCode) await db.query('UPDATE students SET section_code=? WHERE user_id=?', [sectionCode, student.user_id]);
  return offeringIds.length;
}

// Replaces subjects after a section change, unless any grade has already been entered.
async function resyncSectionSubjects(db, enrollmentId) {
  const [[graded]] = await db.query(
    `SELECT COUNT(*) AS total FROM enrollment_subjects es JOIN grades g ON g.enrollment_subject_id=es.enrollment_subject_id
     WHERE es.enrollment_id=? AND (g.prelim_grade IS NOT NULL OR g.midterm_grade IS NOT NULL OR g.final_grade IS NOT NULL)`,
    [enrollmentId]
  );
  if (Number(graded.total) > 0) return false;
  const student = await getEnrollmentStudent(db, enrollmentId);
  const found = await findSectionOfferings(db, {
    termId: student.term_id, programId: student.program_id,
    yearLevel: student.year_level, sectionCode: student.section_code
  });
  if (!found.offeringIds.length || found.sectionCode !== student.section_code) return false;
  await db.query('DELETE FROM enrollment_subjects WHERE enrollment_id=?', [enrollmentId]);
  for (const offeringId of found.offeringIds) await addSubject(db, enrollmentId, offeringId);
  return true;
}

function parseGrades(body) {
  const values = [body.prelim_grade, body.midterm_grade, body.final_grade].map(
    (v) => (v === '' || v === null || v === undefined ? null : Number(v))
  );
  if (values.some((v) => v !== null && (!Number.isFinite(v) || v < 1 || v > 5))) {
    throw httpError(400, 'Grades must be from 1.00 to 5.00.');
  }
  const status = body.grade_status === 'posted' ? 'posted' : 'pending';
  if (status === 'posted' && values[2] === null) throw httpError(400, 'A final grade is required before posting grades.');
  return { values, status };
}

async function saveGrade(db, enrollmentSubjectId, { values, status }, userId) {
  await db.query(
    `INSERT INTO grades (enrollment_subject_id, prelim_grade, midterm_grade, final_grade, grade_status, posted_by, posted_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE prelim_grade=VALUES(prelim_grade), midterm_grade=VALUES(midterm_grade),
       final_grade=VALUES(final_grade), grade_status=VALUES(grade_status), posted_by=VALUES(posted_by), posted_at=VALUES(posted_at)`,
    [enrollmentSubjectId, ...values, status, status === 'posted' ? userId : null, status === 'posted' ? new Date() : null]
  );
}

// ---- Enrollment document uploads ----
const uploadDir = path.join(__dirname, '..', 'uploads', 'enrollments');
fs.mkdirSync(uploadDir, { recursive: true });

const EXTENSIONS = { 'application/pdf': '.pdf', 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };

// form field name -> document_type saved in the database
const DOCUMENT_FIELDS = { clearance_document: 'clearance', grades_document: 'grades', prereg_document: 'prereg' };

const upload = multer({
  storage: multer.diskStorage({
    destination: uploadDir,
    filename: (_req, file, done) => done(null, `${crypto.randomUUID()}${EXTENSIONS[file.mimetype]}`)
  }),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, done) => {
    const pdfOnly = file.fieldname === 'grades_document';
    const ok = pdfOnly ? file.mimetype === 'application/pdf' : Boolean(EXTENSIONS[file.mimetype]);
    done(ok ? null : httpError(400, pdfOnly ? 'The certificate of grades must be a PDF.' : 'Upload an image (JPG, PNG, WEBP) or a PDF.'), ok);
  }
}).fields(Object.keys(DOCUMENT_FIELDS).map((name) => ({ name, maxCount: 1 })));

function removeFiles(names) {
  for (const name of names) fs.unlink(path.join(uploadDir, name), () => {});
}

module.exports = {
  upload, uploadDir, removeFiles, DOCUMENT_FIELDS, jwtSecret,
  asyncHandler, httpError, getActiveTerm, withTransaction, signDocumentPath, verifyDocumentToken,
  findSectionOfferings, addSubject, attachStandardSubjects, resyncSectionSubjects, parseGrades, saveGrade
};