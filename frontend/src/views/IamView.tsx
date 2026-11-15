import { useStore } from '../store';
import { table, iconBtn, statusPill, empty, esc } from '../utils/format';
import { useModal } from '../components/Modal'
import { toast } from '../components/Toast';
import { api } from '../api';
import { useState } from 'react';

export function IamView() {
  const { serviceAccounts, refreshAll } = useStore();
  const { openModal } = useModal();

  const createSA = async () => {
    openModal({ title: 'Create a service account', submitLabel: 'Create', children: <CreateSAForm onSubmit={async (data) => { await api(`/iam/v1/projects/${data.projectId}/serviceAccounts`,{method:'POST',body:JSON.stringify({accountId:data.accountId,serviceAccount:{displayName:data.displayName}})}); toast('Service account created'); await refreshAll(true); }} /> });
  };
  const deleteSA = async (email: string) => { if (!confirm(`Delete service account ${email}?`)) return; await api(`/iam/v1/projects/prod-core-infra-4012/serviceAccounts/${encodeURIComponent(email)}`,{method:'DELETE'}); toast('Service account deleted'); await refreshAll(true); };

  if (!serviceAccounts.length) return <div dangerouslySetInnerHTML={{__html: empty('badge','No service accounts','Create a service account identity for workloads.')}} />;

  return (
    <>
      <div dangerouslySetInnerHTML={{__html: table(['Email','Display name','State',''], serviceAccounts.map(a => {
        const action = `<div class="flex justify-end">${iconBtn('sa-delete','Delete','delete',{'data-email':a.email})}</div>`;
        return [
          `<span class="font-medium font-mono-code" style="font-size:11px">${esc(a.email)}</span>`,
          esc(a.displayName),
          statusPill(a.disabled ? 'DISABLED' : 'ACTIVE'),
          action
        ];
      }))}} />
      <button className="btn btn-primary" style={{marginTop:'16px'}} onClick={createSA}><span className="material-symbols-outlined">add</span> Create service account</button>
    </>
  );
}

function CreateSAForm({ onSubmit }: { onSubmit: (data: {projectId:string;accountId:string;displayName:string})=>Promise<void> }) {
  const [form, setForm] = useState({ projectId: 'prod-core-infra-4012', accountId: '', displayName: '' });
  return (
    <form onSubmit={e=>{e.preventDefault();onSubmit(form);}}>
      <div style={{display:'flex',flexDirection:'column',gap:'16px'}}>
        <div><label className="block text-xs font-medium mb-1">Account ID</label><input value={form.accountId} onChange={e=>setForm({...form,accountId:e.target.value})} placeholder="worker-sa" required /></div>
        <div><label className="block text-xs font-medium mb-1">Display name</label><input value={form.displayName} onChange={e=>setForm({...form,displayName:e.target.value})} placeholder="Worker service account" /></div>
      </div>
    </form>
  );
}
