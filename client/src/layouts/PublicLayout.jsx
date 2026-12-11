import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { Menu, X, Phone, Mail, MapPin } from 'lucide-react';
import Logo from '../components/ui/Logo';
import { useAuth } from '../context/AuthContext';
import { ROLE_HOME } from '../lib/roles';

const links = [
  { to: '/', label: 'Home', end: true },
  { to: '/departments', label: 'Departments' },
  { to: '/doctors', label: 'Doctors' },
  { to: '/about', label: 'About' },
];

export default function PublicLayout() {
  const [open, setOpen] = useState(false);
  const { user } = useAuth();
  const linkCls = ({ isActive }) =>
    `block w-full rounded-full px-4 py-2.5 text-sm font-semibold transition-all duration-200 md:w-auto ${isActive ? 'bg-brand-light text-brand shadow-sm' : 'text-slate-700 hover:bg-white hover:text-ink'}`;

  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2">Skip to content</a>
      <header className="sticky top-0 z-40 border-b border-[var(--color-border)] bg-white/95 shadow-sm backdrop-blur-xl">
        <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <Logo />
          <nav className="hidden items-center gap-1 rounded-full border border-[var(--color-border)] bg-surface/80 p-1 shadow-sm md:flex" aria-label="Main">
            {links.map((l) => <NavLink key={l.to} {...l} className={linkCls}>{l.label}</NavLink>)}
          </nav>
          <div className="hidden items-center gap-2 md:flex">
            {user ? (
              <Link to={ROLE_HOME[user.role]} className="btn-primary">Go to dashboard</Link>
            ) : (
              <>
                <Link to="/login" className="btn-ghost hover:!bg-brand-dark hover:!text-white active:!text-white">Log in</Link>
                <Link to="/register" className="btn-primary">Create account</Link>
              </>
            )}
          </div>
          <button className="btn-ghost -mr-2 md:hidden" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="mobile-nav" aria-label="Toggle menu">
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
        {open && (
          <nav id="mobile-nav" className="space-y-1 border-t border-[var(--color-border)] bg-white px-4 py-3 shadow-lg md:hidden" aria-label="Mobile" onClick={() => setOpen(false)}>
            {links.map((l) => <NavLink key={l.to} {...l} className={linkCls}>{l.label}</NavLink>)}
            <div className="flex gap-2 pt-2">
              {user ? <Link to={ROLE_HOME[user.role]} className="btn-primary flex-1">Go to dashboard</Link> : (
                <>
                  <Link to="/login" className="btn-secondary flex-1 hover:!bg-brand-dark hover:!text-white active:!text-white">Log in</Link>
                  <Link to="/register" className="btn-primary flex-1">Create account</Link>
                </>
              )}
            </div>
          </nav>
        )}
      </header>

      <main id="main" className="flex-1"><Outlet /></main>

      <footer className="bg-ink text-slate-300">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-3">
          <div>
            <Logo light />
            <p className="mt-3 max-w-xs text-sm">Smarter Appointments. Better Patient Care.</p>
          </div>
          <div>
            <h2 className="text-sm font-semibold text-white">Explore</h2>
            <ul className="mt-3 space-y-2 text-sm">
              {links.slice(1).map((l) => <li key={l.to}><Link className="hover:text-white" to={l.to}>{l.label}</Link></li>)}
              <li><Link className="hover:text-white" to="/register">Create a patient account</Link></li>
            </ul>
          </div>
          <div>
            <h2 className="text-sm font-semibold text-white">Contact</h2>
            <ul className="mt-3 space-y-2 text-sm">
              <li className="flex items-center gap-2"><Phone className="h-4 w-4" aria-hidden="true" /> +855 23 000 000</li>
              <li className="flex items-center gap-2"><Mail className="h-4 w-4" aria-hidden="true" /> info@careflow.example</li>
              <li className="flex items-center gap-2"><MapPin className="h-4 w-4" aria-hidden="true" /> 12 Hospital Road, Phnom Penh</li>
            </ul>
          </div>
        </div>
        <div className="border-t border-white/10 py-4 text-center text-xs text-slate-400">© {new Date().getFullYear()} CareFlow. All rights reserved.</div>
      </footer>
    </div>
  );
}
