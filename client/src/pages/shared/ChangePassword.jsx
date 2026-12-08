import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { KeyRound } from 'lucide-react';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { ROLE_HOME } from '../../lib/roles';
import FormField from '../../components/ui/FormField';
import Alert from '../../components/ui/Alert';
import AuthShell from '../public/AuthShell';

export default function ChangePassword() {
  const { user, refresh, logout } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const forced = user.mustChangePassword;

  const submit = async (e) => {
    e.preventDefault();
    setError(null);
    if (form.newPassword !== form.confirm) return setError({ message: 'The new passwords do not match.' });
    setBusy(true);
    try {
      await api.patch('/auth/password', { currentPassword: form.currentPassword, newPassword: form.newPassword });
      await refresh();
      navigate(ROLE_HOME[user.role], { replace: true });
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Change your password" subtitle={forced ? 'You signed in with a temporary password. Choose your own to continue.' : 'Pick a new password for your account.'}>
      <form onSubmit={submit} className="space-y-4">
        {error && <Alert title="Password not changed" details={error.details}>{error.message}</Alert>}
        <FormField label="Current password" type="password" required autoComplete="current-password" value={form.currentPassword} onChange={set('currentPassword')} />
        <FormField label="New password" type="password" required autoComplete="new-password" value={form.newPassword} onChange={set('newPassword')} hint="At least 8 characters with upper and lower case letters and a number." />
        <FormField label="Confirm new password" type="password" required autoComplete="new-password" value={form.confirm} onChange={set('confirm')} />
        <button className="btn-primary w-full !py-3" disabled={busy || !form.currentPassword || !form.newPassword}><KeyRound className="h-4 w-4" aria-hidden="true" /> Save password</button>
        {forced && <button type="button" className="btn-ghost w-full" onClick={async () => { await logout(); navigate('/login'); }}>Log out instead</button>}
      </form>
    </AuthShell>
  );
}
