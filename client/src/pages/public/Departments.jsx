import { Link } from 'react-router-dom';
import { Phone, Stethoscope } from 'lucide-react';
import useFetch from '../../hooks/useFetch';
import { PageSpinner } from '../../components/ui/Spinner';
import Alert from '../../components/ui/Alert';
import EmptyState from '../../components/ui/EmptyState';

export default function Departments() {
  const { data, loading, error } = useFetch('/departments');
  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <h1 className="text-4xl font-bold">Hospital departments</h1>
      <p className="mt-3 max-w-2xl text-slate-600">Choose a department to see the doctors who work there and book a visit.</p>
      <div className="mt-8">
        {loading && <PageSpinner />}
        {error && <Alert title="Departments could not be loaded">{error.message}</Alert>}
        {data?.length === 0 && <EmptyState icon={Stethoscope} title="No departments yet">The hospital has not published any departments. Please check back soon.</EmptyState>}
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {data?.map((d) => (
            <li key={d._id} className="card flex flex-col overflow-hidden">
              {d.image ? <img src={d.image} alt="" className="h-36 w-full object-cover" loading="lazy" /> : (
                <div className="flex h-36 items-center justify-center bg-brand-light"><Stethoscope className="h-10 w-10 text-brand" aria-hidden="true" /></div>
              )}
              <div className="flex flex-1 flex-col p-5">
                <h2 className="text-xl font-semibold">{d.name}</h2>
                <p className="mt-1.5 flex-1 text-sm text-slate-600">{d.description || 'Specialist outpatient care.'}</p>
                {d.contact && <p className="mt-3 flex items-center gap-2 text-sm text-slate-500"><Phone className="h-4 w-4" aria-hidden="true" />{d.contact}</p>}
                <Link to={`/doctors?departmentId=${d._id}`} className="btn-secondary mt-4">{d.doctorCount} {d.doctorCount === 1 ? 'doctor' : 'doctors'} · View</Link>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
