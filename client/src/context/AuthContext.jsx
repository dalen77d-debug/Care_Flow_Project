import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import api from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true); // true until the first /auth/me answers

  const clear = useCallback(() => { setUser(null); setProfile(null); }, []);

  const refresh = useCallback(async () => {
    try {
      const { data } = await api.get('/auth/me');
      setUser(data.user);
      setProfile(data.profile);
      return data.user;
    } catch {
      clear();
      return null;
    }
  }, [clear]);

  useEffect(() => { refresh().finally(() => setLoading(false)); }, [refresh]);

  // Session ended on the server (expired or deactivated account).
  useEffect(() => {
    window.addEventListener('careflow:unauthorized', clear);
    return () => window.removeEventListener('careflow:unauthorized', clear);
  }, [clear]);

  const login = useCallback(async (email, password) => {
    const { data } = await api.post('/auth/login', { email, password });
    setUser(data.user);
    setProfile(null);
    return data.user;
  }, []);

  const register = useCallback(async (payload) => {
    const { data } = await api.post('/auth/register', payload);
    setUser(data.user);
    setProfile(data.patient || null);
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    try { await api.post('/auth/logout'); } finally { clear(); }
  }, [clear]);

  const value = useMemo(
    () => ({ user, profile, loading, isAuthenticated: !!user, login, register, logout, refresh }),
    [user, profile, loading, login, register, logout, refresh]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
};
