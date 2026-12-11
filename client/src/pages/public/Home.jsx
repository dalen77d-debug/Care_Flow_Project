import { Link } from 'react-router-dom';
import { ArrowRight, CalendarCheck, Bell, Ticket, ShieldCheck, Clock, Phone, Mail, MapPin, Search, CalendarPlus, CheckCircle2, ClipboardCheck } from 'lucide-react';
import useFetch from '../../hooks/useFetch';
import DoctorCard from '../../components/DoctorCard';
import DepartmentIcon from '../../components/ui/DepartmentIcon';
import { Spinner } from '../../components/ui/Spinner';

// Sample ticket only: it shows what patients see once checked in. Real numbers come from /queue.
function QueueTicket() {
  return (
    <div className="ticket-in relative mx-auto w-full max-w-sm" aria-hidden="true">
      <div className="absolute -inset-3 -z-10 rotate-2 rounded-[2rem] bg-seafoam/70" />
      <div className="overflow-hidden rounded-3xl bg-white shadow-lift ring-1 ring-slate-200">
        <div className="flex items-center justify-between bg-brand px-5 py-3 text-white">
          <span className="text-sm font-semibold">Cardiology · Room 4</span>
          <span className="flex items-center gap-2 text-xs font-medium"><span className="live-dot h-2 w-2 rounded-full bg-ok" /> Live</span>
        </div>
        <div className="grid grid-cols-2 divide-x divide-dashed divide-slate-300 px-2 py-6 text-center">
          <div><p className="text-xs font-medium text-slate-500">Now serving</p><p className="font-display text-6xl font-bold text-ink">014</p></div>
          <div><p className="text-xs font-medium text-slate-500">Your number</p><p className="font-display text-6xl font-bold text-brand">017</p></div>
        </div>
        <div className="border-t border-dashed border-slate-300 bg-surface px-5 py-4 text-sm">
          <p className="font-semibold">2 people ahead of you</p>
          <p className="text-slate-600">About 20 minutes. We'll notify you when you're next.</p>
        </div>
      </div>
    </div>
  );
}

const steps = [
  { icon: Search, title: 'Choose a doctor', text: 'Pick a department and browse verified doctors with their qualifications and fees.' },
  { icon: CalendarPlus, title: 'Pick a time', text: 'See only the slots the doctor can actually take, then tell us why you are coming.' },
  { icon: ClipboardCheck, title: 'Get confirmed', text: 'The hospital confirms your request and you are notified straight away.' },
  { icon: Ticket, title: 'Check in and wait', text: 'The front desk checks you in and gives you a queue number you can follow live.' },
];

const features = [
  { icon: Clock, title: 'Real availability', text: 'Slots follow each doctor’s working hours, breaks and leave, so you never book a time that cannot happen.' },
  { icon: Ticket, title: 'Live queue tracking', text: 'See who is being served and how many people are ahead of you, from your phone.' },
  { icon: Bell, title: 'Clear updates', text: 'Confirmations, changes and “you’re next” alerts appear in your account.' },
  { icon: ShieldCheck, title: 'Private records', text: 'You can only see your own appointments and details. Staff access is logged.' },
];

export default function Home() {
  const deps = useFetch('/departments');
  const docs = useFetch('/doctors', { params: { limit: 3 } });

  return (
    <>
      <section className="home-hero relative overflow-hidden">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 pb-20 pt-14 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:pt-20">
          <div>
            <h1 className="text-4xl font-bold leading-[1.05] sm:text-5xl lg:text-6xl">Book your visit. Know exactly when you’re next.</h1>
            <p className="mt-5 max-w-xl text-lg text-slate-700">
              CareFlow connects patients, doctors and the front desk. Choose a doctor, pick a time that is really free, and follow your place in the queue on the day.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/doctors" className="btn-primary !px-5 !py-3">Find a doctor <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
              <Link to="/register" className="btn-secondary !px-5 !py-3">Create a patient account</Link>
            </div>
            <p className="mt-6 flex items-center gap-2 text-sm text-slate-600"><CheckCircle2 className="h-4 w-4 text-seafoam-dark" aria-hidden="true" /> Free for patients. No paperwork before your first visit.</p>
          </div>
          <QueueTicket />
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6" aria-labelledby="dep-h">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-seafoam-dark">Find your care team</p>
            <h2 id="dep-h" className="text-3xl font-bold">Explore departments</h2>
            <p className="mt-2 text-slate-600">Care across the specialties our patients ask for most.</p>
          </div>
          <Link to="/departments" className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand transition-colors hover:underline">
            See all departments <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
        {deps.loading ? <div className="py-10 text-center"><Spinner /></div> : (
          <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {(deps.data || []).slice(0, 8).map((d) => (
              <li key={d._id}>
                <Link to={`/doctors?departmentId=${d._id}`} className="department-tile card group flex h-full min-h-28 items-center gap-3 p-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lift">
                  <span className="department-tile-icon flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl"><DepartmentIcon name={d.name} className="h-5 w-5" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-ink">{d.name}</span>
                    <span className="mt-0.5 block text-sm text-slate-500">{d.doctorCount} {d.doctorCount === 1 ? 'doctor' : 'doctors'}</span>
                  </span>
                  <span className="department-tile-arrow flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-all duration-200">
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </span>
                </Link>
              </li>
            ))}
            {deps.data?.length === 0 && <li className="text-slate-500">Departments will appear here once the hospital adds them.</li>}
          </ul>
        )}
      </section>

      <section className="bg-surface py-16" aria-labelledby="doc-h">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div><h2 id="doc-h" className="text-3xl font-bold">Meet our doctors</h2><p className="mt-2 text-slate-600">Every doctor listed is verified and currently accepting patients.</p></div>
            <Link to="/doctors" className="text-sm font-semibold text-brand hover:underline">Browse all doctors</Link>
          </div>
          {docs.loading ? <div className="py-10 text-center"><Spinner /></div> : (
            <div className="mt-8 grid gap-5 md:grid-cols-3">
              {(docs.data || []).slice(0, 3).map((d) => <DoctorCard key={d._id} doctor={d} />)}
              {docs.data?.length === 0 && <p className="text-slate-500 md:col-span-3">No doctors are listed yet. Check back soon.</p>}
            </div>
          )}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6" aria-labelledby="how-h">
        <h2 id="how-h" className="text-3xl font-bold">How CareFlow works</h2>
        <ol className="mt-8 grid gap-5 md:grid-cols-4">
          {steps.map(({ icon: Icon, title, text }, i) => (
            <li key={title} className="card p-5">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-brand font-display text-lg font-bold text-white shadow-md shadow-brand/20">{i + 1}</span>
              <h3 className="mt-4 flex items-center gap-2 text-lg font-semibold"><Icon className="h-4 w-4 text-brand" aria-hidden="true" />{title}</h3>
              <p className="mt-1.5 text-sm text-slate-600">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="bg-brand-light/50 py-16" aria-labelledby="why-h">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <h2 id="why-h" className="max-w-xl text-3xl font-bold">Less waiting-room guesswork for everyone</h2>
          <ul className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {features.map(({ icon: Icon, title, text }) => (
              <li key={title}><Icon className="h-6 w-6 text-brand" aria-hidden="true" /><h3 className="mt-3 font-semibold">{title}</h3><p className="mt-1 text-sm text-slate-600">{text}</p></li>
            ))}
          </ul>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6" aria-labelledby="cta-h">
        <div className="cta-gradient grid gap-8 rounded-3xl p-8 text-white shadow-lift sm:p-12 lg:grid-cols-2">
          <div>
            <h2 id="cta-h" className="text-3xl font-bold">Ready to book?</h2>
            <p className="mt-3 text-slate-300">Create an account in a minute, then choose your doctor and time.</p>
            <Link to="/register" className="btn mt-6 bg-white !px-5 !py-3 text-ink hover:bg-brand-light"><CalendarCheck className="h-4 w-4" aria-hidden="true" /> Book an appointment</Link>
          </div>
          <ul className="space-y-3 text-sm text-slate-200">
            <li className="flex items-center gap-3"><Phone className="h-4 w-4 text-brand-mid" aria-hidden="true" /> +855 23 000 000</li>
            <li className="flex items-center gap-3"><Mail className="h-4 w-4 text-brand-mid" aria-hidden="true" /> info@careflow.example</li>
            <li className="flex items-center gap-3"><MapPin className="h-4 w-4 text-brand-mid" aria-hidden="true" /> 12 Hospital Road, Phnom Penh</li>
            <li className="flex items-center gap-3"><Clock className="h-4 w-4 text-brand-mid" aria-hidden="true" /> Mon to Fri 08:00 to 18:00 · Emergency care 24 hours</li>
          </ul>
        </div>
      </section>
    </>
  );
}
