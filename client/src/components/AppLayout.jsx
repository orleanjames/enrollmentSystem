import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { useAuthStore } from '../store/authStore';

const adminLinks = [
  ['/admin/dashboard', 'Dashboard'],
  ['/admin/applications', 'Document Review'],
  ['/admin/records', 'Profile & Records'],
  ['/admin/courses', 'Course & Scheduling'],
  ['/admin/users', 'User & Access Control']
];

const studentLinks = [
  ['/student/dashboard', 'Dashboard'],
  ['/student/enrollment', 'Enrollment'],
  ['/student/schedule', 'Schedule'],
  ['/student/grades', 'Grades Ledger'],
  ['/student/account', 'Account Settings']
];

const facultyLinks = [
  ['/student/dashboard', 'Dashboard'],
  ['/student/schedule', 'My Schedule'],
  ['/student/grades', 'Grades'],
  ['/student/account', 'Account Settings']
];

export default function AppLayout() {
  const user = useAuthStore((state) => state.user);
  const clearSession = useAuthStore((state) => state.clearSession);
  const navigate = useNavigate();

  const links =
    user?.role === 'admin'
      ? adminLinks
      : user?.role === 'faculty'
      ? facultyLinks
      : studentLinks;

  function logout() {
    clearSession();
    navigate('/login', { replace: true });
  }

  const roleLabel =
    user?.role === 'admin'
      ? `${user?.display_name || user?.username || 'Registrar Admin'} (ADMIN)`
      : user?.username || 'Account';

  return (
    <div className="flex min-h-screen flex-col bg-[#f4f7f5]">
      <header className="sticky top-0 z-30 bg-[#15803d] text-white shadow-sm">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-4 py-2.5 lg:px-7">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-white/15 text-xs font-extrabold tracking-tight text-white">
              KM
            </div>
            <span className="text-sm font-bold tracking-tight sm:text-[15px]">
              Kabsu Manila Portal
            </span>
          </div>

          <nav className="flex items-center gap-1 overflow-x-auto py-0.5">
            {links.map(([path, label]) => (
              <NavLink
                key={path}
                to={path}
                className={({ isActive }) =>
                  `whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition sm:text-[13px] ${
                    isActive
                      ? 'bg-white font-semibold text-[#15803d] shadow-xs'
                      : 'text-white/90 hover:bg-white/10 hover:text-white'
                  }`
                }
              >
                {label}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-3">
            <span className="hidden text-xs font-medium text-white/95 sm:inline">
              {roleLabel}
            </span>
            <button
              onClick={logout}
              className="inline-flex items-center gap-1.5 rounded-md bg-white px-3 py-1.5 text-xs font-semibold text-[#15803d] transition hover:bg-green-50"
            >
              <LogOut size={14} />
              Log Out
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-gray-200 bg-[#f4f7f5] py-4 text-center text-xs text-gray-500">
        School Enrollment System · Registrar&apos;s Office
      </footer>
    </div>
  );
}