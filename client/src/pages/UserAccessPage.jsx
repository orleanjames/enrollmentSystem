import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  MoreVertical,
  Save,
  Trash2,
  UserPlus,
  X
} from 'lucide-react';
import api, { getErrorMessage } from '../services/api';
import { useAuthStore } from '../store/authStore';
import Notice from '../components/Notice';

function getRawStudentNumber(user = {}) {
  return String(
    user.student_number ??
      user.student_no ??
      user.studentNumber ??
      user.student_code ??
      user.studentNo ??
      ''
  ).trim();
}

function splitAddressParts(rawAddress = '') {
  const parts = String(rawAddress || '')
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);

  return {
    barangay: parts[0] || '',
    city_municipality: parts[1] || '',
    province: parts.slice(2).join(', ') || ''
  };
}

function buildAccountForm(nextStudentNumber = '', role = 'student') {
  return {
    first_name: '',
    middle_name: '',
    last_name: '',
    student_number: role === 'student' ? nextStudentNumber : '',
    username: '',
    contact_number: '',
    email: '',
    password: '',
    role,
    program_id: '',
    year_level: '1',
    section_code: '',
    student_type: 'regular',
    barangay: '',
    city_municipality: '',
    province: '',
    employee_number: '',
    department: 'Department of Information Technology'
  };
}

function buildEditForm(user) {
  const role = String(user.role_name || 'student').toLowerCase();
  const addr = splitAddressParts(user.address);

  return {
    user_id: user.user_id,
    originalRole: role,
    first_name: user.first_name || '',
    middle_name: user.middle_name || '',
    last_name: user.last_name || '',
    student_number: getRawStudentNumber(user),
    username: user.username || '',
    contact_number: user.contact_number || '',
    email: user.email || '',
    role,
    is_active: user.is_active !== undefined ? Boolean(user.is_active) : true,
    program_id: user.program_id ? String(user.program_id) : '',
    year_level: user.year_level ? String(user.year_level) : '1',
    student_type: user.student_type || 'regular',
    barangay: addr.barangay,
    city_municipality: addr.city_municipality,
    province: addr.province,
    employee_number: user.employee_number || '',
    department: user.department || 'Department of Information Technology'
  };
}

function getDisplayFullName(user) {
  const combined = `${user.first_name || ''} ${
    user.middle_name ? `${user.middle_name} ` : ''
  }${user.last_name || ''}`.trim();
  if (combined) return combined;
  if (user.display_name) return user.display_name;
  if (user.full_name) return user.full_name;
  if (String(user.role_name || '').toLowerCase() === 'admin') {
    return 'System Administrator';
  }
  return user.username || 'User';
}

function isCurrentUserAccount(user, currentUser) {
  if (!currentUser || !user) return false;
  if (
    currentUser.user_id !== undefined &&
    user.user_id !== undefined &&
    String(currentUser.user_id) === String(user.user_id)
  ) {
    return true;
  }
  if (
    currentUser.username &&
    user.username &&
    String(currentUser.username).toLowerCase() ===
      String(user.username).toLowerCase()
  ) {
    return true;
  }
  return false;
}

function renderRoleBadge(user) {
  const role = String(user.role_name || 'student').toLowerCase();
  const isActive = Boolean(user.is_active);

  if (role === 'admin') {
    return (
      <span className="inline-flex items-center rounded-full bg-green-100 px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-green-800">
        {isActive ? 'REGISTRAR' : 'REGISTRAR · INACTIVE'}
      </span>
    );
  }

  if (role === 'faculty') {
    return (
      <span className="inline-flex items-center rounded-full bg-purple-100 px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-purple-700">
        {isActive ? 'FACULTY' : 'FACULTY · INACTIVE'}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center rounded-full bg-sky-100 px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-sky-700">
      {isActive ? 'STUDENT' : 'STUDENT · INACTIVE'}
    </span>
  );
}

export default function UserAccessPage() {
  const currentUser = useAuthStore((state) => state.user);
  const [users, setUsers] = useState([]);
  const [programs, setPrograms] = useState([]);
  const [offerings, setOfferings] = useState([]);
  const [activeTermId, setActiveTermId] = useState(null);
  const [roleFilter, setRoleFilter] = useState('all');
  const [search, setSearch] = useState('');

  // Create account modal
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [nextStudentNumber, setNextStudentNumber] = useState('');
  const [form, setForm] = useState(() => buildAccountForm('', 'student'));
  const [creating, setCreating] = useState(false);

  // Edit account modal
  const [editTarget, setEditTarget] = useState(null);
  const [editForm, setEditForm] = useState(null);
  const [savingEdit, setSavingEdit] = useState(false);

  // Delete confirmation modal
  const [deleteConfirmTarget, setDeleteConfirmTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [notice, setNotice] = useState(null);

  async function load() {
    try {
      const [usersRes, coursesRes] = await Promise.all([
        api.get('/admin/users'),
        api.get('/admin/courses').catch(() => ({ data: { programs: [] } }))
      ]);
      const list = Array.isArray(usersRes.data?.users)
        ? usersRes.data.users
        : Array.isArray(usersRes.data)
        ? usersRes.data
        : [];
      setUsers(list);
      setPrograms(coursesRes.data?.programs || []);
      setOfferings(coursesRes.data?.offerings || []);
      setActiveTermId(coursesRes.data?.terms?.find((t) => t.is_active)?.term_id ?? null);
      const next = usersRes.data?.next_student_number || '';
      setNextStudentNumber(next);
      return next;
    } catch (error) {
      setNotice({ type: 'error', text: getErrorMessage(error) });
      return '';
    }
  }

  // Always ask the database for the current next number (never guess client-side).
  async function fetchNextStudentNumber() {
    try {
      const res = await api.get('/admin/users/next-student-number');
      const next = res.data?.student_number || '';
      setNextStudentNumber(next);
      return next;
    } catch (error) {
      setNotice({ type: 'error', text: getErrorMessage(error) });
      return '';
    }
  }

  // Sections with open classes this term for the chosen program and year level
  const sectionOptions = [...new Set(
    offerings
      .filter((o) =>
        o.term_id === activeTermId && o.is_open &&
        String(o.program_id) === String(form.program_id) &&
        String(o.year_level) === String(form.year_level))
      .map((o) => o.section_code)
  )].sort();

  async function openCreateModal() {
    setNotice(null);
    await load(); // pick up any newly added schedules
    const next = await fetchNextStudentNumber();
    setForm(buildAccountForm(next, 'student'));
    setCreateModalOpen(true);
  }

  useEffect(() => {
    load();
  }, []);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      const role = String(u.role_name || '').toLowerCase();
      if (roleFilter !== 'all' && role !== roleFilter) return false;

      if (q) {
        const fullName = getDisplayFullName(u).toLowerCase();
        const uname = String(u.username || '').toLowerCase();
        const email = String(u.email || '').toLowerCase();
        const stuNo = getRawStudentNumber(u).toLowerCase();
        if (
          !fullName.includes(q) &&
          !uname.includes(q) &&
          !email.includes(q) &&
          !stuNo.includes(q)
        ) {
          return false;
        }
      }

      return true;
    });
  }, [users, roleFilter, search]);

  async function handleCreateRoleChange(nextRole) {
    const next =
      nextRole === 'student' ? await fetchNextStudentNumber() : '';
    setForm((prev) => ({
      ...prev,
      role: nextRole,
      student_number: next
    }));
  }

  async function handleCreateAccount(event) {
    event.preventDefault();

    const cleanUsername = form.username.trim();
    const cleanEmail = form.email.trim();
    const cleanPassword = form.password;
    const cleanRole = String(form.role || 'student').trim().toLowerCase();

    if (!cleanUsername || !cleanEmail || cleanPassword.length < 8 || !cleanRole) {
      setNotice({
        type: 'error',
        text: 'Provide a username, valid email, password with at least 8 characters, and role.'
      });
      return;
    }

    setCreating(true);
    try {
      const combinedAddress = [
        form.barangay.trim(),
        form.city_municipality.trim(),
        form.province.trim()
      ]
        .filter(Boolean)
        .join(', ');

      const fullName = `${form.first_name.trim()} ${
        form.middle_name.trim() ? `${form.middle_name.trim()} ` : ''
      }${form.last_name.trim()}`.trim();

      const selectedProgram = (programs || []).find(
        (p) => String(p.program_id) === String(form.program_id)
      );

      const numericYearLevel = Number(form.year_level) || 1;
      const normalizedProgramId = form.program_id
        ? Number(form.program_id) || form.program_id
        : '';

      const payload = {
        ...form,
        first_name: form.first_name.trim(),
        middle_name: form.middle_name.trim(),
        last_name: form.last_name.trim(),
        full_name: fullName,
        name: fullName,
        username: cleanUsername,
        email: cleanEmail,
        password: cleanPassword,
        role: cleanRole,
        role_name: cleanRole,
        program_id: normalizedProgramId,
        program:
          selectedProgram?.program_name ||
          selectedProgram?.program_code ||
          normalizedProgramId,
        year_level: numericYearLevel,
        year: numericYearLevel,
        address: combinedAddress
      };

      const response = await api.post('/admin/users', payload);
      setNotice({
        type: 'success',
        text: response.data?.message || 'Account created.'
      });
      setCreateModalOpen(false);
      const next = await load();
      setForm(buildAccountForm(next, 'student'));
    } catch (error) {
      setNotice({ type: 'error', text: getErrorMessage(error) });
    } finally {
      setCreating(false);
    }
  }

  function openEditModal(user) {
    setEditTarget(user);
    setEditForm(buildEditForm(user));
  }

  function closeEditModal() {
    setEditTarget(null);
    setEditForm(null);
  }

  async function handleSaveEditAccount(event) {
    event.preventDefault();
    if (!editForm) return;
    setSavingEdit(true);

    try {
      const isAdminAccount = editForm.originalRole === 'admin';
      const effectiveRole = isAdminAccount ? 'admin' : editForm.role;
      const combinedAddress = [
        editForm.barangay.trim(),
        editForm.city_municipality.trim(),
        editForm.province.trim()
      ]
        .filter(Boolean)
        .join(', ');

      await api.patch(`/admin/users/${editForm.user_id}/access`, {
        role: effectiveRole,
        is_active: Boolean(editForm.is_active),
        username: editForm.username.trim(),
        email: editForm.email.trim(),
        contact_number: editForm.contact_number.trim(),
        program_id: editForm.program_id || null,
        year_level: Number(editForm.year_level) || 1,
        student_type: editForm.student_type,
        address: combinedAddress,
        department: editForm.department
      });

      setNotice({
        type: 'success',
        text: `Updated account details for ${editForm.username}.`
      });
      closeEditModal();
      await load();
    } catch (error) {
      setNotice({ type: 'error', text: getErrorMessage(error) });
    } finally {
      setSavingEdit(false);
    }
  }

  function requestDeleteAccount(user) {
    if (isCurrentUserAccount(user, currentUser)) {
      setNotice({
        type: 'error',
        text: 'You cannot delete your own account.'
      });
      return;
    }
    setDeleteConfirmTarget(user);
  }

  async function handleConfirmDeleteAccount() {
    if (!deleteConfirmTarget) return;
    setDeleting(true);

    try {
      const response = await api.delete(
        `/admin/users/${deleteConfirmTarget.user_id}`
      );
      setNotice({
        type: 'success',
        text:
          response.data?.message ||
          `Account "${deleteConfirmTarget.username}" deleted.`
      });
      setDeleteConfirmTarget(null);
      closeEditModal();
      await load();
    } catch (error) {
      setNotice({ type: 'error', text: getErrorMessage(error) });
    } finally {
      setDeleting(false);
    }
  }

  const editIsSelf = editTarget
    ? isCurrentUserAccount(editTarget, currentUser)
    : false;
  const editIsAdmin = editForm?.originalRole === 'admin';

  return (
    <div className="mx-auto w-full max-w-[1280px] px-4 py-7 sm:px-6 lg:px-8">
      {/* Top Page Header */}
      <div className="mb-6 flex flex-col justify-between gap-4 border-b border-gray-200 pb-5 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-[28px] font-bold tracking-tight text-gray-900">
            User and Access Control
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            Manage accounts, roles, and access status.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 rounded-lg bg-[#15803d] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#166534]"
        >
          <UserPlus size={16} />
          Create a New Account
        </button>
      </div>

      {notice && (
        <div className="mb-5">
          <Notice type={notice.type}>{notice.text}</Notice>
        </div>
      )}

      {/* Manage Accounts Card */}
      <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <h2 className="text-lg font-bold text-gray-900">
            Manage Accounts{' '}
            <span className="font-normal text-gray-400">
              ({filteredUsers.length})
            </span>
          </h2>

          <div className="flex flex-wrap items-center gap-3">
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-xs font-medium text-gray-700 outline-none transition focus:border-[#15803d] sm:text-sm"
            >
              <option value="all">All roles</option>
              <option value="admin">Registrar / Admin</option>
              <option value="student">Student</option>
              <option value="faculty">Faculty</option>
            </select>

            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, username, email..."
              className="w-full rounded-xl border border-[#15803d] bg-white px-4 py-2 text-xs text-gray-800 placeholder:text-gray-400 outline-none transition focus:ring-2 focus:ring-[#15803d]/15 sm:w-64 sm:text-sm"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-gray-100 bg-gray-50/80 text-left text-xs font-semibold text-gray-600">
                <th className="px-5 py-3.5">Full Name</th>
                <th className="px-5 py-3.5">Username</th>
                <th className="px-5 py-3.5">Role</th>
                <th className="w-12 px-4 py-3.5 text-right" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 bg-white">
              {filteredUsers.map((user) => {
                const isSelf = isCurrentUserAccount(user, currentUser);

                return (
                  <tr
                    key={user.user_id}
                    className="transition hover:bg-gray-50/70"
                  >
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-2.5">
                        <span className="font-bold text-gray-900">
                          {getDisplayFullName(user)}
                        </span>
                        {isSelf && (
                          <span className="rounded-md bg-gray-100 px-2 py-0.5 text-[11px] font-semibold text-gray-600">
                            You
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="px-5 py-4 text-gray-600">{user.username}</td>

                    <td className="px-5 py-4">{renderRoleBadge(user)}</td>

                    <td className="px-4 py-4 text-right">
                      <button
                        type="button"
                        onClick={() => openEditModal(user)}
                        className="rounded-lg p-1.5 text-gray-400 transition hover:bg-gray-100 hover:text-gray-700"
                        title={`Edit ${getDisplayFullName(user)}`}
                      >
                        <MoreVertical size={16} />
                      </button>
                    </td>
                  </tr>
                );
              })}

              {!filteredUsers.length && (
                <tr>
                  <td colSpan="4" className="py-10 text-center text-gray-500">
                    No matching accounts found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Create a New Account Pop-up Modal */}
      {createModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setCreateModalOpen(false);
          }}
        >
          <div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-[20px] bg-white p-6 shadow-2xl sm:p-8">
            <div className="mb-6 flex items-start justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-green-50 text-[#15803d]">
                  <UserPlus size={20} />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-gray-900">
                    Create a New Account
                  </h2>
                  <p className="text-xs text-gray-500 sm:text-sm">
                    New student and faculty profiles are saved to the database.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                className="rounded-lg p-1.5 text-gray-400 transition hover:bg-gray-100 hover:text-gray-600"
                aria-label="Close modal"
              >
                <X size={20} />
              </button>
            </div>

            <form
              onSubmit={handleCreateAccount}
              className="grid gap-4 md:grid-cols-3"
            >
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-gray-700">
                  First Name *
                </label>
                <input
                  type="text"
                  value={form.first_name}
                  onChange={(e) =>
                    setForm({ ...form, first_name: e.target.value })
                  }
                  className="w-full rounded-xl border border-gray-200 px-3.5 py-2.5 text-sm text-gray-900 outline-none transition focus:border-[#15803d] focus:ring-2 focus:ring-[#15803d]/15"
                  required
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-gray-700">
                  Middle Name
                </label>
                <input
                  type="text"
                  value={form.middle_name}
                  onChange={(e) =>
                    setForm({ ...form, middle_name: e.target.value })
                  }
                  className="w-full rounded-xl border border-gray-200 px-3.5 py-2.5 text-sm text-gray-900 outline-none transition focus:border-[#15803d] focus:ring-2 focus:ring-[#15803d]/15"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-gray-700">
                  Last Name *
                </label>
                <input
                  type="text"
                  value={form.last_name}
                  onChange={(e) =>
                    setForm({ ...form, last_name: e.target.value })
                  }
                  className="w-full rounded-xl border border-gray-200 px-3.5 py-2.5 text-sm text-gray-900 outline-none transition focus:border-[#15803d] focus:ring-2 focus:ring-[#15803d]/15"
                  required
                />
              </div>

              {form.role === 'student' && (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-gray-500">
                    Student Number (Auto · Locked)
                  </label>
                  <input
                    type="text"
                    readOnly
                    tabIndex={-1}
                    value={form.student_number}
                    className="w-full cursor-not-allowed rounded-xl border border-gray-200 bg-gray-100 px-3.5 py-2.5 text-sm font-medium text-gray-600 outline-none"
                  />
                </div>
              )}

              {form.role === 'faculty' && (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-gray-700">
                    Employee Number *
                  </label>
                  <input
                    type="text"
                    value={form.employee_number}
                    onChange={(e) =>
                      setForm({ ...form, employee_number: e.target.value })
                    }
                    className="w-full rounded-xl border border-gray-200 px-3.5 py-2.5 text-sm text-gray-900 outline-none transition focus:border-[#15803d] focus:ring-2 focus:ring-[#15803d]/15"
                    required
                  />
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-gray-700">
                  Username *
                </label>
                <input
                  type="text"
                  value={form.username}
                  onChange={(e) => setForm({ ...form, username: e.target.value })}
                  className="w-full rounded-xl border border-gray-200 px-3.5 py-2.5 text-sm text-gray-900 outline-none transition focus:border-[#15803d] focus:ring-2 focus:ring-[#15803d]/15"
                  required
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-gray-700">
                  Contact Number *
                </label>
                <input
                  type="text"
                  value={form.contact_number}
                  onChange={(e) =>
                    setForm({ ...form, contact_number: e.target.value })
                  }
                  placeholder="09XX XXX XXXX"
                  className="w-full rounded-xl border border-gray-200 px-3.5 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 outline-none transition focus:border-[#15803d] focus:ring-2 focus:ring-[#15803d]/15"
                  required
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-gray-700">
                  Email *
                </label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full rounded-xl border border-gray-200 px-3.5 py-2.5 text-sm text-gray-900 outline-none transition focus:border-[#15803d] focus:ring-2 focus:ring-[#15803d]/15"
                  required
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-gray-700">
                  Temporary Password (min. 8 chars) *
                </label>
                <input
                  type="password"
                  minLength={8}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder="At least 8 characters"
                  className="w-full rounded-xl border border-gray-200 px-3.5 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 outline-none transition focus:border-[#15803d] focus:ring-2 focus:ring-[#15803d]/15"
                  required
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-gray-700">
                  Account Role *
                </label>
                <select
                  value={form.role}
                  onChange={(e) => handleCreateRoleChange(e.target.value)}
                  className="w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-sm text-gray-900 outline-none transition focus:border-[#15803d] focus:ring-2 focus:ring-[#15803d]/15"
                  required
                >
                  <option value="student">Student</option>
                  <option value="faculty">Faculty</option>
                  <option value="admin">Registrar / Admin</option>
                </select>
              </div>

              {form.role === 'student' && (
                <>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-gray-700">
                      Program *
                    </label>
                    <select
                      value={form.program_id}
                      onChange={(e) =>
                        setForm({ ...form, program_id: e.target.value, section_code: '' })
                      }
                      className="w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-sm text-gray-900 outline-none transition focus:border-[#15803d] focus:ring-2 focus:ring-[#15803d]/15"
                      required
                    >
                      <option value="">Select Program</option>
                      {programs.map((p) => (
                        <option key={p.program_id} value={p.program_id}>
                          {p.program_name || p.program_code}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-gray-700">
                      Year Level *
                    </label>
                    <select
                      value={form.year_level}
                      onChange={(e) =>
                        setForm({ ...form, year_level: e.target.value, section_code: '' })
                      }
                      className="w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-sm text-gray-900 outline-none transition focus:border-[#15803d] focus:ring-2 focus:ring-[#15803d]/15"
                      required
                    >
                      <option value="1">Year 1</option>
                      <option value="2">Year 2</option>
                      <option value="3">Year 3</option>
                      <option value="4">Year 4</option>
                      <option value="5">Year 5</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-gray-700">
                      Section
                    </label>
                    <select
                      value={form.section_code}
                      onChange={(e) =>
                        setForm({ ...form, section_code: e.target.value })
                      }
                      className="w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-sm text-gray-900 outline-none transition focus:border-[#15803d] focus:ring-2 focus:ring-[#15803d]/15"
                    >
                      <option value="">No section yet (student enrolls online)</option>
                      {sectionOptions.map((code) => (
                        <option key={code} value={code}>
                          {code}
                        </option>
                      ))}
                    </select>
                    <p className="mt-1 text-xs text-gray-500">
                      Choosing a section enrolls the student in its subjects and schedule.
                    </p>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-gray-700">
                      Student Type *
                    </label>
                    <select
                      value={form.student_type}
                      onChange={(e) =>
                        setForm({ ...form, student_type: e.target.value })
                      }
                      className="w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-sm text-gray-900 outline-none transition focus:border-[#15803d] focus:ring-2 focus:ring-[#15803d]/15"
                      required
                    >
                      <option value="regular">Regular</option>
                      <option value="irregular">Irregular</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-gray-700">
                      Barangay
                    </label>
                    <input
                      type="text"
                      value={form.barangay}
                      onChange={(e) =>
                        setForm({ ...form, barangay: e.target.value })
                      }
                      placeholder="Barangay"
                      className="w-full rounded-xl border border-gray-200 px-3.5 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 outline-none transition focus:border-[#15803d] focus:ring-2 focus:ring-[#15803d]/15"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-gray-700">
                      City / Municipality
                    </label>
                    <input
                      type="text"
                      value={form.city_municipality}
                      onChange={(e) =>
                        setForm({ ...form, city_municipality: e.target.value })
                      }
                      placeholder="City or Municipality"
                      className="w-full rounded-xl border border-gray-200 px-3.5 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 outline-none transition focus:border-[#15803d] focus:ring-2 focus:ring-[#15803d]/15"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-gray-700">
                      Province
                    </label>
                    <input
                      type="text"
                      value={form.province}
                      onChange={(e) =>
                        setForm({ ...form, province: e.target.value })
                      }
                      placeholder="Province"
                      className="w-full rounded-xl border border-gray-200 px-3.5 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 outline-none transition focus:border-[#15803d] focus:ring-2 focus:ring-[#15803d]/15"
                    />
                  </div>
                </>
              )}

              {form.role === 'faculty' && (
                <div className="md:col-span-3">
                  <label className="mb-1.5 block text-xs font-semibold text-gray-700">
                    Department
                  </label>
                  <input
                    type="text"
                    value={form.department}
                    onChange={(e) =>
                      setForm({ ...form, department: e.target.value })
                    }
                    className="w-full rounded-xl border border-gray-200 px-3.5 py-2.5 text-sm text-gray-900 outline-none transition focus:border-[#15803d] focus:ring-2 focus:ring-[#15803d]/15"
                  />
                </div>
              )}

              {notice?.type === 'error' && (
                <div className="md:col-span-3">
                  <Notice type="error">{notice.text}</Notice>
                </div>
              )}

              <div className="mt-3 flex items-center justify-end gap-3 md:col-span-3">
                <button
                  type="button"
                  onClick={() => setCreateModalOpen(false)}
                  className="rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 transition hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#15803d] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#166534] disabled:opacity-50"
                >
                  <UserPlus size={16} />
                  {creating ? 'Creating...' : 'Create Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Account Information Pop-up Modal */}
      {editForm && editTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closeEditModal();
          }}
        >
          <div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-[20px] bg-white p-6 shadow-2xl sm:p-8">
            <div className="mb-6 flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-gray-900">
                  Edit Account &mdash; {getDisplayFullName(editTarget)}
                </h2>
                <p className="mt-1 text-xs text-gray-500 sm:text-sm">
                  Name and student number are locked.{' '}
                  {editIsAdmin
                    ? 'Admin accounts cannot have their role changed.'
                    : 'Update account details, role, or status.'}
                </p>
              </div>

              <button
                type="button"
                onClick={closeEditModal}
                className="rounded-lg p-1.5 text-gray-400 transition hover:bg-gray-100 hover:text-gray-600"
                aria-label="Close modal"
              >
                <X size={20} />
              </button>
            </div>

            <form
              onSubmit={handleSaveEditAccount}
              className="grid gap-4 md:grid-cols-3"
            >
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-gray-500">
                  First Name (Locked)
                </label>
                <input
                  type="text"
                  readOnly
                  tabIndex={-1}
                  value={editForm.first_name || getDisplayFullName(editTarget)}
                  className="w-full cursor-not-allowed rounded-xl border border-gray-200 bg-gray-100 px-3.5 py-2.5 text-sm font-medium text-gray-600 outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-gray-500">
                  Middle Name (Locked)
                </label>
                <input
                  type="text"
                  readOnly
                  tabIndex={-1}
                  value={editForm.middle_name}
                  placeholder="—"
                  className="w-full cursor-not-allowed rounded-xl border border-gray-200 bg-gray-100 px-3.5 py-2.5 text-sm font-medium text-gray-600 outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-gray-500">
                  Last Name (Locked)
                </label>
                <input
                  type="text"
                  readOnly
                  tabIndex={-1}
                  value={editForm.last_name}
                  placeholder="—"
                  className="w-full cursor-not-allowed rounded-xl border border-gray-200 bg-gray-100 px-3.5 py-2.5 text-sm font-medium text-gray-600 outline-none"
                />
              </div>

              {editForm.originalRole === 'student' && (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-gray-500">
                    Student Number (Locked)
                  </label>
                  <input
                    type="text"
                    readOnly
                    tabIndex={-1}
                    value={editForm.student_number}
                    className="w-full cursor-not-allowed rounded-xl border border-gray-200 bg-gray-100 px-3.5 py-2.5 text-sm font-medium text-gray-600 outline-none"
                  />
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-gray-700">
                  Username
                </label>
                <input
                  type="text"
                  value={editForm.username}
                  onChange={(e) =>
                    setEditForm({ ...editForm, username: e.target.value })
                  }
                  className="w-full rounded-xl border border-gray-200 px-3.5 py-2.5 text-sm text-gray-900 outline-none transition focus:border-[#15803d] focus:ring-2 focus:ring-[#15803d]/15"
                  required
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-gray-700">
                  Contact Number
                </label>
                <input
                  type="text"
                  value={editForm.contact_number}
                  onChange={(e) =>
                    setEditForm({ ...editForm, contact_number: e.target.value })
                  }
                  className="w-full rounded-xl border border-gray-200 px-3.5 py-2.5 text-sm text-gray-900 outline-none transition focus:border-[#15803d] focus:ring-2 focus:ring-[#15803d]/15"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-gray-700">
                  Email
                </label>
                <input
                  type="email"
                  value={editForm.email}
                  onChange={(e) =>
                    setEditForm({ ...editForm, email: e.target.value })
                  }
                  className="w-full rounded-xl border border-gray-200 px-3.5 py-2.5 text-sm text-gray-900 outline-none transition focus:border-[#15803d] focus:ring-2 focus:ring-[#15803d]/15"
                  required
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-gray-700">
                  Account Role {editIsAdmin ? '(Locked for Admin)' : ''}
                </label>
                <select
                  value={editForm.role}
                  disabled={editIsAdmin}
                  onChange={(e) =>
                    setEditForm({ ...editForm, role: e.target.value })
                  }
                  className={`w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none ${
                    editIsAdmin
                      ? 'cursor-not-allowed border-gray-200 bg-gray-100 text-gray-600'
                      : 'border-gray-200 bg-white text-gray-900 focus:border-[#15803d] focus:ring-2 focus:ring-[#15803d]/15'
                  }`}
                >
                  <option value="student">Student</option>
                  <option value="faculty">Faculty</option>
                  <option value="admin">Registrar / Admin</option>
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-gray-700">
                  Account Status
                </label>
                <select
                  value={editForm.is_active ? 'active' : 'inactive'}
                  onChange={(e) =>
                    setEditForm({
                      ...editForm,
                      is_active: e.target.value === 'active'
                    })
                  }
                  className="w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-sm text-gray-900 outline-none transition focus:border-[#15803d] focus:ring-2 focus:ring-[#15803d]/15"
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>

              {editForm.originalRole === 'student' && (
                <>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-gray-700">
                      Program
                    </label>
                    <select
                      value={editForm.program_id}
                      onChange={(e) =>
                        setEditForm({ ...editForm, program_id: e.target.value })
                      }
                      className="w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-sm text-gray-900 outline-none transition focus:border-[#15803d] focus:ring-2 focus:ring-[#15803d]/15"
                    >
                      <option value="">Select Program</option>
                      {programs.map((p) => (
                        <option key={p.program_id} value={p.program_id}>
                          {p.program_name || p.program_code}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-gray-700">
                      Year Level
                    </label>
                    <select
                      value={editForm.year_level}
                      onChange={(e) =>
                        setEditForm({ ...editForm, year_level: e.target.value })
                      }
                      className="w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-sm text-gray-900 outline-none transition focus:border-[#15803d] focus:ring-2 focus:ring-[#15803d]/15"
                    >
                      <option value="1">Year 1</option>
                      <option value="2">Year 2</option>
                      <option value="3">Year 3</option>
                      <option value="4">Year 4</option>
                      <option value="5">Year 5</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-gray-700">
                      Student Type
                    </label>
                    <select
                      value={editForm.student_type}
                      onChange={(e) =>
                        setEditForm({
                          ...editForm,
                          student_type: e.target.value
                        })
                      }
                      className="w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-sm text-gray-900 outline-none transition focus:border-[#15803d] focus:ring-2 focus:ring-[#15803d]/15"
                    >
                      <option value="regular">Regular</option>
                      <option value="irregular">Irregular</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-gray-700">
                      Barangay
                    </label>
                    <input
                      type="text"
                      value={editForm.barangay}
                      onChange={(e) =>
                        setEditForm({ ...editForm, barangay: e.target.value })
                      }
                      className="w-full rounded-xl border border-gray-200 px-3.5 py-2.5 text-sm text-gray-900 outline-none transition focus:border-[#15803d] focus:ring-2 focus:ring-[#15803d]/15"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-gray-700">
                      City / Municipality
                    </label>
                    <input
                      type="text"
                      value={editForm.city_municipality}
                      onChange={(e) =>
                        setEditForm({
                          ...editForm,
                          city_municipality: e.target.value
                        })
                      }
                      className="w-full rounded-xl border border-gray-200 px-3.5 py-2.5 text-sm text-gray-900 outline-none transition focus:border-[#15803d] focus:ring-2 focus:ring-[#15803d]/15"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-gray-700">
                      Province
                    </label>
                    <input
                      type="text"
                      value={editForm.province}
                      onChange={(e) =>
                        setEditForm({ ...editForm, province: e.target.value })
                      }
                      className="w-full rounded-xl border border-gray-200 px-3.5 py-2.5 text-sm text-gray-900 outline-none transition focus:border-[#15803d] focus:ring-2 focus:ring-[#15803d]/15"
                    />
                  </div>
                </>
              )}

              {editForm.originalRole === 'faculty' && (
                <div className="md:col-span-3">
                  <label className="mb-1.5 block text-xs font-semibold text-gray-700">
                    Department
                  </label>
                  <input
                    type="text"
                    value={editForm.department}
                    onChange={(e) =>
                      setEditForm({ ...editForm, department: e.target.value })
                    }
                    className="w-full rounded-xl border border-gray-200 px-3.5 py-2.5 text-sm text-gray-900 outline-none transition focus:border-[#15803d] focus:ring-2 focus:ring-[#15803d]/15"
                  />
                </div>
              )}

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-4 md:col-span-3">
                {!editIsSelf ? (
                  <button
                    type="button"
                    onClick={() => requestDeleteAccount(editTarget)}
                    className="inline-flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-700 transition hover:bg-red-100"
                  >
                    <Trash2 size={16} />
                    Delete Account
                  </button>
                ) : (
                  <span className="text-xs font-medium text-gray-400">
                    You cannot delete your own account.
                  </span>
                )}

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={closeEditModal}
                    className="rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 transition hover:bg-gray-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingEdit}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#15803d] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#166534] disabled:opacity-50"
                  >
                    <Save size={16} />
                    {savingEdit ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Account Confirmation Pop-up Modal */}
      {deleteConfirmTarget && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-gray-900/60 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setDeleteConfirmTarget(null);
          }}
        >
          <div className="w-full max-w-md rounded-[20px] bg-white p-6 shadow-2xl">
            <div className="flex items-start gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-600">
                <AlertTriangle size={22} />
              </div>
              <div>
                <h3 className="text-lg font-bold text-gray-900">
                  Confirm Account Deletion
                </h3>
                <p className="mt-1.5 text-sm text-gray-600">
                  Are you sure you want to permanently delete the account for{' '}
                  <span className="font-bold text-gray-900">
                    {getDisplayFullName(deleteConfirmTarget)}
                  </span>{' '}
                  (<span className="font-medium">{deleteConfirmTarget.username}</span>
                  )? This action cannot be undone.
                </p>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setDeleteConfirmTarget(null)}
                disabled={deleting}
                className="rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 transition hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteAccount}
                disabled={deleting}
                className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-red-700 disabled:opacity-50"
              >
                <Trash2 size={16} />
                {deleting ? 'Deleting...' : 'Yes, Delete Account'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}