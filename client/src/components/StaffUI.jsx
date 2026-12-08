import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/client';
import { AlertCircle, CalendarDays, RefreshCw } from 'lucide-react';

export const today = () => { const d = new Date(); const pad = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
export const getData = (r) => r.data?.data ?? r.data;
export function PageTitle({ title, subtitle, action }) {
  return <div className="mb-6 flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-display text-2xl font-bold text-ink">{title}</h2>{subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}</div>{action}</div>;
}
export function Panel({ title, children, action }) {
  return <section className="card p-5"><div className="mb-4 flex items-center justify-between gap-3"><h3 className="font-semibold text-ink">{title}</h3>{action}</div>{children}</section>;
}
export function Notice({ children, error=false }) {
  return <div className={`mb-4 flex items-start gap-2 rounded-xl p-3 text-sm ${error?'bg-bad-light text-bad':'bg-ok-light text-ok'}`}><AlertCircle className="mt-0.5 h-4 w-4 shrink-0"/><span>{children}</span></div>;
}
export function useLoad(url, params) {
 const [data,setData]=useState(null), [loading,setLoading]=useState(true), [error,setError]=useState('');
 const load=async()=>{setLoading(true);setError('');try{const r=await api.get(url,{params});setData(getData(r));}catch(e){setError(e.message);}finally{setLoading(false);}};
 useEffect(()=>{load();},[url,JSON.stringify(params||{})]);
 return {data,setData,loading,error,refresh:load};
}
export function Loading({loading,error,onRetry}) {
 if(loading)return <div className="flex items-center gap-2 py-10 text-sm text-slate-500"><RefreshCw className="h-4 w-4 animate-spin"/>Loading…</div>;
 if(error)return <Notice error>{error} {onRetry&&<button className="ml-2 underline" onClick={onRetry}>Try again</button>}</Notice>;
 return null;
}
export function Status({value}) { const map={pending:'bg-warn-light text-warn',confirmed:'bg-brand-light text-brand',checked_in:'bg-brand-light text-brand',in_progress:'bg-warn-light text-warn',completed:'bg-ok-light text-ok',cancelled:'bg-bad-light text-bad',rejected:'bg-bad-light text-bad',arrived:'bg-brand-light text-brand',now_serving:'bg-ok-light text-ok',skipped:'bg-slate-100 text-slate-600'};return <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${map[value]||'bg-slate-100 text-slate-600'}`}>{String(value||'').replaceAll('_',' ')}</span>}
export function Field({label,...props}) {return <label className="block text-sm font-medium text-slate-700">{label}<input {...props} className={`field mt-1 w-full ${props.className||''}`}/></label>}
export function AppointmentTable({rows=[],showPatient=true,showDoctor=false}) {
 const columnCount = 4 + Number(showPatient) + Number(showDoctor);
 return (
  <div className="w-full overflow-x-auto">
   <table className={`${rows.length ? 'min-w-[720px]' : 'min-w-full'} w-full table-fixed text-left text-sm`}>
    <thead className="bg-[#FAF8FD] text-[11px] uppercase tracking-wide text-slate-500">
     <tr>
      <th className="w-[18%] px-4 py-3 font-semibold">Reference</th>
      {showPatient&&<th className="w-[25%] px-4 py-3 font-semibold">Patient</th>}
      {showDoctor&&<th className="w-[22%] px-4 py-3 font-semibold">Doctor</th>}
      <th className="w-[22%] px-4 py-3 font-semibold">Date &amp; time</th>
      <th className="w-[18%] px-4 py-3 font-semibold">Status</th>
      <th className="w-[12%] px-4 py-3 font-semibold">Open</th>
     </tr>
    </thead>
    <tbody className="divide-y divide-slate-100">
     {rows.map((a)=>(
      <tr key={a._id} className="align-middle transition-colors hover:bg-surface/60">
       <td className="break-words px-4 py-3.5 font-semibold">{a.appointmentId}</td>
       {showPatient&&<td className="break-words px-4 py-3.5">{a.patientId?.userId?.name||a.patient?.name||'—'}</td>}
       {showDoctor&&<td className="break-words px-4 py-3.5">{a.doctorId?.userId?.name||a.doctor?.name||'—'}</td>}
       <td className="whitespace-nowrap px-4 py-3.5">{a.appointmentDate} · {a.appointmentTime}</td>
       <td className="px-4 py-3.5"><Status value={a.status}/></td>
       <td className="px-4 py-3.5"><Link className="font-semibold text-brand hover:underline" to={`/doctor/appointments/${a._id}`}>View</Link></td>
      </tr>
     ))}
     {!rows.length&&(
      <tr>
       <td colSpan={columnCount} className="px-4 py-10 sm:py-12">
        <div className="flex flex-col items-center text-center">
         <span className="mb-3 rounded-2xl bg-brand-light p-3 text-brand">
          <CalendarDays className="h-6 w-6" aria-hidden="true"/>
         </span>
         <p className="font-semibold text-ink">No appointments found</p>
         <p className="mt-1 max-w-sm text-sm text-slate-500">There are no appointments matching your selected filters.</p>
        </div>
       </td>
      </tr>
     )}
    </tbody>
   </table>
  </div>
 );
}
