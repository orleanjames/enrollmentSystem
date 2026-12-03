import { useEffect, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import api, { getErrorMessage } from '../services/api';
import PageHeader from '../components/PageHeader';
import Notice from '../components/Notice';

export default function CORPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { api.get('/student/cor').then((response) => setData(response.data)).catch((requestError) => setError(getErrorMessage(requestError))); }, []);

  return <div className="page-wrap">
    <PageHeader title="Certificate of Registration" subtitle="Get and view your COR after your enrollment application has been approved." action={data && <button className="btn-primary" onClick={() => window.print()}><Printer size={16} /> Print / Save as PDF</button>} />
    {error && <div className="mb-5"><Notice type="info">{error}</Notice></div>}
    {data && <article className="mx-auto max-w-4xl rounded-2xl border border-gray-200 bg-white p-6 shadow-sm print:border-0 print:shadow-none sm:p-10">
      <div className="border-b-2 border-school-700 pb-5 text-center">
        <p className="text-xs font-semibold uppercase tracking-widest text-gray-500">Republic of the Philippines</p>
        <h2 className="mt-1 text-xl font-extrabold text-school-800">CAVITE STATE UNIVERSITY</h2>
        <p className="text-sm font-semibold text-gray-700">Tanza Campus</p>
        <p className="mt-1 text-xs text-gray-500">Certificate of Registration</p>
      </div>
      <div className="mt-6 grid gap-3 text-sm sm:grid-cols-2">
        <p><span className="text-gray-500">Student Name:</span> <b>{data.enrollment.first_name} {data.enrollment.middle_name || ''} {data.enrollment.last_name}</b></p>
        <p><span className="text-gray-500">Student Number:</span> <b>{data.enrollment.student_number}</b></p>
        <p><span className="text-gray-500">Program:</span> <b>{data.enrollment.program_code} - {data.enrollment.program_name}</b></p>
        <p><span className="text-gray-500">Year Level:</span> <b>{data.enrollment.year_level}</b></p>
        <p><span className="text-gray-500">Student Type:</span> <b className="capitalize">{data.enrollment.student_type}</b></p>
        <p><span className="text-gray-500">Academic Term:</span> <b>{data.enrollment.school_year} · {data.enrollment.semester}</b></p>
      </div>
      <h3 className="mb-3 mt-8 font-bold text-gray-900">Registered Subjects</h3>
      <div className="overflow-x-auto"><table className="table-base"><thead><tr><th>Course Code</th><th>Course Title</th><th>Units</th><th>Section</th><th>Schedule</th><th>Room</th></tr></thead><tbody>
        {data.subjects.map((item, index) => <tr key={index}><td className="font-semibold">{item.course_code}</td><td>{item.course_title}</td><td>{item.units}</td><td>{item.section_code}</td><td>{item.day_of_week} {item.start_time?.slice(0,5)}-{item.end_time?.slice(0,5)}</td><td>{item.room}</td></tr>)}
      </tbody></table></div>
      <div className="mt-10 flex justify-between gap-6 text-center text-xs text-gray-500"><div className="w-44 border-t border-gray-400 pt-2">Student's Signature</div><div className="w-44 border-t border-gray-400 pt-2">Registrar / Authorized Personnel</div></div>
      <p className="mt-8 text-center text-[10px] text-gray-400">Generated from the School Enrollment System database.</p>
    </article>}
    <style>{`@media print { header, footer, .page-wrap > div:first-child button { display: none !important; } body { background: white !important; } .page-wrap { padding: 0 !important; } }`}</style>
  </div>;
}
