import { useStore } from '../store';
import { table, iconBtn, statusPill, empty, esc } from '../utils/format';
import { useModal } from '../components/Modal'
import { toast } from '../components/Toast';
import { api } from '../api';

export function StorageView() {
  const { buckets, loadKind, refreshAll } = useStore();
  const { openModal, closeModal } = useModal();

  const createBucket = async () => {
    openModal({ title: 'Create a bucket', submitLabel: 'Create', children: <CreateBucketForm onSubmit={async (data) => { await api('/storage/v1/b',{method:'POST',body:JSON.stringify(data)}); toast('Bucket created: '+data.name); await refreshAll(true); }} /> });
  };
  const showObjects = async (name: string) => {
    const d = await api(`/storage/v1/b/${name}/o`);
    const items = d.items || [];
    openModal({ title: `Objects in ${name}`, submitLabel: 'Close', showSubmit: false, children: <div dangerouslySetInnerHTML={{__html: items.length?table(['Name','Size'],items.map((o:any)=>[o.name,o.size+' bytes'])):'<div class="empty"><span class="empty-icon material-symbols-outlined">inbox</span><div>(empty)</div></div>'}} /> });
  };
  const deleteBucket = async (name: string) => { if (!confirm(`Delete bucket ${name} and all objects?`)) return; await api(`/storage/v1/b/${name}`,{method:'DELETE'}); toast('Bucket deleted'); await refreshAll(true); };

  if (!buckets.length) return <div dangerouslySetInnerHTML={{__html: empty('folder_special','No buckets','Create a bucket — stored as a real directory on the host volume.')}} />;

  return (
    <>
      <div dangerouslySetInnerHTML={{__html: table(['Name','Location','Storage class','Created',''], buckets.map(b => {
        const objectsBtn = iconBtn('bucket-objects','Objects','visibility',{'data-name':b.name});
        const deleteBtn = iconBtn('bucket-delete','Delete','delete',{'data-name':b.name});
        return [
          `<span class="font-medium">${esc(b.name)}</span>`,
          esc(b.location),
          esc(b.storageClass),
          esc(String(b.timeCreated||'').slice(0,19)),
          `<div class="flex gap-1 justify-end">${objectsBtn} ${deleteBtn}</div>`
        ];
      }))}} />
      <button className="btn btn-primary" style={{marginTop:'16px'}} onClick={createBucket}><span className="material-symbols-outlined">add</span> Create bucket</button>
    </>
  );
}

function CreateBucketForm({ onSubmit }: { onSubmit: (data: {name:string;location:string})=>Promise<void> }) {
  const [form, setForm] = useState({ name: '', location: 'US' });
  const locs = ['US','EU','us-central1','europe-west1','southamerica-east1'];
  return (
    <form onSubmit={e=>{e.preventDefault();onSubmit(form);}}>
      <div style={{display:'flex',flexDirection:'column',gap:'16px'}}>
        <div><label className="block text-xs font-medium mb-1">Bucket name</label><input value={form.name} onChange={e=>setForm({...form,name:e.target.value})} placeholder="my-bucket" required /></div>
        <div><label className="block text-xs font-medium mb-1">Location</label><select value={form.location} onChange={e=>setForm({...form,location:e.target.value})}>{locs.map(l=><option key={l} value={l}>{l}</option>)}</select></div>
      </div>
    </form>
  );
}
import { useState } from 'react';