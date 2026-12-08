import axios from 'axios';

// Auth uses an HTTP-only cookie set by the API, so no token is kept in JavaScript.
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
});

// Turn every failure into { message, details, status } so forms can show it directly.
api.interceptors.response.use(
  (res) => res,
  (error) => {
    const status = error.response?.status;
    const body = error.response?.data;
    const normalized = new Error(
      body?.message || (error.request ? 'Cannot reach the server. Check your connection and try again.' : error.message)
    );
    normalized.status = status;
    normalized.details = body?.details || [];
    normalized.data = body;
    // A 401 outside the auth screens means the session ended: tell the app once.
    const url = error.config?.url || '';
    if (status === 401 && !url.startsWith('/auth/login') && !url.startsWith('/auth/me')) {
      window.dispatchEvent(new Event('careflow:unauthorized'));
    }
    return Promise.reject(normalized);
  }
);

export default api;
