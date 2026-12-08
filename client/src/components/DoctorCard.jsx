import { Link } from 'react-router-dom';
import { Briefcase, ArrowRight } from 'lucide-react';
import Avatar from './Avatar';
import { money } from '../lib/format';

export default function DoctorCard({ doctor: d }) {
  const name = d.userId?.name || 'Doctor';
  return (
    <article className="card flex flex-col p-5">
      <div className="flex items-center gap-4">
        <Avatar name={name} src={d.profileImage} className="h-16 w-16 text-lg" />
        <div className="min-w-0">
          <h3 className="truncate text-lg font-semibold">{name}</h3>
          <p className="text-sm font-medium text-brand">{d.specialty}</p>
          <p className="truncate text-xs text-slate-500">{d.departmentId?.name}</p>
        </div>
      </div>
      <dl className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-600">
        <div className="flex items-center gap-1.5"><Briefcase className="h-4 w-4" aria-hidden="true" /><dt className="sr-only">Experience</dt><dd>{d.experience} yrs</dd></div>
        {d.consultationFee > 0 && <div><dt className="sr-only">Consultation fee</dt><dd>{money(d.consultationFee)} per visit</dd></div>}
      </dl>
      {d.biography && <p className="mt-3 line-clamp-2 text-sm text-slate-600">{d.biography}</p>}
      <Link to={`/doctors/${d._id}`} className="btn-secondary mt-5 w-full">View profile <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
    </article>
  );
}
