import StatusBadge from './ui/StatusBadge';

const pad = (n) => String(n).padStart(3, '0');

// A patient's live place in one doctor's queue (shape from GET /queues/my).
export default function QueueTicket({ q }) {
  const serving = q.status === 'now_serving';
  return (
    <div className="overflow-hidden rounded-3xl bg-white shadow-card ring-1 ring-slate-200">
      <div className="flex items-center justify-between bg-brand px-5 py-3 text-white">
        <span className="truncate text-sm font-semibold">{q.doctorName}</span>
        <span className="text-xs font-medium">{q.appointmentTime ? `Booked ${q.appointmentTime}` : ''}</span>
      </div>
      <div className="grid grid-cols-2 divide-x divide-dashed divide-slate-300 px-2 py-6 text-center">
        <div><p className="text-xs font-medium text-slate-500">Now serving</p><p className="font-display text-5xl font-bold">{q.nowServingNumber ? pad(q.nowServingNumber) : '--'}</p></div>
        <div><p className="text-xs font-medium text-slate-500">Your number</p><p className="font-display text-5xl font-bold text-brand">{pad(q.queueNumber)}</p></div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-slate-300 bg-surface px-5 py-4 text-sm">
        <div>
          {serving && <p className="font-semibold text-ok">It’s your turn. Please go to the doctor.</p>}
          {q.status === 'arrived' && (
            <>
              <p className="font-semibold">{q.peopleAhead === 0 ? 'You’re next' : `${q.peopleAhead} ${q.peopleAhead === 1 ? 'person' : 'people'} ahead of you`}</p>
              {q.estimatedWaitMinutes != null && <p className="text-slate-600">About {q.estimatedWaitMinutes} minutes. This is an estimate.</p>}
            </>
          )}
          {q.status === 'waiting' && <p className="font-semibold">Check in at reception when you arrive.</p>}
          {q.status === 'skipped' && <p className="font-semibold text-warn">You were skipped. Please see the front desk.</p>}
          {q.status === 'completed' && <p className="font-semibold text-ok">Your visit is complete.</p>}
        </div>
        <StatusBadge status={q.status} />
      </div>
    </div>
  );
}
