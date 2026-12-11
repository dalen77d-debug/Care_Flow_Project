import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useLoad, PageTitle, Panel, Field, Loading, Notice } from '../../components/StaffUI';
import ProfilePictureEditor from '../../components/ProfilePictureEditor';

const toForm = (doctor) => ({
  phone: doctor.userId?.phone || '',
  biography: doctor.biography || '',
  qualifications: (doctor.qualifications || []).join(', '),
  languages: (doctor.languages || []).join(', '),
  profileImage: doctor.profileImage || '',
});

export default function DoctorProfile() {
  const { refresh } = useAuth();
  const dashboard = useLoad('/dashboard/doctor');
  const id = dashboard.data?.profile?._id;
  const profile = useLoad(id ? `/doctors/${id}` : '/doctors/none');
  const [form, setForm] = useState({ phone: '', biography: '', qualifications: '', languages: '', profileImage: '' });
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (profile.data) setForm(toForm(profile.data));
  }, [profile.data]);

  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));
  const cancel = () => {
    if (profile.data) setForm(toForm(profile.data));
    setMessage('');
  };

  const save = async (event) => {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      await api.put(`/doctors/${id}`, {
        phone: form.phone.trim(),
        biography: form.biography,
        qualifications: form.qualifications.split(',').map((value) => value.trim()).filter(Boolean),
        languages: form.languages.split(',').map((value) => value.trim()).filter(Boolean),
        profileImage: form.profileImage.trim(),
      });
      await Promise.all([profile.refresh(), refresh()]);
      setMessage('Profile updated.');
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageTitle title="My professional profile" subtitle="Review your verified professional information and update your contact and presentation details." />
      <div className="space-y-6">
        <ProfilePictureEditor />
        <Loading
          loading={dashboard.loading || profile.loading}
          error={dashboard.error || profile.error}
          onRetry={() => { dashboard.refresh(); profile.refresh(); }}
        />
        {profile.data && (
          <>
            <Panel title="Professional information">
              <dl className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
                <div><dt className="text-slate-500">Full name</dt><dd className="mt-1 break-words font-semibold">{profile.data.userId?.name || '—'}</dd></div>
                <div><dt className="text-slate-500">Email</dt><dd className="mt-1 break-words font-semibold">{profile.data.userId?.email || '—'}</dd></div>
                <div><dt className="text-slate-500">Department</dt><dd className="mt-1 break-words font-semibold">{profile.data.departmentId?.name || '—'}</dd></div>
                <div><dt className="text-slate-500">Specialty</dt><dd className="mt-1 break-words font-semibold">{profile.data.specialty || '—'}</dd></div>
                <div><dt className="text-slate-500">License number</dt><dd className="mt-1 break-words font-semibold">{profile.data.licenseNumber || '—'}</dd></div>
                <div><dt className="text-slate-500">Consultation fee</dt><dd className="mt-1 break-words font-semibold">{profile.data.consultationFee ?? 0}</dd></div>
              </dl>
            </Panel>
            <Panel title="Contact and profile details">
              {message && <Notice error={message !== 'Profile updated.'}>{message}</Notice>}
              <form onSubmit={save} className="max-w-3xl space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Contact phone" type="tel" value={form.phone} onChange={set('phone')} />
                  <Field label="Profile Image URL" type="url" value={form.profileImage} onChange={set('profileImage')} />
                  <Field label="Qualifications (comma separated)" value={form.qualifications} onChange={set('qualifications')} />
                  <Field label="Languages (comma separated)" value={form.languages} onChange={set('languages')} />
                </div>
                <label className="block text-sm font-medium">
                  Professional Biography
                  <textarea className="input mt-1 w-full" rows="5" value={form.biography} onChange={set('biography')} />
                </label>
                <p className="text-xs text-slate-500">Department, specialty, license number, and consultation fee are managed by an administrator. Saving the profile image URL also updates your account avatar.</p>
                <div className="flex flex-wrap gap-2">
                  <button className="btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>
                  <button type="button" className="btn-secondary" disabled={busy} onClick={cancel}>Cancel</button>
                  <Link to="/change-password" className="btn-ghost">Change password</Link>
                </div>
              </form>
            </Panel>
          </>
        )}
      </div>
    </>
  );
}
