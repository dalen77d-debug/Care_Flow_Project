import { Link } from 'react-router-dom';
import { Users, Stethoscope, ClipboardList, ShieldCheck } from 'lucide-react';

const roles = [
  { icon: Users, title: 'Patients', text: 'Book and cancel appointments, follow the queue and keep a history of visits.' },
  { icon: Stethoscope, title: 'Doctors', text: 'See the day’s patients, who has arrived, and mark visits as done.' },
  { icon: ClipboardList, title: 'Reception', text: 'Register walk-ins, check patients in and call the next person.' },
  { icon: ShieldCheck, title: 'Administrators', text: 'Manage staff, departments, schedules and see how the hospital is performing.' },
];

export default function About() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <h1 className="text-4xl font-bold">About CareFlow</h1>
      <p className="mt-5 max-w-prose text-lg text-slate-700">
        CareFlow is the appointment and queue system for our hospital. It replaces phone calls and paper lists with one place where patients, doctors and staff see the same information.
      </p>
      <p className="mt-4 max-w-prose text-slate-700">
        Our goal is simple: shorter waits, fewer missed appointments and a clearer day for everyone in the building. Patient details are visible only to the people who need them, and staff access is recorded.
      </p>
      <ul className="mt-10 grid gap-5 sm:grid-cols-2">
        {roles.map(({ icon: Icon, title, text }) => (
          <li key={title} className="card p-5"><Icon className="h-6 w-6 text-brand" aria-hidden="true" /><h2 className="mt-3 text-lg font-semibold">{title}</h2><p className="mt-1 text-sm text-slate-600">{text}</p></li>
        ))}
      </ul>
      <Link to="/register" className="btn-primary mt-10 !px-5 !py-3">Create a patient account</Link>
    </div>
  );
}
