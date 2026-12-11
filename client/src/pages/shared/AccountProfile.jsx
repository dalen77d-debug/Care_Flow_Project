import { useEffect, useState } from 'react';
import { Edit3, Save } from 'lucide-react';
import { Link } from 'react-router-dom';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { ROLE_LABEL } from '../../lib/roles';
import ProfilePictureEditor from '../../components/ProfilePictureEditor';
import { PageTitle } from '../../components/StaffUI';
import FormField from '../../components/ui/FormField';
import Alert from '../../components/ui/Alert';
import { Spinner } from '../../components/ui/Spinner';

export default function AccountProfile() {
  const { user, refresh } = useAuth();
  const [editing, setEditing] = useState(false);
  const [phone, setPhone] = useState(user.phone || '');
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => setPhone(user.phone || ''), [user.phone]);

  const save = async (event) => {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      await api.patch('/auth/profile', { phone: phone.trim() });
      await refresh();
      setEditing(false);
      setMessage({ type: 'success', text: 'Profile updated.' });
    } catch (error) {
      setMessage({ type: 'error', text: error.message, details: error.details });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageTitle title="My profile" subtitle="Manage your account picture and view your account details." />
      <ProfilePictureEditor />
      <section className="card p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Account details</h2>
          {!editing && <button type="button" className="btn-secondary" onClick={() => { setPhone(user.phone || ''); setEditing(true); setMessage(null); }}><Edit3 className="h-4 w-4" aria-hidden="true" /> Edit profile</button>}
        </div>
        {message && <div className="mt-4"><Alert type={message.type} details={message.details}>{message.text}</Alert></div>}
        {editing ? (
          <form onSubmit={save} className="mt-4 max-w-xl space-y-4">
            <FormField label="Full name" value={user.name} readOnly />
            <FormField label="Email" type="email" value={user.email} readOnly />
            <FormField label="Contact phone" type="tel" required value={phone} onChange={(event) => setPhone(event.target.value)} />
            <FormField label="Role" value={ROLE_LABEL[user.role]} readOnly />
            <div className="flex flex-wrap gap-2">
              <button className="btn-primary" disabled={busy}>{busy ? <Spinner className="h-4 w-4 !text-white" /> : <Save className="h-4 w-4" aria-hidden="true" />} Save changes</button>
              <button type="button" className="btn-secondary" disabled={busy} onClick={() => { setPhone(user.phone || ''); setEditing(false); setMessage(null); }}>Cancel</button>
            </div>
          </form>
        ) : (
          <dl className="mt-4 grid gap-4 sm:grid-cols-2">
            <div><dt className="text-sm text-slate-500">Name</dt><dd className="mt-1 break-words font-medium">{user.name}</dd></div>
            <div><dt className="text-sm text-slate-500">Email</dt><dd className="mt-1 break-words font-medium">{user.email}</dd></div>
            <div><dt className="text-sm text-slate-500">Phone</dt><dd className="mt-1 break-words font-medium">{user.phone}</dd></div>
            <div><dt className="text-sm text-slate-500">Role</dt><dd className="mt-1 font-medium">{ROLE_LABEL[user.role]}</dd></div>
          </dl>
        )}
        <Link to="/change-password" className="btn-ghost mt-4">Change password</Link>
      </section>
    </div>
  );
}
