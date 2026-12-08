import { useCallback, useEffect, useState } from 'react';
import api from '../api/client';

// GET helper: const { data, meta, loading, error, reload } = useFetch('/doctors', { params })
export default function useFetch(url, { params, enabled = true } = {}) {
  const [state, setState] = useState({ data: null, meta: null, extra: null, loading: enabled, error: null });
  const key = JSON.stringify(params || {});

  const load = useCallback(async (signal) => {
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const res = await api.get(url, { params: JSON.parse(key), signal });
      const { data, meta, ...extra } = res.data;
      setState({ data, meta, extra, loading: false, error: null });
    } catch (err) {
      if (err.name === 'CanceledError' || err.code === 'ERR_CANCELED') return;
      setState((s) => ({ ...s, loading: false, error: err }));
    }
  }, [url, key]);

  useEffect(() => {
    if (!enabled) return undefined;
    const ctrl = new AbortController();
    load(ctrl.signal);
    return () => ctrl.abort();
  }, [load, enabled]);

  const reload = useCallback(() => load(), [load]);
  return { ...state, reload };
}
