import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { GraduationCap, LockKeyhole, UserRound } from 'lucide-react';
import api, { getErrorMessage } from '../services/api';
import { useAuthStore } from '../store/authStore';
import Notice from '../components/Notice';

export default function LoginPage() {
  const [form, setForm] = useState({ identifier: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const setSession = useAuthStore((state) => state.setSession);
  const navigate = useNavigate();

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      const response = await api.post('/auth/login', form);
      setSession(response.data.token, response.data.user);
      navigate(response.data.user.role === 'admin' ? '/admin/dashboard' : '/student/dashboard', { replace: true });
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-school-50 via-white to-green-100 px-4 py-10">
      <div className="grid w-full max-w-5xl overflow-hidden rounded-3xl border border-school-100 bg-white shadow-xl md:grid-cols-2">
        <section className="flex flex-col justify-between bg-school-800 p-8 text-white sm:p-10">
          <div>
            <div className="mb-8 inline-flex rounded-2xl bg-white/10 p-3"><GraduationCap size={36} /></div>
            <p className="mb-3 text-xs font-bold uppercase tracking-[0.22em] text-school-200">Academic Services Portal</p>
            <h1 className="text-3xl font-extrabold leading-tight sm:text-4xl">School Enrollment System</h1>
            <p className="mt-4 max-w-md text-sm leading-6 text-school-100">A single portal for enrollment applications, clearance checking, class schedules, grades, and student records.</p>
          </div>
          <div className="mt-12 border-t border-white/15 pt-5 text-xs text-school-100">
            <p className="font-semibold">Kabsu Manila · Tondo, Manila</p>
            <p className="mt-1">White and green academic portal interface</p>
          </div>
        </section>
        <section className="p-7 sm:p-10">
          <div className="mb-8">
            <div className="mb-2 inline-flex rounded-xl bg-school-50 p-2 text-school-700"><LockKeyhole size={21} /></div>
            <h2 className="text-2xl font-bold text-gray-900">Welcome back</h2>
            <p className="mt-1 text-sm text-gray-500">Log in using the account provided by your administrator.</p>
          </div>
          {error && <div className="mb-5"><Notice type="error">{error}</Notice></div>}
          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="field-label" htmlFor="identifier">Username or email</label>
              <div className="relative">
                <UserRound className="absolute left-3 top-3 text-gray-400" size={18} />
                <input id="identifier" className="field pl-10" value={form.identifier} onChange={(e) => setForm({ ...form, identifier: e.target.value })} required autoComplete="username" placeholder="Enter your username or email" />
              </div>
            </div>
            <div>
              <label className="field-label" htmlFor="password">Password</label>
              <input id="password" type="password" className="field" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required autoComplete="current-password" placeholder="Enter your password" />
            </div>
            <button className="btn-primary w-full py-3" type="submit" disabled={loading}>{loading ? 'Checking credentials...' : 'Log in'}</button>
          </form>
          <p className="mt-6 text-center text-xs text-gray-500">For access concerns, contact the school administrator.</p>
        </section>
      </div>
    </div>
  );
}