import { useEffect, useState } from 'react';
import { ChevronDown, GraduationCap, Lock, RefreshCw } from 'lucide-react';
import api, { getErrorMessage } from '../services/api';
import PageHeader from '../components/PageHeader';
import Notice from '../components/Notice';
import StatusBadge from '../components/StatusBadge';
import { useAuthStore } from '../store/authStore';

function formatDate(value) {
  if (!value) return '';
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

function StudentGrades() {
  const [terms, setTerms] = useState([]);
  const [openTerms, setOpenTerms] = useState({});
  const [error, setError] = useState('');

  async function load() {
    try {
      const response = await api.get('/student/grades/terms');
      const list = response.data.terms || [];
      setTerms(list);
      // Open the active semester (or the newest started one) by default.
      setOpenTerms((current) => {
        if (Object.keys(current).length) return current;
        const first = list.find((t) => t.is_active && t.has_started) || list.find((t) => t.has_started);
        return first ? { [first.term_id]: true } : {};
      });
      setError('');
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    }
  }
  useEffect(() => { load(); }, []);

  const toggle = (id) => setOpenTerms((current) => ({ ...current, [id]: !current[id] }));

  return (
    <div className="page-wrap">
      <PageHeader
        title="Grades Ledger"
        subtitle="Open a semester to see your grades. Semesters that have not started yet stay closed."
        action={<button className="btn-secondary" onClick={load}><RefreshCw size={16} /> Refresh</button>}
      />
      {error && <div className="mb-5"><Notice type="error">{error}</Notice></div>}

      <section className="card">
        <div className="mb-4 flex items-center gap-2">
          <GraduationCap className="text-school-700" size={21} />
          <div>
            <h2 className="font-bold">Academic Grades</h2>
            <p className="muted mt-1">The grade ledger is synchronized with approved enrollment records.</p>
          </div>
        </div>

        <div className="grid gap-3">
          {terms.map((term) => {
            const isOpen = Boolean(openTerms[term.term_id]) && term.has_started;
            const label = `${term.school_year} · ${term.semester}`;

            if (!term.has_started) {
              return (
                <div
                  key={term.term_id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3.5 text-gray-400"
                >
                  <div>
                    <p className="font-bold text-gray-500">{label}</p>
                    <p className="text-xs">
                      {term.starts_on ? `Starts ${formatDate(term.starts_on)}` : 'This semester has not started yet'}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                    <Lock size={14} /> Not started
                  </span>
                </div>
              );
            }

            return (
              <div key={term.term_id} className="overflow-hidden rounded-xl border border-gray-200">
                <button
                  type="button"
                  onClick={() => toggle(term.term_id)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center justify-between gap-3 bg-white px-4 py-3.5 text-left transition hover:bg-gray-50"
                >
                  <div>
                    <p className="font-bold text-gray-900">
                      {label}
                      {term.is_active && (
                        <span className="ml-2 rounded-full bg-school-50 px-2 py-0.5 text-[11px] font-bold text-school-700">
                          Current
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-gray-500">
                      {term.grades.length} subject{term.grades.length === 1 ? '' : 's'}
                    </p>
                  </div>
                  <ChevronDown
                    size={18}
                    className={`text-gray-500 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                  />
                </button>

                {isOpen && (
                  <div className="table-wrap border-t border-gray-100">
                    <table className="table-base">
                      <thead>
                        <tr>
                          <th>Course</th><th>Units</th><th>Prelim</th><th>Midterm</th><th>Final</th><th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {term.grades.map((item) => (
                          <tr key={item.course_code}>
                            <td><b>{item.course_code}</b><p className="text-xs text-gray-500">{item.course_title}</p></td>
                            <td>{Number(item.units)}</td>
                            <td>{item.prelim_grade ?? '—'}</td>
                            <td>{item.midterm_grade ?? '—'}</td>
                            <td className="font-semibold">{item.final_grade ?? '—'}</td>
                            <td><StatusBadge status={item.grade_status} /></td>
                          </tr>
                        ))}
                        {!term.grades.length && (
                          <tr>
                            <td colSpan="6" className="py-8 text-center text-gray-500">
                              No grade records for this semester yet. You must be enrolled for grades to appear here.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })}
          {!terms.length && (
            <p className="py-10 text-center text-gray-500">No academic terms have been set up yet.</p>
          )}
        </div>
      </section>
    </div>
  );
}

// ---- Faculty view: enter and post grades ----
const FIELDS = ['prelim_grade', 'midterm_grade', 'final_grade'];

function FacultyGrades() {
  const [classes, setClasses] = useState([]);
  const [classId, setClassId] = useState('');
  const [students, setStudents] = useState([]);
  const [notice, setNotice] = useState(null);
  const [savingId, setSavingId] = useState(null);

  const showError = (error) => setNotice({ type: 'error', text: getErrorMessage(error) });

  useEffect(() => {
    api.get('/student/classes').then((res) => setClasses(res.data)).catch(showError);
  }, []);

  useEffect(() => {
    setStudents([]);
    if (!classId) return undefined;
    let cancelled = false;
    api.get(`/student/classes/${classId}/students`)
      .then((res) => { if (!cancelled) setStudents(res.data); })
      .catch(showError);
    return () => { cancelled = true; };
  }, [classId]);

  function update(id, field, value) {
    setStudents((list) => list.map((s) => (s.enrollment_subject_id === id ? { ...s, [field]: value } : s)));
  }

  async function save(student, gradeStatus) {
    setSavingId(student.enrollment_subject_id);
    try {
      const res = await api.put(`/student/grades/${student.enrollment_subject_id}`, {
        prelim_grade: student.prelim_grade,
        midterm_grade: student.midterm_grade,
        final_grade: student.final_grade,
        grade_status: gradeStatus
      });
      update(student.enrollment_subject_id, 'grade_status', gradeStatus);
      setNotice({ type: 'success', text: `${student.last_name}: ${res.data.message}` });
    } catch (error) {
      showError(error);
    } finally {
      setSavingId(null);
    }
  }

  return (
    <div className="page-wrap">
      <PageHeader title="Student Grades" subtitle="Choose one of your classes, enter grades from 1.00 to 5.00, then post them." />
      {notice && <div className="mb-5"><Notice type={notice.type}>{notice.text}</Notice></div>}

      <section className="card">
        <label className="field-label" htmlFor="class">Class</label>
        <select id="class" className="field mb-4 max-w-xl" value={classId} onChange={(e) => { setClassId(e.target.value); setNotice(null); }}>
          <option value="">Select a class</option>
          {classes.map((c) => (
            <option key={c.offering_id} value={c.offering_id}>
              {c.course_code} · {c.section_code} · {c.school_year} {c.semester} ({c.student_count} students)
            </option>
          ))}
        </select>

        <div className="table-wrap">
          <table className="table-base">
            <thead>
              <tr><th>Student</th><th>Prelim</th><th>Midterm</th><th>Final</th><th>Status</th><th>Action</th></tr>
            </thead>
            <tbody>
              {students.map((s) => (
                <tr key={s.enrollment_subject_id}>
                  <td><b>{s.last_name}, {s.first_name}</b><p className="text-xs text-gray-500">{s.student_number}</p></td>
                  {FIELDS.map((field) => (
                    <td key={field}>
                      <input
                        type="number" min="1" max="5" step="0.25" className="field w-24"
                        aria-label={`${field.replace('_', ' ')} of ${s.last_name}`}
                        value={s[field] ?? ''}
                        onChange={(e) => update(s.enrollment_subject_id, field, e.target.value)}
                      />
                    </td>
                  ))}
                  <td><StatusBadge status={s.grade_status} /></td>
                  <td>
                    <div className="flex gap-2">
                      {s.grade_status !== 'posted' && (
                        <button type="button" className="btn-secondary" disabled={savingId === s.enrollment_subject_id} onClick={() => save(s, 'pending')}>Save Draft</button>
                      )}
                      <button type="button" className="btn-primary" disabled={savingId === s.enrollment_subject_id} onClick={() => save(s, 'posted')}>
                        {s.grade_status === 'posted' ? 'Update' : 'Post'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {!students.length && (
                <tr><td colSpan="6" className="py-8 text-center text-gray-500">
                  {classId ? 'No enrolled students in this class yet.' : 'Select a class to see its students.'}
                </td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

export default function GradesPage() {
  const role = useAuthStore((state) => state.user?.role);
  return role === 'faculty' ? <FacultyGrades /> : <StudentGrades />;
}