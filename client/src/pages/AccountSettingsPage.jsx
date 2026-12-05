import { useEffect, useState } from 'react';
import { Save, UserRound } from 'lucide-react';
import api, { getErrorMessage } from '../services/api';
import { useAuthStore } from '../store/authStore';
import PageHeader from '../components/PageHeader';
import Notice from '../components/Notice';


const LOCKED = 'field cursor-not-allowed select-none bg-gray-100 text-gray-600';

// "Barangay, City, Province" <-> three separate fields (same format as Create Account)
function splitAddress(raw = '') {
  const parts = String(raw || '').split(',').map((p) => p.trim()).filter(Boolean);
  return {
    barangay: parts[0] || '',
    city_municipality: parts[1] || '',
    province: parts.slice(2).join(', ') || ''
  };
}

export default function AccountSettingsPage() {
  const role = useAuthStore((state) => state.user?.role);
  const [form, setForm] = useState({});
  const [notice, setNotice] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api.get('/student/account')
      .then((response) => setForm({ ...response.data, ...splitAddress(response.data.address) }))
      .catch((error) => setNotice({ type: 'error', text: getErrorMessage(error) }));
  }, []);

  async function save(event) {
    event.preventDefault(); setLoading(true);
    try {
      const address = [form.barangay, form.city_municipality, form.province]
        .map((part) => String(part || '').trim())
        .filter(Boolean)
        .join(', ');
      const response = await api.put('/student/account', { ...form, address });
      setNotice({ type: 'success', text: response.data.message });
    } catch (error) { setNotice({ type: 'error', text: getErrorMessage(error) }); }
    finally { setLoading(false); }
  }

  const update = (field, value) => setForm((current) => ({ ...current, [field]: value }));
  const locked = (value, extra = '') => (
    <input className={`${LOCKED} ${extra}`} readOnly tabIndex={-1} aria-readonly="true" value={value || ''} />
  );

  return <div className="page-wrap">
    <PageHeader title="Account Settings" subtitle="View your saved profile information and update contact details." />
    {notice && <div className="mb-5"><Notice type={notice.type}>{notice.text}</Notice></div>}
    <section className="card max-w-4xl">
      <div className="mb-5 flex items-center gap-3"><div className="rounded-xl bg-school-50 p-2.5 text-school-700"><UserRound size={21} /></div><div><h2 className="font-bold">{role === 'faculty' ? 'Faculty Account Information' : 'Student Account Information'}</h2><p className="muted mt-0.5">Changes are saved to the school database.</p></div></div>
      <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
        <p className="rounded-xl bg-gray-50 px-4 py-3 text-xs text-gray-600 sm:col-span-2">
          {role === 'faculty'
            ? 'Your name, email, and employee number can only be updated by the registrar (admin).'
            : 'Your name, email, student number, program, year level, and student type can only be updated by the registrar (admin).'}
        </p>
        <div><label className="field-label">Email</label>{locked(form.email)}</div>
        {role === 'faculty' ? <>
          <div><label className="field-label">Employee Number</label>{locked(form.employee_number)}</div>
          <div><label className="field-label">First Name</label>{locked(form.first_name)}</div>
          <div><label className="field-label">Middle Name (Optional)</label><input className="field" maxLength={60} value={form.middle_name || ''} onChange={(e) => update('middle_name', e.target.value)} /></div>
          <div><label className="field-label">Last Name</label>{locked(form.last_name)}</div>
          <div>
            <label className="field-label">Department</label>
            <select
              className="field"
              value={form.department || ''}
              onChange={(e) => update('department', e.target.value)}
            >
              <option value="">Select Department</option>
              <option value="College of Information Technology">College of Information Technology</option>
              <option value="College of Education">College of Education</option>
              <option value="College of Business Administration">College of Business Administration</option>
            </select>
          </div>
          <div><label className="field-label">Contact Number</label><input className="field" value={form.contact_number || ''} onChange={(e) => update('contact_number', e.target.value)} /></div>
        </> : <>
          <div><label className="field-label">Student Number (Locked)</label>{locked(form.student_number)}</div>
          <div><label className="field-label">First Name</label>{locked(form.first_name)}</div>
          <div><label className="field-label">Middle Name</label><input className="field" value={form.middle_name || ''} onChange={(e) => update('middle_name', e.target.value)} /></div>
          <div><label className="field-label">Last Name</label>{locked(form.last_name)}</div>
          <div><label className="field-label">Program</label>{locked(`${form.program_code || ''} - ${form.program_name || ''}`)}</div>
          <div><label className="field-label">Year Level</label>{locked(form.year_level)}</div>
          <div><label className="field-label">Student Type</label>{locked(form.student_type, 'capitalize')}</div>
          <div><label className="field-label">Contact Number</label><input className="field" value={form.contact_number || ''} onChange={(e) => update('contact_number', e.target.value)} /></div>
          <div><label className="field-label">Birth Date</label><input type="date" className="field" value={form.birth_date?.slice(0, 10) || ''} onChange={(e) => update('birth_date', e.target.value)} /></div>
          <div><label className="field-label">Barangay</label><input className="field" value={form.barangay || ''} onChange={(e) => update('barangay', e.target.value)} placeholder="Barangay" /></div>
          <div><label className="field-label">City / Municipality</label><input className="field" value={form.city_municipality || ''} onChange={(e) => update('city_municipality', e.target.value)} placeholder="City or Municipality" /></div>
          <div><label className="field-label">Province</label><input className="field" value={form.province || ''} onChange={(e) => update('province', e.target.value)} placeholder="Province" /></div>
        </>}
        <div className="sm:col-span-2"><button disabled={loading} className="btn-primary"><Save size={16} /> {loading ? 'Saving...' : 'Save Changes'}</button></div>
      </form>
    </section>
  </div>;
}