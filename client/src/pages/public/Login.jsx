import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, LogIn } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ROLE_HOME } from '../../lib/roles';
import FormField from '../../components/ui/FormField';
import Alert from '../../components/ui/Alert';
import { Spinner } from '../../components/ui/Spinner';
import AuthShell from './AuthShell';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [show, setShow] = useState(false);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const user = await login(form.email.trim(), form.password);
      if (user.mustChangePassword) return navigate('/change-password', { replace: true });
      const from = location.state?.from;
      // Only go back to where they were headed if their role may open it.
      const home = ROLE_HOME[user.role];
      const target = from && from.pathname.startsWith(home) ? `${from.pathname}${from.search || ''}` : home;
      navigate(target, { replace: true });
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Log in to CareFlow" subtitle="Patients, doctors and hospital staff use the same sign-in.">
      <form onSubmit={submit} className="space-y-4" noValidate>
        {error && <Alert title={error.status === 429 ? 'Too many attempts' : 'Could not log in'}>{error.message}</Alert>}
        <FormField label="Email" type="email" autoComplete="email" required value={form.email} onChange={set('email')} />
        <div className="relative">
          <FormField label="Password" type={show ? 'text' : 'password'} autoComplete="current-password" required value={form.password} onChange={set('password')} className="[&_input]:pr-11" />
          <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-3 top-[2.2rem] text-slate-500 hover:text-ink" aria-label={show ? 'Hide password' : 'Show password'}>
            {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
        <button className="btn-primary w-full !py-3" disabled={busy || !form.email || !form.password}>
          {busy ? <Spinner className="h-4 w-4 !text-white" /> : <LogIn className="h-4 w-4" aria-hidden="true" />} Log in
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-slate-600">New patient? <Link to="/register" className="font-semibold text-brand hover:underline">Create an account</Link></p>
      <p className="mt-2 text-center text-sm"><Link to="/" className="text-slate-500 hover:underline">Back to website</Link></p>
    </AuthShell>
  );
}
