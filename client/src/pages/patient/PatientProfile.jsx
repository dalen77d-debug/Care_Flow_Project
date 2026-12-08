import { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import api from '../../api/client';
import useFetch from '../../hooks/useFetch';
import { useAuth } from '../../context/AuthContext';
import FormField from '../../components/ui/FormField';
import Alert from '../../components/ui/Alert';
import { PageSpinner, Spinner } from '../../components/ui/Spinner';
import { fmtDate } from '../../lib/format';

export default function PatientProfile() {
  const { refresh } = useAuth();
  const { data: p, loading, error, reload } = useFetch('/patients/me');
  const [form, setForm] = useState(null);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (p) setForm({ name: p.name || '', phone: p.phone || '', address: p.address || '', ecName: p.emergencyContact?.name || '', ecPhone: p.emergencyContact?.phone || '', ecRelationship: p.emergencyContact?.relationship || '' });
  }, [p]);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  if (loading || !form) return error ? <Alert title="Profile could not be loaded">{error.message}</Alert> : <PageSpinner />;

  const submit = async (e) => {
    e.preventDefault();
    setMsg(null);
    setBusy(true);
    try {
      await api.put(`/patients/${p._id}`, {
        name: form.name.trim(), phone: form.phone.trim(), address: form.address.trim(),
        emergencyContact: { name: form.ecName.trim(), phone: form.ecPhone.trim(), relationship: form.ecRelationship.trim() },
      });
      await Promise.all([reload(), refresh()]);
      setMsg({ type: 'success', text: 'Profile saved.' });
    } catch (err) {
      setMsg({ type: 'error', text: err.message, details: err.details });
    } finally { setBusy(false); }
  };

  const fixed = [['Patient ID', p.patientId], ['Email', p.email], ['Date of birth', fmtDate(p.dateOfBirth?.slice(0, 10), { day: 'numeric', month: 'long', year: 'numeric' })], ['Gender', p.gender ? p.gender[0].toUpperCase() + p.gender.slice(1) : ''], ['Registered', fmtDate(p.registrationDate?.slice(0, 10))]];

  return (
    <div className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-[18rem_1fr]">
      <section className="card h-fit p-5">
        <h2 className="text-lg font-semibold">Registration details</h2>
        <dl className="mt-3 space-y-3 text-sm">
          {fixed.map(([k, v]) => <div key={k}><dt className="text-slate-500">{k}</dt><dd className="break-words font-semibold">{v}</dd></div>)}
        </dl>
        <p className="mt-4 text-xs text-slate-500">Email, date of birth and gender can only be changed by hospital staff, who verify your identity.</p>
      </section>

      <form onSubmit={submit} className="card space-y-4 p-5 sm:p-6">
        <h2 className="text-lg font-semibold">Contact details</h2>
        {msg && <Alert type={msg.type} details={msg.details}>{msg.text}</Alert>}
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Full name" required value={form.name} onChange={set('name')} />
          <FormField label="Phone number" type="tel" required value={form.phone} onChange={set('phone')} />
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
        <button className="btn-primary" disabled={busy}>{busy ? <Spinner className="h-4 w-4 !text-white" /> : <Save className="h-4 w-4" aria-hidden="true" />} Save changes</button>
      </form>
    </div>
  );
}
