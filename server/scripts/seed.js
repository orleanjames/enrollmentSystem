require('dotenv').config();
const bcrypt = require('bcryptjs');
const pool = require('../src/db');

async function run() {
  try {
    const roleNames = ['admin', 'student', 'faculty'];
    for (const name of roleNames) {
      await pool.query('INSERT INTO roles (role_name) VALUES (?) ON DUPLICATE KEY UPDATE role_name=VALUES(role_name)', [name]);
    }

    const permissions = [
      ['manage_users', 'Create accounts and assign user roles.'],
      ['manage_records', 'View and update student and faculty records.'],
      ['manage_courses', 'Manage courses and class schedules.'],
      ['review_enrollment', 'Review and approve enrollment applications.'],
      ['manage_clearance', 'Update student clearance records.'],
      ['manage_grades', 'Enter and post student grades.'],
      ['view_academic_records', 'View schedules, enrollment records, and grades.'],
      ['manage_own_account', 'View and update account information.']
    ];
    for (const [key, description] of permissions) {
      await pool.query('INSERT INTO permissions (permission_key, description) VALUES (?, ?) ON DUPLICATE KEY UPDATE description=VALUES(description)', [key, description]);
    }
    const [roleRows] = await pool.query('SELECT * FROM roles');
    const roleId = Object.fromEntries(roleRows.map(row => [row.role_name, row.role_id]));
    const [permissionRows] = await pool.query('SELECT * FROM permissions');
    const permissionId = Object.fromEntries(permissionRows.map(row => [row.permission_key, row.permission_id]));
    const mapping = {
      admin: permissions.map(item => item[0]),
      student: ['view_academic_records', 'manage_own_account'],
      faculty: ['view_academic_records', 'manage_own_account']
    };
    for (const [role, keys] of Object.entries(mapping)) {
      for (const key of keys) {
        await pool.query('INSERT IGNORE INTO role_permissions (role_id, permission_id) VALUES (?, ?)', [roleId[role], permissionId[key]]);
      }
    }

    await pool.query(
      `INSERT INTO programs (program_code, program_name, department) VALUES ('BSIT','Bachelor of Science in Information Technology','Department of Information Technology')
       ON DUPLICATE KEY UPDATE program_name=VALUES(program_name)`
    );
    const [[program]] = await pool.query("SELECT program_id FROM programs WHERE program_code='BSIT'");
    await pool.query(
      `INSERT INTO academic_terms (school_year, semester, starts_on, ends_on, is_active)
       VALUES ('2026-2027','1st Semester','2026-08-01','2026-12-31',1)
       ON DUPLICATE KEY UPDATE is_active=1`,
    );
    const [[term]] = await pool.query("SELECT term_id FROM academic_terms WHERE school_year='2026-2027' AND semester='1st Semester'");
    await pool.query('UPDATE academic_terms SET is_active=0 WHERE term_id<>?', [term.term_id]);

    const demoAccounts = [
      { username: 'admin', email: 'admin@school.edu', password: 'Admin123!', role: 'admin' },
      { username: 'student', email: 'student@school.edu', password: 'Student123!', role: 'student' },
      { username: 'irregular', email: 'irregular@school.edu', password: 'Irregular123!', role: 'student' },
      { username: 'faculty', email: 'faculty@school.edu', password: 'Faculty123!', role: 'faculty' }
    ];
    const users = {};
    for (const account of demoAccounts) {
      const hash = await bcrypt.hash(account.password, 10);
      await pool.query(
        `INSERT INTO users (username, email, password_hash, role_id)
         VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE email=VALUES(email), password_hash=VALUES(password_hash), role_id=VALUES(role_id)`,
        [account.username, account.email, hash, roleId[account.role]]
      );
      const [[user]] = await pool.query('SELECT user_id FROM users WHERE username=?', [account.username]);
      users[account.username] = user.user_id;
    }

    await pool.query(
      `INSERT INTO faculty (user_id, employee_number, first_name, last_name, department, contact_number)
       VALUES (?, 'FAC-001', 'Alex', 'Santos', 'Department of Information Technology', '09170000001')
       ON DUPLICATE KEY UPDATE first_name=VALUES(first_name), last_name=VALUES(last_name)`, [users.faculty]
    );

    const studentData = [
      [users.student, '2026-0001', 'Jamie', 'A.', 'Reyes', 'regular', 2, '09170000002', 'Tanza, Cavite'],
      [users.irregular, '2026-0002', 'Taylor', 'B.', 'Cruz', 'irregular', 2, '09170000003', 'General Trias, Cavite']
    ];
    for (const data of studentData) {
      await pool.query(
        `INSERT INTO students (user_id, student_number, first_name, middle_name, last_name, program_id, year_level, student_type, contact_number, address)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE first_name=VALUES(first_name), last_name=VALUES(last_name), program_id=VALUES(program_id), year_level=VALUES(year_level), student_type=VALUES(student_type)`,
        [data[0], data[1], data[2], data[3], data[4], program.program_id, data[6], data[5], data[7], data[8]]
      );
    }

    const clearanceTypes = [
      ['Library', 'Return borrowed library materials and settle library obligations.'],
      ['Accounting', 'Verify outstanding balances and payment records.'],
      ['Department', 'Complete department-level enrollment requirements.']
    ];
    for (const [name, description] of clearanceTypes) {
      await pool.query('INSERT INTO clearance_types (requirement_name, description) VALUES (?, ?) ON DUPLICATE KEY UPDATE description=VALUES(description)', [name, description]);
    }
    const [clearanceRows] = await pool.query('SELECT clearance_type_id FROM clearance_types');
    for (const studentId of [users.student, users.irregular]) {
      for (const item of clearanceRows) {
        await pool.query(
          `INSERT INTO student_clearances (student_user_id, term_id, clearance_type_id, status, cleared_by, cleared_at)
           VALUES (?, ?, ?, 'cleared', ?, NOW())
           ON DUPLICATE KEY UPDATE status='cleared', cleared_by=VALUES(cleared_by), cleared_at=VALUES(cleared_at)`,
          [studentId, term.term_id, item.clearance_type_id, users.admin]
        );
      }
    }

    const courses = [
      ['IT201', 'Data Structures and Algorithms', 3, 2],
      ['IT203', 'Object-Oriented Programming', 3, 2],
      ['IT202', 'Database Management Systems', 3, 2],
      ['IT204', 'Web Systems and Technologies', 3, 2],
      ['IT205', 'Networking Fundamentals', 3, 2],
      ['GE201', 'Science, Technology and Society', 3, 2]
    ];
    for (const [code, title, units, year] of courses) {
      await pool.query(
        `INSERT INTO courses (course_code, course_title, units, program_id, year_level)
         VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE course_title=VALUES(course_title), units=VALUES(units), program_id=VALUES(program_id), year_level=VALUES(year_level)`,
        [code, title, units, program.program_id, year]
      );
    }
    const [courseRows] = await pool.query('SELECT course_id, course_code FROM courses');
    const offeringInfo = [
      ['IT201', 'BSIT-2A', 'Monday', '08:00:00', '09:30:00', 'Lab 1'],
      ['IT203', 'BSIT-2A', 'Tuesday', '09:00:00', '10:30:00', 'Lab 2'],
      ['IT202', 'BSIT-2A', 'Wednesday', '10:00:00', '11:30:00', 'Lab 1'],
      ['IT204', 'BSIT-2A', 'Thursday', '13:00:00', '14:30:00', 'Lab 2'],
      ['IT205', 'BSIT-2A', 'Friday', '08:00:00', '09:30:00', 'Room 301'],
      ['GE201', 'BSIT-2A', 'Friday', '10:00:00', '11:30:00', 'Room 302']
    ];
    const courseMap = Object.fromEntries(courseRows.map(row => [row.course_code, row.course_id]));
    for (const [code, section, day, start, end, room] of offeringInfo) {
      await pool.query(
        `INSERT INTO course_offerings (course_id, term_id, faculty_user_id, section_code, day_of_week, start_time, end_time, room, capacity, is_open)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 40, 1)
         ON DUPLICATE KEY UPDATE faculty_user_id=VALUES(faculty_user_id), day_of_week=VALUES(day_of_week), start_time=VALUES(start_time), end_time=VALUES(end_time), room=VALUES(room), is_open=1`,
        [courseMap[code], term.term_id, users.faculty, section, day, start, end, room]
      );
    }

    console.log('Database seed completed.');
    console.log('Admin: admin@school.edu / Admin123!');
    console.log('Regular student: student@school.edu / Student123!');
    console.log('Irregular student: irregular@school.edu / Irregular123!');
    console.log('Faculty: faculty@school.edu / Faculty123!');
  } catch (error) {
    console.error('Database seed failed:', error.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

run();