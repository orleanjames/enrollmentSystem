# Database Design and Normalization

The schema is designed to keep each type of information in its own table and connect related records with primary and foreign keys. The main database is `school_enrollment_system`.

## Tables

| Table | Purpose |
|---|---|
| `roles` | Stores administrator, student, and faculty roles. |
| `permissions` | Stores system permissions by key. |
| `role_permissions` | Bridge table linking roles and permissions (many-to-many). |
| `users` | Stores login username, email, password hash, role, and account status. |
| `programs` | Stores degree program information. |
| `students` | Stores student-only profile and academic information. |
| `faculty` | Stores faculty-only profile information. |
| `academic_terms` | Stores school year, semester, and the active-term flag. |
| `courses` | Stores the course catalog, program, units, and year level. |
| `course_offerings` | Stores section, schedule, room, capacity, faculty, and term for a course. |
| `clearance_types` | Stores reusable clearance requirement names. |
| `student_clearances` | Bridge/transaction table assigning clearance requirements to a student for a term. |
| `enrollments` | Stores each student's term application, status, and review information. |
| `preregistration_forms` | Stores the additional form used by irregular students. |
| `enrollment_subjects` | Bridge table connecting an enrollment with its selected course offerings. |
| `grades` | Stores grades for one enrollment subject. |

## Important relationships

- One role can be assigned to many users. A role can have many permissions, and a permission can belong to many roles through `role_permissions`.
- One user can have one student profile or one faculty profile.
- One program has many students and courses.
- A course can have many offerings across academic terms.
- A faculty member can be assigned to many course offerings.
- A student can have many clearance records, one for each clearance requirement and academic term.
- A student can submit one enrollment application for each academic term.
- One enrollment can contain many course offerings through `enrollment_subjects`.
- Each enrollment subject has one grade record.
- An irregular enrollment can have one pre-registration form.

## Normalization notes

### First Normal Form (1NF)

Each table has a primary key. Each column stores a single value; subject selections are not stored as comma-separated values in the enrollment row. Repeating subject rows are stored in `enrollment_subjects`.

### Second Normal Form (2NF)

The bridge table `role_permissions` uses the complete `(role_id, permission_id)` key. Attributes that describe a role or permission are stored in their own tables, not in the bridge table. Enrollment subject rows use an independent key and a unique `(enrollment_id, offering_id)` constraint.

### Third Normal Form (3NF)

User authentication data is separated from student and faculty profile information. Program names are stored in `programs`, course titles are stored in `courses`, faculty data is stored in `faculty`, and academic term details are stored in `academic_terms`. The enrollment record stores foreign keys and application-specific details rather than repeating program, course, and term descriptions.

## Integrity rules

- Unique keys prevent duplicate usernames, email addresses, student numbers, course codes, program codes, and employee numbers.
- Foreign keys keep related records synchronized and prevent orphaned references.
- `UNIQUE (student_user_id, term_id)` prevents multiple enrollment applications for the same student and term.
- `UNIQUE (enrollment_id, offering_id)` prevents duplicate subject selections within one application.
- `UNIQUE (student_user_id, term_id, clearance_type_id)` prevents duplicate clearance requirements for the same student and term.
- Grade and unit checks restrict invalid numeric values.
- Enrollment and grade status columns use controlled enumerations.
