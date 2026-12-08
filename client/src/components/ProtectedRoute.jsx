import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ROLE_HOME } from '../lib/roles';
import { PageSpinner } from './ui/Spinner';

/**
 * Guards a group of routes.
 *  - not signed in            -> /login (remembers where the person was going)
 *  - temporary password       -> /change-password until they pick their own
 *  - wrong role               -> their own dashboard
 * The API enforces the same rules; this only keeps people out of screens that would fail anyway.
 */
export default function ProtectedRoute({ roles }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <PageSpinner />;
  if (!user) return <Navigate to="/login" state={{ from: location }} replace />;
  if (user.mustChangePassword && location.pathname !== '/change-password') {
    return <Navigate to="/change-password" replace />;
  }
  if (roles && !roles.includes(user.role)) return <Navigate to={ROLE_HOME[user.role] || '/'} replace />;
  return <Outlet />;
}

// Login and register pages: signed-in people go straight to their dashboard.
export function GuestRoute() {
  const { user, loading } = useAuth();
  if (loading) return <PageSpinner />;
  if (user) return <Navigate to={user.mustChangePassword ? '/change-password' : ROLE_HOME[user.role] || '/'} replace />;
  return <Outlet />;
}
