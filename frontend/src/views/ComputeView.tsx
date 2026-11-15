import { useStore } from '../store';
import { table, iconBtn, statusPill, empty, esc } from '../utils/format';
import { useModal } from '../components/Modal'
import { toast } from '../components/Toast';
import { api } from '../api';

export function ComputeView() {
  const { vms, loadKind, refreshAll } = useStore();
  const { openModal, closeModal } = useModal();

  const createVM = async () => {
    openModal({
      title: 'Create a VM instance',
      submitLabel: 'Create',
      children: <CreateVMForm onSubmit={async (data) => {
        await api(`/compute/v1/projects/${data.projectId}/zones/${data.zone}/instances`, { method:'POST', body:JSON.stringify({name:data.name,machineType:data.machine,image:data.image}) });
        toast('VM creation requested: ' + data.name);
        await refreshAll(true);
      }}/>
    });
  };

  if (!vms.length) return <div dangerouslySetInnerHTML={{__html: empty('dns','No VM instances','Create an instance to provision a real Podman container on the host.')}} />;

  return (
    <>
      <div dangerouslySetInnerHTML={{__html: table(['Name','Zone','Machine type','Internal IP','External IP','Status',''], vms.map(v => {
        const startBtn = iconBtn('vm-start','Start','play_arrow',{'data-name':v.name,'data-zone':v.zone});
        const stopBtn = iconBtn('vm-stop','Stop','stop',{'data-name':v.name,'data-zone':v.zone});
        const deleteBtn = iconBtn('vm-delete','Delete','delete',{'data-name':v.name,'data-zone':v.zone});
        const action = `<div class="flex gap-1 justify-end">${startBtn} ${stopBtn} ${deleteBtn}</div>`;
        return [
          `<span class="font-medium">${esc(v.name)}</span>`,
          esc(v.zone),
          `<code class="font-mono-code" style="font-size:11px">${esc(v.machine)}</code>`,
          esc(v.internalIp||'—'),
          esc(v.externalIp||'—'),
          statusPill(v.status),
          action
        ];
      }))}} />
      <button className="btn btn-primary" style={{marginTop:'16px'}} onClick={createVM}>
        <span className="material-symbols-outlined">add</span> Create instance
      </button>
    </>
  );
}

function CreateVMForm({ onSubmit }: { onSubmit: (data: {projectId:string;name:string;zone:string;machine:string;image:string})=>Promise<void> }) {
  const [form, setForm] = useState({ projectId: 'prod-core-infra-4012', name: '', zone: 'us-central1-a', machine: 'e2-medium', image: 'debian:12' });
  const zones = ['us-central1-a','us-central1-b','us-central1-c','us-east1-b','us-east1-c','europe-west1-b','southamerica-east1-a'];
  const machines = ['e2-micro','e2-small','e2-medium','e2-standard-2','e2-standard-4','n2-standard-2'];
  const images = ['debian:12','ubuntu:22.04','rockylinux:9','alpine:3.20'];
  return (
    <form onSubmit={e=>{e.preventDefault();onSubmit(form);}}>
      <div style={{display:'flex',flexDirection:'column',gap:'16px'}}>
        <div><label className="block text-xs font-medium mb-1">Name</label><input value={form.name} onChange={e=>setForm({...form,name:e.target.value})} placeholder="my-vm" required /></div>
        <div><label className="block text-xs font-medium mb-1">Zone</label><select value={form.zone} onChange={e=>setForm({...form,zone:e.target.value})}>{zones.map(z=><option key={z} value={z}>{z}</option>)}</select></div>
        <div><label className="block text-xs font-medium mb-1">Machine type</label><select value={form.machine} onChange={e=>setForm({...form,machine:e.target.value})}>{machines.map(m=><option key={m} value={m}>{m}</option>)}</select></div>
        <div><label className="block text-xs font-medium mb-1">Boot image (container)</label><select value={form.image} onChange={e=>setForm({...form,image:e.target.value})}>{images.map(i=><option key={i} value={i}>{i}</option>)}</select></div>
      </div>
    </form>
  );
}
import { useState } from 'react';