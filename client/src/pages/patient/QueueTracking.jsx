import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Ticket, RefreshCw } from 'lucide-react';
import useFetch from '../../hooks/useFetch';
import { PageSpinner } from '../../components/ui/Spinner';
import Alert from '../../components/ui/Alert';
import EmptyState from '../../components/ui/EmptyState';
import QueueTicket from '../../components/QueueTicket';

const REFRESH_MS = 15000;

export default function QueueTracking() {
  const { data, loading, error, reload } = useFetch('/queues/my');
  useEffect(() => {
    const t = setInterval(() => { if (!document.hidden) reload(); }, REFRESH_MS);
    return () => clearInterval(t);
  }, [reload]);

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-slate-600">Today’s queue. This page refreshes every {REFRESH_MS / 1000} seconds.</p>
        <button className="btn-secondary" onClick={reload}><RefreshCw className="h-4 w-4" aria-hidden="true" /> Refresh</button>
      </div>
      {loading && !data ? <PageSpinner /> : error ? <Alert title="Queue could not be loaded">{error.message}</Alert> : data.length === 0 ? (
        <EmptyState icon={Ticket} title="You’re not in a queue today" action={<Link to="/patient/appointments" className="btn-secondary">View my appointments</Link>}>
          You get a queue number when reception checks you in on the day of your appointment.
        </EmptyState>
      ) : (
        <div className="grid gap-5" aria-live="polite">{data.map((q) => <QueueTicket key={q._id} q={q} />)}</div>
      )}
    </div>
  );
}
