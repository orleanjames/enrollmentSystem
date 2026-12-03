import { useEffect, useState } from 'react';
import { CalendarDays, RefreshCw } from 'lucide-react';
import api, { getErrorMessage } from '../services/api';
import { useAuthStore } from '../store/authStore';
import PageHeader from '../components/PageHeader';
import Notice from '../components/Notice';

export default function SchedulePage() {
  const role = useAuthStore((state) => state.user?.role);
  const [items, setItems] = useState([]);
  const [error, setError] = useState('');
  async function load() {
    try { const response = await api.get('/student/schedule'); setItems(response.data); setError(''); }
    catch (requestError) { setError(getErrorMessage(requestError)); }
  }
  useEffect(() => { load(); }, []);
  return <div className="page-wrap">
    <PageHeader title={role === 'faculty' ? 'My Class Schedule' : 'Schedule Page'} subtitle={role === 'faculty' ? 'View class schedules assigned to your faculty account.' : 'View your enrolled class schedules and section information.'} action={<button className="btn-secondary" onClick={load}><RefreshCw size={16} /> Refresh</button>} />
    {error && <div className="mb-5"><Notice type="error">{error}</Notice></div>}
    <section className="card">
      <div className="mb-4 flex items-center gap-2"><CalendarDays className="text-school-700" size={20} /><div><h2 className="font-bold">Class Schedules</h2><p className="muted mt-1">Schedules are retrieved from the current enrollment records.</p></div></div>
      <div className="table-wrap"><table className="table-base"><thead><tr><th>Course</th><th>Section</th><th>Day</th><th>Time</th><th>Room</th><th>{role === 'faculty' ? 'Term' : 'Faculty'}</th></tr></thead><tbody>
        {items.map((item, index) => <tr key={`${item.course_code}-${index}`}><td><b>{item.course_code}</b><p className="text-xs text-gray-500">{item.course_title} · {item.units ? Number(item.units) : '—'} units</p></td><td>{item.section_code}</td><td>{item.day_of_week}</td><td>{item.start_time?.slice(0,5)}-{item.end_time?.slice(0,5)}</td><td>{item.room}</td><td>{role === 'faculty' ? `${item.school_year} · ${item.semester}` : item.faculty_name || 'Unassigned'}</td></tr>)}
        {!items.length && <tr><td colSpan="6" className="py-10 text-center text-gray-500">No class schedule records are available.</td></tr>}
      </tbody></table></div>
    </section>
  </div>;
}