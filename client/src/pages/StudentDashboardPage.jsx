import { useEffect, useState } from 'react';
import { BookOpen, ClipboardCheck, GraduationCap, UserRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import api, { getErrorMessage } from '../services/api';
import { useAuthStore } from '../store/authStore';
import PageHeader from '../components/PageHeader';
import Notice from '../components/Notice';
import StatusBadge from '../components/StatusBadge';

export default function StudentDashboardPage() {
  const user = useAuthStore((state) => state.user);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    async function load() {
      try {
        const dashboard = await api.get('/student/dashboard');
        setData(dashboard.data);
      } catch (requestError) {
        setError(getErrorMessage(requestError));
      }
    }
    load();
  }, [user?.role]);

  const profile = data?.profile;
  if (user?.role === 'faculty') {
    return (
      <div className="page-wrap">
        <PageHeader
          title="Faculty Dashboard"
          subtitle="Your faculty account follows the non-administrator branch of the approved access flow."
        />
        {error && <Notice type="error">{error}</Notice>}
        <section className="card mb-5">
          <p className="text-xs font-bold uppercase tracking-wide text-school-700">Faculty Profile</p>
          <h2 className="mt-2 text-xl font-bold">{profile ? `${profile.first_name} ${profile.last_name}` : user.username}</h2>
          <p className="mt-1 text-sm text-gray-500">{profile?.employee_number} · {profile?.department}</p>
        </section>
        <section className="card">
          <h2 className="font-bold">Assigned Class Schedule</h2>
          <div className="mt-4 table-wrap">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Course</th>
                  <th>Section</th>
                  <th>Day / Time</th>
                  <th>Room</th>
                  <th>Term</th>
                </tr>
              </thead>
              <tbody>
                {(data?.facultySchedule || []).map((item, i) => (
                  <tr key={i}>
                    <td>
                      <b>{item.course_code}</b>
                      <p className="text-xs text-gray-500">{item.course_title}</p>
                    </td>
                    <td>{item.section_code}</td>
                    <td>
                      {item.day_of_week}
                      <p className="text-xs text-gray-500">{item.start_time?.slice(0, 5)}-{item.end_time?.slice(0, 5)}</p>
                    </td>
                    <td>{item.room}</td>
                    <td>{item.school_year} · {item.semester}</td>
                  </tr>
                ))}
                {!data?.facultySchedule?.length && (
                  <tr>
                    <td colSpan="5" className="py-8 text-center text-gray-500">
                      No class schedules have been assigned to your account.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="page-wrap">
      <PageHeader title="Student Dashboard" subtitle="View your account, enrollment progress, class schedule, and academic records." />
      {error && <div className="mb-5"><Notice type="error">{error}</Notice></div>}
      <section className="mb-6 rounded-2xl bg-school-800 p-6 text-white shadow-sm sm:p-8">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-school-200">Welcome to the Student Portal</p>
        <h2 className="mt-2 text-2xl font-bold">{profile ? `${profile.first_name} ${profile.last_name}` : user?.username}</h2>
        <p className="mt-1 text-sm text-school-100">{profile?.student_number} · {profile?.program_code || 'Student'} · Year {profile?.year_level || '—'}</p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Link to="/student/enrollment" className="rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-school-800 hover:bg-school-50">Proceed with Enrollment</Link>
          <Link to="/student/schedule" className="rounded-xl border border-white/40 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/10">View Schedule</Link>
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="card">
          <div className="flex items-center gap-2 text-school-700">
            <ClipboardCheck size={19} />
            <span className="text-sm font-semibold">Enrollment Eligibility</span>
          </div>
          <div className="mt-3">
            {data?.eligibility ? <StatusBadge status={data.eligibility.allowed ? 'cleared' : 'pending'} /> : '—'}
          </div>
          <p className="mt-2 text-xs text-gray-500">
            {data?.eligibility?.reason || (data?.eligibility?.allowed ? 'You may proceed with enrollment.' : 'Checking eligibility...')}
          </p>
        </div>
        <div className="card">
          <div className="flex items-center gap-2 text-school-700">
            <GraduationCap size={19} />
            <span className="text-sm font-semibold">Latest Application</span>
          </div>
          <div className="mt-3">
            {data?.latestEnrollment ? <StatusBadge status={data.latestEnrollment.status} /> : <span className="text-sm text-gray-500">No application</span>}
          </div>
          <p className="mt-2 text-xs text-gray-500">
            {data?.latestEnrollment ? `${data.latestEnrollment.school_year} · ${data.latestEnrollment.semester}` : 'Submit an application when eligible.'}
          </p>
        </div>
        <div className="card">
          <div className="flex items-center gap-2 text-school-700">
            <BookOpen size={19} />
            <span className="text-sm font-semibold">Posted Grades</span>
          </div>
          <p className="mt-3 text-2xl font-bold">{data?.grades?.posted ?? '—'} / {data?.grades?.total ?? '—'}</p>
          <p className="mt-2 text-xs text-gray-500">Posted subject grades in approved enrollments.</p>
        </div>
        <div className="card">
          <div className="flex items-center gap-2 text-school-700">
            <UserRound size={19} />
            <span className="text-sm font-semibold">Student Type</span>
          </div>
          <p className="mt-3 text-2xl font-bold capitalize">{profile?.student_type || '—'}</p>
          <p className="mt-2 text-xs text-gray-500">Enrollment path is based on this record.</p>
        </div>
      </div>
    </div>
  );
}
