import { Link, useNavigate, useParams } from 'react-router-dom';
import { Award, Briefcase, CalendarPlus, Clock, Languages, Mail, Phone, ArrowLeft } from 'lucide-react';
import useFetch from '../../hooks/useFetch';
import { useAuth } from '../../context/AuthContext';
import Avatar from '../../components/Avatar';
import { PageSpinner } from '../../components/ui/Spinner';
import Alert from '../../components/ui/Alert';
import { DAY_NAMES, money } from '../../lib/format';

export default function DoctorDetails({ patientMode = false }) {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data: d, loading, error } = useFetch(`/doctors/${id}`);
  const doctorsPath = patientMode ? '/patient/doctors' : '/doctors';

  if (loading) return <PageSpinner />;
  if (error) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16">
        <Alert title={error.status === 404 ? 'This doctor is not available' : 'Doctor could not be loaded'}>{error.status === 404 ? 'The profile may have been removed or is not currently accepting patients.' : error.message}</Alert>
        <Link to={doctorsPath} className="btn-secondary mt-4">Back to all doctors</Link>
      </div>
    );
  }

  const name = d.userId?.name;
  const bookTarget = `/patient/book?doctorId=${d._id}`;
  const book = () => {
    if (patientMode) return navigate(bookTarget);
    if (!user) return navigate('/login', { state: { from: { pathname: '/patient/book', search: `?doctorId=${d._id}` } } });
    if (user.role !== 'patient') return;
    navigate(bookTarget);
  };
  const days = d.schedule?.workingDays?.slice().sort().map((n) => DAY_NAMES[n]);

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <Link to={doctorsPath} className="mb-6 inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:underline"><ArrowLeft className="h-4 w-4" aria-hidden="true" /> All doctors</Link>
      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <section className="card p-6 sm:p-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
            <Avatar name={name} src={d.profileImage} className="h-24 w-24 text-3xl" />
            <div>
              <h1 className="text-3xl font-bold">{name}</h1>
              <p className="mt-1 font-semibold text-brand">{d.specialty}</p>
              <p className="text-sm text-slate-500">{d.departmentId?.name || 'Department not listed'}</p>
              <p className="text-sm text-slate-500">Doctor ID: {d.doctorId || '—'}</p>
            </div>
          </div>
          {d.biography && <><h2 className="mt-8 text-lg font-semibold">About</h2><p className="mt-2 max-w-prose text-slate-700">{d.biography}</p></>}
          {d.qualifications?.length > 0 && (
            <>
              <h2 className="mt-8 text-lg font-semibold">Qualifications</h2>
              <ul className="mt-2 space-y-2">{d.qualifications.map((q) => <li key={q} className="flex items-start gap-2 text-slate-700"><Award className="mt-0.5 h-4 w-4 shrink-0 text-brand" aria-hidden="true" />{q}</li>)}</ul>
            </>
          )}
        </section>

        <aside className="space-y-4">
          <div className="card p-5">
            {user && user.role !== 'patient' ? (
              <p className="text-sm text-slate-600">Appointments are booked from a patient account. Reception staff can book on a patient’s behalf.</p>
            ) : (
              <button className="btn-primary w-full !py-3" onClick={book}><CalendarPlus className="h-4 w-4" aria-hidden="true" /> Book Appointment</button>
            )}
            {!user && <p className="mt-2 text-center text-xs text-slate-500">You’ll be asked to log in first.</p>}
          </div>
          <dl className="card space-y-3 p-5 text-sm">
            <div className="flex gap-3"><Briefcase className="h-4 w-4 shrink-0 text-brand" aria-hidden="true" /><div><dt className="text-slate-500">Experience</dt><dd className="font-semibold">{d.experience} years</dd></div></div>
            {d.consultationFee > 0 && <div className="flex gap-3"><span className="w-4 shrink-0 text-center font-bold text-brand" aria-hidden="true">$</span><div><dt className="text-slate-500">Consultation fee</dt><dd className="font-semibold">{money(d.consultationFee)}</dd></div></div>}
            {d.languages?.length > 0 && <div className="flex gap-3"><Languages className="h-4 w-4 shrink-0 text-brand" aria-hidden="true" /><div><dt className="text-slate-500">Languages</dt><dd className="font-semibold">{d.languages.join(', ')}</dd></div></div>}
            {d.schedule && (
              <div className="flex gap-3"><Clock className="h-4 w-4 shrink-0 text-brand" aria-hidden="true" /><div><dt className="text-slate-500">Working hours</dt><dd className="font-semibold">{d.schedule.startTime} to {d.schedule.endTime}</dd><dd className="text-slate-600">{days?.join(', ')}</dd><dd className="text-slate-500">{d.schedule.consultationDuration}-minute visits</dd></div></div>
            )}
            {d.userId?.email && <div className="flex gap-3"><Mail className="h-4 w-4 shrink-0 text-brand" aria-hidden="true" /><div><dt className="text-slate-500">Email</dt><dd className="break-all font-semibold">{d.userId.email}</dd></div></div>}
            {d.userId?.phone && <div className="flex gap-3"><Phone className="h-4 w-4 shrink-0 text-brand" aria-hidden="true" /><div><dt className="text-slate-500">Phone</dt><dd className="font-semibold">{d.userId.phone}</dd></div></div>}
          </dl>
        </aside>
      </div>
    </div>
  );
}
