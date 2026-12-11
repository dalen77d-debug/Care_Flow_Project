import { Link } from 'react-router-dom';
import { ArrowRight, Phone, Stethoscope } from 'lucide-react';
import useFetch from '../../hooks/useFetch';
import { PageSpinner } from '../../components/ui/Spinner';
import Alert from '../../components/ui/Alert';
import EmptyState from '../../components/ui/EmptyState';
import DepartmentIcon from '../../components/ui/DepartmentIcon';

export default function Departments() {
  const { data, loading, error } = useFetch('/departments');
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      <header className="department-intro relative mb-10 overflow-hidden rounded-3xl p-6 sm:p-9">
        <div className="relative z-10 max-w-3xl">
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-seafoam-dark">
            <Stethoscope className="h-4 w-4" aria-hidden="true" /> Care by specialty
          </p>
          <h1 className="mt-3 text-3xl font-bold sm:text-4xl">Hospital departments</h1>
          <p className="mt-3 max-w-2xl text-base leading-7 text-slate-700">Choose a department to meet its specialists, explore available care, and find the right doctor for your visit.</p>
        </div>
        {!loading && !error && data && (
          <div className="relative z-10 mt-6 inline-flex items-center gap-2 rounded-full border border-white/80 bg-white/75 px-4 py-2 text-sm font-semibold text-ink shadow-sm sm:absolute sm:right-8 sm:top-8 sm:mt-0">
            <span className="flex h-2 w-2 rounded-full bg-ok" aria-hidden="true" />
            {data.length} {data.length === 1 ? 'department' : 'departments'}
          </div>
        )}
      </header>
      <div className="mt-8">
        {loading && <PageSpinner />}
        {error && <Alert title="Departments could not be loaded">{error.message}</Alert>}
        {data?.length === 0 && <EmptyState icon={Stethoscope} title="No departments yet">The hospital has not published any departments. Please check back soon.</EmptyState>}
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {data?.map((d) => (
            <li key={d._id} className="department-card card group flex h-full flex-col overflow-hidden transition-all duration-200 hover:-translate-y-1 hover:shadow-lift">
              {d.image ? <div className="relative h-40 overflow-hidden"><img src={d.image} alt="" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" loading="lazy" /><span className="absolute bottom-3 left-3 rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-ink">Care specialty</span></div> : (
                <div className="specialty-cover flex h-36 items-center justify-between px-6">
                  <span className="department-tile-icon flex h-14 w-14 items-center justify-center rounded-2xl shadow-sm ring-1 ring-white/80"><DepartmentIcon name={d.name} className="h-7 w-7" /></span>
                  <span className="rounded-full bg-white/75 px-3 py-1 text-xs font-semibold text-ink">Care specialty</span>
                </div>
              )}
              <div className="flex flex-1 flex-col p-5">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="text-xl font-semibold">{d.name}</h2>
                  <span className="shrink-0 rounded-full bg-brand-light px-2.5 py-1 text-xs font-semibold text-brand">{d.doctorCount} {d.doctorCount === 1 ? 'doctor' : 'doctors'}</span>
                </div>
                <p className="mt-2 flex-1 text-sm leading-6 text-slate-600">{d.description || 'Specialist outpatient care.'}</p>
                {d.contact && <p className="mt-4 flex items-center gap-2 border-t border-[var(--color-border)] pt-3 text-sm text-slate-600"><Phone className="h-4 w-4 shrink-0 text-seafoam-dark" aria-hidden="true" />{d.contact}</p>}
                <Link to={`/doctors?departmentId=${d._id}`} className="btn-secondary mt-5 w-full justify-between">
                  Explore department <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
                </Link>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
