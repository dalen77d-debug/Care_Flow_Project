import { useState } from 'react';
import api from '../../api/client';
import { getData, PageTitle, Loading, Notice } from '../../components/StaffUI';
import { useLoad } from '../../components/StaffUI';
const blank={name:'',description:'',contact:'',image:'',status:'active'};
export default function AdminDepartments(){
 const {data,loading,error,refresh}=useLoad('/departments'); const [form,setForm]=useState(blank); const [editing,setEditing]=useState(''); const [message,setMessage]=useState(''); const [saving,setSaving]=useState(false);
 const change=(e)=>setForm({...form,[e.target.name]:e.target.value});
 const submit=async(e)=>{e.preventDefault();setSaving(true);setMessage('');try{if(editing)await api.put(`/departments/${editing}`,form);else await api.post('/departments',form);setForm(blank);setEditing('');setMessage('Department saved successfully.');refresh();}catch(err){setMessage(err.message);}finally{setSaving(false);}};
 const edit=(d)=>{setEditing(d._id);setForm({name:d.name||'',description:d.description||'',contact:d.contact||'',image:d.image||'',status:d.status||'active'});window.scrollTo({top:0,behavior:'smooth'});};
 const remove=async(d)=>{if(!window.confirm(`Delete ${d.name}? If doctors are assigned, deactivate it instead.`))return;try{await api.delete(`/departments/${d._id}`);refresh();}catch(e){setMessage(e.message);}};
 return <><PageTitle title="Department management" subtitle="Create and maintain hospital departments."/><div className="grid gap-5 xl:grid-cols-[minmax(280px,380px)_1fr]">
 <form className="card h-fit space-y-4 p-5" onSubmit={submit}><h3 className="font-semibold">{editing?'Edit department':'Add department'}</h3>{message&&<Notice error={/failed|already|cannot|doctor|error/i.test(message)}>{message}</Notice>}
 {['name','description','contact','image'].map(k=><label className="block text-sm font-medium capitalize" key={k}>{k}<input className="field mt-1 w-full" name={k} value={form[k]} onChange={change} required={k==='name'} /></label>)}
 <label className="block text-sm font-medium">Status<select className="field mt-1 w-full" name="status" value={form.status} onChange={change}><option value="active">Active</option><option value="inactive">Inactive</option></select></label>
 <div className="flex gap-2"><button disabled={saving} className="btn-primary">{saving?'Saving…':'Save department'}</button>{editing&&<button type="button" className="btn-secondary" onClick={()=>{setEditing('');setForm(blank);}}>Cancel</button>}</div></form>
 <section className="card p-5"><h3 className="mb-4 font-semibold">Departments</h3><Loading loading={loading} error={error} onRetry={refresh}/><div className="space-y-3">{(Array.isArray(data)?data:[]).map(d=><div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 p-4" key={d._id}><div><p className="font-semibold">{d.name}</p><p className="text-sm text-slate-500">{d.departmentId} · {d.doctorCount??0} doctors · {d.status}</p><p className="mt-1 text-xs text-slate-500">{d.description}</p></div><div className="flex gap-2"><button className="btn-secondary" onClick={()=>edit(d)}>Edit</button><button className="btn-ghost text-bad" onClick={()=>remove(d)}>Delete</button></div></div>)}{!loading&&!data?.length&&<p className="py-8 text-center text-sm text-slate-500">No departments found.</p>}</div></section></div></>;
}
