import { useStore } from '../store';
import { table, iconBtn, statusPill, empty, esc } from '../utils/format';
import { useModal } from '../components/Modal'
import { toast } from '../components/Toast';
import { api } from '../api';

export function VpcView() {
  const { networks, refreshAll } = useStore();
  const { openModal } = useModal();

  const createNetwork = async () => {
    openModal({ title: 'Create a VPC network', submitLabel: 'Create', children: <CreateNetworkForm onSubmit={async (data) => { await api(`/compute/v1/projects/${data.projectId}/global/networks`,{method:'POST',body:JSON.stringify(data)}); toast('Network created: '+data.name); await refreshAll(true); }} /> });
  };
  const deleteNetwork = async (name: string) => { if (!confirm(`Delete network ${name}?`)) return; await api(`/compute/v1/projects/prod-core-infra-4012/global/networks/${name}`,{method:'DELETE'}); toast('Network deleted'); await refreshAll(true); };

  if (!networks.length) return <div dangerouslySetInnerHTML={{__html: empty('lan','No VPC networks','Create a VPC network — backed by a real Podman network where CNI is available.')}} />;

  return (
    <>
      <div dangerouslySetInnerHTML={{__html: table(['Name','Subnet','Auto subnets','Created',''], networks.map(n => {
        const action = `<div class="flex justify-end">${iconBtn('network-delete','Delete','delete',{'data-name':n.name})}</div>`;
        return [
          `<span class="font-medium">${esc(n.name)}</span>`,
          esc(n.subnet||'—'),
          n.autoCreateSubnetworks ? 'Yes' : 'No',
          esc(String(n.created||'').slice(0,19)),
          action
        ];
      }))}} />
      <button className="btn btn-primary" style={{marginTop:'16px'}} onClick={createNetwork}><span className="material-symbols-outlined">add</span> Create VPC network</button>
    </>
  );
}

function CreateNetworkForm({ onSubmit }: { onSubmit: (data: {projectId:string;name:string;subnet?:string})=>Promise<void> }) {
  const [form, setForm] = useState({ projectId: 'prod-core-infra-4012', name: '', subnet: '' });
  return (
    <form onSubmit={e=>{e.preventDefault();onSubmit(form);}}>
      <div style={{display:'flex',flexDirection:'column',gap:'16px'}}>
        <div><label className="block text-xs font-medium mb-1">Network name</label><input value={form.name} onChange={e=>setForm({...form,name:e.target.value})} placeholder="my-vpc" required /></div>
        <div><label className="block text-xs font-medium mb-1">Subnet CIDR (optional)</label><input value={form.subnet} onChange={e=>setForm({...form,subnet:e.target.value})} placeholder="10.124.20.0/24" /></div>
      </div>
    </form>
  );
}
import { useState } from 'react';