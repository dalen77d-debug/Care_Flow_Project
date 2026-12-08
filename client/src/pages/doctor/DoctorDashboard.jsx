import { Link } from 'react-router-dom';
import { CalendarCheck, CheckCircle2, Clock3, Users, ArrowRight } from 'lucide-react';
import { useLoad, PageTitle, Panel, Loading, Status } from '../../components/StaffUI';
const cards=[['todayAppointments','Today appointments',CalendarCheck],['completedToday','Completed today',CheckCircle2],['waitingNow','Waiting now',Users],['upcomingThisWeek','Upcoming this week',Clock3]];
export default function DoctorDashboard(){
 const q=useLoad('/dashboard/doctor');
 const d=q.data||{};
 return <><PageTitle title="Doctor dashboard" subtitle={`${d.profile?.name||'Welcome'} · ${d.profile?.specialty||'Your clinical workspace'} · ${d.date||''}`}/>
 <Loading loading={q.loading} error={q.error} onRetry={q.refresh}/>
 {!q.loading&&!q.error&&<>
 <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 min-[1200px]:grid-cols-4">{cards.map(([k,label,Icon])=><div className="card flex min-h-24 items-center gap-3 p-4" key={k}><div className="shrink-0 rounded-xl bg-brand-light p-3 text-brand"><Icon className="h-5 w-5"/></div><div className="min-w-0"><p className="text-sm text-slate-500">{label}</p><p className="text-2xl font-bold">{d.cards?.[k]??0}</p></div></div>)}</div>
 <div className="grid items-start gap-5 min-[1200px]:grid-cols-[minmax(0,1.5fr)_minmax(18rem,1fr)]"><div className="min-w-0"><Panel title="Today's appointments" action={<Link className="text-sm font-semibold text-brand" to="/doctor/appointments">View all <ArrowRight className="inline h-4 w-4"/></Link>}>
 <div className="space-y-3">{(d.todaySchedule?.rows||[]).slice(0,8).map(a=><div key={a._id} className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3 last:border-0"><div className="min-w-0 flex-1"><p className="break-words font-semibold">{a.patient?.name||'Patient'} <span className="ml-2 text-xs text-slate-400">{a.appointmentTime}</span></p><p className="break-words text-xs text-slate-500">{a.appointmentId} · Queue {a.queueNumber??'—'} · {a.reason}</p></div><Status value={a.status}/></div>)}{!d.todaySchedule?.rows?.length&&<p className="text-sm text-slate-500">No appointments scheduled today.</p>}</div>
 </Panel></div><div className="min-w-0"><Panel title="Queue status"><div className="mb-4 grid grid-cols-2 gap-3"><div className="rounded-xl bg-surface p-4"><p className="text-xs text-slate-500">Now serving</p><p className="text-3xl font-bold">{d.queue?.nowServing??'—'}</p></div><div className="rounded-xl bg-surface p-4"><p className="text-xs text-slate-500">Waiting</p><p className="text-3xl font-bold">{d.queue?.waiting??0}</p></div></div><p className="mb-3 text-sm text-slate-500">Checked-in patients</p>{(d.queue?.waitingList||[]).slice(0,6).map(p=><div key={p._id} className="flex justify-between border-b border-slate-100 py-2 text-sm"><span>{p.patient?.name||'Patient'}</span><b>#{p.queueNumber}</b></div>)}<Link className="btn-primary mt-4 inline-flex" to="/doctor/appointments">Manage appointments</Link></Panel></div></div>
 <Panel title="Next 7 days"><div className="grid grid-cols-2 gap-3 sm:grid-cols-4 min-[1200px]:grid-cols-7">{(d.week||[]).map(x=><div key={x.date} className={`flex min-h-24 min-w-0 flex-col justify-between rounded-xl p-3 ${x.working?'bg-brand-light':'bg-slate-100'}`}><div><p className="truncate text-xs text-slate-500">{x.weekday}</p><p className="font-semibold">{x.date.slice(5)}</p></div><p className="mt-1 text-sm">{x.appointments} bookings</p></div>)}</div></Panel>
 </>}
 </>;
}
