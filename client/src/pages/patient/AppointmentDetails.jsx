import { useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { ArrowLeft, Ban, CalendarClock, Hash, Stethoscope, Building2, FileText } from 'lucide-react';
import api from '../../api/client';
import useFetch from '../../hooks/useFetch';
import StatusBadge from '../../components/ui/StatusBadge';
import Alert from '../../components/ui/Alert';
import Modal from '../../components/ui/Modal';
import { PageSpinner, Spinner } from '../../components/ui/Spinner';
import { fmtDate, STATUS_HELP, money } from '../../lib/format';
import { STATUS_STYLE } from '../../lib/roles';

export default function AppointmentDetails() {
  const { id } = useParams();
  const { state } = useLocation();
  const { data: a, loading, error, reload } = useFetch(`/appointments/${id}`);
  const queue = useFetch('/queues/my', { enabled: !!a && ['checked_in', 'in_progress'].includes(a.status), params: { date: a?.appointmentDate } });
  const [cancelOpen, setCancelOpen] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [cancelError, setCancelError] = useState(null);

  if (loading) return <PageSpinner />;
  if (error) return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Alert title={error.status === 404 ? 'Appointment not found' : 'Appointment could not be loaded'}>{error.message}</Alert>
      <Link to="/patient/appointments" className="btn-secondary">Back to my appointments</Link>
    </div>
  );

  const canCancel = ['pending', 'confirmed'].includes(a.status);
  const myQueue = queue.data?.find((q) => q.appointmentRef === a.appointmentId);

  const cancel = async () => {
    setBusy(true); setCancelError(null);
    try {
      await api.patch(`/appointments/${a._id}/status`, { status: 'cancelled', ...(note.trim() && { note: note.trim() }) });
      setCancelOpen(false);
      window.dispatchEvent(new Event('careflow:notifications'));
      reload();
    } catch (err) { setCancelError(err); } finally { setBusy(false); }
  };

  const rows = [
    [Stethoscope, 'Doctor', `${a.doctorId?.userId?.name} · ${a.doctorId?.specialty}`],
    [Building2, 'Department', a.departmentId?.name],
    [CalendarClock, 'When', `${fmtDate(a.appointmentDate)} at ${a.appointmentTime}`],
    [Hash, 'Reference', a.appointmentId],
    [FileText, 'Reason', a.reason],
  ];

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Link to="/patient/appointments" className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:underline"><ArrowLeft className="h-4 w-4" aria-hidden="true" /> My appointments</Link>
      {state?.justBooked && <Alert type="success">Request sent. We’ll notify you as soon as the hospital reviews it.</Alert>}
      {a.needsReschedule && (
        <Alert title="This appointment needs a new time">The doctor’s schedule changed. <Link className="font-semibold underline" to={`/patient/book?doctorId=${a.doctorId?._id}`}>Book a new time</Link> or contact the hospital.</Alert>
      )}

      <section className="card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><h2 className="text-2xl font-bold">{fmtDate(a.appointmentDate)}</h2><p className="text-lg text-slate-600">{a.appointmentTime}</p></div>
          <StatusBadge status={a.status} />
        </div>
        <p className="mt-3 text-sm text-slate-600">{STATUS_HELP[a.status]}</p>
        {a.status === 'cancelled' && a.cancellationReason && <p className="mt-1 text-sm text-slate-600">Reason given: {a.cancellationReason}</p>}

        <dl className="mt-6 grid gap-4 sm:grid-cols-2">
          {rows.map(([Icon, k, v]) => (
            <div key={k} className={`flex gap-3 ${k === 'Reason' ? 'sm:col-span-2' : ''}`}>
              <Icon className="mt-0.5 h-4 w-4 shrink-0 text-brand" aria-hidden="true" />
              <div><dt className="text-sm text-slate-500">{k}</dt><dd className="font-semibold">{v}</dd></div>
            </div>
          ))}
          {a.doctorId?.consultationFee > 0 && <div className="flex gap-3"><span className="w-4 shrink-0 text-center font-bold text-brand" aria-hidden="true">$</span><div><dt className="text-sm text-slate-500">Consultation fee</dt><dd className="font-semibold">{money(a.doctorId.consultationFee)}</dd></div></div>}
        </dl>

        {myQueue && (
          <Link to="/patient/queue" className="mt-6 flex items-center justify-between rounded-2xl bg-brand-light p-4 text-brand">
            <span className="font-semibold">Queue number {String(myQueue.queueNumber).padStart(3, '0')}</span><span className="text-sm font-semibold underline">Track my place</span>
          </Link>
        )}

        {canCancel && (
          <div className="mt-6 border-t border-slate-100 pt-5">
            <button className="btn-secondary !border-bad/40 !text-bad hover:!bg-bad-light" onClick={() => setCancelOpen(true)}><Ban className="h-4 w-4" aria-hidden="true" /> Cancel appointment</button>
          </div>
        )}
      </section>

      <section className="card p-5 sm:p-6">
        <h2 className="text-lg font-semibold">Status history</h2>
        <ol className="mt-4 space-y-4 border-l-2 border-brand-mid pl-5">
          {[...a.statusHistory].reverse().map((h, i) => (
            <li key={i} className="relative">
              <span className="absolute -left-[1.65rem] top-1.5 h-2.5 w-2.5 rounded-full bg-brand ring-4 ring-white" aria-hidden="true" />
              <p className="font-semibold">{STATUS_STYLE[h.status]?.label || h.status}</p>
              {h.note && <p className="text-sm text-slate-600">{h.note}</p>}
              <p className="text-xs text-slate-400">{new Date(h.at).toLocaleString()}</p>
            </li>
          ))}
        </ol>
      </section>

      <Modal open={cancelOpen} onClose={() => !busy && setCancelOpen(false)} title="Cancel this appointment?"
        footer={<>
          <button className="btn-secondary" onClick={() => setCancelOpen(false)} disabled={busy}>Keep appointment</button>
          <button className="btn-danger" onClick={cancel} disabled={busy}>{busy && <Spinner className="h-4 w-4 !text-white" />} Cancel appointment</button>
        </>}>
        <p className="text-sm text-slate-600">Your {fmtDate(a.appointmentDate)} appointment at {a.appointmentTime} will be released for other patients. Online cancellation is allowed only up to the hospital’s cut-off time.</p>
        <label htmlFor="why" className="label mt-4">Reason (optional)</label>
        <textarea id="why" className="field" rows={2} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
        {cancelError && <div className="mt-3"><Alert title="Not cancelled">{cancelError.message}</Alert></div>}
      </Modal>
    </div>
  );
}
