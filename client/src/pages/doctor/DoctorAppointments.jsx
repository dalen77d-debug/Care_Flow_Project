import { useState } from 'react';
import api from '../../api/client';
import { useLoad, PageTitle, Loading, AppointmentTable, Notice } from '../../components/StaffUI';
export default function DoctorAppointments() {
  const [date, setDate] = useState('');
  const [status, setStatus] = useState('');
  const params = { limit: 50, sort: 'asc', ...(date ? { date } : {}), ...(status ? { status } : {}) };
  const q = useLoad('/appointments', params);
  const [message, setMessage] = useState('');
  const start = async (id, to) => {
    try {
      await api.patch(`/appointments/${id}/status`, { status: to, note: to === 'completed' ? 'Consultation completed' : '' });
      setMessage(`Appointment updated to ${to.replace('_', ' ')}.`);
      q.refresh();
    } catch (e) {
      setMessage(e.message);
    }
  };
  const rows = q.data || [];

  return (
    <>
      <PageTitle title="Appointment management" subtitle="Review your assigned patient appointments and update consultation progress." />
      {message && <Notice>{message}</Notice>}

      <section className="card mb-5 grid grid-cols-1 gap-4 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-[minmax(14rem,18rem)_minmax(12rem,15rem)_auto] lg:items-end lg:justify-start">
        <label className="block text-sm font-medium text-ink">
          Appointment date
          <input
            className="input mt-1 h-[50px] w-full"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>
        <label className="block text-sm font-medium text-ink">
          Status
          <select
            className="input mt-1 h-[50px] w-full capitalize"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="">All statuses</option>
            {['pending', 'confirmed', 'checked_in', 'in_progress', 'completed', 'cancelled', 'rejected'].map((s) => (
              <option key={s} value={s}>{s.replaceAll('_', ' ')}</option>
            ))}
          </select>
        </label>
        <button
          className="btn-secondary h-[50px] w-full justify-self-start sm:w-auto lg:min-w-[9rem]"
          onClick={() => { setDate(''); setStatus(''); }}
        >
          Clear filters
        </button>
      </section>

      <section className="card min-w-0 overflow-hidden">
        <Loading loading={q.loading} error={q.error} onRetry={q.refresh} />
        {!q.loading && !q.error && (
          <>
            <AppointmentTable rows={rows} showPatient />
            <div className="border-t border-slate-100 bg-surface/60 px-4 py-3 text-xs leading-relaxed text-slate-500 sm:px-5">
              Quick actions: open an appointment to view its patient details. Only in-progress appointments can be completed.
            </div>
          </>
        )}
      </section>
    </>
  );
}
