import { useSearchParams } from 'react-router-dom';
import { Search, UserSearch } from 'lucide-react';
import { useEffect, useState } from 'react';
import useFetch from '../../hooks/useFetch';
import useDebounce from '../../hooks/useDebounce';
import DoctorCard from '../../components/DoctorCard';
import { PageSpinner } from '../../components/ui/Spinner';
import Alert from '../../components/ui/Alert';
import EmptyState from '../../components/ui/EmptyState';

export default function Doctors() {
  const [sp, setSp] = useSearchParams();
  const [search, setSearch] = useState(sp.get('search') || '');
  const debounced = useDebounce(search);
  const departmentId = sp.get('departmentId') || '';
  const specialty = sp.get('specialty') || '';
  const page = Number(sp.get('page')) || 1;

  const departments = useFetch('/departments');
  const { data, meta, loading, error } = useFetch('/doctors', { params: { search: debounced || undefined, departmentId: departmentId || undefined, specialty: specialty || undefined, page, limit: 9 } });

  const update = (patch) => {
    const next = new URLSearchParams(sp);
    Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    if (!('page' in patch)) next.delete('page');
    setSp(next, { replace: true });
  };
  useEffect(() => { update({ search: debounced }); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [debounced]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <h1 className="text-4xl font-bold">Find a doctor</h1>
      <p className="mt-3 text-slate-600">Search by name or specialty, or narrow the list by department.</p>

      <form className="mt-8 grid gap-3 md:grid-cols-[1fr_16rem_14rem]" role="search" onSubmit={(e) => e.preventDefault()}>
        <div className="relative">
          <label htmlFor="q" className="sr-only">Search doctors</label>
          <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" aria-hidden="true" />
          <input id="q" className="field !pl-10" placeholder="Doctor name or specialty" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div>
          <label htmlFor="dep" className="sr-only">Department</label>
          <select id="dep" className="field" value={departmentId} onChange={(e) => update({ departmentId: e.target.value })}>
            <option value="">All departments</option>
            {departments.data?.map((d) => <option key={d._id} value={d._id}>{d.name}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="spec" className="sr-only">Specialty</label>
          <input id="spec" className="field" placeholder="Specialty" value={specialty} onChange={(e) => update({ specialty: e.target.value })} />
        </div>
      </form>

      <div className="mt-8" aria-live="polite">
        {loading && <PageSpinner />}
        {error && <Alert title="Doctors could not be loaded">{error.message}</Alert>}
        {!loading && !error && data?.length === 0 && (
          <EmptyState icon={UserSearch} title="No doctors match your search" action={<button className="btn-secondary" onClick={() => { setSearch(''); setSp({}, { replace: true }); }}>Clear filters</button>}>
            Try a different name, or remove a filter.
          </EmptyState>
        )}
        {!loading && data?.length > 0 && <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{data.map((d) => <DoctorCard key={d._id} doctor={d} />)}</div>}
      </div>

      {meta?.pages > 1 && (
        <nav className="mt-8 flex items-center justify-center gap-3" aria-label="Pagination">
          <button className="btn-secondary" disabled={page <= 1} onClick={() => update({ page: String(page - 1) })}>Previous</button>
          <span className="text-sm text-slate-600">Page {meta.page} of {meta.pages}</span>
          <button className="btn-secondary" disabled={page >= meta.pages} onClick={() => update({ page: String(page + 1) })}>Next</button>
        </nav>
      )}
    </div>
  );
}
