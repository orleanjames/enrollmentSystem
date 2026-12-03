import { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import api, { getErrorMessage } from '../services/api';
import Notice from '../components/Notice';


function ordinalYear(year) {
  const n = Number(year);
  if (n === 1) return '1st Year';
  if (n === 2) return '2nd Year';
  if (n === 3) return '3rd Year';
  if (n === 4) return '4th Year';
  if (n === 5) return '5th Year';
  return `${n || 1}st Year`;
}

function splitFullName(fullName = '') {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { first_name: '', middle_name: '', last_name: '' };
  if (parts.length === 1) return { first_name: parts[0], middle_name: '', last_name: '' };
  if (parts.length === 2) return { first_name: parts[0], middle_name: '', last_name: parts[1] };
  return {
    first_name: parts[0],
    middle_name: parts.slice(1, -1).join(' '),
    last_name: parts[parts.length - 1]
  };
}

export default function RecordsPage() {
  const [activeTab, setActiveTab] = useState('students');
  const [data, setData] = useState({
    students: [],
    faculty: [],
    registrars: [],
    programs: []
  });
  const [search, setSearch] = useState('');
  const [courseFilter, setCourseFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [modalState, setModalState] = useState(null); // { type: 'student' | 'faculty' | 'registrar', record }
  const [form, setForm] = useState({});
  const [notice, setNotice] = useState(null);
  const [saving, setSaving] = useState(false);

  async function load() {
    try {
      const [recordsRes, coursesRes] = await Promise.all([
        api.get('/admin/records'),
        api.get('/admin/courses').catch(() => ({ data: { programs: [] } }))
      ]);
      const payload = recordsRes.data || {};
      setData({
        students: payload.students || [],
        faculty: payload.faculty || [],
        registrars: payload.registrars || [],
        programs: payload.programs || coursesRes.data?.programs || []
      });
    } catch (error) {
      setNotice({ type: 'error', text: getErrorMessage(error) });
    }
  }

  useEffect(() => {
    load();
  }, []);

  const courseOptions = useMemo(() => {
    const map = new Map();
    (data.programs || []).forEach((p) => {
      map.set(String(p.program_id), p.program_name);
    });
    (data.students || []).forEach((s) => {
      const key = String(s.program_id || s.program_name || '');
      if (key && s.program_name) map.set(key, s.program_name);
    });
    return Array.from(map.entries());
  }, [data.programs, data.students]);

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data.students || []).filter((s) => {
      if (courseFilter !== 'all') {
        const matchId = String(s.program_id || '') === courseFilter;
        const matchName = String(s.program_name || '') === courseFilter;
        if (!matchId && !matchName) return false;
      }

      if (statusFilter !== 'all') {
        const st = String(s.enrollment_status || s.status || '').toLowerCase();
        if (st !== statusFilter.toLowerCase()) return false;
      }

      if (q) {
        const fullName = `${s.first_name || ''} ${s.middle_name || ''} ${
          s.last_name || ''
        }`.toLowerCase();
        const studentNo = String(s.student_number || '').toLowerCase();
        const prog = String(s.program_name || s.program_code || '').toLowerCase();
        const sec = String(s.section_code || s.section || '').toLowerCase();
        if (
          !fullName.includes(q) &&
          !studentNo.includes(q) &&
          !prog.includes(q) &&
          !sec.includes(q)
        ) {
          return false;
        }
      }

      return true;
    });
  }, [data.students, search, courseFilter, statusFilter]);

  const filteredFaculty = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data.faculty || []).filter((f) => {
      if (!q) return true;
      const fullName = `${f.display_name || ''} ${f.first_name || ''} ${
        f.last_name || ''
      }`.toLowerCase();
      const email = String(f.email || '').toLowerCase();
      const dept = String(f.department || '').toLowerCase();
      return fullName.includes(q) || email.includes(q) || dept.includes(q);
    });
  }, [data.faculty, search]);

  const filteredRegistrars = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data.registrars || []).filter((r) => {
      if (!q) return true;
      const fullName = `${r.display_name || ''} ${r.first_name || ''} ${
        r.last_name || ''
      }`.toLowerCase();
      const email = String(r.email || '').toLowerCase();
      const dept = String(r.department || '').toLowerCase();
      return fullName.includes(q) || email.includes(q) || dept.includes(q);
    });
  }, [data.registrars, search]);

  function openStudentModal(student) {
    const fullName =
      student.full_name ||
      `${student.first_name || ''} ${student.middle_name ? student.middle_name + ' ' : ''}${
        student.last_name || ''
      }`.trim();

    setModalState({ type: 'student', record: student });
    setForm({
      student_number: student.student_number || '',
      full_name: fullName,
      email: student.email || '',
      program_id: String(student.program_id || ''),
      year_level: String(student.year_level || 1),
      section_code: student.section_code || student.section || '',
      student_type: String(student.student_type || 'regular').toLowerCase(),
      enrollment_status: String(
        student.enrollment_status || student.status || 'not_enrolled'
      ).toLowerCase()
    });
  }

  function openStaffModal(type, staff) {
    const fullName =
      staff.display_name ||
      `${staff.first_name || ''} ${staff.last_name || ''}`.trim();

    setModalState({ type, record: staff });
    setForm({
      full_name: fullName,
      email: staff.email || '',
      department: staff.department || 'Department of Information Technology',
      contact_number: staff.contact_number || ''
    });
  }

  async function handleSave(event) {
    event.preventDefault();
    if (!modalState) return;
    setSaving(true);

    try {
      if (modalState.type === 'student') {
        const split = splitFullName(form.full_name);
        const payload = {
          ...modalState.record,
          student_number: form.student_number,
          first_name: split.first_name,
          middle_name: split.middle_name || null,
          last_name: split.last_name || split.first_name,
          email: form.email,
          program_id: Number(form.program_id) || modalState.record.program_id,
          year_level: Number(form.year_level) || 1,
          // Only send the section when the registrar actually changed it.
          section_code:
            form.section_code === (modalState.record.section_code || '') ? '' : form.section_code,
          student_type: form.student_type,
          enrollment_status: form.enrollment_status,
          status: form.enrollment_status
        };

        const res = await api.put(
          `/admin/students/${modalState.record.user_id}`,
          payload
        );
        setNotice({
          type: 'success',
          text: res.data?.message || 'Student record updated.'
        });
      } else {
        const split = splitFullName(form.full_name.replace(/^Prof\.\s+/i, ''));
        const payload = {
          ...modalState.record,
          first_name: split.first_name,
          last_name: split.last_name || split.first_name,
          email: form.email,
          department: form.department,
          contact_number: form.contact_number || null
        };

        const res = await api.put(
          `/admin/faculty/${modalState.record.user_id}`,
          payload
        );
        setNotice({
          type: 'success',
          text: res.data?.message || 'Record updated.'
        });
      }

      setModalState(null);
      await load();
    } catch (error) {
      setNotice({ type: 'error', text: getErrorMessage(error) });
    } finally {
      setSaving(false);
    }
  }

  function renderStatusPill(status) {
    const val = String(status || 'pending').toLowerCase();
    if (val === 'enrolled') {
      return (
        <span className="inline-flex rounded-full bg-green-100 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-green-800">
          ENROLLED
        </span>
      );
    }
    if (val === 'pending') {
      return (
        <span className="inline-flex rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-amber-800">
          PENDING
        </span>
      );
    }
    return (
      <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-slate-600">
        NOT ENROLLED
      </span>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1280px] px-4 py-7 sm:px-6 lg:px-8">
      <div className="mb-5 flex flex-col justify-between gap-4 border-b border-gray-200 pb-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-gray-900 sm:text-[28px]">
            Profile and Records
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            Click any row to edit a student, faculty or registrar record.
          </p>
        </div>

        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={
            activeTab === 'students'
              ? 'Search student no., name, course, section...'
              : 'Search name, email, department...'
          }
          className="w-full rounded-lg border border-gray-300 bg-white px-3.5 py-2 text-sm text-gray-800 outline-none transition focus:border-[#15803d] focus:ring-2 focus:ring-green-100 sm:w-80"
        />
      </div>

      {notice && (
        <div className="mb-5">
          <Notice type={notice.type}>{notice.text}</Notice>
        </div>
      )}

      {/* Sub-navigation Tabs + Optional Filters */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {[
            ['students', `Students (${data.students.length})`],
            ['faculty', `Faculty (${data.faculty.length})`],
            ['registrars', `Registrars (${data.registrars.length})`]
          ].map(([tabKey, label]) => {
            const isSelected = activeTab === tabKey;
            return (
              <button
                key={tabKey}
                type="button"
                onClick={() => {
                  setActiveTab(tabKey);
                  setModalState(null);
                }}
                className={`rounded-full px-4 py-2 text-xs font-semibold transition sm:text-sm ${
                  isSelected
                    ? 'bg-[#15803d] text-white shadow-xs'
                    : 'border border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {activeTab === 'students' && (
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={courseFilter}
              onChange={(e) => setCourseFilter(e.target.value)}
              className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs font-medium text-gray-700 outline-none focus:border-[#15803d] sm:text-sm"
            >
              <option value="all">All Courses</option>
              {courseOptions.map(([val, label]) => (
                <option key={val} value={val}>
                  {label}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs font-medium text-gray-700 outline-none focus:border-[#15803d] sm:text-sm"
            >
              <option value="all">All</option>
              <option value="enrolled">Enrolled</option>
              <option value="pending">Pending</option>
              <option value="not_enrolled">Not Enrolled</option>
            </select>
          </div>
        )}
      </div>

      {/* Students Table */}
      {activeTab === 'students' && (
        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-xs">
          <table className="min-w-full divide-y divide-gray-200 text-sm">
            <thead className="bg-[#15803d] text-white">
              <tr>
                <th className="px-4 py-3.5 text-left text-xs font-semibold">
                  Student No.
                </th>
                <th className="px-4 py-3.5 text-left text-xs font-semibold">
                  Full Name
                </th>
                <th className="px-4 py-3.5 text-left text-xs font-semibold">Email</th>
                <th className="px-4 py-3.5 text-left text-xs font-semibold">Course</th>
                <th className="px-4 py-3.5 text-left text-xs font-semibold">
                  Year &amp; Section
                </th>
                <th className="px-4 py-3.5 text-left text-xs font-semibold">Type</th>
                <th className="px-4 py-3.5 text-left text-xs font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 bg-white">
              {filteredStudents.map((student) => {
                const fullName =
                  student.full_name ||
                  `${student.first_name || ''} ${student.last_name || ''}`.trim();
                const section = student.section_code || student.section || 'No section';
                const statusVal =
                  student.enrollment_status || student.status || 'not_enrolled';

                return (
                  <tr
                    key={student.user_id}
                    onClick={() => openStudentModal(student)}
                    className="cursor-pointer transition hover:bg-green-50/50"
                  >
                    <td className="px-4 py-3.5 font-medium text-[#15803d]">
                      {student.student_number || '—'}
                    </td>
                    <td className="px-4 py-3.5 font-semibold text-gray-900">
                      {fullName}
                    </td>
                    <td className="px-4 py-3.5 text-gray-600">{student.email}</td>
                    <td className="px-4 py-3.5 text-gray-800">
                      {student.program_name || student.program_code || '—'}
                    </td>
                    <td className="px-4 py-3.5 text-gray-700">
                      {ordinalYear(student.year_level)} · {section}
                    </td>
                    <td className="px-4 py-3.5 uppercase text-gray-700">
                      {student.student_type || 'REGULAR'}
                    </td>
                    <td className="px-4 py-3.5">{renderStatusPill(statusVal)}</td>
                  </tr>
                );
              })}
              {!filteredStudents.length && (
                <tr>
                  <td colSpan="7" className="py-10 text-center text-gray-500">
                    No student records found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Faculty Table */}
      {activeTab === 'faculty' && (
        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-xs">
          <table className="min-w-full divide-y divide-gray-200 text-sm">
            <thead className="bg-[#15803d] text-white">
              <tr>
                <th className="px-4 py-3.5 text-left text-xs font-semibold">
                  Full Name
                </th>
                <th className="px-4 py-3.5 text-left text-xs font-semibold">Email</th>
                <th className="px-4 py-3.5 text-left text-xs font-semibold">
                  Department
                </th>
                <th className="px-4 py-3.5 text-left text-xs font-semibold">Role</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 bg-white">
              {filteredFaculty.map((fac) => {
                const displayName =
                  fac.display_name ||
                  `Prof. ${fac.first_name || ''} ${fac.last_name || ''}`.trim();

                return (
                  <tr
                    key={fac.user_id}
                    onClick={() => openStaffModal('faculty', fac)}
                    className="cursor-pointer transition hover:bg-green-50/50"
                  >
                    <td className="px-4 py-3.5 font-semibold text-gray-900">
                      {displayName}
                    </td>
                    <td className="px-4 py-3.5 text-gray-600">{fac.email}</td>
                    <td className="px-4 py-3.5 text-gray-700">
                      {fac.department || 'Department of Information Technology'}
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="inline-flex rounded-md bg-purple-100 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-purple-700">
                        FACULTY
                      </span>
                    </td>
                  </tr>
                );
              })}
              {!filteredFaculty.length && (
                <tr>
                  <td colSpan="4" className="py-10 text-center text-gray-500">
                    No faculty records found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Registrars Table */}
      {activeTab === 'registrars' && (
        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-xs">
          <table className="min-w-full divide-y divide-gray-200 text-sm">
            <thead className="bg-[#15803d] text-white">
              <tr>
                <th className="px-4 py-3.5 text-left text-xs font-semibold">
                  Full Name
                </th>
                <th className="px-4 py-3.5 text-left text-xs font-semibold">Email</th>
                <th className="px-4 py-3.5 text-left text-xs font-semibold">
                  Department
                </th>
                <th className="px-4 py-3.5 text-left text-xs font-semibold">Role</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 bg-white">
              {filteredRegistrars.map((reg) => (
                <tr
                  key={reg.user_id}
                  onClick={() => openStaffModal('registrar', reg)}
                  className="cursor-pointer transition hover:bg-green-50/50"
                >
                  <td className="px-4 py-3.5 font-semibold text-gray-900">
                    {reg.display_name ||
                      `${reg.first_name || ''} ${reg.last_name || ''}`.trim()}
                  </td>
                  <td className="px-4 py-3.5 text-gray-600">{reg.email}</td>
                  <td className="px-4 py-3.5 text-gray-700">
                    {reg.department || "Registrar's Office"}
                  </td>
                  <td className="px-4 py-3.5">
                    <span className="inline-flex rounded-md bg-green-100 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-green-800">
                      ADMIN
                    </span>
                  </td>
                </tr>
              ))}
              {!filteredRegistrars.length && (
                <tr>
                  <td colSpan="4" className="py-10 text-center text-gray-500">
                    No registrar records found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Edit Modal */}
      {modalState && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setModalState(null);
          }}
        >
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-lg font-bold text-gray-900">
                {modalState.type === 'student'
                  ? 'Update Student Record'
                  : modalState.type === 'faculty'
                  ? 'Update Faculty Record'
                  : 'Update Registrar Record'}
              </h2>
              <button
                type="button"
                onClick={() => setModalState(null)}
                className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              {modalState.type === 'student' ? (
                <>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-gray-700">
                      Student Number
                    </label>
                    <input
                      type="text"
                      value={form.student_number || ''}
                      onChange={(e) =>
                        setForm({ ...form, student_number: e.target.value })
                      }
                      className="w-full rounded-lg border border-gray-300 px-3.5 py-2 text-sm text-gray-900 outline-none focus:border-[#15803d] focus:ring-2 focus:ring-green-100"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-gray-700">
                      Full Name
                    </label>
                    <input
                      type="text"
                      required
                      value={form.full_name || ''}
                      onChange={(e) =>
                        setForm({ ...form, full_name: e.target.value })
                      }
                      className="w-full rounded-lg border border-gray-300 px-3.5 py-2 text-sm text-gray-900 outline-none focus:border-[#15803d] focus:ring-2 focus:ring-green-100"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-gray-700">
                      Email
                    </label>
                    <input
                      type="email"
                      required
                      value={form.email || ''}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                      className="w-full rounded-lg border border-gray-300 px-3.5 py-2 text-sm text-gray-900 outline-none focus:border-[#15803d] focus:ring-2 focus:ring-green-100"
                    />
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-gray-700">
                        Course
                      </label>
                      <select
                        value={form.program_id || ''}
                        onChange={(e) =>
                          setForm({ ...form, program_id: e.target.value })
                        }
                        className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 outline-none focus:border-[#15803d]"
                      >
                        {courseOptions.map(([val, label]) => (
                          <option key={val} value={val}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-gray-700">
                        Year Level
                      </label>
                      <select
                        value={form.year_level || '1'}
                        onChange={(e) =>
                          setForm({ ...form, year_level: e.target.value })
                        }
                        className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 outline-none focus:border-[#15803d]"
                      >
                        {[1, 2, 3, 4, 5].map((yr) => (
                          <option key={yr} value={String(yr)}>
                            {ordinalYear(yr)}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-gray-700">
                        Section
                      </label>
                      <input
                        type="text"
                        value={form.section_code || ''}
                        onChange={(e) =>
                          setForm({ ...form, section_code: e.target.value })
                        }
                        className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-900 outline-none focus:border-[#15803d]"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-gray-700">
                        Student Type
                      </label>
                      <select
                        value={form.student_type || 'regular'}
                        onChange={(e) =>
                          setForm({ ...form, student_type: e.target.value })
                        }
                        className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm uppercase text-gray-900 outline-none focus:border-[#15803d]"
                      >
                        <option value="regular">REGULAR</option>
                        <option value="irregular">IRREGULAR</option>
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-gray-700">
                        Enrollment
                      </label>
                      <select
                        value={form.enrollment_status || 'not_enrolled'}
                        onChange={(e) =>
                          setForm({ ...form, enrollment_status: e.target.value })
                        }
                        className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm uppercase text-gray-900 outline-none focus:border-[#15803d]"
                      >
                        <option value="enrolled">ENROLLED</option>
                        <option value="pending">PENDING</option>
                        <option value="not_enrolled">NOT ENROLLED</option>
                      </select>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-gray-700">
                      Full Name
                    </label>
                    <input
                      type="text"
                      required
                      value={form.full_name || ''}
                      onChange={(e) =>
                        setForm({ ...form, full_name: e.target.value })
                      }
                      className="w-full rounded-lg border border-gray-300 px-3.5 py-2 text-sm text-gray-900 outline-none focus:border-[#15803d]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-gray-700">
                      Email
                    </label>
                    <input
                      type="email"
                      required
                      value={form.email || ''}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                      className="w-full rounded-lg border border-gray-300 px-3.5 py-2 text-sm text-gray-900 outline-none focus:border-[#15803d]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-gray-700">
                      Department
                    </label>
                    {modalState.type === 'faculty' ? (
                      <DepartmentSelect
                        value={form.department}
                        onChange={(department) => setForm({ ...form, department })}
                        className="w-full rounded-lg border border-gray-300 bg-white px-3.5 py-2 text-sm text-gray-900 outline-none focus:border-[#15803d]"
                      />
                    ) : (
                      <input
                        type="text"
                        required
                        value={form.department || ''}
                        onChange={(e) =>
                          setForm({ ...form, department: e.target.value })
                        }
                        className="w-full rounded-lg border border-gray-300 px-3.5 py-2 text-sm text-gray-900 outline-none focus:border-[#15803d]"
                      />
                    )}
                  </div>
                </>
              )}

              <div className="mt-6 flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setModalState(null)}
                  className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 sm:text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#15803d] px-4 py-2 text-xs font-semibold text-white hover:bg-[#166534] disabled:opacity-50 sm:text-sm"
                >
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}