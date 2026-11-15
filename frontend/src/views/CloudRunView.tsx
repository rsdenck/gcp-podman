import { useStore } from '../store';
import { table, iconBtn, statusPill, empty, esc } from '../utils/format';
import { useModal } from '../components/Modal'
import { toast } from '../components/Toast';
import { api } from '../api';

export function CloudRunView() {
  const { runServices, refreshAll } = useStore();
  const { openModal } = useModal();

  const createService = async () => {
    openModal({ title: 'Deploy a Cloud Run service', submitLabel: 'Deploy', children: <CreateRunForm onSubmit={async (data) => { await api(`/v2/projects/${data.projectId}/locations/${data.region}/services`,{method:'POST',body:JSON.stringify({name:data.name,image:data.image})}); toast('Service deployed: '+data.name); await refreshAll(true); }} /> });
  };
  const deleteService = async (name: string) => { if (!confirm(`Delete service ${name}?`)) return; await api(`/v2/projects/${name}/locations/us-central1/services/${name}`,{method:'DELETE'}); toast('Service deleted'); await refreshAll(true); };

  if (!runServices.length) return <div dangerouslySetInnerHTML={{__html: empty('rocket_launch','No Cloud Run services','Deploy a service record; stored as a real resource.')}} />;

return (
    <>
      <div dangerouslySetInnerHTML={{__html: table(['Name','Region','URL','Image','State',''], runServices.map(s => {
        const action = `<div class="flex justify-end">${iconBtn('run-delete','Delete','delete',{'data-name':((s.name||'').split('/').pop()||'')})}</div>`;
        return [
          `<span class="font-medium">${esc((s.name||'').split('/').pop())}</span>`,
          'us-central1',
          `<a href="${esc(s.uri||'#')}" target="_blank" class="font-mono-code" style="font-size:11px;color:#1a73e8">${esc(s.uri||'—')}</a>`,
          `<code class="font-mono-code" style="font-size:11px">${esc(s.image||'—')}</code>`,
          statusPill(s.state),
          action
        ];
      }))}} />
      <button className="btn btn-primary" style={{marginTop:'16px'}} onClick={createService}><span className="material-symbols-outlined">add</span> Deploy service</button>
    </>
  );
}

function CreateRunForm({ onSubmit }: { onSubmit: (data: {projectId:string;name:string;region:string;image:string})=>Promise<void> }) {
  const [form, setForm] = useState({ projectId: 'prod-core-infra-4012', name: '', region: 'us-central1', image: 'gcr.io/cloudrun/hello' });
  const regions = ['us-central1','us-east1','europe-west1','southamerica-east1'];
  return (
    <form onSubmit={e=>{e.preventDefault();onSubmit(form);}}>
      <div style={{display:'flex',flexDirection:'column',gap:'16px'}}>
        <div><label className="block text-xs font-medium mb-1">Service name</label><input value={form.name} onChange={e=>setForm({...form,name:e.target.value})} placeholder="checkout-api" required /></div>
        <div><label className="block text-xs font-medium mb-1">Container image</label><input value={form.image} onChange={e=>setForm({...form,image:e.target.value})} placeholder="gcr.io/cloudrun/hello" /></div>
      </div>
    </form>
  );
}
import { useState } from 'react';