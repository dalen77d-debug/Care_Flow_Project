import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import StatusBadge from './ui/StatusBadge';
import { fmtDate } from '../lib/format';

// Works with both the dashboard row shape (flat names) and the full appointment shape (populated).
export default function AppointmentRow({ a, to }) {
  const doctor = a.doctor?.name || a.doctorId?.userId?.name;
  const specialty = a.doctor?.specialty || a.doctorId?.specialty;
  const queueNo = a.queueNumber;
  return (
    <Link to={to} className="flex items-center gap-4 rounded-xl p-3 transition-colors hover:bg-surface">
      <div className="w-16 shrink-0 rounded-xl bg-brand-light py-2 text-center text-brand">
        <p className="text-xs font-medium">{fmtDate(a.appointmentDate, { month: 'short' })}</p>
        <p className="font-display text-xl font-bold leading-none">{fmtDate(a.appointmentDate, { day: 'numeric' })}</p>
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{doctor || 'Doctor'}</p>
        <p className="truncate text-sm text-slate-600">{a.appointmentTime}{specialty ? ` · ${specialty}` : ''}{queueNo ? ` · Queue ${queueNo}` : ''}</p>
      </div>
      <StatusBadge status={a.status} />
      <ChevronRight className="hidden h-4 w-4 text-slate-400 sm:block" aria-hidden="true" />
    </Link>
  );
}
