import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CalendarCheck, Check } from 'lucide-react';
import api from '../../api/client';
import useFetch from '../../hooks/useFetch';
import Avatar from '../../components/Avatar';
import Alert from '../../components/ui/Alert';
import { Spinner } from '../../components/ui/Spinner';
import AvailabilityCalendar from './AvailabilityCalendar';
import { fmtDate, money } from '../../lib/format';

const Step = ({ n, title, done, children }) => (
  <section className="card p-5">
    <h2 className="flex items-center gap-3 text-lg font-semibold">
      <span className={`flex h-7 w-7 items-center justify-center rounded-full text-sm font-bold ${done ? 'bg-ok text-white' : 'bg-brand-light text-brand'}`}>{done ? <Check className="h-4 w-4" aria-label="Done" /> : n}</span>
      {title}
    </h2>
    <div className="mt-4">{children}</div>
  </section>
);

export default function BookAppointment() {
  const [sp] = useSearchParams();
  const navigate = useNavigate();
  const [departmentId, setDepartmentId] = useState('');
  const [doctorId, setDoctorId] = useState(sp.get('doctorId') || '');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [reason, setReason] = useState('');
  const [windows, setWindows] = useState([undefined]); // stack of "from" dates for the calendar pages
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const departments = useFetch('/departments');
  const preset = useFetch(`/doctors/${sp.get('doctorId')}`, { enabled: !!sp.get('doctorId') });
  const doctors = useFetch('/doctors', { params: { departmentId, limit: 50 }, enabled: !!departmentId });
  const from = windows[windows.length - 1];
  const calendar = useFetch(`/schedules/${doctorId}/availability`, { params: { from, days: 28 }, enabled: !!doctorId });
  const slots = useFetch(`/schedules/${doctorId}/slots`, { params: { date }, enabled: !!doctorId && !!date });

  // A doctor chosen from a profile link pre-selects its department.
  useEffect(() => { if (preset.data && !departmentId) setDepartmentId(preset.data.departmentId?._id || ''); }, [preset.data, departmentId]);

  const doctorList = useMemo(() => {
    const list = doctors.data || [];
    if (preset.data && preset.data.departmentId?._id === departmentId && !list.some((d) => d._id === preset.data._id)) return [preset.data, ...list];
    return list;
  }, [doctors.data, preset.data, departmentId]);
  const doctor = doctorList.find((d) => d._id === doctorId);

  const chooseDepartment = (id) => { setDepartmentId(id); setDoctorId(''); setDate(''); setTime(''); setWindows([undefined]); };
  const chooseDoctor = (id) => { setDoctorId(id); setDate(''); setTime(''); setWindows([undefined]); };
  const chooseDate = (d) => { setDate(d); setTime(''); };
  const nextWindow = () => {
    const days = calendar.data;
    if (!days?.length) return;
    const last = new Date(days[days.length - 1].date + 'T00:00:00Z');
    last.setUTCDate(last.getUTCDate() + 1);
    setWindows((w) => [...w, last.toISOString().slice(0, 10)]);
  };

  const submit = useCallback(async (e) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const { data } = await api.post('/appointments', { doctorId, appointmentDate: date, appointmentTime: time, reason: reason.trim() });
      navigate(`/patient/appointments/${data.data._id}`, { replace: true, state: { justBooked: true } });
    } catch (err) {
      setError(err);
      if (err.status === 409) { setTime(''); slots.reload(); calendar.reload(); } // someone else took it
    } finally { setSubmitting(false); }
  }, [doctorId, date, time, reason, navigate, slots, calendar]);

  const ready = doctorId && date && time && reason.trim().length >= 3;
  const freeSlots = slots.data?.slots?.filter((s) => s.available) || [];

  return (
    <form onSubmit={submit} className="grid gap-6 lg:grid-cols-[1fr_20rem]">
      <div className="space-y-5">
        <Step n={1} title="Choose a department" done={!!departmentId}>
          {departments.loading ? <Spinner /> : (
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Department">
              {departments.data?.map((d) => (
                <button type="button" key={d._id} role="radio" aria-checked={departmentId === d._id} onClick={() => chooseDepartment(d._id)}
                  className={`rounded-full border px-4 py-2 text-sm font-medium transition-colors ${departmentId === d._id ? 'border-brand bg-brand text-white' : 'border-slate-300 bg-white hover:bg-brand-light'}`}>{d.name}</button>
              ))}
            </div>
          )}
        </Step>

        {departmentId && (
          <Step n={2} title="Choose a doctor" done={!!doctorId}>
            {doctors.loading ? <Spinner /> : doctorList.length === 0 ? <p className="text-sm text-slate-600">No doctors are accepting appointments in this department right now.</p> : (
              <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Doctor">
                {doctorList.map((d) => (
                  <button type="button" key={d._id} role="radio" aria-checked={doctorId === d._id} onClick={() => chooseDoctor(d._id)}
                    className={`flex items-center gap-3 rounded-2xl border p-3 text-left transition-colors ${doctorId === d._id ? 'border-brand bg-brand-light' : 'border-slate-200 hover:bg-surface'}`}>
                    <Avatar name={d.userId?.name} src={d.profileImage} />
                    <span className="min-w-0"><span className="block truncate font-semibold">{d.userId?.name}</span><span className="block truncate text-sm text-slate-600">{d.specialty}</span></span>
                  </button>
                ))}
              </div>
            )}
          </Step>
        )}

        {doctorId && (
          <Step n={3} title="Choose a date" done={!!date}>
            {calendar.loading && !calendar.data ? <Spinner /> : calendar.error ? <Alert>{calendar.error.message}</Alert> : (
              <>
                <AvailabilityCalendar days={calendar.data || []} value={date} onPick={chooseDate} canPrev={windows.length > 1} onPrev={() => setWindows((w) => w.slice(0, -1))} onNext={nextWindow} />
                {calendar.data && !calendar.data.some((d) => d.open && d.freeSlots > 0) && <p className="mt-3 text-sm text-slate-600">No free times in these four weeks. Try the next page of dates.</p>}
              </>
            )}
          </Step>
        )}

        {date && (
          <Step n={4} title={`Choose a time on ${fmtDate(date)}`} done={!!time}>
            {slots.loading ? <Spinner /> : slots.error ? <Alert>{slots.error.message}</Alert> : freeSlots.length === 0 ? <p className="text-sm text-slate-600">All times are taken on this day. Pick another date.</p> : (
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5" role="radiogroup" aria-label="Time">
                {slots.data.slots.map((s) => (
                  <button type="button" key={s.time} role="radio" aria-checked={time === s.time} disabled={!s.available} onClick={() => setTime(s.time)}
                    className={`rounded-xl border px-2 py-2.5 text-sm font-semibold transition-colors ${time === s.time ? 'border-brand bg-brand text-white' : s.available ? 'border-slate-300 bg-white hover:bg-brand-light' : 'cursor-not-allowed border-transparent bg-surface text-slate-400 line-through'}`}>{s.time}</button>
                ))}
              </div>
            )}
          </Step>
        )}

        {time && (
          <Step n={5} title="Tell us why you’re coming" done={reason.trim().length >= 3}>
            <label htmlFor="reason" className="sr-only">Reason for visit</label>
            <textarea id="reason" className="field min-h-24" maxLength={500} placeholder="For example: chest pain when climbing stairs, follow-up after blood test" value={reason} onChange={(e) => setReason(e.target.value)} />
            <p className="mt-1 text-right text-xs text-slate-500">{reason.length}/500</p>
          </Step>
        )}
      </div>

      <aside className="lg:sticky lg:top-24 lg:h-fit">
        <div className="card space-y-4 p-5">
          <h2 className="text-lg font-semibold">Your appointment</h2>
          {doctor ? (
            <div className="flex items-center gap-3"><Avatar name={doctor.userId?.name} src={doctor.profileImage} /><div><p className="font-semibold">{doctor.userId?.name}</p><p className="text-sm text-slate-600">{doctor.specialty}</p></div></div>
          ) : <p className="text-sm text-slate-600">Choose a department and doctor to begin.</p>}
          {date && <p className="text-sm"><span className="text-slate-500">Date</span><br /><span className="font-semibold">{fmtDate(date)}</span></p>}
          {time && <p className="text-sm"><span className="text-slate-500">Time</span><br /><span className="font-semibold">{time}</span></p>}
          {doctor?.consultationFee > 0 && <p className="text-sm"><span className="text-slate-500">Consultation fee</span><br /><span className="font-semibold">{money(doctor.consultationFee)}</span></p>}
          {error && <Alert title="Could not send your request" details={error.details}>{error.status === 409 ? `${error.message} Please choose another time.` : error.message}</Alert>}
          <button className="btn-primary w-full !py-3" disabled={!ready || submitting}>
            {submitting ? <Spinner className="h-4 w-4 !text-white" /> : <CalendarCheck className="h-4 w-4" aria-hidden="true" />} Request appointment
          </button>
          <p className="text-xs text-slate-500">The hospital reviews every request. You’ll be notified when it’s confirmed.</p>
        </div>
      </aside>
    </form>
  );
}
