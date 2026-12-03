import { useEffect, useMemo, useState } from 'react';
import {
  BookOpenCheck,
  CalendarClock,
  ClipboardCheck,
  FileText,
  ListChecks,
  Printer,
  Send,
  Upload,
  X
} from 'lucide-react';
import api, { getErrorMessage } from '../services/api';
import PageHeader from '../components/PageHeader';
import Notice from '../components/Notice';
import StatusBadge from '../components/StatusBadge';

const MAX_FILE_SIZE_MB = 10;
const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;
const ALLOWED_CLEARANCE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
const ALLOWED_GRADES_TYPES = ['application/pdf'];

function validateUploadedFile(file, allowedTypes, label) {
  if (!file) return null;
  const isPdfByExt = file.name.toLowerCase().endsWith('.pdf');
  const typeAllowed =
    allowedTypes.includes(file.type) ||
    (allowedTypes.includes('application/pdf') && isPdfByExt);

  if (!typeAllowed) return `${label}: invalid file format (${file.name}).`;
  if (file.size > MAX_FILE_SIZE_BYTES) {
    return `${label}: file must be ${MAX_FILE_SIZE_MB} MB or smaller.`;
  }
  return null;
}

const time = (value) => String(value || '').slice(0, 5);

function overlaps(a, b) {
  return (
    a.day_of_week === b.day_of_week &&
    String(a.start_time) < String(b.end_time) &&
    String(b.start_time) < String(a.end_time)
  );
}

function CorSection() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/student/cor')
      .then((response) => setData(response.data))
      .catch((requestError) => setError(getErrorMessage(requestError)));
  }, []);

  if (error) return <div className="mb-5"><Notice type="info">{error}</Notice></div>;
  if (!data) return null;
  const e = data.enrollment;

  return (
    <section className="card mb-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-bold">Certificate of Registration</h2>
        <button type="button" className="btn-primary" onClick={() => window.print()}>
          <Printer size={16} /> Print / Save as PDF
        </button>
      </div>
      <article id="cor-print">
        <div className="border-b-2 border-school-700 pb-4 text-center">
          <p className="text-xs font-semibold uppercase tracking-widest text-gray-500">Republic of the Philippines</p>
          <h3 className="mt-1 text-xl font-extrabold text-school-800">KABSU MANILA</h3>
          <p className="text-sm font-semibold text-gray-700">Tondo, Manila</p>
          <p className="mt-1 text-xs text-gray-500">Certificate of Registration</p>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-3 text-sm">
          <p>Student Name: <b>{e.first_name} {e.middle_name || ''} {e.last_name}</b></p>
          <p>Student Number: <b>{e.student_number}</b></p>
          <p>Program: <b>{e.program_code} - {e.program_name}</b></p>
          <p>Year Level: <b>{e.year_level}</b></p>
          <p>Student Type: <b className="capitalize">{e.student_type}</b></p>
          <p>Academic Term: <b>{e.school_year} · {e.semester}</b></p>
        </div>
        <div className="table-wrap mt-5">
          <table className="table-base">
            <thead>
              <tr><th>Code</th><th>Course Title</th><th>Units</th><th>Section</th><th>Schedule</th><th>Room</th></tr>
            </thead>
            <tbody>
              {data.subjects.map((s) => (
                <tr key={s.course_code}>
                  <td>{s.course_code}</td>
                  <td>{s.course_title}</td>
                  <td>{Number(s.units)}</td>
                  <td>{s.section_code}</td>
                  <td>{s.day_of_week} {s.start_time?.slice(0, 5)}-{s.end_time?.slice(0, 5)}</td>
                  <td>{s.room}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-10 flex justify-between gap-6 text-center text-xs text-gray-500">
          <div className="w-44 border-t border-gray-400 pt-2">Student&apos;s Signature</div>
          <div className="w-44 border-t border-gray-400 pt-2">Registrar / Authorized Personnel</div>
        </div>
      </article>
      {/* Print only the certificate */}
      <style>{`@media print {
        body * { visibility: hidden; }
        #cor-print, #cor-print * { visibility: visible; }
        #cor-print { position: absolute; left: 0; top: 0; width: 100%; font-size: 11px; }
        #cor-print td, #cor-print th { white-space: normal; padding: 4px 6px; }
      }`}</style>
    </section>
  );
}

export default function EnrollmentPage() {
  const [eligibility, setEligibility] = useState(null);
  const [profile, setProfile] = useState(null);
  const [offerings, setOfferings] = useState([]);
  const [sectionCode, setSectionCode] = useState(null);
  const [statuses, setStatuses] = useState([]);
  // Irregular students: chosen subjects and the schedule picked for each
  const [pickedCourses, setPickedCourses] = useState([]); // course_id[]
  const [pickedSchedules, setPickedSchedules] = useState({}); // course_id -> offering_id
  const [subjectModalOpen, setSubjectModalOpen] = useState(false);
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [subjectSearch, setSubjectSearch] = useState('');

  const [clearanceFile, setClearanceFile] = useState(null);
  const [gradesFile, setGradesFile] = useState(null);
  const [preregFile, setPreregFile] = useState(null);
  const [notice, setNotice] = useState(null);
  const [loading, setLoading] = useState(false);

  async function load() {
    try {
      const [dashboard, eligibilityResult, offeringResult, statusResult] = await Promise.all([
        api.get('/student/dashboard'),
        api.get('/student/eligibility'),
        api.get('/student/offerings'),
        api.get('/student/enrollments/status')
      ]);
      setProfile(dashboard.data.profile);
      setEligibility(eligibilityResult.data);
      setOfferings(offeringResult.data.offerings || []);
      setSectionCode(offeringResult.data.section_code || null);
      setStatuses(Array.isArray(statusResult.data) ? statusResult.data : []);
    } catch (error) {
      setNotice({ type: 'error', text: getErrorMessage(error) });
    }
  }

  useEffect(() => {
    load();
  }, []);

  const isIrregular = profile?.student_type === 'irregular';

  // Distinct subjects (a subject can be offered in several sections)
  const courses = useMemo(() => {
    const map = new Map();
    offerings.forEach((item) => {
      if (!map.has(item.course_id)) {
        map.set(item.course_id, {
          course_id: item.course_id,
          course_code: item.course_code,
          course_title: item.course_title,
          units: item.units,
          year_level: item.year_level,
          options: []
        });
      }
      map.get(item.course_id).options.push(item);
    });
    return Array.from(map.values());
  }, [offerings]);

  const filteredCourses = useMemo(() => {
    const q = subjectSearch.trim().toLowerCase();
    if (!q) return courses;
    return courses.filter(
      (c) =>
        c.course_code.toLowerCase().includes(q) ||
        c.course_title.toLowerCase().includes(q)
    );
  }, [courses, subjectSearch]);

  const pickedCourseList = courses.filter((c) => pickedCourses.includes(c.course_id));
  const chosenOfferings = pickedCourseList
    .map((c) => c.options.find((o) => o.offering_id === pickedSchedules[c.course_id]))
    .filter(Boolean);
  const totalUnits = pickedCourseList.reduce((sum, c) => sum + Number(c.units || 0), 0);

  function toggleCourse(courseId) {
    if (pickedCourses.includes(courseId)) {
      setPickedCourses(pickedCourses.filter((id) => id !== courseId));
      setPickedSchedules((map) => {
        const next = { ...map };
        delete next[courseId];
        return next;
      });
    } else {
      setPickedCourses([...pickedCourses, courseId]);
    }
  }

  function conflictWith(option, courseId) {
    return chosenOfferings.find(
      (chosen) => chosen.course_id !== courseId && overlaps(option, chosen)
    );
  }

  function handleClearanceChange(event) {
    const file = event.target.files?.[0] || null;
    if (!file) {
      setClearanceFile(null);
      return;
    }
    const err = validateUploadedFile(file, ALLOWED_CLEARANCE_TYPES, 'Clearance');
    if (err) {
      event.target.value = '';
      setClearanceFile(null);
      setNotice({ type: 'error', text: err });
      return;
    }
    setNotice(null);
    setClearanceFile(file);
  }

  function handleGradesChange(event) {
    const file = event.target.files?.[0] || null;
    if (!file) {
      setGradesFile(null);
      return;
    }
    const err = validateUploadedFile(file, ALLOWED_GRADES_TYPES, 'Certificate of Grades');
    if (err) {
      event.target.value = '';
      setGradesFile(null);
      setNotice({ type: 'error', text: err });
      return;
    }
    setNotice(null);
    setGradesFile(file);
  }

  function handlePreregChange(event) {
    const file = event.target.files?.[0] || null;
    const err = validateUploadedFile(file, ALLOWED_CLEARANCE_TYPES, 'Pre-registration form');
    if (err) event.target.value = '';
    setPreregFile(err ? null : file);
    setNotice(err ? { type: 'error', text: err } : null);
  }

  async function submitApplication(event) {
    event.preventDefault();
    if (!eligibility?.term) return;

    if (isIrregular) {
      if (!pickedCourses.length) {
        setNotice({ type: 'error', text: 'Click "Select Subjects" and choose at least one subject.' });
        return;
      }
      const missing = pickedCourseList.find((c) => !pickedSchedules[c.course_id]);
      if (missing) {
        setNotice({
          type: 'error',
          text: `Click "Select Schedule" and choose a schedule for ${missing.course_code}.`
        });
        return;
      }
    }
    if (!clearanceFile || !gradesFile) {
      setNotice({
        type: 'error',
        text: 'Upload both your clearance (image or PDF) and your certificate of grades (PDF) before submitting.'
      });
      return;
    }

    if (isIrregular && !preregFile) {
      setNotice({ type: 'error', text: 'Upload your pre-registration form (image or PDF).' });
      return;
    }

    setLoading(true);
    try {
      const payload = new FormData();
      payload.append('clearance_document', clearanceFile);
      payload.append('grades_document', gradesFile);

      if (isIrregular) {
        payload.append('prereg_document', preregFile);
        payload.append(
          'offering_ids',
          JSON.stringify(chosenOfferings.map((o) => o.offering_id))
        );
      }

      const response = await api.post('/student/enrollments', payload, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setNotice({ type: 'success', text: response.data.message });
      setClearanceFile(null);
      setGradesFile(null);
      setPreregFile(null);
      setPickedCourses([]);
      setPickedSchedules({});
      await load();
    } catch (error) {
      setNotice({ type: 'error', text: getErrorMessage(error) });
    } finally {
      setLoading(false);
    }
  }

  const current = statuses.find(
    (item) =>
      item.school_year === eligibility?.term?.school_year &&
      item.semester === eligibility?.term?.semester
  );

  const fileInputClass =
    'field bg-white file:mr-3 file:rounded-lg file:border-0 file:bg-school-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-school-700 hover:file:bg-school-100';

  return (
    <div className="page-wrap">
      <PageHeader
        title="Enrollment Ledger"
        subtitle="Submit your enrollment application and documents, then track your enrollment status."
      />
      {notice && (
        <div className="mb-5">
          <Notice type={notice.type}>{notice.text}</Notice>
        </div>
      )}

      {eligibility && !eligibility.term && (
        <div className="mb-5">
          <Notice type="info">No active academic term has been set by the administrator yet.</Notice>
        </div>
      )}

      {eligibility?.term && !eligibility.allowed && !current && (
        <div className="mb-5"><Notice type="warning">{eligibility.reason}</Notice></div>
      )}

      {/* Enrollment application form (top) */}
      {eligibility?.term && (!current || current.status === 'not_enrolled') ? (
        <section className="card mb-5">
          <div className="mb-5 flex items-center gap-3">
            <div className="rounded-xl bg-school-50 p-2.5 text-school-700">
              <BookOpenCheck size={20} />
            </div>
            <div>
              <h2 className="font-bold">
                {isIrregular ? 'Irregular Student Enrollment' : 'Regular Student Enrollment'}
              </h2>
              <p className="muted mt-0.5">
                {isIrregular
                  ? 'Select your subjects and schedule, upload your documents and pre-registration form, then submit.'
                  : 'Upload your documents and submit. You will be enrolled in the standard subjects and schedule of your section.'}
              </p>
            </div>
          </div>

          <form onSubmit={submitApplication}>
            {isIrregular ? (
              <>
                <div>
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-bold">Subjects and Schedule</h3>
                      <p className="muted mt-1">
                        First choose your subjects, then pick a schedule for each one.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2.5">
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => setSubjectModalOpen(true)}
                      >
                        <ListChecks size={16} /> Select Subjects
                        {pickedCourses.length > 0 && (
                          <span className="ml-1 rounded-full bg-school-50 px-2 py-0.5 text-xs font-bold text-school-700">
                            {pickedCourses.length}
                          </span>
                        )}
                      </button>
                      <button
                        type="button"
                        className="btn-secondary"
                        disabled={!pickedCourses.length}
                        onClick={() => setScheduleModalOpen(true)}
                      >
                        <CalendarClock size={16} /> Select Schedule
                        {chosenOfferings.length > 0 && (
                          <span className="ml-1 rounded-full bg-school-50 px-2 py-0.5 text-xs font-bold text-school-700">
                            {chosenOfferings.length}/{pickedCourses.length}
                          </span>
                        )}
                      </button>
                    </div>
                  </div>

                  {pickedCourseList.length > 0 ? (
                    <div className="overflow-x-auto rounded-lg border border-gray-200">
                      <table className="min-w-full divide-y divide-gray-200 text-sm">
                        <thead className="bg-gray-50 text-left text-xs font-semibold text-gray-600">
                          <tr>
                            <th className="px-4 py-2.5">Subject</th>
                            <th className="px-4 py-2.5">Units</th>
                            <th className="px-4 py-2.5">Section</th>
                            <th className="px-4 py-2.5">Schedule</th>
                            <th className="px-4 py-2.5">Room</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 bg-white">
                          {pickedCourseList.map((c) => {
                            const chosen = c.options.find(
                              (o) => o.offering_id === pickedSchedules[c.course_id]
                            );
                            return (
                              <tr key={c.course_id}>
                                <td className="px-4 py-2.5">
                                  <b>{c.course_code}</b>
                                  <p className="text-xs text-gray-500">{c.course_title}</p>
                                </td>
                                <td className="px-4 py-2.5">{Number(c.units)}</td>
                                <td className="px-4 py-2.5">{chosen?.section_code || '—'}</td>
                                <td className="px-4 py-2.5">
                                  {chosen ? (
                                    `${chosen.day_of_week} ${time(chosen.start_time)}-${time(chosen.end_time)}`
                                  ) : (
                                    <span className="text-xs font-semibold text-amber-700">
                                      No schedule selected
                                    </span>
                                  )}
                                </td>
                                <td className="px-4 py-2.5">{chosen?.room || '—'}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                      <p className="border-t border-gray-100 bg-gray-50 px-4 py-2 text-xs font-semibold text-gray-600">
                        Total units: {totalUnits}
                      </p>
                    </div>
                  ) : (
                    <p className="rounded-xl border border-dashed border-gray-200 p-5 text-center text-sm text-gray-500">
                      No subjects selected yet. Click &ldquo;Select Subjects&rdquo; to begin.
                    </p>
                  )}
                </div>
              </>
            ) : (
              <div className="rounded-xl border border-school-100 bg-school-50 p-4 text-sm text-school-900">
                {sectionCode ? (
                  <>
                    Your section is <b>{sectionCode}</b>. Once approved, the subjects and
                    schedule below become your class schedule.
                  </>
                ) : (
                  'No open subjects were found for your program and year level yet. Please contact the registrar.'
                )}
                {offerings.length > 0 && (
                  <div className="mt-3 overflow-x-auto rounded-lg border border-school-100 bg-white">
                    <table className="min-w-full divide-y divide-gray-100 text-sm text-gray-800">
                      <thead className="bg-gray-50 text-left text-xs font-semibold text-gray-600">
                        <tr>
                          <th className="px-4 py-2.5">Subject</th>
                          <th className="px-4 py-2.5">Units</th>
                          <th className="px-4 py-2.5">Day</th>
                          <th className="px-4 py-2.5">Time</th>
                          <th className="px-4 py-2.5">Room</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {offerings.map((item) => (
                          <tr key={item.offering_id}>
                            <td className="px-4 py-2.5">
                              <b>{item.course_code}</b>
                              <p className="text-xs text-gray-500">{item.course_title}</p>
                            </td>
                            <td className="px-4 py-2.5">{Number(item.units)}</td>
                            <td className="px-4 py-2.5">{item.day_of_week}</td>
                            <td className="px-4 py-2.5">
                              {time(item.start_time)}-{time(item.end_time)}
                            </td>
                            <td className="px-4 py-2.5">{item.room}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* Document uploads */}
            <div className="mt-6 rounded-xl border border-gray-200 bg-gray-50/70 p-4 sm:p-5">
              <div className="mb-4 flex items-center gap-2.5">
                <Upload size={18} className="text-school-700" />
                <div>
                  <h3 className="text-sm font-bold text-gray-900">Enrollment Requirements Upload</h3>
                  <p className="text-xs text-gray-500">
                    The registrar checks these documents before approving your enrollment.
                  </p>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="field-label">Clearance (Image or Scanned PDF) *</label>
                  <input
                    type="file"
                    accept="image/*,application/pdf,.pdf"
                    onChange={handleClearanceChange}
                    className={fileInputClass}
                    required
                  />
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-gray-500">
                    <FileText size={13} />
                    {clearanceFile
                      ? `${clearanceFile.name} (${(clearanceFile.size / 1024).toFixed(0)} KB)`
                      : `JPG, PNG, WEBP, or PDF · Max ${MAX_FILE_SIZE_MB} MB`}
                  </p>
                </div>

                <div>
                  <label className="field-label">Certificate of Grades (PDF) *</label>
                  <input
                    type="file"
                    accept="application/pdf,.pdf"
                    onChange={handleGradesChange}
                    className={fileInputClass}
                    required
                  />
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-gray-500">
                    <FileText size={13} />
                    {gradesFile
                      ? `${gradesFile.name} (${(gradesFile.size / 1024).toFixed(0)} KB)`
                      : `PDF only · Max ${MAX_FILE_SIZE_MB} MB`}
                  </p>
                </div>

                {isIrregular && (
                  <div>
                    <label className="field-label">Pre-registration Form (Image or PDF) *</label>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,application/pdf,.pdf"
                      onChange={handlePreregChange}
                      className={fileInputClass}
                      required
                    />
                    <p className="mt-1 flex items-center gap-1.5 text-xs text-gray-500">
                      <FileText size={13} />
                      {preregFile
                        ? `${preregFile.name} (${(preregFile.size / 1024).toFixed(0)} KB)`
                        : `JPG, PNG, WEBP, or PDF · Max ${MAX_FILE_SIZE_MB} MB`}
                    </p>
                  </div>
                )}
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-gray-500">
                Your application and documents will be sent to Document Review for approval.
              </p>
              <button className="btn-primary" disabled={loading}>
                <Send size={16} /> {loading ? 'Submitting...' : 'Submit Enrollment Application'}
              </button>
            </div>
          </form>
        </section>
      ) : null}

      {current?.status === 'enrolled' && <CorSection />}

      {/* Enrollment status (bottom) */}
      <section className="card">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-school-50 p-2.5 text-school-700">
              <ClipboardCheck size={20} />
            </div>
            <div>
              <h2 className="font-bold">Enrollment Status</h2>
              <p className="muted mt-0.5">
                Track your submitted applications, review remarks, and approval status.
              </p>
            </div>
          </div>
          {current && <StatusBadge status={current.status} />}
        </div>

        {current && (
          <p className="mb-4 rounded-xl border border-gray-200 bg-gray-50 p-3.5 text-sm text-gray-700">
            {current.status === 'pending'
              ? 'Your application is pending review by the registrar.'
              : current.status === 'enrolled'
              ? 'You are enrolled for the active academic term. Your subjects and schedule are on the Schedule page.'
              : 'Your previous application was not approved. Review the remarks below before submitting a new application.'}
          </p>
        )}

        {statuses.length > 0 ? (
          <div className="overflow-x-auto rounded-lg border border-gray-200">
            <table className="min-w-full divide-y divide-gray-200 text-sm">
              <thead className="bg-gray-50 text-left text-xs font-semibold text-gray-600">
                <tr>
                  <th className="px-4 py-2.5">Academic Term</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Subjects</th>
                  <th className="px-4 py-2.5">Submitted</th>
                  <th className="px-4 py-2.5">Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 bg-white">
                {statuses.map((item, idx) => (
                  <tr key={item.enrollment_id || idx}>
                    <td className="px-4 py-2.5 font-medium text-gray-900">
                      {item.school_year} · {item.semester}
                    </td>
                    <td className="px-4 py-2.5">
                      <StatusBadge status={item.status} />
                    </td>
                    <td className="px-4 py-2.5 text-gray-600">{item.subject_count ?? 0}</td>
                    <td className="px-4 py-2.5 text-gray-600">
                      {item.submitted_at ? new Date(item.submitted_at).toLocaleDateString() : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-gray-600">
                      {item.review_remarks || item.remarks || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-gray-500">No enrollment applications submitted yet.</p>
        )}
      </section>

      {/* Select Subjects modal (irregular) */}
      {subjectModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setSubjectModalOpen(false);
          }}
        >
          <div className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-[20px] bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-gray-900">Select Subjects</h2>
                <p className="mt-1 text-sm text-gray-500">
                  Choose the subjects you will take this term. You pick the schedule next.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSubjectModalOpen(false)}
                className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100"
                aria-label="Close"
              >
                <X size={20} />
              </button>
            </div>
            <input
              className="field mb-3"
              placeholder="Search subject code or title..."
              value={subjectSearch}
              onChange={(e) => setSubjectSearch(e.target.value)}
            />
            <div className="grid gap-2.5 overflow-y-auto pr-1">
              {filteredCourses.map((c) => {
                const checked = pickedCourses.includes(c.course_id);
                const allFull = c.options.every(
                  (o) => Number(o.enrolled_count) >= Number(o.capacity)
                );
                return (
                  <label
                    key={c.course_id}
                    className={`flex cursor-pointer gap-3 rounded-xl border p-3.5 ${
                      checked ? 'border-school-400 bg-school-50' : 'border-gray-200'
                    } ${allFull ? 'opacity-50' : ''}`}
                  >
                    <input
                      type="checkbox"
                      className="mt-1 h-4 w-4 accent-school-700"
                      checked={checked}
                      disabled={allFull}
                      onChange={() => toggleCourse(c.course_id)}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center justify-between gap-2">
                        <b className="text-sm">
                          {c.course_code} · {c.course_title}
                        </b>
                        <span className="text-xs text-gray-500">{Number(c.units)} units</span>
                      </span>
                      <span className="mt-1 block text-xs text-gray-500">
                        Year {c.year_level} · {c.options.length} schedule
                        {c.options.length === 1 ? '' : 's'} available {allFull ? '· Full' : ''}
                      </span>
                    </span>
                  </label>
                );
              })}
              {!filteredCourses.length && (
                <p className="py-6 text-center text-sm text-gray-500">
                  No open subjects found for your program.
                </p>
              )}
            </div>
            <div className="mt-4 flex items-center justify-between gap-3 border-t border-gray-100 pt-4">
              <span className="text-sm font-semibold text-gray-600">
                {pickedCourses.length} selected
              </span>
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  setSubjectModalOpen(false);
                  if (pickedCourses.length) setScheduleModalOpen(true);
                }}
              >
                {pickedCourses.length ? 'Done · Choose Schedule' : 'Done'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Select Schedule modal (irregular) */}
      {scheduleModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setScheduleModalOpen(false);
          }}
        >
          <div className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-[20px] bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-gray-900">Select Schedule</h2>
                <p className="mt-1 text-sm text-gray-500">
                  Pick one section and schedule for each subject. Overlapping schedules are disabled.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setScheduleModalOpen(false)}
                className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100"
                aria-label="Close"
              >
                <X size={20} />
              </button>
            </div>
            <div className="grid gap-4 overflow-y-auto pr-1">
              {pickedCourseList.map((c) => (
                <div key={c.course_id} className="rounded-xl border border-gray-200 p-3.5">
                  <p className="mb-2 text-sm font-bold text-gray-900">
                    {c.course_code} · {c.course_title}{' '}
                    <span className="font-normal text-gray-500">({Number(c.units)} units)</span>
                  </p>
                  <div className="grid gap-2">
                    {c.options.map((o) => {
                      const full = Number(o.enrolled_count) >= Number(o.capacity);
                      const clash = conflictWith(o, c.course_id);
                      const disabled = full || Boolean(clash);
                      const selectedHere = pickedSchedules[c.course_id] === o.offering_id;
                      return (
                        <label
                          key={o.offering_id}
                          className={`flex items-start gap-3 rounded-lg border p-3 text-sm ${
                            selectedHere ? 'border-school-400 bg-school-50' : 'border-gray-200'
                          } ${disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}
                        >
                          <input
                            type="radio"
                            name={`schedule-${c.course_id}`}
                            className="mt-1 accent-school-700"
                            checked={selectedHere}
                            disabled={disabled}
                            onChange={() =>
                              setPickedSchedules((map) => ({
                                ...map,
                                [c.course_id]: o.offering_id
                              }))
                            }
                          />
                          <span className="flex-1">
                            <b>{o.section_code}</b> · {o.day_of_week} {time(o.start_time)}-
                            {time(o.end_time)} · {o.room}
                            <span className="mt-0.5 block text-xs text-gray-500">
                              {`${o.faculty_first_name} ${o.faculty_last_name}`.trim() ||
                                'Instructor TBA'}{' '}
                              · {o.enrolled_count}/{o.capacity} slots used
                              {full ? ' · Full' : ''}
                              {clash ? ` · Conflicts with ${clash.course_code}` : ''}
                            </span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-4 flex items-center justify-between gap-3 border-t border-gray-100 pt-4">
              <span className="text-sm font-semibold text-gray-600">
                {chosenOfferings.length} of {pickedCourses.length} scheduled
              </span>
              <button
                type="button"
                className="btn-primary"
                onClick={() => setScheduleModalOpen(false)}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}