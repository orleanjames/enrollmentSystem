import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { getErrorMessage } from '../services/api';
import { useAuthStore } from '../store/authStore';
import Notice from '../components/Notice';

export default function AdminDashboardPage() {
  const user = useAuthStore((state) => state.user);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/admin/dashboard')
      .then((res) => setData(res.data))
      .catch((err) => setError(getErrorMessage(err)));
  }, []);

  const counts = data?.counts || {};
  const totalStudents = Number(counts.students ?? 0);
  const enrolledStudents = Number(counts.enrolled ?? 0);
  const pendingApplications = Number(counts.pendingApplications ?? 0);
  const facultyCount = Number(counts.faculty ?? 0);
  const coursesCount = Number(counts.courses ?? 0);
  const registrarCount = Number(counts.registrars ?? 1);
  const notClearedCount = Number(counts.notCleared ?? 0);

  const enrolledPercent =
    totalStudents > 0 ? Math.round((enrolledStudents / totalStudents) * 100) : 0;

  const adminName = user?.display_name || user?.username || 'Registrar Admin';

  const pendingApplicationsList = Array.isArray(data?.pendingApplications)
    ? data.pendingApplications
    : Array.isArray(data?.recentApplications)
    ? data.recentApplications.filter(
        (item) => String(item.status || '').toLowerCase() === 'pending'
      )
    : [];

  const programBreakdown = Array.isArray(data?.programBreakdown)
    ? data.programBreakdown
    : [];

  return (
    <div className="mx-auto w-full max-w-[1280px] px-4 py-7 sm:px-6 lg:px-8">
      <div className="mb-6 border-b border-gray-200 pb-4">
        <h1 className="text-[28px] font-bold leading-tight tracking-tight text-gray-900">
          Registrar Dashboard
        </h1>
        <p className="mt-1 text-sm text-gray-500">
          Welcome back, {adminName}. Here&apos;s the enrollment overview.
        </p>
      </div>

      {error && (
        <div className="mb-5">
          <Notice type="error">{error}</Notice>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl bg-[#15803d] p-5 text-white shadow-sm">
          <p className="text-xs font-medium text-green-100">Total Students</p>
          <p className="mt-2.5 text-3xl font-bold leading-none tabular-nums">
            {data ? totalStudents : '—'}
          </p>
          <p className="mt-3 text-xs text-green-100/90">
            {registrarCount} registrar account(s)
          </p>
        </div>

        <div className="rounded-xl bg-[#2563eb] p-5 text-white shadow-sm">
          <p className="text-xs font-medium text-blue-100">Enrolled Students</p>
          <p className="mt-2.5 text-3xl font-bold leading-none tabular-nums">
            {data ? enrolledStudents : '—'}
          </p>
          <p className="mt-3 text-xs text-blue-100/90">
            {data ? `${enrolledPercent}% of all students` : '—'}
          </p>
        </div>

        <div className="rounded-xl bg-[#ea580c] p-5 text-white shadow-sm">
          <p className="text-xs font-medium text-orange-100">Pending Applications</p>
          <p className="mt-2.5 text-3xl font-bold leading-none tabular-nums">
            {data ? pendingApplications : '—'}
          </p>
          <p className="mt-3 text-xs text-orange-100/90">Waiting for your review</p>
        </div>

        <div className="rounded-xl bg-[#475569] p-5 text-white shadow-sm">
          <p className="text-xs font-medium text-slate-200">Faculty &amp; Subjects</p>
          <p className="mt-2.5 text-3xl font-bold leading-none tabular-nums">
            {data ? `${facultyCount} / ${coursesCount}` : '—'}
          </p>
          <p className="mt-3 text-xs text-slate-200/90">
            {notClearedCount} student(s) not cleared
          </p>
        </div>
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-xs">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="text-[15px] font-bold text-gray-900">
              Applications to review
            </h2>
            <Link
              to="/admin/applications"
              className="text-xs font-semibold text-[#15803d] hover:underline"
            >
              Open Document Review &rarr;
            </Link>
          </div>

          {pendingApplicationsList.length > 0 ? (
            <div className="divide-y divide-gray-100 rounded-lg border border-gray-200">
              {pendingApplicationsList.map((app) => (
                <div
                  key={app.enrollment_id}
                  className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
                >
                  <div>
                    <p className="font-semibold text-gray-900">{app.student_name}</p>
                    <p className="text-xs text-gray-500">
                      {app.student_number} &middot; {app.program_code}
                    </p>
                  </div>
                  <Link
                    to="/admin/applications"
                    className="rounded-md border border-gray-300 px-2.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50"
                  >
                    Review
                  </Link>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex min-h-[156px] items-center justify-center rounded-lg border border-dashed border-gray-200 p-6 text-center text-xs text-gray-400">
              You&apos;re all caught up. No pending applications.
            </div>
          )}
        </section>

        <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-xs">
          <h2 className="mb-4 text-[15px] font-bold text-gray-900">
            Enrollment by program
          </h2>

          {programBreakdown.length > 0 ? (
            <div className="space-y-4">
              {programBreakdown.map((prog) => {
                const enrolled = Number(prog.enrolled_count ?? 0);
                const total = Number(prog.total_count ?? 0);
                const widthPct =
                  total > 0 ? Math.min(100, Math.round((enrolled / total) * 100)) : 0;

                return (
                  <div key={prog.program_id || prog.program_name}>
                    <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-gray-800">
                        {prog.program_name}
                      </span>
                      <span className="tabular-nums text-gray-400">
                        {enrolled}/{total} enrolled
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-gray-100">
                      <div
                        className="h-full rounded-full bg-[#15803d] transition-all duration-300"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="flex min-h-[156px] items-center justify-center rounded-lg border border-dashed border-gray-200 p-6 text-center text-xs text-gray-400">
              No program enrollment data available.
            </div>
          )}
        </section>
      </div>
    </div>
  );
}