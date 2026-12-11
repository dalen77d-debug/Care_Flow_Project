import { Link } from 'react-router-dom';
import { CalendarPlus, CalendarCheck, Hourglass, CheckCircle2, XCircle, Bell } from 'lucide-react';
import useFetch from '../../hooks/useFetch';
import { useAuth } from '../../context/AuthContext';
import { PageSpinner } from '../../components/ui/Spinner';
import Alert from '../../components/ui/Alert';
import StatCard from '../../components/StatCard';
import AppointmentRow from '../../components/AppointmentRow';
import QueueTicket from '../../components/QueueTicket';
import { timeAgo } from '../../lib/format';

export default function PatientDashboard() {
  const { user } = useAuth();
  const { data, loading, error } = useFetch('/dashboard/patient');
  if (loading) return <PageSpinner />;
  if (error) return <Alert title="Dashboard could not be loaded">{error.message}</Alert>;
  const { cards, upcomingAppointments, recentHistory, todayQueue, notifications, profile } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold">Hello, {user.name.split(' ')[0]}</h2>
          <p className="text-sm text-slate-600">Patient ID {profile.patientId}</p>
        </div>
        <Link to="/patient/book" className="btn-primary hover:!text-black active:!text-black focus-visible:!text-black"><CalendarPlus className="h-4 w-4" aria-hidden="true" /> Book appointment</Link>
      </div>

      {todayQueue.length > 0 && (
        <section aria-label="Today's queue" className="grid gap-4 md:grid-cols-2">
          {todayQueue.map((q) => <QueueTicket key={q._id} q={q} />)}
        </section>
      )}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Summary">
        <StatCard label="Upcoming appointments" value={cards.upcomingAppointments} icon={CalendarCheck} />
        <StatCard label="Awaiting confirmation" value={cards.pendingRequests} icon={Hourglass} tone="warn" />
        <StatCard label="Completed visits" value={cards.completedVisits} icon={CheckCircle2} tone="ok" />
        <StatCard label="Cancelled" value={cards.cancelledAppointments} icon={XCircle} tone="bad" />
      </section>

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-6">
          <section className="card p-4 sm:p-5">
            <div className="flex items-center justify-between px-1"><h2 className="text-lg font-semibold">Upcoming</h2><Link to="/patient/appointments" className="text-sm font-semibold text-brand hover:underline">All appointments</Link></div>
            <div className="mt-2">
              {upcomingAppointments.rows.length === 0 ? (
                <p className="px-1 py-6 text-sm text-slate-600">You have no upcoming appointments. <Link to="/patient/book" className="font-semibold text-brand hover:underline">Book one now</Link>.</p>
              ) : upcomingAppointments.rows.map((a) => <AppointmentRow key={a._id} a={a} to={`/patient/appointments/${a._id}`} />)}
            </div>
          </section>
          <section className="card p-4 sm:p-5">
            <h2 className="px-1 text-lg font-semibold">Recent history</h2>
            <div className="mt-2">
              {recentHistory.rows.length === 0 ? <p className="px-1 py-6 text-sm text-slate-600">Completed and cancelled visits will appear here.</p>
                : recentHistory.rows.map((a) => <AppointmentRow key={a._id} a={a} to={`/patient/appointments/${a._id}`} />)}
            </div>
          </section>
        </div>

        <section className="card h-fit p-4 sm:p-5">
          <div className="flex items-center justify-between"><h2 className="flex items-center gap-2 text-lg font-semibold"><Bell className="h-4 w-4" aria-hidden="true" />Latest updates</h2>
            {cards.unreadNotifications > 0 && <span className="rounded-full bg-bad px-2 py-0.5 text-xs font-bold text-white">{cards.unreadNotifications}</span>}</div>
          <ul className="mt-3 space-y-3">
            {notifications.recent?.length === 0 && <li className="text-sm text-slate-600">Nothing new yet.</li>}
            {notifications.recent?.map((n) => (
              <li key={n._id} className="text-sm"><p className={n.isRead ? 'font-medium' : 'font-semibold'}>{n.title}</p><p className="text-slate-600">{n.message}</p><p className="text-xs text-slate-400">{timeAgo(n.createdAt)}</p></li>
            ))}
          </ul>
          <Link to="/patient/notifications" className="mt-4 block text-sm font-semibold text-brand hover:underline">View all notifications</Link>
        </section>
      </div>
    </div>
  );
}
