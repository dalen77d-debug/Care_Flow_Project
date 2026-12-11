import { Link, useLocation } from 'react-router-dom';
import { Briefcase, ArrowRight } from 'lucide-react';
import Avatar from './Avatar';
import { money } from '../lib/format';

export default function DoctorCard({ doctor: d }) {
  const name = d.userId?.name || 'Doctor';
  const { pathname } = useLocation();
  const profilePath = pathname.startsWith('/patient/doctors') ? `/patient/doctors/${d._id}` : `/doctors/${d._id}`;
  return (
    <article className="card group flex h-full flex-col overflow-hidden shadow-sm transition-all duration-200 hover:-translate-y-1 hover:shadow-lift">
      <div className="doctor-card-header flex items-center gap-4 border-b border-brand/10 p-6">
        <Avatar name={name} src={d.profileImage} className="h-16 w-16 shrink-0 text-lg ring-4 ring-white shadow-md" />
        <div className="min-w-0">
          <h3 className="truncate font-display text-lg font-bold text-ink">{name}</h3>
          <p className="truncate text-sm font-semibold text-link">{d.specialty || 'Medical specialist'}</p>
          {d.departmentId?.name && <p className="mt-1 truncate text-xs font-medium text-slate-500">{d.departmentId.name}</p>}
        </div>
      </div>
      <div className="flex flex-1 flex-col p-6 pt-5">
        <dl className="flex flex-wrap gap-2 text-sm text-slate-600">
          <div className="flex items-center gap-1.5 rounded-xl border border-brand/10 bg-gradient-to-br from-white to-surface px-3 py-2.5 font-medium shadow-sm"><Briefcase className="h-4 w-4 text-seafoam-dark" aria-hidden="true" /><dt className="sr-only">Experience</dt><dd>{d.experience} yrs experience</dd></div>
          {d.consultationFee > 0 && <div className="rounded-xl border border-brand/10 bg-gradient-to-br from-white to-surface px-3 py-2.5 font-medium shadow-sm"><dt className="sr-only">Consultation fee</dt><dd>{money(d.consultationFee)} per visit</dd></div>}
        </dl>
        {d.biography && <p className="mt-4 line-clamp-2 text-sm leading-6 text-slate-600">{d.biography}</p>}
        <Link to={profilePath} className="btn-primary mt-5 w-full justify-between px-4 py-3 active:!text-white">
          View profile <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}
