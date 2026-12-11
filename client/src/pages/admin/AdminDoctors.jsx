import { useState } from 'react';
import api from '../../api/client';
import { PageTitle, Loading, Notice, useLoad } from '../../components/StaffUI';
import BulkImportPanel from '../../components/admin/BulkImportPanel';
import BulkDeleteControls from '../../components/admin/BulkDeleteControls';
import { Eye, EyeOff } from 'lucide-react';

const initial = {
  name: '', email: '', phone: '', password: '', departmentId: '', specialty: '', licenseNumber: '',
  experience: 0, consultationFee: 0, gender: '', status: 'active', isVerified: true, qualifications: [], languages: [],
};

export default function AdminDoctors() {
  const [showArchived, setShowArchived] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const { data: doctors, loading, error, refresh } = useLoad('/doctors', { limit: 100, archived: showArchived ? 'true' : undefined });
  const { data: departments } = useLoad('/departments');
  const [form, setForm] = useState(initial);
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [importMode, setImportMode] = useState(false);
  const set = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setMessage('');
    try {
      const payload = {
        ...form,
        experience: Number(form.experience),
        consultationFee: Number(form.consultationFee),
        qualifications: form.qualificationsText ? form.qualificationsText.split(',').map((item) => item.trim()).filter(Boolean) : [],
        languages: form.languagesText ? form.languagesText.split(',').map((item) => item.trim()).filter(Boolean) : [],
      };
      delete payload.qualificationsText;
      delete payload.languagesText;
      if (!payload.gender) delete payload.gender;
      await api.post('/doctors', payload);
      setForm(initial);
      setShowPassword(false);
      setMessage('Doctor account and profile created.');
      refresh();
    } catch (requestError) {
      setMessage(requestError.message);
    } finally {
      setSaving(false);
    }
  };

  const deactivate = async (doctor) => {
    if (!window.confirm(`Deactivate Dr. ${doctor.userId?.name || 'this doctor'}? Upcoming appointments must be resolved first.`)) return;
    try {
      await api.delete(`/doctors/${doctor._id}`);
      refresh();
    } catch (requestError) {
      setMessage(requestError.message);
    }
  };

  const rows = Array.isArray(doctors) ? doctors : doctors?.data || [];
  const selectableRows = rows.filter((doctor) => !doctor.userId?.deletedAt && doctor.userId?.isActive);
  return <>
    <PageTitle title="Doctor management" subtitle="Create doctor accounts, review profiles and manage active status." />
    <BulkImportPanel type="doctors" mode={importMode ? 'import' : 'manual'} onModeChange={(next) => setImportMode(next === 'import')} onAddOne={() => setImportMode(false)} onComplete={refresh} />
    {!importMode && <div className="grid gap-5 xl:grid-cols-[400px_minmax(0,1fr)]">
      <form className="card space-y-3 p-5" onSubmit={submit}>
        <h3 className="font-semibold">Add doctor</h3>
        {message && <Notice error={/cannot|failed|already|validation|upcoming/i.test(message)}>{message}</Notice>}
        {['name', 'email', 'phone'].map((key) => <label className="block text-sm font-medium capitalize" key={key}>
          {key}<input className="field mt-1 w-full" type={key === 'email' ? 'email' : key === 'phone' ? 'tel' : 'text'} required value={form[key]} onChange={(event) => set(key, event.target.value)} />
        </label>)}
        <div>
          <label htmlFor="doctor-account-password" className="block text-sm font-medium">Password</label>
          <div className="relative mt-1">
            <input id="doctor-account-password" className="field w-full pr-10" type={showPassword ? 'text' : 'password'} minLength={8} required value={form.password} onChange={(event) => set('password', event.target.value)} />
            <button type="button" className="absolute inset-y-0 right-0 inline-flex items-center px-3 text-slate-500 hover:text-brand" aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword} onClick={() => setShowPassword(!showPassword)}>
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>
        <label className="block text-sm font-medium">Department
          <select className="field mt-1 w-full" required value={form.departmentId} onChange={(event) => set('departmentId', event.target.value)}>
            <option value="">Select department</option>{(departments || []).map((department) => <option key={department._id} value={department._id}>{department.name}</option>)}
          </select>
        </label>
        {['specialty', 'licenseNumber'].map((key) => <label className="block text-sm font-medium capitalize" key={key}>
          {key}<input className="field mt-1 w-full" required value={form[key]} onChange={(event) => set(key, event.target.value)} />
        </label>)}
        <div className="grid grid-cols-2 gap-3">
          {[['experience', 'Experience (years)'], ['consultationFee', 'Consultation fee']].map(([key, label]) => <label className="block text-sm font-medium" key={key}>
            {label}<input className="field mt-1 w-full" type="number" min="0" value={form[key]} onChange={(event) => set(key, event.target.value)} />
          </label>)}
        </div>
        <label className="block text-sm font-medium">Gender
          <select className="field mt-1 w-full" value={form.gender} onChange={(event) => set('gender', event.target.value)}>
            <option value="">Not specified</option><option value="male">Male</option><option value="female">Female</option><option value="other">Other</option>
          </select>
        </label>
        <label className="block text-sm font-medium">Qualifications (comma separated)
          <input className="field mt-1 w-full" value={form.qualificationsText || ''} onChange={(event) => set('qualificationsText', event.target.value)} />
        </label>
        <label className="block text-sm font-medium">Languages (comma separated)
          <input className="field mt-1 w-full" value={form.languagesText || ''} onChange={(event) => set('languagesText', event.target.value)} />
        </label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.isVerified} onChange={(event) => set('isVerified', event.target.checked)} /> Verified doctor</label>
        <button className="btn-primary w-full" disabled={saving}>{saving ? 'Creating…' : 'Create doctor'}</button>
      </form>

      <section className="card p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-semibold">Doctor directory</h3>
          <label className="text-sm font-medium">Records
            <select className="field mt-1" value={showArchived ? 'archived' : 'active'} onChange={(event) => { setSelectedIds([]); setShowArchived(event.target.value === 'archived'); }}>
              <option value="active">Current</option><option value="archived">Archived</option>
            </select>
          </label>
        </div>
        <BulkDeleteControls records={selectableRows} entity="doctor" endpoint="/doctors/bulk-delete"
          selectedIds={selectedIds} setSelectedIds={setSelectedIds}
          getName={(doctor) => `Dr. ${doctor.userId?.name || 'Doctor'}`} onComplete={refresh} />
        <Loading loading={loading} error={error} onRetry={refresh} />
        <div className="space-y-3">{rows.map((doctor) => <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-white p-4 transition-all hover:border-brand/25 hover:bg-brand-light/20 hover:shadow-sm" key={doctor._id}>
          <div className="flex items-start gap-3">
            {!showArchived && <input type="checkbox" className="mt-1" aria-label={`Select Dr. ${doctor.userId?.name || 'Doctor'}`}
              checked={selectedIds.includes(String(doctor._id))} disabled={!doctor.userId?.isActive || Boolean(doctor.userId?.deletedAt)}
              onChange={(event) => setSelectedIds((current) => event.target.checked ? [...current, String(doctor._id)] : current.filter((id) => id !== String(doctor._id)))} />}
            <div>
            <p className="font-semibold">{doctor.userId?.name || 'Doctor'} <span className="text-xs font-normal text-slate-500">{doctor.doctorId}</span></p>
            <p className="text-sm text-slate-500">{doctor.specialty} · {doctor.departmentId?.name}</p>
            <p className="text-xs text-slate-500">{doctor.userId?.email} · {doctor.userId?.deletedAt ? 'Archived' : doctor.status} · {doctor.isVerified ? 'Verified' : 'Unverified'}</p>
            </div>
          </div>
          {!doctor.userId?.deletedAt && <button type="button" className="btn-ghost !min-h-9 !px-3 !py-1.5 text-sm text-bad hover:bg-bad-light hover:text-bad" onClick={() => deactivate(doctor)}>Deactivate</button>}
        </div>)}
        {!loading && !rows.length && <p className="py-8 text-center text-sm text-slate-500">No doctors found.</p>}</div>
      </section>
    </div>}
  </>;
}
