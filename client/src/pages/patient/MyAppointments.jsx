import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarX2, CalendarPlus } from 'lucide-react';
import useFetch from '../../hooks/useFetch';
import { PageSpinner } from '../../components/ui/Spinner';
import Alert from '../../components/ui/Alert';
import EmptyState from '../../components/ui/EmptyState';
import Pagination from '../../components/ui/Pagination';
import AppointmentRow from '../../components/AppointmentRow';

const TABS = [
  { key: 'upcoming', label: 'Upcoming', status: 'pending,confirmed,checked_in,in_progress', sort: 'asc', from: true },
  { key: 'past', label: 'Past', status: 'completed,cancelled,rejected', sort: 'desc' },
  { key: 'all', label: 'All', sort: 'desc' },
];

export default function MyAppointments() {
  const [tab, setTab] = useState('upcoming');
  const [page, setPage] = useState(1);
  const t = TABS.find((x) => x.key === tab);
  // "Upcoming" never hides today's visits even if the device clock is a little off: use yesterday as the floor.
  const floor = t.from ? new Date(Date.now() - 86400000).toLocaleDateString('en-CA') : undefined;
  const { data, meta, loading, error } = useFetch('/appointments', { params: { status: t.status, sort: t.sort, from: floor, page, limit: 10 } });

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl bg-white p-1 shadow-card ring-1 ring-slate-200" role="group" aria-label="Show">
          {TABS.map((x) => (
            <button key={x.key} onClick={() => { setTab(x.key); setPage(1); }} aria-pressed={tab === x.key}
              className={`rounded-lg px-4 py-1.5 text-sm font-semibold ${tab === x.key ? 'bg-brand text-white' : 'text-slate-600 hover:bg-surface'}`}>{x.label}</button>
          ))}
        </div>
        <Link to="/patient/book" className="btn-primary"><CalendarPlus className="h-4 w-4" aria-hidden="true" /> Book appointment</Link>
      </div>

      {loading ? <PageSpinner /> : error ? <Alert title="Appointments could not be loaded">{error.message}</Alert> : data.length === 0 ? (
        <EmptyState icon={CalendarX2} title={tab === 'upcoming' ? 'No upcoming appointments' : 'Nothing here yet'} action={<Link to="/patient/book" className="btn-primary">Book an appointment</Link>}>
          {tab === 'upcoming' ? 'When you book a visit it will show up here with its status.' : 'Your completed and cancelled visits will be listed here.'}
        </EmptyState>
      ) : (
        <div className="card divide-y divide-slate-100 p-2">
          {data.map((a) => <AppointmentRow key={a._id} a={a} to={`/patient/appointments/${a._id}`} />)}
        </div>
      )}
      <Pagination meta={meta} onPage={setPage} />
    </div>
  );
}
