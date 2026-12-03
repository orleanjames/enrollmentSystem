# School Enrollment System

A college-level School Enrollment System built with React, React Hooks, React Router DOM, Zustand, Axios, Tailwind CSS, Express, and MySQL. The system uses separate pages, a top navigation bar, and a white-and-green design.

## 1. Included technologies

- **React + React Hooks:** page components, forms, state, and data loading.
- **React Router DOM:** separate pages and protected routes.
- **Zustand:** shared login session and user role state.
- **Axios:** API communication with the Express backend.
- **Tailwind CSS:** responsive layout and styling.
- **Node.js + Express:** API, authentication, validations, and business rules.
- **MySQL:** persistent data storage, relationships, and normalized tables.

## 2. Project structure

```text
School-Enrollment-System/
├── client/
│   ├── src/
│   │   ├── components/       # Navigation, protected route, reusable UI
│   │   ├── pages/            # One file per system page
│   │   ├── services/         # Axios API setup
│   │   ├── store/            # Zustand session store
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   └── index.css
│   ├── .env.example
│   ├── package.json
│   └── vite.config.js
├── server/
│   ├── scripts/seed.js       # Demo roles and sample data
│   ├── src/
│   │   ├── middleware/       # JWT authentication and role checks
│   │   ├── routes/           # Auth, admin, and student API routes
│   │   ├── db.js
│   │   └── server.js
│   ├── .env.example
│   └── package.json
├── database/schema.sql
├── docs/
│   ├── School-Enrollment-System-Flowchart.webp
│   ├── DCIT-26-Final-Laboratory-Requirements.pdf
│   ├── DATABASE-DESIGN.md
│   └── FLOWCHART-MAPPING.md
└── README.md
```

## 3. Requirements before running

Install these on your computer:

1. Node.js (LTS) and npm.
2. MySQL Server 8.0 or later.
3. MySQL Workbench, phpMyAdmin, or another MySQL client.

## 4. Database setup

1. Start MySQL Server.
2. Open MySQL Workbench or phpMyAdmin.
3. Import or run `database/schema.sql`. This creates the `school_enrollment_system` database and its normalized tables.
4. Copy `server/.env.example` to `server/.env`.
5. Edit the database connection values in `server/.env`:

```env
PORT=5000
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_mysql_password
DB_NAME=school_enrollment_system
JWT_SECRET=replace-with-a-long-random-secret
CLIENT_URL=http://localhost:5173
```

6. Run the demo data script from the project root:

```bash
npm run seed
```

The seed script creates role and permission records, one BSIT program, an active 2026-2027 first-semester term, demo accounts, clearance requirements, sample courses, and class schedules. Student clearance entries are marked cleared for demonstration. No student enrollment or grade records are fabricated.

## 5. Install and run the system

Open a terminal inside the `School-Enrollment-System` folder.

Install the root, API, and frontend packages:

```bash
npm run install:all
```

Create the client environment file by copying `client/.env.example` to `client/.env`. The default API address is:

```env
VITE_API_URL=http://localhost:5000/api
```

Start the frontend and backend together:

```bash
npm run dev
```

Open the frontend in your browser:

```text
http://localhost:5173
```

The API health check is:

```text
http://localhost:5000/api/health
```

It should return a database-connected status.

## 6. Demo login accounts

| User role | Username / Email | Password |
|---|---|---|
| Admin | `admin` or `admin@school.edu` | `Admin123!` |
| Regular student | `student` or `student@school.edu` | `Student123!` |
| Irregular student | `irregular` or `irregular@school.edu` | `Irregular123!` |
| Faculty | `faculty` or `faculty@school.edu` | `Faculty123!` |

These are demonstration credentials only. Change them before using the project outside a classroom demo. The administrator can create additional student and faculty accounts through **User & Access Control**.

## 7. System roles

### Administrator

- View dashboard analytics.
- Review enrollment applications and approve or reject them.
- View and update student and faculty records.
- Update student clearance status.
- Enter, update, and post final grades.
- Create and update courses and class schedules.
- Create accounts and assign administrator, student, or faculty roles.

### Student

- View the student dashboard and account information.
- Check clearance and previous-grade eligibility before enrollment.
- Follow the regular or irregular enrollment process.
- Submit an application and wait for administrator approval.
- View enrollment status, class schedule, and grades ledger.
- Get and print the COR after successful enrollment.

### Faculty

- Log in using an account created by the administrator.
- View the faculty dashboard and assigned class schedule.
- Update basic faculty account details.

The submitted flowchart defines the main operational split as administrator versus non-administrator. Faculty accounts are included because the flowchart explicitly shows faculty account creation. The faculty view is intentionally limited to its assigned schedule and account information; student-only enrollment actions require a student profile.

## 8. Enrollment rules implemented

1. The student logs in and opens the Enrollment Ledger.
2. The API checks the active-term clearance records. Every required item must be `cleared` or `not_required`.
3. The API checks earlier approved enrollments. Every prior enrollment subject must have a posted final grade.
4. If clearance is incomplete, the student is told to finish clearance first.
5. If a previous final grade is missing, enrollment is blocked until grades are posted.
6. If eligible, a regular student submits an application. The API attaches the open subjects configured for that program and year level.
7. If eligible, an irregular student fills out the pre-registration information and selects open subjects.
8. The API checks selected subject validity and capacity, saves the application as `pending`, and waits for administrator review.
9. The administrator approves or rejects the application in Document Review.
10. An approved application becomes `enrolled`; a rejected application becomes `not_enrolled` and can be submitted again after the student reviews the remarks.
11. The student views the result in Enrollment Status. When approved, the student can open and print the COR.

## 9. Database normalization summary

The database separates user login data from student and faculty profiles, and keeps repeated information in related tables. Many-to-many relationships use bridge tables (`role_permissions` and `enrollment_subjects`). See `docs/DATABASE-DESIGN.md` for the relationship and normalization notes.

## 10. Deployment notes

The frontend is configured for a Vercel build using `vercel.json`. The frontend needs a publicly accessible API URL, which you set as the Vercel environment variable `VITE_API_URL`.

The Express API and MySQL database must also be hosted and reachable from the internet. For a beginner-friendly setup, deploy the API to a Node.js hosting service and use a managed MySQL database, then configure:

- API `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `JWT_SECRET`, and `CLIENT_URL`.
- Vercel `VITE_API_URL` to the deployed API URL plus `/api`.

After deployment, test login, all top navigation links, role restrictions, forms, application approval, enrollment eligibility, and COR printing on the published website. This project package is prepared for deployment, but it has not been deployed to a Vercel account from this workspace.

## 11. Important testing checklist

- [ ] Import `database/schema.sql` without SQL errors.
- [ ] Run `npm run seed` after the database is created.
- [ ] `http://localhost:5000/api/health` returns `database: connected`.
- [ ] Admin and student credentials can log in.
- [ ] Admin-only routes reject student and faculty accounts.
- [ ] Admin can create a student and faculty account.
- [ ] Admin can review and decide an application.
- [ ] Pending applications are visible in Enrollment Status.
- [ ] A student with incomplete clearance cannot submit an application.
- [ ] A student with an unposted previous final grade cannot submit an application.
- [ ] Regular and irregular enrollment paths work.
- [ ] A successfully enrolled student can view a COR.
- [ ] Refreshing data shows database updates throughout the system.
- [ ] The client builds successfully with `npm run build`.

## 12. References

The original approved flowchart and DCIT 26 Final Laboratory requirements PDF are included in the `docs` folder. The page list, user roles, required React libraries, and workflow implementation are mapped in `docs/FLOWCHART-MAPPING.md`.
