import { useEffect, useState } from 'react';
import { RefreshCw, Timer, CheckCircle2, XCircle } from 'lucide-react';
import api, { getErrorMessage } from '../services/api';
import PageHeader from '../components/PageHeader';
import Notice from '../components/Notice';
import StatusBadge from '../components/StatusBadge';

export default function EnrollmentStatusPage() {
  const [items, setItems] = useState([]);
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);
  async function load() {
    setLoading(true);
    try { const response = await api.get('/student/enrollments/status'); setItems(response.data); setNotice(''); }
    catch (error) { setNotice(getErrorMessage(error)); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);

  return <div className="page-wrap">
    <PageHeader title="Enrollment Status" subtitle="View the result of your submitted application and wait for administrator approval." action={<button className="btn-secondary" onClick={load}><RefreshCw size={16} /> Refresh Status</button>} />
    {notice && <div className="mb-5"><Notice type="error">{notice}</Notice></div>}
    <div className="space-y-4">
      {items.map((item) => <section className="card" key={item.enrollment_id}>
        <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wide text-school-700">Enrollment Application #{item.enrollment_id}</p><h2 className="mt-1 text-lg font-bold">{item.school_year} · {item.semester}</h2><p className="mt-1 text-sm text-gray-500">Submitted {new Date(item.submitted_at).toLocaleString()} · {item.subject_count} subject(s)</p></div><StatusBadge status={item.status} /></div>
        {item.status === 'pending' && <div className="mt-4 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-800"><Timer className="mt-0.5 shrink-0" size={20} /><div><p className="font-semibold">Waiting for Approval</p><p className="mt-1 text-sm">Your application is waiting for the administrator to review it. Refresh this page to check for an update.</p></div></div>}
        {item.status === 'enrolled' && <div className="mt-4 flex items-start gap-3 rounded-xl border border-school-200 bg-school-50 p-4 text-school-800"><CheckCircle2 className="mt-0.5 shrink-0" size={20} /><div><p className="font-semibold">Successfully Enrolled</p><p className="mt-1 text-sm">Your application was approved. You may now get and view your Certificate of Registration.</p></div></div>}
        {item.status === 'not_enrolled' && <div className="mt-4 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-red-800"><XCircle className="mt-0.5 shrink-0" size={20} /><div><p className="font-semibold">Not Enrolled</p><p className="mt-1 text-sm">{item.review_remarks || 'Your application was not approved. Please contact the administrator or review the requirements before applying again.'}</p></div></div>}
        {item.reviewed_at && <p className="mt-3 text-xs text-gray-500">Reviewed on {new Date(item.reviewed_at).toLocaleString()}</p>}
      </section>)}
      {!items.length && !loading && <section className="card py-12 text-center"><div className="mx-auto mb-3 w-fit rounded-full bg-school-50 p-3 text-school-700"><Timer size={24} /></div><h2 className="font-bold text-gray-900">No Enrollment Application Yet</h2><p className="mt-1 text-sm text-gray-500">Complete your clearance and grade checks before submitting an application.</p></section>}
      {loading && <p className="py-4 text-center text-sm text-gray-500">Checking enrollment status...</p>}
    </div>
  </div>;
}
