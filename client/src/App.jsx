import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuthStore } from './store/authStore';
import ProtectedRoute from './components/ProtectedRoute';
import AppLayout from './components/AppLayout';
import LoginPage from './pages/LoginPage';
import AdminDashboardPage from './pages/AdminDashboardPage';
import DocumentReviewPage from './pages/DocumentReviewPage';
import RecordsPage from './pages/RecordsPage';
import CoursesPage from './pages/CoursesPage';
import UserAccessPage from './pages/UserAccessPage';
import StudentDashboardPage from './pages/StudentDashboardPage';
import EnrollmentPage from './pages/EnrollmentPage';
import EnrollmentStatusPage from './pages/EnrollmentStatusPage';
import SchedulePage from './pages/SchedulePage';
import GradesPage from './pages/GradesPage';
import AccountSettingsPage from './pages/AccountSettingsPage';

function HomeRedirect() {
  const user = useAuthStore((state) => state.user);
  const token = useAuthStore((state) => state.token);
  if (!token || !user) return <Navigate to="/login" replace />;
  return <Navigate to={user.role === 'admin' ? '/admin/dashboard' : '/student/dashboard'} replace />;
}

function NotFoundPage() {
  return <div className="page-wrap"><div className="card mx-auto max-w-xl py-12 text-center"><h1 className="text-2xl font-bold text-gray-900">Page Not Found</h1><p className="mt-2 text-sm text-gray-500">The page you are looking for does not exist.</p><a className="mt-5 inline-flex text-sm font-semibold text-school-700 hover:underline" href="/">Return to dashboard</a></div></div>;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<HomeRedirect />} />
      <Route path="/login" element={<LoginPage />} />

      <Route element={<ProtectedRoute roles={['admin']} />}>
        <Route element={<AppLayout />}>
          <Route path="/admin/dashboard" element={<AdminDashboardPage />} />
          <Route path="/admin/applications" element={<DocumentReviewPage />} />
          <Route path="/admin/records" element={<RecordsPage />} />
          <Route path="/admin/courses" element={<CoursesPage />} />
          <Route path="/admin/users" element={<UserAccessPage />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute roles={['student','faculty']} />}>
        <Route element={<AppLayout />}>
          <Route path="/student/dashboard" element={<StudentDashboardPage />} />
          <Route path="/student/schedule" element={<SchedulePage />} />
          <Route path="/student/account" element={<AccountSettingsPage />} />
          <Route path="/student/grades" element={<GradesPage />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute roles={['student']} />}>
        <Route element={<AppLayout />}>
          <Route path="/student/enrollment" element={<EnrollmentPage />} />
          <Route path="/student/status" element={<EnrollmentStatusPage />} />
        </Route>
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}