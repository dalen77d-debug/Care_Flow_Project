import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../api/client';
import { PageTitle, Loading, Notice } from '../../components/StaffUI';
import Modal from '../../components/ui/Modal';

const empty = { name: '', email: '', phone: '', password: '', role: 'receptionist' };
const tabs = [
  { role: '', label: 'All Accounts' },
  { role: 'patient', label: 'Patients' },
  { role: 'doctor', label: 'Doctors' },
  { role: 'receptionist', label: 'Receptionists' },
  { role: 'admin', label: 'Administrators' },
];
const statusLabel = (user) => user.deletedAt ? 'Deleted' : user.isActive ? 'Active' : 'Inactive';

export default function AdminUsers() {
  const [role, setRole] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(1);
  const [accounts, setAccounts] = useState([]);
  const [counts, setCounts] = useState({});
  const [meta, setMeta] = useState({ total: 0, pages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [form, setForm] = useState(empty);
  const [message, setMessage] = useState('');
  const [messageError, setMessageError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [selected, setSelected] = useState(null);
  const [patientToDelete, setPatientToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const refresh = useCallback(() => setReload((value) => value + 1), []);
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    api.get('/users', { params: { role: role || undefined, search: search || undefined, status, page, limit: 25 } })
      .then(({ data }) => {
        if (cancelled) return;
        setAccounts(data.data || []);
        setCounts(data.meta?.countsByRole || {});
        setMeta(data.meta || { total: 0, pages: 1 });
      })
      .catch((err) => { if (!cancelled) setError(err.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [role, search, status, page, reload]);

  const selectRole = (nextRole) => { setRole(nextRole); setPage(1); };
  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setMessage('');
    try {
      await api.post('/users', form);
      setForm(empty);
      setMessageError(false);
      setMessage('Staff account created.');
      refresh();
    } catch (err) {
      setMessageError(true);
      setMessage(err.message);
    } finally {
      setSaving(false);
    }
  };
  const toggle = async (user) => {
    const nextActive = !user.isActive;
    if (!window.confirm(`${nextActive ? 'Reactivate' : 'Deactivate'} ${user.name}?`)) return;
    setMessage('');
    try {
      await api.patch(`/users/${user._id}`, { isActive: nextActive });
      refresh();
    } catch (err) {
      setMessageError(true);
      setMessage(err.message);
    }
  };
  const deletePatient = async () => {
    if (!patientToDelete) return;
    setDeleting(true);
    setMessage('');
    try {
      await api.delete(`/users/patients/${patientToDelete._id}`);
      setPatientToDelete(null);
      setMessageError(false);
      setMessage('Patient account deleted. Hospital records were preserved.');
      refresh();
    } catch (err) {
      setMessageError(true);
      setMessage(err.message);
    } finally {
      setDeleting(false);
    }
  };

  const accountRows = accounts.map((user) => {
    const doctor = user.doctorProfile;
    return (
      <tr key={user._id} className="align-middle hover:bg-surface/50">
        <td className="px-4 py-3 font-semibold text-ink">{user.name}</td>
        <td className="px-4 py-3">{user.email}</td>
        {role !== 'admin' && <td className="px-4 py-3">{user.phone || '—'}</td>}
        {role === 'doctor' && <td className="px-4 py-3">{doctor?.specialty || doctor?.departmentId?.name || '—'}</td>}
        {role === '' && <td className="px-4 py-3 capitalize">{user.role}</td>}
        <td className="px-4 py-3">
          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${user.deletedAt ? 'bg-slate-100 text-slate-600' : user.isActive ? 'bg-ok-light text-ok' : 'bg-bad-light text-bad'}`}>
            {statusLabel(user)}
          </span>
        </td>
        <td className="whitespace-nowrap px-4 py-3">{user.createdAt ? new Date(user.createdAt).toLocaleDateString() : '—'}</td>
        <td className="px-4 py-3">
          <div className="flex flex-wrap gap-x-3 gap-y-1">
            <button className="font-semibold text-brand hover:underline" onClick={() => setSelected(user)}>View</button>
            {!user.deletedAt && <button className="font-semibold text-brand hover:underline" onClick={() => toggle(user)}>{user.isActive ? 'Deactivate' : 'Activate'}</button>}
            {user.role === 'patient' && !user.deletedAt && <button className="font-semibold text-bad hover:underline" onClick={() => setPatientToDelete(user)}>Delete</button>}
          </div>
        </td>
      </tr>
    );
  });

  return <>
    <PageTitle title="User management" subtitle="Review accounts by role, manage access, and preserve patient records." />
    <div className="grid gap-5 xl:grid-cols-[340px_minmax(0,1fr)]">
      <form className="card h-fit space-y-3 p-5" onSubmit={submit}>
        <div>
          <h3 className="font-semibold text-ink">Create staff account</h3>
          <p className="mt-1 text-sm text-slate-500">Create receptionists and administrators here. Doctors require a profile and are created in <Link className="font-semibold text-brand hover:underline" to="/admin/doctors">Doctor management</Link>.</p>
        </div>
        {message && <Notice error={messageError}>{message}</Notice>}
        {[
          ['name', 'Full name', 'text'],
          ['email', 'Email', 'email'],
          ['phone', 'Phone', 'tel'],
          ['password', 'Temporary password', 'password'],
        ].map(([key, label, type]) => (
          <label className="block text-sm font-medium text-slate-700" key={key}>
            {label}
            <input className="field mt-1 w-full" type={type} minLength={key === 'password' ? 8 : undefined} required value={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} />
          </label>
        ))}
        <label className="block text-sm font-medium text-slate-700">
          Role
          <select className="field mt-1 w-full" value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value })}>
            <option value="receptionist">Receptionist</option>
            <option value="admin">Administrator</option>
          </select>
        </label>
        <button disabled={saving} className="btn-primary w-full">{saving ? 'Creating…' : 'Create account'}</button>
      </form>

      <section className="card min-w-0 p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-semibold text-ink">Accounts</h3>
            <p className="mt-1 text-sm text-slate-500">{meta.total} matching account{meta.total === 1 ? '' : 's'}</p>
          </div>
          <button type="button" className="btn-secondary" onClick={refresh}>Refresh</button>
        </div>
        {message && <Notice error={messageError}>{message}</Notice>}

        <div className="mb-4 flex gap-2 overflow-x-auto border-b border-slate-200" role="tablist" aria-label="Account roles">
          {tabs.map((tab) => {
            const active = role === tab.role;
            const total = tab.role ? counts[tab.role] || 0 : Object.values(counts).reduce((sum, count) => sum + count, 0);
            return <button key={tab.role || 'all'} role="tab" aria-selected={active} onClick={() => selectRole(tab.role)}
              className={`shrink-0 border-b-2 px-3 py-3 text-sm font-semibold transition-colors ${active ? 'border-brand text-brand' : 'border-transparent text-slate-500 hover:text-ink'}`}>
              {tab.label}<span className={`ml-2 rounded-full px-2 py-0.5 text-xs ${active ? 'bg-brand-light text-brand' : 'bg-slate-100 text-slate-600'}`}>{total}</span>
            </button>;
          })}
        </div>

        <div className="mb-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_180px]">
          <input className="field w-full" placeholder="Search name, email, or phone" aria-label="Search accounts" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} />
          <select className="field w-full" aria-label="Filter by account status" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="deleted">Deleted</option>
          </select>
        </div>

        <Loading loading={loading} error={error} onRetry={refresh} />
        {!loading && !error && <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-table text-[11px] uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Email</th>
                {role !== 'admin' && <th className="px-4 py-3">Phone</th>}
                {role === 'doctor' && <th className="px-4 py-3">Specialty / Department</th>}
                {role === '' && <th className="px-4 py-3">Role</th>}
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Created</th>
                <th className="px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">{accountRows}</tbody>
          </table>
          {!accounts.length && <div className="py-12 text-center">
            <p className="font-semibold text-ink">No accounts found</p>
            <p className="mt-1 text-sm text-slate-500">Try another search or status filter.</p>
          </div>}
        </div>}

        {!loading && !error && meta.pages > 1 && <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4 text-sm">
          <span className="text-slate-500">Page {meta.page} of {meta.pages}</span>
          <div className="flex gap-2">
            <button className="btn-secondary" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>Previous</button>
            <button className="btn-secondary" disabled={page >= meta.pages} onClick={() => setPage((value) => value + 1)}>Next</button>
          </div>
        </div>}
      </section>
    </div>

    <Modal open={!!selected} onClose={() => setSelected(null)} title="Account details">
      {selected && <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-3 text-sm">
        <dt className="text-slate-500">Name</dt><dd className="font-medium">{selected.name}</dd>
        <dt className="text-slate-500">Email</dt><dd className="break-all">{selected.email}</dd>
        {selected.role !== 'admin' && <><dt className="text-slate-500">Phone</dt><dd>{selected.phone || '—'}</dd></>}
        <dt className="text-slate-500">Role</dt><dd className="capitalize">{selected.role}</dd>
        {selected.doctorProfile && <><dt className="text-slate-500">Specialty</dt><dd>{selected.doctorProfile.specialty}</dd><dt className="text-slate-500">Department</dt><dd>{selected.doctorProfile.departmentId?.name || '—'}</dd></>}
        <dt className="text-slate-500">Status</dt><dd>{statusLabel(selected)}</dd>
        <dt className="text-slate-500">Created</dt><dd>{selected.createdAt ? new Date(selected.createdAt).toLocaleString() : '—'}</dd>
      </dl>}
    </Modal>

    <Modal open={!!patientToDelete} onClose={() => { if (!deleting) setPatientToDelete(null); }} title="Delete patient account" footer={
      <>
        <button type="button" className="btn-secondary" onClick={() => setPatientToDelete(null)} disabled={deleting}>Cancel</button>
        <button type="button" className="btn-danger" onClick={deletePatient} disabled={deleting}>{deleting ? 'Deleting…' : 'Delete patient'}</button>
      </>
    }>
      {patientToDelete && <div className="space-y-3 text-sm">
        <p>Delete the account for <strong>{patientToDelete.name}</strong> ({patientToDelete.email})?</p>
        <p className="text-slate-500">This is a soft deletion: the patient can no longer log in, while appointments, queue records, and medical history are preserved.</p>
      </div>}
    </Modal>
  </>;
}
