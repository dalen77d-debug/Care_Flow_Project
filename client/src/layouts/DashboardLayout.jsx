import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import Logo from '../components/ui/Logo';
import NotificationBell from '../components/NotificationBell';
import ProfileMenu from '../components/ProfileMenu';
import Avatar from '../components/Avatar';
import { useAuth } from '../context/AuthContext';
import { NAV, ROLE_HOME } from '../lib/roles';

export default function DashboardLayout() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const items = NAV[user.role] || [];
  const base = ROLE_HOME[user.role];
  const profilePath = `${base}/profile`;
  const current = items.find((i) => (i.end ? pathname === i.to : pathname.startsWith(i.to)));
  const pageTitle = current?.label || (pathname === profilePath ? 'My profile' : 'Dashboard');

  useEffect(() => setOpen(false), [pathname]);

  const nav = (
    <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Dashboard">
      {items.map(({ to, label, icon: Icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          className={({ isActive }) =>
            `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${isActive ? 'bg-brand text-white shadow-md shadow-brand/20' : 'text-white/80 hover:bg-white/10 hover:text-white'}`
          }
        >
          <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
          {label}
        </NavLink>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen bg-surface lg:grid lg:grid-cols-[17.5rem_minmax(0,1fr)]">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen flex-col border-r border-white/10 bg-sidebar lg:flex">
        <div className="flex h-[76px] items-center border-b border-white/10 px-5"><Logo to={base} light /></div>
        {nav}
        <NavLink to={profilePath} className="flex items-center gap-3 border-t border-white/10 p-4 text-white hover:bg-white/10">
          <Avatar name={user.name} src={user.profileImage} className="h-10 w-10 text-sm" />
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold">{user.name}</span>
            <span className="block text-xs text-white/70">View profile</span>
          </span>
        </NavLink>
      </aside>

      {/* Mobile drawer */}
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button className="absolute inset-0 bg-ink/40" onClick={() => setOpen(false)} aria-label="Close menu" />
          <aside className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-sidebar shadow-lift">
            <div className="flex h-16 items-center justify-between px-5">
              <Logo to={base} light />
              <button className="btn-ghost !px-2 !text-white hover:!bg-white/10 hover:!text-white" onClick={() => setOpen(false)} aria-label="Close menu"><X className="h-5 w-5" /></button>
            </div>
            {nav}
            <NavLink to={profilePath} className="flex items-center gap-3 border-t border-white/10 p-4 text-white hover:bg-white/10">
              <Avatar name={user.name} src={user.profileImage} className="h-10 w-10 text-sm" />
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">{user.name}</span>
                <span className="block text-xs text-white/70">View profile</span>
              </span>
            </NavLink>
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 flex h-[76px] items-center gap-3 border-b border-[var(--color-border)] bg-white/90 px-4 backdrop-blur-xl sm:px-6">
          <button className="btn-ghost -ml-2 !px-2 lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu"><Menu className="h-5 w-5" /></button>
          <h1 className="min-w-0 flex-1 truncate font-display text-lg font-semibold">{pageTitle}</h1>
          <NotificationBell allHref={`${base}/notifications`} />
          <ProfileMenu />
        </header>
        <main id="main" className="w-full min-w-0 flex-1 p-4 sm:p-6 lg:p-8"><Outlet /></main>
      </div>
    </div>
  );
}
