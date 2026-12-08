import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell } from 'lucide-react';
import api from '../api/client';
import { timeAgo } from '../lib/format';

const POLL_MS = 30000;

// Badge count polls the API; the dropdown loads the latest items when opened.
export default function NotificationBell({ allHref }) {
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const ref = useRef(null);

  const loadCount = useCallback(async () => {
    try { const { data } = await api.get('/notifications/unread-count'); setUnread(data.unread); } catch { /* badge is best effort */ }
  }, []);

  useEffect(() => {
    loadCount();
    const t = setInterval(() => { if (!document.hidden) loadCount(); }, POLL_MS);
    window.addEventListener('careflow:notifications', loadCount);
    return () => { clearInterval(t); window.removeEventListener('careflow:notifications', loadCount); };
  }, [loadCount]);

  useEffect(() => {
    if (!open) return undefined;
    api.get('/notifications', { params: { limit: 6 } }).then(({ data }) => { setItems(data.data); setUnread(data.unread); }).catch(() => {});
    const onDown = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const markAll = async () => {
    await api.patch('/notifications/read-all').catch(() => {});
    setItems((l) => l.map((n) => ({ ...n, isRead: true })));
    setUnread(0);
  };

  return (
    <div className="relative" ref={ref}>
      <button className="btn-ghost relative !px-2.5" onClick={() => setOpen((o) => !o)} aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`} aria-expanded={open}>
        <Bell className="h-5 w-5" />
        {unread > 0 && (
          <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-bad px-1 text-[10px] font-bold text-white">{unread > 99 ? '99+' : unread}</span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lift">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <h2 className="text-sm font-semibold">Notifications</h2>
            {unread > 0 && <button onClick={markAll} className="text-xs font-semibold text-brand hover:underline">Mark all as read</button>}
          </div>
          <ul className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
            {items.length === 0 && <li className="px-4 py-8 text-center text-sm text-slate-500">You're all caught up.</li>}
            {items.map((n) => (
              <li key={n._id} className={`px-4 py-3 text-sm ${n.isRead ? '' : 'bg-brand-light/50'}`}>
                <p className="font-semibold">{n.title}</p>
                <p className="text-slate-600">{n.message}</p>
                <p className="mt-1 text-xs text-slate-400">{timeAgo(n.createdAt)}</p>
              </li>
            ))}
          </ul>
          <Link to={allHref} onClick={() => setOpen(false)} className="block border-t border-slate-100 px-4 py-2.5 text-center text-sm font-semibold text-brand hover:bg-surface">View all</Link>
        </div>
      )}
    </div>
  );
}
