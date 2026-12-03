# Approved Flowchart to Website Mapping

The source diagram is `School-Enrollment-System-Flowchart.webp`. The original PDF requirements are also included in this folder.

| Flowchart step / branch | Website page or API behavior |
|---|---|
| Start → Log In → Credentials Input → Checking Credentials | `LoginPage.jsx`, `POST /api/auth/login`; passwords are checked using bcrypt and a JWT is returned. |
| Credentials existing? No → Show Error Message | Login page displays the API error and leaves the user on the login screen. |
| Checking User Role → Is the User Admin? Yes | JWT middleware reads the current role; admin is routed to `/admin/dashboard`. |
| Admin Dashboard / View Analytics | `AdminDashboardPage.jsx`, `GET /api/admin/dashboard`. |
| Document Review → View / Select Student Application → Review Application → Approve? | `DocumentReviewPage.jsx`; application details load through `GET /api/admin/applications/:id`; decision is saved through `PATCH /api/admin/applications/:id/review`. |
| Approve? No → Student Not Enrolled | Enrollment status becomes `not_enrolled`, with review remarks. Student can review and submit again. |
| Approve? Yes → Student Enrolled | Enrollment status becomes `enrolled`; student can access COR. |
| Profile & Records → View / Update Student or Faculty Records | `RecordsPage.jsx` and admin student/faculty update endpoints. |
| Update Information → Save Changes? → Save | Server updates records in MySQL and the page reloads current rows. |
| Course and Scheduling → View / Update Course or Schedule | `CoursesPage.jsx`; course and class-offering create/update/delete endpoints. |
| User and Access Control → Create New Account → Student Account / Faculty Account | `UserAccessPage.jsx`; role-specific profile is inserted along with the login record. |
| View User Accounts → Assign Role Permission → Add Changes → Save | User list supports role assignment and activation status. Role and permission tables are seeded in MySQL. |
| Student Dashboard | `StudentDashboardPage.jsx`, `GET /api/student/dashboard`. |
| Account Settings → View / Update → Input Changes → Save | `AccountSettingsPage.jsx`, `GET/PUT /api/student/account`. |
| Schedule Page → View Class Schedules | `SchedulePage.jsx`, `GET /api/student/schedule`. |
| Grades Ledger → View Grades | `GradesPage.jsx`, `GET /api/student/grades`. |
| Enrollment Ledger → Done with Clearance? | `GET /api/student/eligibility` checks all active-term clearance requirements. If incomplete, enrollment is blocked and the student is told to finish clearance first. Admin updates clearances in Profile & Records. |
| Check Grades → Have Complete Grades? | The API checks prior enrolled subjects for a posted final grade. If any prior final grade is not posted, the student is told to wait for grades. Admin posts grades in Profile & Records. |
| Proceed with Enrollment → Are You a Regular Student? Yes | Regular student submits directly; the API attaches all open offerings for the student's program and year level. |
| Are You a Regular Student? No → Irregular Student → Get Pre-registration Form and Fill Out → Select Subjects | Irregular student enters pre-registration details and chooses available offerings on the Enrollment Ledger page. |
| Submit Enrollment Application → Wait for Approval | The API saves an enrollment as `pending`. Student checks `/student/status`; the admin reviews it in Document Review. |
| View Enrollment Status → Are You Enrolled? No | The application remains pending or becomes `not_enrolled`. Student refreshes status; rejected applications can be submitted again. |
| Are You Enrolled? Yes → Successfully Enrolled → Get and View COR | Approved students can open `/student/cor` and print/save the Certificate of Registration. |
| Log Out → End | The top navigation logout action clears the Zustand session and returns to the login page. |

## Navigation

The website uses a top navigation bar, not a sidebar. Admin pages are Dashboard, Document Review, Profile & Records, Course & Scheduling, and User & Access Control. Student pages are Dashboard, Enrollment, Enrollment Status, Schedule, Grades Ledger, COR, and Account Settings. Faculty accounts have a limited dashboard, class schedule, and account settings because the approved flowchart only describes the admin and student operational branches.
