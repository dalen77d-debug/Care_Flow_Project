import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronDown, KeyRound, LogOut, Home } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ROLE_LABEL } from '../lib/roles';
import Avatar from './Avatar';

export default function ProfileMenu() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const signOut = async () => { await logout(); navigate('/login', { replace: true }); };
  const item = 'flex w-full items-center gap-2.5 px-4 py-2.5 text-sm hover:bg-surface';

  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen((o) => !o)} className="flex items-center gap-2 rounded-xl p-1.5 hover:bg-surface" aria-expanded={open} aria-label="Account menu">
        <Avatar name={user.name} src={user.profileImage} className="h-8 w-8 text-xs" />
        <span className="hidden text-left leading-tight sm:block">
          <span className="block max-w-[10rem] truncate text-sm font-semibold">{user.name}</span>
          <span className="block text-xs text-slate-500">{ROLE_LABEL[user.role]}</span>
        </span>
        <ChevronDown className="hidden h-4 w-4 text-slate-400 sm:block" aria-hidden="true" />
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-56 overflow-hidden rounded-2xl border border-slate-200 bg-white py-1 shadow-lift">
          <div className="border-b border-slate-100 px-4 py-3 sm:hidden">
            <p className="truncate text-sm font-semibold">{user.name}</p>
            <p className="text-xs text-slate-500">{ROLE_LABEL[user.role]}</p>
          </div>
          <Link to="/" className={item} onClick={() => setOpen(false)}><Home className="h-4 w-4" aria-hidden="true" /> Public website</Link>
          <Link to="/change-password" className={item} onClick={() => setOpen(false)}><KeyRound className="h-4 w-4" aria-hidden="true" /> Change password</Link>
          <button onClick={signOut} className={`${item} text-bad`}><LogOut className="h-4 w-4" aria-hidden="true" /> Log out</button>
        </div>
      )}
    </div>
  );
}
