import { useState } from 'react';
import api from '../../api/client';
import { PageTitle, Panel, Field, Notice } from '../../components/StaffUI';
export default function AppointmentCheckIn(){
 const [ref,setRef]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[entry,setEntry]=useState(null);
 const submit=async e=>{e.preventDefault();setBusy(true);setError('');setEntry(null);try{const r=await api.post('/queues/check-in',{appointmentId:ref.trim()});setEntry(r.data.data);setRef('');}catch(err){setError(err.message);}finally{setBusy(false);}};
 return <><PageTitle title="Appointment check-in" subtitle="Verify a confirmed appointment and issue its queue number."/><Panel title="Check in patient">{error&&<Notice error>{error}</Notice>}{entry&&<Notice>Patient checked in successfully. Queue number: <b>{entry.queueNumber}</b>.</Notice>}<form onSubmit={submit} className="max-w-xl space-y-4"><Field label="Appointment reference or appointment ID" placeholder="APT-000001 or appointment ID" required value={ref} onChange={e=>setRef(e.target.value)}/><button className="btn-primary" disabled={busy}>{busy?'Checking in…':'Check in patient'}</button></form><p className="mt-4 text-xs text-slate-500">Only valid appointments can be checked in. Duplicate check-ins are rejected by the server.</p></Panel>{entry&&<Panel title="Queue ticket"><p className="text-5xl font-bold text-brand">#{entry.queueNumber}</p><p className="mt-2 text-sm text-slate-500">Status: {entry.status} · Queue date: {entry.queueDate}</p></Panel>}</>;
}
