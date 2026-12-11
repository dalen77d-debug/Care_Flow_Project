import { useState } from 'react';
import { PageTitle,Loading,useLoad,Notice } from '../../components/StaffUI';
import api from '../../api/client';
import Modal from '../../components/ui/Modal';
import BulkImportPanel from '../../components/admin/BulkImportPanel';
import BulkDeleteControls from '../../components/admin/BulkDeleteControls';
import { Eye, EyeOff } from 'lucide-react';
const configs={
 appointments:{title:'Appointment management',url:'/appointments',fields:['appointmentId','patientId.userId.name','doctorId.userId.name','appointmentDate','appointmentTime','status'],label:'Appointment'},
 patients:{title:'Patient management',url:'/patients',fields:['patientId','userId.name','userId.email','userId.phone','registrationDate'],label:'Patient'},
 queue:{title:'Queue management',url:'/queues',fields:['queueNumber','queueDate','status','checkedInAt','calledAt'],label:'Queue'},
 receptionists:{title:'Receptionist management',url:'/users',params:{role:'receptionist'},fields:['name','email','phone','isActive','createdAt'],label:'Receptionist'},
};
const emptyReceptionist={name:'',email:'',phone:'',password:'',confirmPassword:''};
function value(obj,path){return path.split('.').reduce((a,k)=>a?.[k],obj)}
export default function AdminResourceList({kind}){
 const cfg=configs[kind];
 const isReceptionists=kind==='receptionists';
 const [search,setSearch]=useState('');
 const [message,setMessage]=useState('');
 const [formError,setFormError]=useState('');
 const [createOpen,setCreateOpen]=useState(false);
 const [form,setForm]=useState(emptyReceptionist);
 const [showPassword,setShowPassword]=useState(false);
 const [showConfirmPassword,setShowConfirmPassword]=useState(false);
 const [saving,setSaving]=useState(false);
 const [confirmDelete,setConfirmDelete]=useState(null);
 const [deleteError,setDeleteError]=useState('');
 const [deleting,setDeleting]=useState(false);
 const [importMode,setImportMode]=useState(false);
 const [selectedIds,setSelectedIds]=useState([]);
 const [showArchived,setShowArchived]=useState(false);
 const params={...(cfg.params||{}),...(isReceptionists?{status:showArchived?'deleted':'active'}:{}),...(search?{search}:{}),limit:100};
 const {data,loading,error,refresh}=useLoad(cfg.url,params);
 const rows=Array.isArray(data)?data:(data?.data||[]);

 const act=async(id,status)=>{try{await api.patch(`/appointments/${id}/status`,{status});setMessage(`Appointment ${status.replace('_',' ')}.`);refresh();}catch(e){setMessage(e.message);}};
 const callNext=async()=>{try{const r=await api.post('/queues/next',{});setMessage(r.data.message||'Next patient called.');refresh();}catch(e){setMessage(e.message);}};
 const submitReceptionist=async(e)=>{
  e.preventDefault();
  setFormError('');
  if(form.password!==form.confirmPassword){setFormError('Passwords do not match.');return;}
  setSaving(true);
  try{
   await api.post('/users/receptionists',{name:form.name,email:form.email,phone:form.phone,password:form.password});
   setForm(emptyReceptionist);
   setShowPassword(false);
   setShowConfirmPassword(false);
   setCreateOpen(false);
   setMessage('Receptionist account created.');
   refresh();
  }catch(err){setFormError(err.message);}
  finally{setSaving(false);}
 };
 const deactivateReceptionist=async()=>{
  if(!confirmDelete)return;
  setDeleting(true);
  setDeleteError('');
  try{
   await api.delete(`/users/receptionists/${confirmDelete._id}`);
   setMessage(`Receptionist account for ${confirmDelete.name} deactivated.`);
   setConfirmDelete(null);
   refresh();
  }catch(err){setDeleteError(err.message);}
  finally{setDeleting(false);}
 };
 const displayValue=(record,field)=>{
  const raw=value(record,field);
  if(field==='isActive')return record.deletedAt?'Archived':raw?'Active':'Inactive';
  if(field==='createdAt'&&raw)return new Date(raw).toLocaleDateString();
  return String(raw??'—');
 };
 const closeCreate=()=>{setCreateOpen(false);setFormError('');setShowPassword(false);setShowConfirmPassword(false);};

 return <>
  <PageTitle title={cfg.title} subtitle="View and monitor records stored in the CareFlow database." action={
   <div className="flex gap-2">
    <button className="btn-secondary" onClick={refresh}>Refresh</button>
   </div>
  }/>
  {isReceptionists&&<BulkImportPanel type="receptionists" mode={importMode?'import':'manual'} onModeChange={(next)=>setImportMode(next==='import')} onAddOne={()=>{setImportMode(false);setMessage('');setShowPassword(false);setShowConfirmPassword(false);setCreateOpen(true);}} onComplete={refresh}/>}
  {isReceptionists&&<div className="mb-4 flex flex-wrap items-center justify-between gap-3">
   <label className="text-sm font-medium">Records<select className="field mt-1" value={showArchived?'archived':'current'} onChange={e=>{setSelectedIds([]);setShowArchived(e.target.value==='archived');}}><option value="current">Current</option><option value="archived">Archived</option></select></label>
  </div>}
  {isReceptionists&&!showArchived&&<BulkDeleteControls records={rows.filter(user=>user.role==='receptionist'&&user.isActive&&!user.deletedAt)} entity="receptionist" endpoint="/users/receptionists/bulk-delete"
   selectedIds={selectedIds} setSelectedIds={setSelectedIds} getName={user=>user.name} onComplete={refresh}/>}
  {kind!=='queue'&&<input className="field mb-4 max-w-sm" placeholder={`Search ${cfg.label.toLowerCase()} records`} value={search} onChange={e=>setSearch(e.target.value)}/>}
  {message&&<Notice error={/cannot|failed|error|not found/i.test(message)}>{message}</Notice>}
  {kind==='queue'&&<div className="mb-4"><button className="btn-primary" onClick={callNext}>Call next patient</button></div>}
  <section className="card overflow-x-auto p-5">
   <Loading loading={loading} error={error} onRetry={refresh}/>
   <table className="w-full text-left text-sm">
    <thead><tr>{isReceptionists&&<th className="border-b p-2">Select</th>}{cfg.fields.map(f=><th className="border-b p-2 capitalize" key={f}>{f==='isActive'?'Is Active':f==='createdAt'?'Created At':f.split('.').at(-1).replaceAll(/([A-Z])/g,' $1')}</th>)}{(kind==='appointments'||isReceptionists)&&<th className="border-b p-2">Action</th>}</tr></thead>
    <tbody className="divide-y divide-slate-100">{rows.map((r,i)=><tr key={r._id||i}>
     {isReceptionists&&<td className="p-2"><input type="checkbox" aria-label={`Select ${r.name}`} disabled={showArchived||!r.isActive||Boolean(r.deletedAt)}
      checked={selectedIds.includes(String(r._id))} onChange={e=>setSelectedIds(current=>e.target.checked?[...current,String(r._id)]:current.filter(id=>id!==String(r._id)))}/></td>}
     {cfg.fields.map(f=><td className="p-2" key={f}>{displayValue(r,f)}</td>)}
     {kind==='appointments'&&<td className="p-2">{r.status==='pending'&&<div className="flex gap-2"><button className="font-semibold text-ok" onClick={()=>act(r._id,'confirmed')}>Approve</button><button className="font-semibold text-bad" onClick={()=>act(r._id,'rejected')}>Reject</button></div>}</td>}
     {isReceptionists&&<td className="p-2">{!showArchived&&!r.deletedAt&&<button className="font-semibold text-bad hover:underline" onClick={()=>{setDeleteError('');setConfirmDelete(r);}}>Delete</button>}</td>}
    </tr>)}</tbody>
   </table>
   {!loading&&!rows.length&&<p className="py-8 text-center text-sm text-slate-500">No {cfg.label.toLowerCase()} records found.</p>}
  </section>

  {isReceptionists&&<>
   <Modal open={createOpen} onClose={closeCreate} title="Create Receptionist" footer={
    <><button type="button" className="btn-secondary" onClick={closeCreate} disabled={saving}>Cancel</button><button type="submit" form="create-receptionist-form" className="btn-primary" disabled={saving}>{saving?'Creating…':'Create account'}</button></>
   }>
    <form id="create-receptionist-form" className="space-y-3" onSubmit={submitReceptionist}>
     <p className="text-sm text-slate-500">The new account will be created with the Receptionist role and Active status.</p>
     {formError&&<Notice error>{formError}</Notice>}
     <label className="block text-sm font-medium">Full Name<input className="field mt-1 w-full" autoComplete="name" required minLength={2} maxLength={100} value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></label>
     <label className="block text-sm font-medium">Email<input className="field mt-1 w-full" type="email" autoComplete="email" required value={form.email} onChange={e=>setForm({...form,email:e.target.value})}/></label>
     <label className="block text-sm font-medium">Phone Number<input className="field mt-1 w-full" type="tel" autoComplete="tel" required pattern="[+0-9][0-9 +\-]{6,19}" value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})}/></label>
     <div><label htmlFor="create-receptionist-password" className="block text-sm font-medium">Password</label><div className="relative mt-1"><input id="create-receptionist-password" className="field w-full pr-10" type={showPassword?'text':'password'} autoComplete="new-password" required minLength={8} pattern="(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9]).{8,}" title="Use at least 8 characters, including an uppercase letter, a lowercase letter, and a number." value={form.password} onChange={e=>setForm({...form,password:e.target.value})}/><button type="button" className="absolute inset-y-0 right-0 inline-flex items-center px-3 text-slate-500 hover:text-brand" aria-label={showPassword?'Hide password':'Show password'} aria-pressed={showPassword} onClick={()=>setShowPassword(!showPassword)}>{showPassword?<EyeOff className="h-4 w-4"/>:<Eye className="h-4 w-4"/>}</button></div></div>
     <div><label htmlFor="create-receptionist-confirm-password" className="block text-sm font-medium">Confirm Password</label><div className="relative mt-1"><input id="create-receptionist-confirm-password" className="field w-full pr-10" type={showConfirmPassword?'text':'password'} autoComplete="new-password" required value={form.confirmPassword} onChange={e=>setForm({...form,confirmPassword:e.target.value})}/><button type="button" className="absolute inset-y-0 right-0 inline-flex items-center px-3 text-slate-500 hover:text-brand" aria-label={showConfirmPassword?'Hide confirmed password':'Show confirmed password'} aria-pressed={showConfirmPassword} onClick={()=>setShowConfirmPassword(!showConfirmPassword)}>{showConfirmPassword?<EyeOff className="h-4 w-4"/>:<Eye className="h-4 w-4"/>}</button></div></div>
    </form>
   </Modal>
   <Modal open={!!confirmDelete} onClose={()=>{if(!deleting)setConfirmDelete(null);}} title="Delete Receptionist" footer={
    <><button type="button" className="btn-secondary" onClick={()=>setConfirmDelete(null)} disabled={deleting}>Cancel</button><button type="button" className="btn-danger" onClick={deactivateReceptionist} disabled={deleting}>{deleting?'Deleting…':'Delete account'}</button></>
   }>
    {confirmDelete&&<div className="space-y-3 text-sm">
     {deleteError&&<Notice error>{deleteError}</Notice>}
     <p>Deactivate the account for <strong>{confirmDelete.name}</strong> ({confirmDelete.email})?</p>
     <p className="text-slate-500">This prevents future logins. Existing patient and appointment records will be preserved.</p>
    </div>}
   </Modal>
  </>}
 </>;
}
