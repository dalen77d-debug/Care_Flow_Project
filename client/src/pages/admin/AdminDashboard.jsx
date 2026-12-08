import { useLoad, PageTitle, Panel, Loading } from '../../components/StaffUI';
import { Users, Stethoscope, Building2, CalendarDays, Clock, UserRoundCheck } from 'lucide-react';
import { Link } from 'react-router-dom';

const cards = [
 ['totalPatients','Patients',Users],['totalDoctors','Doctors',Stethoscope],['totalDepartments','Departments',Building2],
 ['todayAppointments',"Today's appointments",CalendarDays],['pendingAppointments','Pending requests',Clock],['waitingPatients','Waiting patients',UserRoundCheck],
];
export default function AdminDashboard(){
 const {data,loading,error,refresh}=useLoad('/dashboard/admin',{days:30});
 const c=data?.cards||{};
 return <><PageTitle title="Administrator dashboard" subtitle="Live hospital activity and operational overview." action={<button className="btn-secondary" onClick={refresh}>Refresh</button>}/>
 <Loading loading={loading} error={error} onRetry={refresh}/>
 {data&&<>
 <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{cards.map(([key,label,Icon])=><div className="card flex items-center gap-4 p-5" key={key}><span className="rounded-xl bg-brand-light p-3 text-brand"><Icon className="h-5 w-5"/></span><div><p className="text-sm text-slate-500">{label}</p><p className="font-display text-2xl font-bold">{(c[key]??0).toLocaleString()}</p></div></div>)}</div>
 <div className="mt-6 grid gap-5 xl:grid-cols-2"><Panel title="Today's appointments"><div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{Object.entries(data.todayStatus||{}).map(([k,v])=><div className="rounded-xl bg-slate-50 p-3" key={k}><p className="text-xs capitalize text-slate-500">{k.replaceAll('_',' ')}</p><p className="mt-1 text-xl font-bold">{v}</p></div>)}</div></Panel>
 <Panel title="Recent patient registrations">{data.recentRegistrations?.length?<div className="divide-y divide-slate-100">{data.recentRegistrations.map(p=><div className="flex justify-between gap-3 py-3" key={p._id}><div><p className="font-semibold">{p.name||'Patient'}</p><p className="text-xs text-slate-500">{p.patientId} · {p.email}</p></div><span className="text-xs text-slate-500">{p.registrationDate?new Date(p.registrationDate).toLocaleDateString():''}</span></div>)}</div>:<p className="text-sm text-slate-500">No registrations yet.</p>}</Panel>
 <Panel title="Doctor availability"><div className="space-y-3">{(data.doctorAvailability||[]).slice(0,8).map((d,i)=><div className="flex items-center justify-between gap-3" key={d._id||i}><div><p className="font-medium">{d.name||d.doctor?.name||'Doctor'}</p><p className="text-xs text-slate-500">{d.specialty||''}</p></div><span className="text-sm text-slate-600">{d.availability==='available'?`${Math.max(0,(d.slotsToday||0)-(d.appointmentsToday||0))} free slots`:(d.availability||'Unavailable').replaceAll('_',' ')}</span></div>)}{!data.doctorAvailability?.length&&<p className="text-sm text-slate-500">No availability data.</p>}</div></Panel>
 <Panel title="Quick management"><div className="grid grid-cols-2 gap-3">{[['Doctors','/admin/doctors'],['Departments','/admin/departments'],['Users','/admin/users'],['Reports','/admin/reports']].map(([t,u])=><Link className="rounded-xl border border-slate-200 p-4 font-semibold text-brand hover:bg-brand-light" to={u} key={u}>{t} →</Link>)}</div></Panel></div>
 </> }</>;
}
