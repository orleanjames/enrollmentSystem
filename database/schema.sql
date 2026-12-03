CREATE DATABASE IF NOT EXISTS school_enrollment_system
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE school_enrollment_system;

CREATE TABLE IF NOT EXISTS roles (
  role_id INT AUTO_INCREMENT PRIMARY KEY,
  role_name VARCHAR(30) NOT NULL UNIQUE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS permissions (
  permission_id INT AUTO_INCREMENT PRIMARY KEY,
  permission_key VARCHAR(60) NOT NULL UNIQUE,
  description VARCHAR(180) NOT NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS role_permissions (
  role_id INT NOT NULL,
  permission_id INT NOT NULL,
  PRIMARY KEY (role_id, permission_id),
  CONSTRAINT fk_role_permissions_role FOREIGN KEY (role_id) REFERENCES roles(role_id) ON DELETE CASCADE,
  CONSTRAINT fk_role_permissions_permission FOREIGN KEY (permission_id) REFERENCES permissions(permission_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS users (
  user_id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(60) NOT NULL UNIQUE,
  email VARCHAR(120) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role_id INT NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_users_role FOREIGN KEY (role_id) REFERENCES roles(role_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS programs (
  program_id INT AUTO_INCREMENT PRIMARY KEY,
  program_code VARCHAR(20) NOT NULL UNIQUE,
  program_name VARCHAR(120) NOT NULL,
  department VARCHAR(120) NOT NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS students (
  user_id INT PRIMARY KEY,
  student_number VARCHAR(30) NOT NULL UNIQUE,
  first_name VARCHAR(60) NOT NULL,
  middle_name VARCHAR(60) NULL,
  last_name VARCHAR(60) NOT NULL,
  program_id INT NOT NULL,
  year_level TINYINT UNSIGNED NOT NULL,
  student_type ENUM('regular','irregular') NOT NULL DEFAULT 'regular',
  contact_number VARCHAR(30) NULL,
  address VARCHAR(255) NULL,
  birth_date DATE NULL,
  CONSTRAINT fk_students_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
  CONSTRAINT fk_students_program FOREIGN KEY (program_id) REFERENCES programs(program_id),
  CONSTRAINT chk_student_year CHECK (year_level BETWEEN 1 AND 5)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS faculty (
  user_id INT PRIMARY KEY,
  employee_number VARCHAR(30) NOT NULL UNIQUE,
  first_name VARCHAR(60) NOT NULL,
  last_name VARCHAR(60) NOT NULL,
  department VARCHAR(120) NOT NULL,
  contact_number VARCHAR(30) NULL,
  CONSTRAINT fk_faculty_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS academic_terms (
  term_id INT AUTO_INCREMENT PRIMARY KEY,
  school_year VARCHAR(20) NOT NULL,
  semester ENUM('1st Semester','2nd Semester','Summer') NOT NULL,
  starts_on DATE NULL,
  ends_on DATE NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 0,
  UNIQUE KEY uq_academic_term (school_year, semester)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS courses (
  course_id INT AUTO_INCREMENT PRIMARY KEY,
  course_code VARCHAR(20) NOT NULL UNIQUE,
  course_title VARCHAR(150) NOT NULL,
  description TEXT NULL,
  units DECIMAL(3,1) NOT NULL DEFAULT 3.0,
  program_id INT NOT NULL,
  year_level TINYINT UNSIGNED NOT NULL,
  CONSTRAINT fk_courses_program FOREIGN KEY (program_id) REFERENCES programs(program_id),
  CONSTRAINT chk_course_units CHECK (units > 0),
  CONSTRAINT chk_course_year CHECK (year_level BETWEEN 1 AND 5)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS course_offerings (
  offering_id INT AUTO_INCREMENT PRIMARY KEY,
  course_id INT NOT NULL,
  term_id INT NOT NULL,
  faculty_user_id INT NULL,
  section_code VARCHAR(20) NOT NULL,
  day_of_week ENUM('Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday') NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  room VARCHAR(50) NOT NULL,
  capacity INT UNSIGNED NOT NULL DEFAULT 40,
  is_open TINYINT(1) NOT NULL DEFAULT 1,
  CONSTRAINT fk_offerings_course FOREIGN KEY (course_id) REFERENCES courses(course_id),
  CONSTRAINT fk_offerings_term FOREIGN KEY (term_id) REFERENCES academic_terms(term_id),
  CONSTRAINT fk_offerings_faculty FOREIGN KEY (faculty_user_id) REFERENCES faculty(user_id) ON DELETE SET NULL,
  CONSTRAINT chk_offering_time CHECK (end_time > start_time),
  UNIQUE KEY uq_offering_section (course_id, term_id, section_code)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS clearance_types (
  clearance_type_id INT AUTO_INCREMENT PRIMARY KEY,
  requirement_name VARCHAR(80) NOT NULL UNIQUE,
  description VARCHAR(180) NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS student_clearances (
  student_clearance_id INT AUTO_INCREMENT PRIMARY KEY,
  student_user_id INT NOT NULL,
  term_id INT NOT NULL,
  clearance_type_id INT NOT NULL,
  status ENUM('pending','cleared','not_required') NOT NULL DEFAULT 'pending',
  cleared_by INT NULL,
  cleared_at DATETIME NULL,
  UNIQUE KEY uq_student_term_clearance (student_user_id, term_id, clearance_type_id),
  CONSTRAINT fk_clearance_student FOREIGN KEY (student_user_id) REFERENCES students(user_id) ON DELETE CASCADE,
  CONSTRAINT fk_clearance_term FOREIGN KEY (term_id) REFERENCES academic_terms(term_id),
  CONSTRAINT fk_clearance_type FOREIGN KEY (clearance_type_id) REFERENCES clearance_types(clearance_type_id),
  CONSTRAINT fk_clearance_admin FOREIGN KEY (cleared_by) REFERENCES users(user_id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS enrollments (
  enrollment_id INT AUTO_INCREMENT PRIMARY KEY,
  student_user_id INT NOT NULL,
  term_id INT NOT NULL,
  student_type_at_application ENUM('regular','irregular') NOT NULL,
  status ENUM('pending','enrolled','not_enrolled') NOT NULL DEFAULT 'pending',
  submitted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reviewed_by INT NULL,
  reviewed_at DATETIME NULL,
  review_remarks VARCHAR(255) NULL,
  UNIQUE KEY uq_student_term_enrollment (student_user_id, term_id),
  KEY idx_enrollment_status (status, submitted_at),
  CONSTRAINT fk_enrollment_student FOREIGN KEY (student_user_id) REFERENCES students(user_id),
  CONSTRAINT fk_enrollment_term FOREIGN KEY (term_id) REFERENCES academic_terms(term_id),
  CONSTRAINT fk_enrollment_reviewer FOREIGN KEY (reviewed_by) REFERENCES users(user_id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS preregistration_forms (
  preregistration_id INT AUTO_INCREMENT PRIMARY KEY,
  enrollment_id INT NOT NULL UNIQUE,
  previous_school VARCHAR(150) NULL,
  reason_for_irregular_status VARCHAR(255) NOT NULL,
  student_notes TEXT NULL,
  CONSTRAINT fk_prereg_enrollment FOREIGN KEY (enrollment_id) REFERENCES enrollments(enrollment_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS enrollment_subjects (
  enrollment_subject_id INT AUTO_INCREMENT PRIMARY KEY,
  enrollment_id INT NOT NULL,
  offering_id INT NOT NULL,
  UNIQUE KEY uq_enrollment_offering (enrollment_id, offering_id),
  CONSTRAINT fk_enrollment_subject_enrollment FOREIGN KEY (enrollment_id) REFERENCES enrollments(enrollment_id) ON DELETE CASCADE,
  CONSTRAINT fk_enrollment_subject_offering FOREIGN KEY (offering_id) REFERENCES course_offerings(offering_id)
) ENGINE=InnoDB;


CREATE TABLE IF NOT EXISTS registrars (
  user_id INT PRIMARY KEY,
  first_name VARCHAR(60) NOT NULL,
  last_name VARCHAR(60) NOT NULL,
  department VARCHAR(120) NOT NULL DEFAULT 'Registrar''s Office',
  contact_number VARCHAR(30) NULL,
  CONSTRAINT fk_registrar_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS enrollment_documents (
  document_id INT AUTO_INCREMENT PRIMARY KEY,
  enrollment_id INT NOT NULL,
  document_type ENUM('clearance','grades','prereg') NOT NULL,
  original_name VARCHAR(255) NOT NULL,
  stored_name VARCHAR(100) NOT NULL,
  mime_type VARCHAR(100) NOT NULL,
  file_size INT UNSIGNED NOT NULL,
  uploaded_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_enrollment_document (enrollment_id, document_type),
  CONSTRAINT fk_document_enrollment FOREIGN KEY (enrollment_id) REFERENCES enrollments(enrollment_id) ON DELETE CASCADE
) ENGINE=InnoDB;

ALTER TABLE students ADD COLUMN section_code VARCHAR(20) NULL;

CREATE TABLE IF NOT EXISTS grades (
  grade_id INT AUTO_INCREMENT PRIMARY KEY,
  enrollment_subject_id INT NOT NULL UNIQUE,
  prelim_grade DECIMAL(4,2) NULL,
  midterm_grade DECIMAL(4,2) NULL,
  final_grade DECIMAL(4,2) NULL,
  grade_status ENUM('pending','posted') NOT NULL DEFAULT 'pending',
  posted_by INT NULL,
  posted_at DATETIME NULL,
  CONSTRAINT fk_grades_enrollment_subject FOREIGN KEY (enrollment_subject_id) REFERENCES enrollment_subjects(enrollment_subject_id) ON DELETE CASCADE,
  CONSTRAINT fk_grades_poster FOREIGN KEY (posted_by) REFERENCES users(user_id) ON DELETE SET NULL,
  CONSTRAINT chk_prelim_grade CHECK (prelim_grade IS NULL OR prelim_grade BETWEEN 1.00 AND 5.00),
  CONSTRAINT chk_midterm_grade CHECK (midterm_grade IS NULL OR midterm_grade BETWEEN 1.00 AND 5.00),
  CONSTRAINT chk_final_grade CHECK (final_grade IS NULL OR final_grade BETWEEN 1.00 AND 5.00)
) ENGINE=InnoDB;


CREATE TABLE IF NOT EXISTS rooms (
  room_id INT AUTO_INCREMENT PRIMARY KEY,
  room_name VARCHAR(50) NOT NULL UNIQUE,
  room_type ENUM('classroom','laboratory') NOT NULL
) ENGINE=InnoDB;



ALTER TABLE enrollments
  ADD COLUMN clearance_document_url VARCHAR(255) NULL AFTER review_remarks,
  ADD COLUMN grades_document_url VARCHAR(255) NULL AFTER clearance_document_url;
  
USE school_enrollment_system;

-- 1. Roles and permissions
INSERT INTO roles (role_name) VALUES ('admin'),('student'),('faculty')
ON DUPLICATE KEY UPDATE role_name=VALUES(role_name);

INSERT INTO permissions (permission_key,description) VALUES
('manage_users','Create accounts and assign user roles.'),
('manage_records','View and update student and faculty records.'),
('manage_courses','Manage courses and class schedules.'),
('review_enrollment','Review and approve enrollment applications.'),
('manage_clearance','Update student clearance records.'),
('manage_grades','Enter and post student grades.'),
('view_academic_records','View schedules, enrollment records, and grades.'),
('manage_own_account','View and update account information.')
ON DUPLICATE KEY UPDATE description=VALUES(description);

INSERT IGNORE INTO role_permissions (role_id,permission_id)
SELECT r.role_id,p.permission_id FROM roles r CROSS JOIN permissions p WHERE r.role_name='admin';
INSERT IGNORE INTO role_permissions (role_id,permission_id)
SELECT r.role_id,p.permission_id FROM roles r JOIN permissions p
ON p.permission_key IN ('view_academic_records','manage_own_account')
WHERE r.role_name IN ('student','faculty');

-- 2. Five academic programs
INSERT INTO programs (program_code,program_name,department) VALUES
('BSIT','Bachelor of Science in Information Technology','Department of Information Technology'),
('BSCS','Bachelor of Science in Computer Science','Department of Information Technology'),
('BSBA','Bachelor of Science in Business Administration','Department of Business'),
('BSHM','Bachelor of Science in Hospitality Management','Department of Hospitality Management'),
('BSED','Bachelor of Secondary Education','Department of Education')
ON DUPLICATE KEY UPDATE program_name=VALUES(program_name),department=VALUES(department);

-- 3. Academic terms (2026-2027 first semester is the active term)
INSERT INTO academic_terms (school_year,semester,starts_on,ends_on,is_active) VALUES
('2025-2026','2nd Semester','2026-01-05','2026-05-30',0),
('2026-2027','1st Semester','2026-08-01','2026-12-31',1)
ON DUPLICATE KEY UPDATE starts_on=VALUES(starts_on),ends_on=VALUES(ends_on);
UPDATE academic_terms SET is_active=0 WHERE term_id > 0;
UPDATE academic_terms SET is_active=1 WHERE school_year='2026-2027' AND semester='1st Semester';

-- 4. Rooms: Room 301-320 and Lab 1-20
INSERT INTO rooms (room_name,room_type) VALUES
('Room 301','classroom'),
('Room 302','classroom'),
('Room 303','classroom'),
('Room 304','classroom'),
('Room 305','classroom'),
('Room 306','classroom'),
('Room 307','classroom'),
('Room 308','classroom'),
('Room 309','classroom'),
('Room 310','classroom'),
('Room 311','classroom'),
('Room 312','classroom'),
('Room 313','classroom'),
('Room 314','classroom'),
('Room 315','classroom'),
('Room 316','classroom'),
('Room 317','classroom'),
('Room 318','classroom'),
('Room 319','classroom'),
('Room 320','classroom'),
('Lab 1','laboratory'),
('Lab 2','laboratory'),
('Lab 3','laboratory'),
('Lab 4','laboratory'),
('Lab 5','laboratory'),
('Lab 6','laboratory'),
('Lab 7','laboratory'),
('Lab 8','laboratory'),
('Lab 9','laboratory'),
('Lab 10','laboratory'),
('Lab 11','laboratory'),
('Lab 12','laboratory'),
('Lab 13','laboratory'),
('Lab 14','laboratory'),
('Lab 15','laboratory'),
('Lab 16','laboratory'),
('Lab 17','laboratory'),
('Lab 18','laboratory'),
('Lab 19','laboratory'),
('Lab 20','laboratory')
ON DUPLICATE KEY UPDATE room_type=VALUES(room_type);

-- 5. Two registrar/admin accounts
-- Username/email: admin@school.edu and registrar2@school.edu
-- Password for both accounts: Admin123! (bcrypt hash from the project demo data)
INSERT INTO users (username,email,password_hash,role_id,is_active)
SELECT 'admin','admin@school.edu','$2b$10$h7JzpaGLuzUsG4FbI/HcLu9i9dLwZJ/riGeBOUq0xCRwa3vmYXk/m',role_id,1
FROM roles WHERE role_name='admin'
ON DUPLICATE KEY UPDATE password_hash=VALUES(password_hash),role_id=VALUES(role_id),is_active=1;
INSERT INTO users (username,email,password_hash,role_id,is_active)
SELECT 'registrar2','registrar2@school.edu','$2b$10$h7JzpaGLuzUsG4FbI/HcLu9i9dLwZJ/riGeBOUq0xCRwa3vmYXk/m',role_id,1
FROM roles WHERE role_name='admin'
ON DUPLICATE KEY UPDATE password_hash=VALUES(password_hash),role_id=VALUES(role_id),is_active=1;

-- 6. Ten faculty accounts and faculty profiles
-- Password for faculty accounts: School123! (bcrypt hash from the earlier anime-account seed data)
INSERT INTO users (username,email,password_hash,role_id,is_active) SELECT 'kakashi.hatake','kakashi.hatake@school.edu','$2b$10$uMAM1/XslMrSv1LN63dj3uWmjULiK9GVUp7SpGG8/u707jbxXoy8W',role_id,1 FROM roles WHERE role_name='faculty' ON DUPLICATE KEY UPDATE password_hash=VALUES(password_hash),role_id=VALUES(role_id),is_active=1;
INSERT INTO faculty (user_id,employee_number,first_name,last_name,department,contact_number) SELECT user_id,'FAC-2026-001','Kakashi','Hatake','Department of Information Technology','09171000001' FROM users WHERE username='kakashi.hatake' ON DUPLICATE KEY UPDATE employee_number=VALUES(employee_number),first_name=VALUES(first_name),last_name=VALUES(last_name),department=VALUES(department),contact_number=VALUES(contact_number);
INSERT INTO users (username,email,password_hash,role_id,is_active) SELECT 'giyu.tomioka','giyu.tomioka@school.edu','$2b$10$uMAM1/XslMrSv1LN63dj3uWmjULiK9GVUp7SpGG8/u707jbxXoy8W',role_id,1 FROM roles WHERE role_name='faculty' ON DUPLICATE KEY UPDATE password_hash=VALUES(password_hash),role_id=VALUES(role_id),is_active=1;
INSERT INTO faculty (user_id,employee_number,first_name,last_name,department,contact_number) SELECT user_id,'FAC-2026-002','Giyu','Tomioka','Department of Information Technology','09171000002' FROM users WHERE username='giyu.tomioka' ON DUPLICATE KEY UPDATE employee_number=VALUES(employee_number),first_name=VALUES(first_name),last_name=VALUES(last_name),department=VALUES(department),contact_number=VALUES(contact_number);
INSERT INTO users (username,email,password_hash,role_id,is_active) SELECT 'riza.hawkeye','riza.hawkeye@school.edu','$2b$10$uMAM1/XslMrSv1LN63dj3uWmjULiK9GVUp7SpGG8/u707jbxXoy8W',role_id,1 FROM roles WHERE role_name='faculty' ON DUPLICATE KEY UPDATE password_hash=VALUES(password_hash),role_id=VALUES(role_id),is_active=1;
INSERT INTO faculty (user_id,employee_number,first_name,last_name,department,contact_number) SELECT user_id,'FAC-2026-003','Riza','Hawkeye','Department of Information Technology','09171000003' FROM users WHERE username='riza.hawkeye' ON DUPLICATE KEY UPDATE employee_number=VALUES(employee_number),first_name=VALUES(first_name),last_name=VALUES(last_name),department=VALUES(department),contact_number=VALUES(contact_number);
INSERT INTO users (username,email,password_hash,role_id,is_active) SELECT 'roy.mustang','roy.mustang@school.edu','$2b$10$uMAM1/XslMrSv1LN63dj3uWmjULiK9GVUp7SpGG8/u707jbxXoy8W',role_id,1 FROM roles WHERE role_name='faculty' ON DUPLICATE KEY UPDATE password_hash=VALUES(password_hash),role_id=VALUES(role_id),is_active=1;
INSERT INTO faculty (user_id,employee_number,first_name,last_name,department,contact_number) SELECT user_id,'FAC-2026-004','Roy','Mustang','Department of Business','09171000004' FROM users WHERE username='roy.mustang' ON DUPLICATE KEY UPDATE employee_number=VALUES(employee_number),first_name=VALUES(first_name),last_name=VALUES(last_name),department=VALUES(department),contact_number=VALUES(contact_number);
INSERT INTO users (username,email,password_hash,role_id,is_active) SELECT 'erwin.smith','erwin.smith@school.edu','$2b$10$uMAM1/XslMrSv1LN63dj3uWmjULiK9GVUp7SpGG8/u707jbxXoy8W',role_id,1 FROM roles WHERE role_name='faculty' ON DUPLICATE KEY UPDATE password_hash=VALUES(password_hash),role_id=VALUES(role_id),is_active=1;
INSERT INTO faculty (user_id,employee_number,first_name,last_name,department,contact_number) SELECT user_id,'FAC-2026-005','Erwin','Smith','Department of Business','09171000005' FROM users WHERE username='erwin.smith' ON DUPLICATE KEY UPDATE employee_number=VALUES(employee_number),first_name=VALUES(first_name),last_name=VALUES(last_name),department=VALUES(department),contact_number=VALUES(contact_number);
INSERT INTO users (username,email,password_hash,role_id,is_active) SELECT 'nami.robin','nami.robin@school.edu','$2b$10$uMAM1/XslMrSv1LN63dj3uWmjULiK9GVUp7SpGG8/u707jbxXoy8W',role_id,1 FROM roles WHERE role_name='faculty' ON DUPLICATE KEY UPDATE password_hash=VALUES(password_hash),role_id=VALUES(role_id),is_active=1;
INSERT INTO faculty (user_id,employee_number,first_name,last_name,department,contact_number) SELECT user_id,'FAC-2026-006','Nami','Robin','Department of Hospitality Management','09171000006' FROM users WHERE username='nami.robin' ON DUPLICATE KEY UPDATE employee_number=VALUES(employee_number),first_name=VALUES(first_name),last_name=VALUES(last_name),department=VALUES(department),contact_number=VALUES(contact_number);
INSERT INTO users (username,email,password_hash,role_id,is_active) SELECT 'soma.yukihira','soma.yukihira@school.edu','$2b$10$uMAM1/XslMrSv1LN63dj3uWmjULiK9GVUp7SpGG8/u707jbxXoy8W',role_id,1 FROM roles WHERE role_name='faculty' ON DUPLICATE KEY UPDATE password_hash=VALUES(password_hash),role_id=VALUES(role_id),is_active=1;
INSERT INTO faculty (user_id,employee_number,first_name,last_name,department,contact_number) SELECT user_id,'FAC-2026-007','Soma','Yukihira','Department of Hospitality Management','09171000007' FROM users WHERE username='soma.yukihira' ON DUPLICATE KEY UPDATE employee_number=VALUES(employee_number),first_name=VALUES(first_name),last_name=VALUES(last_name),department=VALUES(department),contact_number=VALUES(contact_number);
INSERT INTO users (username,email,password_hash,role_id,is_active) SELECT 'aizawa.shota','aizawa.shota@school.edu','$2b$10$uMAM1/XslMrSv1LN63dj3uWmjULiK9GVUp7SpGG8/u707jbxXoy8W',role_id,1 FROM roles WHERE role_name='faculty' ON DUPLICATE KEY UPDATE password_hash=VALUES(password_hash),role_id=VALUES(role_id),is_active=1;
INSERT INTO faculty (user_id,employee_number,first_name,last_name,department,contact_number) SELECT user_id,'FAC-2026-008','Aizawa','Shota','Department of Education','09171000008' FROM users WHERE username='aizawa.shota' ON DUPLICATE KEY UPDATE employee_number=VALUES(employee_number),first_name=VALUES(first_name),last_name=VALUES(last_name),department=VALUES(department),contact_number=VALUES(contact_number);
INSERT INTO users (username,email,password_hash,role_id,is_active) SELECT 'iruka.umino','iruka.umino@school.edu','$2b$10$uMAM1/XslMrSv1LN63dj3uWmjULiK9GVUp7SpGG8/u707jbxXoy8W',role_id,1 FROM roles WHERE role_name='faculty' ON DUPLICATE KEY UPDATE password_hash=VALUES(password_hash),role_id=VALUES(role_id),is_active=1;
INSERT INTO faculty (user_id,employee_number,first_name,last_name,department,contact_number) SELECT user_id,'FAC-2026-009','Iruka','Umino','Department of Education','09171000009' FROM users WHERE username='iruka.umino' ON DUPLICATE KEY UPDATE employee_number=VALUES(employee_number),first_name=VALUES(first_name),last_name=VALUES(last_name),department=VALUES(department),contact_number=VALUES(contact_number);
INSERT INTO users (username,email,password_hash,role_id,is_active) SELECT 'maes.hughes','maes.hughes@school.edu','$2b$10$uMAM1/XslMrSv1LN63dj3uWmjULiK9GVUp7SpGG8/u707jbxXoy8W',role_id,1 FROM roles WHERE role_name='faculty' ON DUPLICATE KEY UPDATE password_hash=VALUES(password_hash),role_id=VALUES(role_id),is_active=1;
INSERT INTO faculty (user_id,employee_number,first_name,last_name,department,contact_number) SELECT user_id,'FAC-2026-010','Maes','Hughes','Department of Education','09171000010' FROM users WHERE username='maes.hughes' ON DUPLICATE KEY UPDATE employee_number=VALUES(employee_number),first_name=VALUES(first_name),last_name=VALUES(last_name),department=VALUES(department),contact_number=VALUES(contact_number);

-- 7. Twenty course codes/subjects: two subjects per year level for each program
INSERT INTO courses (course_code,course_title,description,units,program_id,year_level) SELECT 'IT101','Introduction to Computing','Fundamental concepts of computing and information technology.',3,program_id,1 FROM programs WHERE program_code='BSIT' ON DUPLICATE KEY UPDATE course_title=VALUES(course_title),description=VALUES(description),units=VALUES(units),program_id=VALUES(program_id),year_level=VALUES(year_level);
INSERT INTO courses (course_code,course_title,description,units,program_id,year_level) SELECT 'IT102','Programming Fundamentals','Problem solving, algorithms, and introductory programming.',3,program_id,1 FROM programs WHERE program_code='BSIT' ON DUPLICATE KEY UPDATE course_title=VALUES(course_title),description=VALUES(description),units=VALUES(units),program_id=VALUES(program_id),year_level=VALUES(year_level);
INSERT INTO courses (course_code,course_title,description,units,program_id,year_level) SELECT 'IT201','Data Structures and Algorithms','Data organization, algorithm analysis, and implementation.',3,program_id,2 FROM programs WHERE program_code='BSIT' ON DUPLICATE KEY UPDATE course_title=VALUES(course_title),description=VALUES(description),units=VALUES(units),program_id=VALUES(program_id),year_level=VALUES(year_level);
INSERT INTO courses (course_code,course_title,description,units,program_id,year_level) SELECT 'IT202','Database Management Systems','Relational database design, SQL, and database administration.',3,program_id,2 FROM programs WHERE program_code='BSIT' ON DUPLICATE KEY UPDATE course_title=VALUES(course_title),description=VALUES(description),units=VALUES(units),program_id=VALUES(program_id),year_level=VALUES(year_level);
INSERT INTO courses (course_code,course_title,description,units,program_id,year_level) SELECT 'CS101','Computer Science Concepts','Foundations of computer science and computational thinking.',3,program_id,1 FROM programs WHERE program_code='BSCS' ON DUPLICATE KEY UPDATE course_title=VALUES(course_title),description=VALUES(description),units=VALUES(units),program_id=VALUES(program_id),year_level=VALUES(year_level);
INSERT INTO courses (course_code,course_title,description,units,program_id,year_level) SELECT 'CS102','Discrete Mathematics','Logic, sets, relations, functions, and combinatorics for computing.',3,program_id,1 FROM programs WHERE program_code='BSCS' ON DUPLICATE KEY UPDATE course_title=VALUES(course_title),description=VALUES(description),units=VALUES(units),program_id=VALUES(program_id),year_level=VALUES(year_level);
INSERT INTO courses (course_code,course_title,description,units,program_id,year_level) SELECT 'CS201','Algorithm Design and Analysis','Design strategies and analysis of computational algorithms.',3,program_id,2 FROM programs WHERE program_code='BSCS' ON DUPLICATE KEY UPDATE course_title=VALUES(course_title),description=VALUES(description),units=VALUES(units),program_id=VALUES(program_id),year_level=VALUES(year_level);
INSERT INTO courses (course_code,course_title,description,units,program_id,year_level) SELECT 'CS202','Software Engineering','Software development processes, requirements, and testing.',3,program_id,2 FROM programs WHERE program_code='BSCS' ON DUPLICATE KEY UPDATE course_title=VALUES(course_title),description=VALUES(description),units=VALUES(units),program_id=VALUES(program_id),year_level=VALUES(year_level);
INSERT INTO courses (course_code,course_title,description,units,program_id,year_level) SELECT 'BA101','Principles of Management','Introduction to management functions and organizational practices.',3,program_id,1 FROM programs WHERE program_code='BSBA' ON DUPLICATE KEY UPDATE course_title=VALUES(course_title),description=VALUES(description),units=VALUES(units),program_id=VALUES(program_id),year_level=VALUES(year_level);
INSERT INTO courses (course_code,course_title,description,units,program_id,year_level) SELECT 'BA102','Business Mathematics','Mathematical methods used in business decision-making.',3,program_id,1 FROM programs WHERE program_code='BSBA' ON DUPLICATE KEY UPDATE course_title=VALUES(course_title),description=VALUES(description),units=VALUES(units),program_id=VALUES(program_id),year_level=VALUES(year_level);
INSERT INTO courses (course_code,course_title,description,units,program_id,year_level) SELECT 'BA201','Marketing Management','Marketing principles, planning, and market analysis.',3,program_id,2 FROM programs WHERE program_code='BSBA' ON DUPLICATE KEY UPDATE course_title=VALUES(course_title),description=VALUES(description),units=VALUES(units),program_id=VALUES(program_id),year_level=VALUES(year_level);
INSERT INTO courses (course_code,course_title,description,units,program_id,year_level) SELECT 'BA202','Financial Accounting','Accounting concepts, recording, and financial statements.',3,program_id,2 FROM programs WHERE program_code='BSBA' ON DUPLICATE KEY UPDATE course_title=VALUES(course_title),description=VALUES(description),units=VALUES(units),program_id=VALUES(program_id),year_level=VALUES(year_level);
INSERT INTO courses (course_code,course_title,description,units,program_id,year_level) SELECT 'HM101','Introduction to Hospitality Management','Overview of hospitality and tourism operations.',3,program_id,1 FROM programs WHERE program_code='BSHM' ON DUPLICATE KEY UPDATE course_title=VALUES(course_title),description=VALUES(description),units=VALUES(units),program_id=VALUES(program_id),year_level=VALUES(year_level);
INSERT INTO courses (course_code,course_title,description,units,program_id,year_level) SELECT 'HM102','Food Safety and Sanitation','Food hygiene, sanitation standards, and safety practices.',3,program_id,1 FROM programs WHERE program_code='BSHM' ON DUPLICATE KEY UPDATE course_title=VALUES(course_title),description=VALUES(description),units=VALUES(units),program_id=VALUES(program_id),year_level=VALUES(year_level);
INSERT INTO courses (course_code,course_title,description,units,program_id,year_level) SELECT 'HM201','Front Office Operations','Guest services, reservations, and front office procedures.',3,program_id,2 FROM programs WHERE program_code='BSHM' ON DUPLICATE KEY UPDATE course_title=VALUES(course_title),description=VALUES(description),units=VALUES(units),program_id=VALUES(program_id),year_level=VALUES(year_level);
INSERT INTO courses (course_code,course_title,description,units,program_id,year_level) SELECT 'HM202','Food and Beverage Service','Food service operations and dining room management.',3,program_id,2 FROM programs WHERE program_code='BSHM' ON DUPLICATE KEY UPDATE course_title=VALUES(course_title),description=VALUES(description),units=VALUES(units),program_id=VALUES(program_id),year_level=VALUES(year_level);
INSERT INTO courses (course_code,course_title,description,units,program_id,year_level) SELECT 'ED101','Foundations of Education','Historical, philosophical, and social foundations of education.',3,program_id,1 FROM programs WHERE program_code='BSED' ON DUPLICATE KEY UPDATE course_title=VALUES(course_title),description=VALUES(description),units=VALUES(units),program_id=VALUES(program_id),year_level=VALUES(year_level);
INSERT INTO courses (course_code,course_title,description,units,program_id,year_level) SELECT 'ED102','Child and Adolescent Development','Human development and learning across childhood and adolescence.',3,program_id,1 FROM programs WHERE program_code='BSED' ON DUPLICATE KEY UPDATE course_title=VALUES(course_title),description=VALUES(description),units=VALUES(units),program_id=VALUES(program_id),year_level=VALUES(year_level);
INSERT INTO courses (course_code,course_title,description,units,program_id,year_level) SELECT 'ED201','The Teaching Profession','Professional roles, ethics, and responsibilities of teachers.',3,program_id,2 FROM programs WHERE program_code='BSED' ON DUPLICATE KEY UPDATE course_title=VALUES(course_title),description=VALUES(description),units=VALUES(units),program_id=VALUES(program_id),year_level=VALUES(year_level);
INSERT INTO courses (course_code,course_title,description,units,program_id,year_level) SELECT 'ED202','Assessment of Learning','Principles and practices of educational assessment.',3,program_id,2 FROM programs WHERE program_code='BSED' ON DUPLICATE KEY UPDATE course_title=VALUES(course_title),description=VALUES(description),units=VALUES(units),program_id=VALUES(program_id),year_level=VALUES(year_level);

-- 8. Standard clearance requirements (no student clearance rows are created)
INSERT INTO clearance_types (requirement_name,description) VALUES ('Library','Return borrowed library materials and settle library obligations.'),('Accounting','Verify outstanding balances and payment records.'),('Department','Complete department-level enrollment requirements.') ON DUPLICATE KEY UPDATE description=VALUES(description);

-- 9. Class offerings: 20 course schedules, one section per program/year level
-- Course, term, faculty, and room are all resolved by joins; no session variables are used.
INSERT INTO course_offerings (course_id,term_id,faculty_user_id,section_code,day_of_week,start_time,end_time,room,capacity,is_open) SELECT c.course_id,t.term_id,f.user_id,'BSIT-1A','Monday','08:00:00','08:50:00','Room 301',40,1 FROM courses c JOIN academic_terms t ON t.school_year='2026-2027' AND t.semester='1st Semester' JOIN faculty f ON f.employee_number='FAC-2026-001' WHERE c.course_code='IT101' ON DUPLICATE KEY UPDATE faculty_user_id=VALUES(faculty_user_id),day_of_week=VALUES(day_of_week),start_time=VALUES(start_time),end_time=VALUES(end_time),room=VALUES(room),capacity=VALUES(capacity),is_open=VALUES(is_open);
INSERT INTO course_offerings (course_id,term_id,faculty_user_id,section_code,day_of_week,start_time,end_time,room,capacity,is_open) SELECT c.course_id,t.term_id,f.user_id,'BSIT-1A','Tuesday','10:00:00','10:50:00','Lab 1',40,1 FROM courses c JOIN academic_terms t ON t.school_year='2026-2027' AND t.semester='1st Semester' JOIN faculty f ON f.employee_number='FAC-2026-001' WHERE c.course_code='IT102' ON DUPLICATE KEY UPDATE faculty_user_id=VALUES(faculty_user_id),day_of_week=VALUES(day_of_week),start_time=VALUES(start_time),end_time=VALUES(end_time),room=VALUES(room),capacity=VALUES(capacity),is_open=VALUES(is_open);
INSERT INTO course_offerings (course_id,term_id,faculty_user_id,section_code,day_of_week,start_time,end_time,room,capacity,is_open) SELECT c.course_id,t.term_id,f.user_id,'BSIT-2A','Monday','08:00:00','08:50:00','Room 302',40,1 FROM courses c JOIN academic_terms t ON t.school_year='2026-2027' AND t.semester='1st Semester' JOIN faculty f ON f.employee_number='FAC-2026-001' WHERE c.course_code='IT201' ON DUPLICATE KEY UPDATE faculty_user_id=VALUES(faculty_user_id),day_of_week=VALUES(day_of_week),start_time=VALUES(start_time),end_time=VALUES(end_time),room=VALUES(room),capacity=VALUES(capacity),is_open=VALUES(is_open);
INSERT INTO course_offerings (course_id,term_id,faculty_user_id,section_code,day_of_week,start_time,end_time,room,capacity,is_open) SELECT c.course_id,t.term_id,f.user_id,'BSIT-2A','Tuesday','10:00:00','10:50:00','Lab 2',40,1 FROM courses c JOIN academic_terms t ON t.school_year='2026-2027' AND t.semester='1st Semester' JOIN faculty f ON f.employee_number='FAC-2026-001' WHERE c.course_code='IT202' ON DUPLICATE KEY UPDATE faculty_user_id=VALUES(faculty_user_id),day_of_week=VALUES(day_of_week),start_time=VALUES(start_time),end_time=VALUES(end_time),room=VALUES(room),capacity=VALUES(capacity),is_open=VALUES(is_open);
INSERT INTO course_offerings (course_id,term_id,faculty_user_id,section_code,day_of_week,start_time,end_time,room,capacity,is_open) SELECT c.course_id,t.term_id,f.user_id,'BSCS-1A','Tuesday','08:00:00','08:50:00','Room 303',40,1 FROM courses c JOIN academic_terms t ON t.school_year='2026-2027' AND t.semester='1st Semester' JOIN faculty f ON f.employee_number='FAC-2026-002' WHERE c.course_code='CS101' ON DUPLICATE KEY UPDATE faculty_user_id=VALUES(faculty_user_id),day_of_week=VALUES(day_of_week),start_time=VALUES(start_time),end_time=VALUES(end_time),room=VALUES(room),capacity=VALUES(capacity),is_open=VALUES(is_open);
INSERT INTO course_offerings (course_id,term_id,faculty_user_id,section_code,day_of_week,start_time,end_time,room,capacity,is_open) SELECT c.course_id,t.term_id,f.user_id,'BSCS-1A','Wednesday','10:00:00','10:50:00','Lab 3',40,1 FROM courses c JOIN academic_terms t ON t.school_year='2026-2027' AND t.semester='1st Semester' JOIN faculty f ON f.employee_number='FAC-2026-002' WHERE c.course_code='CS102' ON DUPLICATE KEY UPDATE faculty_user_id=VALUES(faculty_user_id),day_of_week=VALUES(day_of_week),start_time=VALUES(start_time),end_time=VALUES(end_time),room=VALUES(room),capacity=VALUES(capacity),is_open=VALUES(is_open);
INSERT INTO course_offerings (course_id,term_id,faculty_user_id,section_code,day_of_week,start_time,end_time,room,capacity,is_open) SELECT c.course_id,t.term_id,f.user_id,'BSCS-2A','Tuesday','08:00:00','08:50:00','Room 304',40,1 FROM courses c JOIN academic_terms t ON t.school_year='2026-2027' AND t.semester='1st Semester' JOIN faculty f ON f.employee_number='FAC-2026-002' WHERE c.course_code='CS201' ON DUPLICATE KEY UPDATE faculty_user_id=VALUES(faculty_user_id),day_of_week=VALUES(day_of_week),start_time=VALUES(start_time),end_time=VALUES(end_time),room=VALUES(room),capacity=VALUES(capacity),is_open=VALUES(is_open);
INSERT INTO course_offerings (course_id,term_id,faculty_user_id,section_code,day_of_week,start_time,end_time,room,capacity,is_open) SELECT c.course_id,t.term_id,f.user_id,'BSCS-2A','Wednesday','10:00:00','10:50:00','Lab 4',40,1 FROM courses c JOIN academic_terms t ON t.school_year='2026-2027' AND t.semester='1st Semester' JOIN faculty f ON f.employee_number='FAC-2026-002' WHERE c.course_code='CS202' ON DUPLICATE KEY UPDATE faculty_user_id=VALUES(faculty_user_id),day_of_week=VALUES(day_of_week),start_time=VALUES(start_time),end_time=VALUES(end_time),room=VALUES(room),capacity=VALUES(capacity),is_open=VALUES(is_open);
INSERT INTO course_offerings (course_id,term_id,faculty_user_id,section_code,day_of_week,start_time,end_time,room,capacity,is_open) SELECT c.course_id,t.term_id,f.user_id,'BSBA-1A','Wednesday','08:00:00','08:50:00','Room 305',40,1 FROM courses c JOIN academic_terms t ON t.school_year='2026-2027' AND t.semester='1st Semester' JOIN faculty f ON f.employee_number='FAC-2026-004' WHERE c.course_code='BA101' ON DUPLICATE KEY UPDATE faculty_user_id=VALUES(faculty_user_id),day_of_week=VALUES(day_of_week),start_time=VALUES(start_time),end_time=VALUES(end_time),room=VALUES(room),capacity=VALUES(capacity),is_open=VALUES(is_open);
INSERT INTO course_offerings (course_id,term_id,faculty_user_id,section_code,day_of_week,start_time,end_time,room,capacity,is_open) SELECT c.course_id,t.term_id,f.user_id,'BSBA-1A','Thursday','10:00:00','10:50:00','Room 306',40,1 FROM courses c JOIN academic_terms t ON t.school_year='2026-2027' AND t.semester='1st Semester' JOIN faculty f ON f.employee_number='FAC-2026-004' WHERE c.course_code='BA102' ON DUPLICATE KEY UPDATE faculty_user_id=VALUES(faculty_user_id),day_of_week=VALUES(day_of_week),start_time=VALUES(start_time),end_time=VALUES(end_time),room=VALUES(room),capacity=VALUES(capacity),is_open=VALUES(is_open);
INSERT INTO course_offerings (course_id,term_id,faculty_user_id,section_code,day_of_week,start_time,end_time,room,capacity,is_open) SELECT c.course_id,t.term_id,f.user_id,'BSBA-2A','Wednesday','08:00:00','08:50:00','Room 307',40,1 FROM courses c JOIN academic_terms t ON t.school_year='2026-2027' AND t.semester='1st Semester' JOIN faculty f ON f.employee_number='FAC-2026-004' WHERE c.course_code='BA201' ON DUPLICATE KEY UPDATE faculty_user_id=VALUES(faculty_user_id),day_of_week=VALUES(day_of_week),start_time=VALUES(start_time),end_time=VALUES(end_time),room=VALUES(room),capacity=VALUES(capacity),is_open=VALUES(is_open);
INSERT INTO course_offerings (course_id,term_id,faculty_user_id,section_code,day_of_week,start_time,end_time,room,capacity,is_open) SELECT c.course_id,t.term_id,f.user_id,'BSBA-2A','Thursday','10:00:00','10:50:00','Room 308',40,1 FROM courses c JOIN academic_terms t ON t.school_year='2026-2027' AND t.semester='1st Semester' JOIN faculty f ON f.employee_number='FAC-2026-004' WHERE c.course_code='BA202' ON DUPLICATE KEY UPDATE faculty_user_id=VALUES(faculty_user_id),day_of_week=VALUES(day_of_week),start_time=VALUES(start_time),end_time=VALUES(end_time),room=VALUES(room),capacity=VALUES(capacity),is_open=VALUES(is_open);
INSERT INTO course_offerings (course_id,term_id,faculty_user_id,section_code,day_of_week,start_time,end_time,room,capacity,is_open) SELECT c.course_id,t.term_id,f.user_id,'BSHM-1A','Thursday','08:00:00','08:50:00','Room 309',40,1 FROM courses c JOIN academic_terms t ON t.school_year='2026-2027' AND t.semester='1st Semester' JOIN faculty f ON f.employee_number='FAC-2026-006' WHERE c.course_code='HM101' ON DUPLICATE KEY UPDATE faculty_user_id=VALUES(faculty_user_id),day_of_week=VALUES(day_of_week),start_time=VALUES(start_time),end_time=VALUES(end_time),room=VALUES(room),capacity=VALUES(capacity),is_open=VALUES(is_open);
INSERT INTO course_offerings (course_id,term_id,faculty_user_id,section_code,day_of_week,start_time,end_time,room,capacity,is_open) SELECT c.course_id,t.term_id,f.user_id,'BSHM-1A','Friday','10:00:00','10:50:00','Room 310',40,1 FROM courses c JOIN academic_terms t ON t.school_year='2026-2027' AND t.semester='1st Semester' JOIN faculty f ON f.employee_number='FAC-2026-006' WHERE c.course_code='HM102' ON DUPLICATE KEY UPDATE faculty_user_id=VALUES(faculty_user_id),day_of_week=VALUES(day_of_week),start_time=VALUES(start_time),end_time=VALUES(end_time),room=VALUES(room),capacity=VALUES(capacity),is_open=VALUES(is_open);
INSERT INTO course_offerings (course_id,term_id,faculty_user_id,section_code,day_of_week,start_time,end_time,room,capacity,is_open) SELECT c.course_id,t.term_id,f.user_id,'BSHM-2A','Thursday','08:00:00','08:50:00','Room 311',40,1 FROM courses c JOIN academic_terms t ON t.school_year='2026-2027' AND t.semester='1st Semester' JOIN faculty f ON f.employee_number='FAC-2026-006' WHERE c.course_code='HM201' ON DUPLICATE KEY UPDATE faculty_user_id=VALUES(faculty_user_id),day_of_week=VALUES(day_of_week),start_time=VALUES(start_time),end_time=VALUES(end_time),room=VALUES(room),capacity=VALUES(capacity),is_open=VALUES(is_open);
INSERT INTO course_offerings (course_id,term_id,faculty_user_id,section_code,day_of_week,start_time,end_time,room,capacity,is_open) SELECT c.course_id,t.term_id,f.user_id,'BSHM-2A','Friday','10:00:00','10:50:00','Room 312',40,1 FROM courses c JOIN academic_terms t ON t.school_year='2026-2027' AND t.semester='1st Semester' JOIN faculty f ON f.employee_number='FAC-2026-006' WHERE c.course_code='HM202' ON DUPLICATE KEY UPDATE faculty_user_id=VALUES(faculty_user_id),day_of_week=VALUES(day_of_week),start_time=VALUES(start_time),end_time=VALUES(end_time),room=VALUES(room),capacity=VALUES(capacity),is_open=VALUES(is_open);
INSERT INTO course_offerings (course_id,term_id,faculty_user_id,section_code,day_of_week,start_time,end_time,room,capacity,is_open) SELECT c.course_id,t.term_id,f.user_id,'BSED-1A','Friday','08:00:00','08:50:00','Room 313',40,1 FROM courses c JOIN academic_terms t ON t.school_year='2026-2027' AND t.semester='1st Semester' JOIN faculty f ON f.employee_number='FAC-2026-008' WHERE c.course_code='ED101' ON DUPLICATE KEY UPDATE faculty_user_id=VALUES(faculty_user_id),day_of_week=VALUES(day_of_week),start_time=VALUES(start_time),end_time=VALUES(end_time),room=VALUES(room),capacity=VALUES(capacity),is_open=VALUES(is_open);
INSERT INTO course_offerings (course_id,term_id,faculty_user_id,section_code,day_of_week,start_time,end_time,room,capacity,is_open) SELECT c.course_id,t.term_id,f.user_id,'BSED-1A','Monday','10:00:00','10:50:00','Room 314',40,1 FROM courses c JOIN academic_terms t ON t.school_year='2026-2027' AND t.semester='1st Semester' JOIN faculty f ON f.employee_number='FAC-2026-008' WHERE c.course_code='ED102' ON DUPLICATE KEY UPDATE faculty_user_id=VALUES(faculty_user_id),day_of_week=VALUES(day_of_week),start_time=VALUES(start_time),end_time=VALUES(end_time),room=VALUES(room),capacity=VALUES(capacity),is_open=VALUES(is_open);
INSERT INTO course_offerings (course_id,term_id,faculty_user_id,section_code,day_of_week,start_time,end_time,room,capacity,is_open) SELECT c.course_id,t.term_id,f.user_id,'BSED-2A','Friday','08:00:00','08:50:00','Room 315',40,1 FROM courses c JOIN academic_terms t ON t.school_year='2026-2027' AND t.semester='1st Semester' JOIN faculty f ON f.employee_number='FAC-2026-008' WHERE c.course_code='ED201' ON DUPLICATE KEY UPDATE faculty_user_id=VALUES(faculty_user_id),day_of_week=VALUES(day_of_week),start_time=VALUES(start_time),end_time=VALUES(end_time),room=VALUES(room),capacity=VALUES(capacity),is_open=VALUES(is_open);
INSERT INTO course_offerings (course_id,term_id,faculty_user_id,section_code,day_of_week,start_time,end_time,room,capacity,is_open) SELECT c.course_id,t.term_id,f.user_id,'BSED-2A','Monday','10:00:00','10:50:00','Room 316',40,1 FROM courses c JOIN academic_terms t ON t.school_year='2026-2027' AND t.semester='1st Semester' JOIN faculty f ON f.employee_number='FAC-2026-008' WHERE c.course_code='ED202' ON DUPLICATE KEY UPDATE faculty_user_id=VALUES(faculty_user_id),day_of_week=VALUES(day_of_week),start_time=VALUES(start_time),end_time=VALUES(end_time),room=VALUES(room),capacity=VALUES(capacity),is_open=VALUES(is_open);

-- IMPORTANT: No rows are inserted into students, student_clearances, enrollments,
-- preregistration_forms, enrollment_subjects, or grades. Add student-specific records
-- through the School Enrollment System after creating student accounts.
