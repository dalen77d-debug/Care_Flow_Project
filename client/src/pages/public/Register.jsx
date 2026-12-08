import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, UserPlus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ROLE_HOME } from '../../lib/roles';
import FormField from '../../components/ui/FormField';
import Alert from '../../components/ui/Alert';
import { Spinner } from '../../components/ui/Spinner';
import AuthShell from './AuthShell';

const empty = { name: '', email: '', phone: '', password: '', confirm: '', dateOfBirth: '', gender: '', address: '', ecName: '', ecPhone: '', ecRelationship: '' };

// Mirrors the server rules so people see problems before sending; the API still re-validates.
function validate(f) {
  const e = {};
  if (f.name.trim().length < 2) e.name = 'Enter your full name';
  if (!/^\S+@\S+\.\S+$/.test(f.email.trim())) e.email = 'Enter a valid email address';
  if (!/^[+\d][\d\s-]{6,19}$/.test(f.phone.trim())) e.phone = 'Enter a valid phone number, for example +855 12 345 678';
  if (f.password.length < 8 || !/[A-Z]/.test(f.password) || !/[a-z]/.test(f.password) || !/\d/.test(f.password)) e.password = 'Use at least 8 characters with an uppercase letter, a lowercase letter and a number';
  if (f.confirm !== f.password) e.confirm = 'Passwords do not match';
  if (!f.dateOfBirth) e.dateOfBirth = 'Enter your date of birth';
  else if (new Date(f.dateOfBirth) >= new Date()) e.dateOfBirth = 'Date of birth must be in the past';
  if (!f.gender) e.gender = 'Select a gender';
  if (f.address.trim().length < 3) e.address = 'Enter your address';
  return e;
}

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState(empty);
  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setApiError(null);
    const v = validate(form);
    setErrors(v);
    if (Object.keys(v).length) {
      document.getElementById('register-form')?.querySelector('[aria-invalid="true"]')?.focus();
      return;
    }
    setBusy(true);
    try {
      const ec = { name: form.ecName.trim(), phone: form.ecPhone.trim(), relationship: form.ecRelationship.trim() };
      const hasEc = Object.values(ec).some(Boolean);
      const user = await register({
        name: form.name.trim(), email: form.email.trim(), phone: form.phone.trim(), password: form.password,
        dateOfBirth: form.dateOfBirth, gender: form.gender, address: form.address.trim(),
        ...(hasEc && { emergencyContact: ec }),
      });
      navigate(ROLE_HOME[user.role], { replace: true });
    } catch (err) {
      setApiError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell wide title="Create your patient account" subtitle="You’ll get a patient ID and can book appointments straight away.">
      <form id="register-form" onSubmit={submit} className="space-y-4" noValidate>
        {apiError && <Alert title="Could not create your account" details={apiError.details}>{apiError.message}</Alert>}
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Full name" required autoComplete="name" value={form.name} onChange={set('name')} error={errors.name} className="sm:col-span-2" />
          <FormField label="Email" type="email" required autoComplete="email" value={form.email} onChange={set('email')} error={errors.email} />
          <FormField label="Phone number" type="tel" required autoComplete="tel" value={form.phone} onChange={set('phone')} error={errors.phone} />
          <FormField label="Date of birth" type="date" required autoComplete="bday" max={new Date().toISOString().slice(0, 10)} value={form.dateOfBirth} onChange={set('dateOfBirth')} error={errors.dateOfBirth} />
          <FormField label="Gender" as="select" required value={form.gender} onChange={set('gender')} error={errors.gender}>
            <option value="">Select</option><option value="female">Female</option><option value="male">Male</option><option value="other">Other</option>
          </FormField>
          <FormField label="Address" required autoComplete="street-address" value={form.address} onChange={set('address')} error={errors.address} className="sm:col-span-2" />
          <FormField
            label="Password"
            type={showPassword ? 'text' : 'password'}
            required
            autoComplete="new-password"
            value={form.password}
            onChange={set('password')}
            error={errors.password}
            hint="At least 8 characters with upper and lower case letters and a number."
            endAdornment={<button type="button" className="rounded-lg p-2 text-slate-500 hover:text-brand" aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword} onClick={() => setShowPassword(!showPassword)}>{showPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}</button>}
          />
          <FormField
            label="Confirm password"
            type={showConfirmPassword ? 'text' : 'password'}
            required
            autoComplete="new-password"
            value={form.confirm}
            onChange={set('confirm')}
            error={errors.confirm}
            endAdornment={<button type="button" className="rounded-lg p-2 text-slate-500 hover:text-brand" aria-label={showConfirmPassword ? 'Hide confirmed password' : 'Show confirmed password'} aria-pressed={showConfirmPassword} onClick={() => setShowConfirmPassword(!showConfirmPassword)}>{showConfirmPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}</button>}
          />
        </div>

        <fieldset className="rounded-xl border border-slate-200 p-4">
          <legend className="px-1 text-sm font-semibold">Emergency contact <span className="font-normal text-slate-500">(optional)</span></legend>
          <div className="grid gap-4 sm:grid-cols-3">
            <FormField label="Name" value={form.ecName} onChange={set('ecName')} />
            <FormField label="Phone" type="tel" value={form.ecPhone} onChange={set('ecPhone')} />
            <FormField label="Relationship" value={form.ecRelationship} onChange={set('ecRelationship')} />
          </div>
        </fieldset>

        <button className="btn-primary w-full !py-3" disabled={busy}>
          {busy ? <Spinner className="h-4 w-4 !text-white" /> : <UserPlus className="h-4 w-4" aria-hidden="true" />} Create account
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-slate-600">Already registered? <Link to="/login" className="font-semibold text-brand hover:underline">Log in</Link></p>
    </AuthShell>
  );
}
