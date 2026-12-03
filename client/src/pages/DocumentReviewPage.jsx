import { useEffect, useMemo, useState } from 'react';
import { Check, Eye, FileText, X } from 'lucide-react';
import api, { getErrorMessage } from '../services/api';
import Notice from '../components/Notice';
import StatusBadge from '../components/StatusBadge';

const STATUS_TABS = [
  { key: 'pending', label: 'Pending' },
  { key: 'enrolled', label: 'Approved' },
  { key: 'not_enrolled', label: 'Rejected' }
];

function resolveDocumentUrl(url) {
  if (!url) return '';
  if (/^https?:\/\//i.test(url)) return url;
  const base = String(api.defaults?.baseURL || '').replace(/\/+$/, '');
  const cleanPath = String(url).startsWith('/') ? url : `/${url}`;
  return `${base}${cleanPath}`;
}

export default function DocumentReviewPage() {
  const [activeTab, setActiveTab] = useState('pending');
  const [allApplications, setAllApplications] = useState([]);
  const [search, setSearch] = useState('');
  const [courseFilter, setCourseFilter] = useState('all');
  const [yearOrTypeFilter, setYearOrTypeFilter] = useState('all');
  const [sectionFilter, setSectionFilter] = useState('all');
  const [selected, setSelected] = useState(null);
  const [remarks, setRemarks] = useState('');
  const [notice, setNotice] = useState(null);
  const [loading, setLoading] = useState(false);

  async function loadApplications() {
    setLoading(true);
    try {
      const response = await api.get('/admin/applications?status=all');
      setAllApplications(Array.isArray(response.data) ? response.data : []);
    } catch (error) {
      setNotice({ type: 'error', text: getErrorMessage(error) });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadApplications();
  }, []);

  const counts = useMemo(() => {
    return allApplications.reduce(
      (acc, item) => {
        const st = String(item.status || '').toLowerCase();
        if (st === 'pending') acc.pending += 1;
        else if (st === 'enrolled') acc.enrolled += 1;
        else if (st === 'not_enrolled') acc.not_enrolled += 1;
        return acc;
      },
      { pending: 0, enrolled: 0, not_enrolled: 0 }
    );
  }, [allApplications]);

  const courseOptions = useMemo(() => {
    const map = new Map();
    allApplications.forEach((item) => {
      if (item.program_code || item.program_name) {
        const key = item.program_code || item.program_name;
        map.set(key, item.program_name || item.program_code);
      }
    });
    return Array.from(map.entries());
  }, [allApplications]);

  const sectionOptions = useMemo(() => {
    const set = new Set();
    allApplications.forEach((item) => {
      if (item.section_code) set.add(item.section_code);
    });
    return Array.from(set);
  }, [allApplications]);

  const filteredApplications = useMemo(() => {
    const q = search.trim().toLowerCase();

    return allApplications.filter((item) => {
      if (String(item.status || '').toLowerCase() !== activeTab) return false;

      if (courseFilter !== 'all') {
        const progKey = item.program_code || item.program_name || '';
        if (progKey !== courseFilter) return false;
      }

      if (yearOrTypeFilter !== 'all') {
        const typeVal = String(
          item.student_type_at_application || item.student_type || ''
        ).toLowerCase();
        const yearVal = String(item.year_level || '');

        if (yearOrTypeFilter === 'regular' || yearOrTypeFilter === 'irregular') {
          if (typeVal !== yearOrTypeFilter) return false;
        } else if (yearVal !== yearOrTypeFilter) {
          return false;
        }
      }

      if (sectionFilter !== 'all' && item.section_code !== sectionFilter) {
        return false;
      }

      if (q) {
        const fullName = `${item.first_name || ''} ${item.middle_name || ''} ${
          item.last_name || ''
        }`.toLowerCase();
        const studentNo = String(item.student_number || '').toLowerCase();
        if (!fullName.includes(q) && !studentNo.includes(q)) return false;
      }

      return true;
    });
  }, [allApplications, activeTab, courseFilter, yearOrTypeFilter, sectionFilter, search]);

  async function openApplication(id) {
    try {
      const response = await api.get(`/admin/applications/${id}`);
      setSelected(response.data);
      setRemarks(response.data.application?.review_remarks || '');
    } catch (error) {
      setNotice({ type: 'error', text: getErrorMessage(error) });
    }
  }

  async function review(approved) {
    if (!selected?.application?.enrollment_id) return;
    try {
      const response = await api.patch(
        `/admin/applications/${selected.application.enrollment_id}/review`,
        { approved, remarks }
      );
      setNotice({ type: 'success', text: response.data.message });
      setSelected(null);
      await loadApplications();
    } catch (error) {
      setNotice({ type: 'error', text: getErrorMessage(error) });
    }
  }

  const emptyMessage =
    activeTab === 'pending'
      ? 'No pending applications found.'
      : activeTab === 'enrolled'
      ? 'No approved applications found.'
      : 'No rejected applications found.';

  const clearanceUrl = resolveDocumentUrl(
    selected?.application?.clearance_document_url ||
      selected?.application?.clearance_url ||
      selected?.documents?.clearance_url
  );
  const gradesUrl = resolveDocumentUrl(
    selected?.application?.grades_document_url ||
      selected?.application?.grades_url ||
      selected?.documents?.grades_url
  );

  const preregUrl = resolveDocumentUrl(selected?.application?.prereg_document_url);
  const showPrereg =
    Boolean(preregUrl) || selected?.application?.student_type_at_application === 'irregular';

  return (
    <div className="mx-auto w-full max-w-[1280px] px-4 py-7 sm:px-6 lg:px-8">
      <div className="mb-6 border-b border-gray-200 pb-4">
        <h1 className="text-2xl font-bold tracking-tight text-gray-900 sm:text-[28px]">
          Document Review
        </h1>
        <p className="mt-1 text-sm text-gray-500">
          Review enrollment applications and approve or reject them.
        </p>
      </div>

      {notice && (
        <div className="mb-5">
          <Notice type={notice.type}>{notice.text}</Notice>
        </div>
      )}

      {/* Status Filter Pills */}
      <div className="mb-5 flex flex-wrap items-center gap-2.5">
        {STATUS_TABS.map(({ key, label }) => {
          const isActive = activeTab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => {
                setActiveTab(key);
                setSelected(null);
              }}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition sm:text-sm ${
                isActive
                  ? 'bg-[#15803d] text-white shadow-xs'
                  : 'border border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
              }`}
            >
              <span>{label}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${
                  isActive
                    ? 'bg-white/20 text-white'
                    : 'bg-gray-100 text-gray-600'
                }`}
              >
                {counts[key]}
              </span>
            </button>
          );
        })}
      </div>

      {/* Filter & Results Panel */}
      <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-xs">
        <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name or student number..."
            className="w-full rounded-lg border border-gray-300 bg-white px-3.5 py-2 text-sm text-gray-800 outline-none transition focus:border-[#15803d] focus:ring-2 focus:ring-green-100 md:max-w-xs"
          />

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={courseFilter}
              onChange={(e) => setCourseFilter(e.target.value)}
              className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs font-medium text-gray-700 outline-none focus:border-[#15803d] sm:text-sm"
            >
              <option value="all">All Courses</option>
              {courseOptions.map(([code, name]) => (
                <option key={code} value={code}>
                  {name}
                </option>
              ))}
            </select>

            <select
              value={yearOrTypeFilter}
              onChange={(e) => setYearOrTypeFilter(e.target.value)}
              className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs font-medium text-gray-700 outline-none focus:border-[#15803d] sm:text-sm"
            >
              <option value="all">All Years &amp; Types</option>
              <option value="1">1st Year</option>
              <option value="2">2nd Year</option>
              <option value="3">3rd Year</option>
              <option value="4">4th Year</option>
              <option value="regular">Regular</option>
              <option value="irregular">Irregular</option>
            </select>

            <select
              value={sectionFilter}
              onChange={(e) => setSectionFilter(e.target.value)}
              className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs font-medium text-gray-700 outline-none focus:border-[#15803d] sm:text-sm"
            >
              <option value="all">All Sections</option>
              {sectionOptions.map((sec) => (
                <option key={sec} value={sec}>
                  {sec}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredApplications.length > 0 ? (
          <div className="mt-5 overflow-x-auto rounded-lg border border-gray-200">
            <table className="min-w-full divide-y divide-gray-200 text-sm">
              <thead className="bg-[#15803d] text-white">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-semibold">Student</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold">Course / Year</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold">Type</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold">Subjects</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold">Submitted</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold">Status</th>
                  <th className="px-4 py-3 text-right text-xs font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 bg-white">
                {filteredApplications.map((item) => (
                  <tr key={item.enrollment_id} className="hover:bg-gray-50">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-gray-900">
                        {item.first_name} {item.last_name}
                      </p>
                      <p className="text-xs text-gray-500">
                        {item.student_number || '—'}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-gray-700">
                      {item.program_name || item.program_code} · Year {item.year_level}
                    </td>
                    <td className="px-4 py-3 capitalize text-gray-700">
                      {item.student_type_at_application || item.student_type}
                    </td>
                    <td className="px-4 py-3 text-gray-700">{item.subject_count ?? 0}</td>
                    <td className="px-4 py-3 text-gray-600">
                      {item.submitted_at
                        ? new Date(item.submitted_at).toLocaleDateString()
                        : '—'}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={item.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openApplication(item.enrollment_id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                      >
                        <Eye size={14} />
                        Review
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="mt-5 flex min-h-[210px] items-center justify-center rounded-xl border border-dashed border-gray-200 p-6 text-center text-sm text-gray-400">
            {loading ? 'Loading applications...' : emptyMessage}
          </div>
        )}
      </section>

      {selected && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-gray-950/50 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setSelected(null);
          }}
        >
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-5 flex items-start justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-[#15803d]">
                  Application #{selected.application.enrollment_id}
                </p>
                <h2 className="mt-1 text-xl font-bold text-gray-900">
                  Review Enrollment
                </h2>
              </div>
              <button
                type="button"
                className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
                onClick={() => setSelected(null)}
              >
                <X size={20} />
              </button>
            </div>

            <div className="grid gap-4 rounded-xl bg-gray-50 p-4 sm:grid-cols-2">
              <div>
                <p className="text-xs text-gray-500">Student</p>
                <p className="font-semibold text-gray-900">
                  {selected.application.first_name} {selected.application.middle_name || ''}{' '}
                  {selected.application.last_name}
                </p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Student Number</p>
                <p className="font-semibold text-gray-900">
                  {selected.application.student_number || '—'}
                </p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Course / Program</p>
                <p className="font-semibold text-gray-900">
                  {selected.application.program_name}
                </p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Student Type</p>
                <p className="font-semibold capitalize text-gray-900">
                  {selected.application.student_type_at_application}
                </p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Academic Term</p>
                <p className="font-semibold text-gray-900">
                  {selected.application.school_year} · {selected.application.semester}
                </p>
              </div>
              <div>
                <p className="text-xs text-gray-500">Current Status</p>
                <StatusBadge status={selected.application.status} />
              </div>
            </div>

            {/* Uploaded Enrollment Documents */}
            <div className="mt-5 rounded-xl border border-gray-200 p-4">
              <h3 className="mb-3 font-bold text-gray-900">
                Uploaded Enrollment Documents
              </h3>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="flex items-center justify-between rounded-lg border border-gray-200 bg-gray-50 p-3">
                  <div className="flex items-center gap-2.5">
                    <FileText size={18} className="text-[#15803d]" />
                    <div>
                      <p className="text-sm font-semibold text-gray-900">
                        Clearance Document
                      </p>
                      <p className="text-xs text-gray-500">
                        {clearanceUrl ? 'Submitted file' : 'Not uploaded'}
                      </p>
                    </div>
                  </div>
                  {clearanceUrl ? (
                    <a
                      href={clearanceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-100"
                    >
                      Open
                    </a>
                  ) : (
                    <span className="text-xs text-gray-400">Missing</span>
                  )}
                </div>

                <div className="flex items-center justify-between rounded-lg border border-gray-200 bg-gray-50 p-3">
                  <div className="flex items-center gap-2.5">
                    <FileText size={18} className="text-[#15803d]" />
                    <div>
                      <p className="text-sm font-semibold text-gray-900">
                        Copy of Grades (PDF)
                      </p>
                      <p className="text-xs text-gray-500">
                        {gradesUrl ? 'Submitted PDF' : 'Not uploaded'}
                      </p>
                    </div>
                  </div>
                  {gradesUrl ? (
                    <a
                      href={gradesUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-100"
                    >
                      Open PDF
                    </a>
                  ) : (
                    <span className="text-xs text-gray-400">Missing</span>
                  )}
                </div>

                {showPrereg && (
                  <div className="flex items-center justify-between rounded-lg border border-gray-200 bg-gray-50 p-3">
                    <div className="flex items-center gap-2.5">
                      <FileText size={18} className="text-[#15803d]" />
                      <div>
                        <p className="text-sm font-semibold text-gray-900">
                          Pre-registration Form
                        </p>
                        <p className="text-xs text-gray-500">
                          {preregUrl ? 'Submitted file' : 'Not uploaded'}
                        </p>
                      </div>
                    </div>
                    {preregUrl ? (
                      <a
                        href={preregUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-100"
                      >
                        Open
                      </a>
                    ) : (
                      <span className="text-xs text-gray-400">Missing</span>
                    )}
                  </div>
                )}
              </div>
            </div>

            <h3 className="mb-2 mt-5 font-bold text-gray-900">Selected Subjects</h3>
            <div className="overflow-x-auto rounded-lg border border-gray-200">
              <table className="min-w-full divide-y divide-gray-200 text-sm">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-4 py-2.5 text-left text-xs font-semibold text-gray-600">
                      Course
                    </th>
                    <th className="px-4 py-2.5 text-left text-xs font-semibold text-gray-600">
                      Section
                    </th>
                    <th className="px-4 py-2.5 text-left text-xs font-semibold text-gray-600">
                      Schedule
                    </th>
                    <th className="px-4 py-2.5 text-left text-xs font-semibold text-gray-600">
                      Room
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {(selected.subjects || []).map((subject) => (
                    <tr key={subject.enrollment_subject_id}>
                      <td className="px-4 py-2.5">
                        <b className="text-gray-900">{subject.course_code}</b>
                        <p className="text-xs text-gray-500">{subject.course_title}</p>
                      </td>
                      <td className="px-4 py-2.5">{subject.section_code}</td>
                      <td className="px-4 py-2.5">
                        {subject.day_of_week} · {subject.start_time?.slice(0, 5)}-
                        {subject.end_time?.slice(0, 5)}
                      </td>
                      <td className="px-4 py-2.5">{subject.room}</td>
                    </tr>
                  ))}
                  {!selected.subjects?.length && (
                    <tr>
                      <td colSpan="4" className="py-6 text-center text-gray-500">
                        No subjects attached to this application.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {selected.application.status === 'pending' && (
              <>
                <div className="mt-5">
                  <label className="mb-1.5 block text-sm font-semibold text-gray-700">
                    Review remarks (optional)
                  </label>
                  <textarea
                    className="w-full rounded-lg border border-gray-300 p-3 text-sm outline-none focus:border-[#15803d] focus:ring-2 focus:ring-green-100"
                    rows="3"
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    placeholder="Add a note for the student..."
                  />
                </div>
                <div className="mt-5 flex flex-wrap justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => review(false)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
                  >
                    <X size={16} />
                    Reject Application
                  </button>
                  <button
                    type="button"
                    onClick={() => review(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#15803d] px-4 py-2 text-sm font-semibold text-white hover:bg-[#166534]"
                  >
                    <Check size={16} />
                    Approve Application
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}