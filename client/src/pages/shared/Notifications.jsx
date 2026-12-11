import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CheckCheck, Loader2 } from 'lucide-react';
import api from '../../api/client';
import useFetch from '../../hooks/useFetch';
import { PageSpinner } from '../../components/ui/Spinner';
import Alert from '../../components/ui/Alert';
import EmptyState from '../../components/ui/EmptyState';
import Pagination from '../../components/ui/Pagination';
import { timeAgo } from '../../lib/format';

// Used by every role: the API only ever returns the signed-in user's own notifications.
export default function Notifications() {
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [actionError, setActionError] = useState('');
  const [updatingId, setUpdatingId] = useState('');
  const [markingAll, setMarkingAll] = useState(false);
  const { data, meta, extra, loading, error, reload } = useFetch('/notifications', { params: { unread: unreadOnly || undefined, page, limit: 15 } });

  const markRead = async (id) => {
    setActionError('');
    setUpdatingId(id);
    try {
      await api.patch(`/notifications/${id}/read`);
      await reload();
      window.dispatchEvent(new Event('careflow:notifications'));
    } catch (requestError) {
      setActionError(requestError.message);
    } finally {
      setUpdatingId('');
    }
  };
  const markAll = async () => {
    setActionError('');
    setMarkingAll(true);
    try {
      await api.patch('/notifications/read-all');
      await reload();
      window.dispatchEvent(new Event('careflow:notifications'));
    } catch (requestError) {
      setActionError(requestError.message);
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl bg-white p-1 shadow-card ring-1 ring-slate-200" role="group" aria-label="Filter">
          {[['All', false], [`Unread${extra?.unread ? ` (${extra.unread})` : ''}`, true]].map(([label, v]) => (
            <button type="button" key={label} onClick={() => { setUnreadOnly(v); setPage(1); }} aria-pressed={unreadOnly === v}
              className={`min-h-10 rounded-lg px-3.5 py-1.5 text-sm font-semibold transition-colors ${unreadOnly === v ? 'bg-brand text-white shadow-sm' : 'text-slate-600 hover:bg-surface'}`}>{label}</button>
          ))}
        </div>
        <button type="button" className="btn-secondary" onClick={markAll} disabled={loading || !extra?.unread || markingAll || Boolean(updatingId)} aria-busy={markingAll}>
          {markingAll ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <CheckCheck className="h-4 w-4" aria-hidden="true" />}
          {markingAll ? 'Marking as read…' : loading ? 'Loading notifications…' : extra?.unread ? 'Mark all as read' : 'You’re all caught up'}
        </button>
      </div>

      {actionError && <Alert title="Could not update notifications">{actionError}</Alert>}
      {loading && !data ? <PageSpinner /> : error ? <Alert title="Notifications could not be loaded">{error.message}</Alert> : data.length === 0 ? (
        <EmptyState icon={Bell} title={unreadOnly ? 'No unread notifications' : 'No notifications yet'}>Updates about your appointments and queue will show up here.</EmptyState>
      ) : (
        <ul className="card divide-y divide-slate-100 overflow-hidden">
          {data.map((n) => (
            <li key={n._id} className={`flex items-start gap-3 p-4 ${n.isRead ? '' : 'bg-brand-light/40'}`}>
              <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.isRead ? 'bg-transparent' : 'bg-brand'}`} aria-label={n.isRead ? undefined : 'Unread'} />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{n.title}</p>
                <p className="text-sm text-slate-600">{n.message}</p>
                <p className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-400">
                  {timeAgo(n.createdAt)}
                  {n.link && <Link to={n.link} onClick={() => !n.isRead && markRead(n._id)} className="font-semibold text-brand hover:underline">Open</Link>}
                </p>
              </div>
              {!n.isRead && <button type="button" className="btn-ghost min-h-9 shrink-0 !px-3 !py-1.5 text-xs" onClick={() => markRead(n._id)} disabled={Boolean(updatingId) || markingAll}>
                {updatingId === n._id && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                {updatingId === n._id ? 'Updating…' : 'Mark as read'}
              </button>}
            </li>
          ))}
        </ul>
      )}
      <Pagination meta={meta} onPage={setPage} />
    </div>
  );
}
