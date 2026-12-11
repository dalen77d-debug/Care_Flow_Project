import { Link } from 'react-router-dom';
import { ArrowRight, CalendarDays, ClipboardCheck, Clock, UserPlus, Users } from 'lucide-react';
import { useLoad, PageTitle, Panel, Loading, Status } from '../../components/StaffUI';

const cards = [
  ['todayAppointments', 'Today appointments', CalendarDays],
  ['awaitingCheckIn', 'Awaiting check-in', ClipboardCheck],
  ['waitingNow', 'Waiting now', Users],
  ['newPatientsToday', 'New patients today', UserPlus],
  ['pendingRequests', 'Pending requests', Clock],
];

export default function ReceptionDashboard() {
  const q = useLoad('/dashboard/receptionist');
  const d = q.data || {};

  return (
    <>
      <PageTitle title="Reception dashboard" subtitle={`Hospital front desk · ${d.date || ''}`} />
      <Loading loading={q.loading} error={q.error} onRetry={q.refresh} />
      {d.cards && (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
            {cards.map(([key, label, Icon]) => (
              <div key={key} className="card grid grid-cols-[auto_1fr] grid-rows-[auto_auto] items-center gap-x-4 px-4 py-4 hover:-translate-y-0.5">
                <div className="row-span-2 rounded-2xl bg-gradient-to-br from-brand-light to-seafoam-light p-3.5 text-link ring-1 ring-brand/10">
                  <Icon className="h-5 w-5" />
                </div>
                <p className="text-xs text-slate-500">{label}</p>
                <p className="mt-1 font-display text-3xl font-bold leading-none">{d.cards[key] ?? 0}</p>
              </div>
            ))}
          </div>

          <div className="grid gap-5 xl:grid-cols-2">
            <Panel title="Expected check-ins">
              <div className="space-y-3">
                {(d.expectedCheckIns?.rows || []).slice(0, 8).map((appointment) => (
                  <div key={appointment._id} className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
                    <div>
                      <p className="font-semibold">{appointment.patient?.name || 'Patient'}</p>
                      <p className="text-xs text-slate-500">{appointment.appointmentId} · {appointment.appointmentTime}</p>
                    </div>
                    <Status value={appointment.status} />
                  </div>
                ))}
                {!d.expectedCheckIns?.rows?.length && (
                  <p className="text-sm text-slate-500">No confirmed appointments awaiting check-in.</p>
                )}
              </div>
            </Panel>

            <Panel title="Current waiting list">
              <div className="space-y-3">
                {(d.waitingList || []).slice(0, 8).map((patient) => (
                  <div key={patient._id} className="flex justify-between border-b border-slate-100 pb-2 text-sm">
                    <span>
                      {patient.patient?.name || 'Patient'}{' '}
                      <span className="text-slate-400">· {patient.doctor?.name || 'Doctor'}</span>
                    </span>
                    <b>#{patient.queueNumber}</b>
                  </div>
                ))}
                {!d.waitingList?.length && (
                  <p className="text-sm text-slate-500">No patients are waiting.</p>
                )}
                <Link className="btn-primary mt-3 inline-flex w-full justify-between hover:!text-black active:!text-black focus-visible:!text-black sm:w-auto" to="/receptionist/queue">Open queue board <ArrowRight className="h-4 w-4" /></Link>
              </div>
            </Panel>
          </div>
        </>
      )}
    </>
  );
}
