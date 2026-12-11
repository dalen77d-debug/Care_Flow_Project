import { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { Link } from 'react-router-dom';
import api from '../../api/client';
import useFetch from '../../hooks/useFetch';
import { useAuth } from '../../context/AuthContext';
import FormField from '../../components/ui/FormField';
import Alert from '../../components/ui/Alert';
import { PageSpinner, Spinner } from '../../components/ui/Spinner';
import ProfilePictureEditor from '../../components/ProfilePictureEditor';
import { fmtDate } from '../../lib/format';

const toProfileForm = (profile) => ({
  name: profile.name || '',
  phone: profile.phone || '',
  dateOfBirth: profile.dateOfBirth?.slice(0, 10) || '',
  gender: profile.gender || '',
  address: profile.address || '',
  ecName: profile.emergencyContact?.name || '',
  ecPhone: profile.emergencyContact?.phone || '',
  ecRelationship: profile.emergencyContact?.relationship || '',
});

export default function PatientProfile() {
  const { refresh } = useAuth();
  const { data: p, loading, error, reload } = useFetch('/patients/me');
  const [form, setForm] = useState(null);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (p) setForm(toProfileForm(p));
  }, [p]);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  if (loading || !form) return error ? <Alert title="Profile could not be loaded">{error.message}</Alert> : <PageSpinner />;

  const submit = async (e) => {
    e.preventDefault();
    setMsg(null);
    setBusy(true);
    try {
      await api.put(`/patients/${p._id}`, {
        name: form.name.trim(), phone: form.phone.trim(), dateOfBirth: form.dateOfBirth,
        gender: form.gender, address: form.address.trim(),
        emergencyContact: { name: form.ecName.trim(), phone: form.ecPhone.trim(), relationship: form.ecRelationship.trim() },
      });
      await Promise.all([reload(), refresh()]);
      setMsg({ type: 'success', text: 'Profile saved.' });
    } catch (err) {
      setMsg({ type: 'error', text: err.message, details: err.details });
    } finally { setBusy(false); }
  };

  const fixed = [['Patient ID', p.patientId], ['Email', p.email], ['Registered', fmtDate(p.registrationDate?.slice(0, 10))]];

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <ProfilePictureEditor />
      <div className="grid gap-6 lg:grid-cols-[18rem_1fr]">
        <section className="card h-fit p-5">
          <h2 className="text-lg font-semibold">Registration details</h2>
          <dl className="mt-3 space-y-3 text-sm">
            {fixed.map(([k, v]) => <div key={k}><dt className="text-slate-500">{k}</dt><dd className="break-words font-semibold">{v}</dd></div>)}
          </dl>
          <p className="mt-4 text-xs text-slate-500">Your email address is managed by hospital staff.</p>
        </section>

        <form onSubmit={submit} className="card space-y-4 p-5 sm:p-6">
          <h2 className="text-lg font-semibold">Edit profile</h2>
          {msg && <Alert type={msg.type} details={msg.details}>{msg.text}</Alert>}
          <div className="grid gap-4 sm:grid-cols-3">
            <FormField label="Full name" required value={form.name} onChange={set('name')} />
            <FormField label="Phone number" type="tel" required value={form.phone} onChange={set('phone')} />
            <FormField label="Date of birth" type="date" required value={form.dateOfBirth} onChange={set('dateOfBirth')} />
            <FormField label="Gender" as="select" required value={form.gender} onChange={set('gender')}>
              <option value="">Select gender</option>
              <option value="female">Female</option>
              <option value="male">Male</option>
              <option value="other">Other</option>
            </FormField>
            <FormField label="Address" required value={form.address} onChange={set('address')} className="sm:col-span-2" />
          </div>
          <fieldset className="rounded-xl border border-slate-200 p-4">
            <legend className="px-1 text-sm font-semibold">Emergency contact</legend>
            <div className="grid gap-4 sm:grid-cols-3">
              <FormField label="Name" value={form.ecName} onChange={set('ecName')} />
              <FormField label="Phone" type="tel" value={form.ecPhone} onChange={set('ecPhone')} />
              <FormField label="Relationship" value={form.ecRelationship} onChange={set('ecRelationship')} />
            </div>
          </fieldset>
          <div className="flex flex-wrap gap-2">
            <button className="btn-primary" disabled={busy}>{busy ? <Spinner className="h-4 w-4 !text-white" /> : <Save className="h-4 w-4" aria-hidden="true" />} Save changes</button>
            <button type="button" className="btn-secondary" disabled={busy} onClick={() => { setForm(toProfileForm(p)); setMsg(null); }}>Cancel</button>
            <Link to="/change-password" className="btn-ghost">Change password</Link>
          </div>
        </form>
      </div>
    </div>
  );
}
