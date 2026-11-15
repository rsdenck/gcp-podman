import { useStore } from '../store';
import { table, iconBtn, statusPill, empty, esc } from '../utils/format';
import { useModal } from '../components/Modal'
import { toast } from '../components/Toast';
import { api } from '../api';

export function VertexView() {
  const { models, refreshAll } = useStore();
  const { openModal } = useModal();

  const createModel = async () => {
    openModal({ title: 'Register a Vertex AI model', submitLabel: 'Register', children: <CreateModelForm onSubmit={async (data) => { await api(`/aiplatform/v1/projects/${data.projectId}/locations/${data.region}/models`,{method:'POST',body:JSON.stringify({displayName:data.displayName})}); toast('Model registered'); await refreshAll(true); }} /> });
  };
  const deleteModel = async (name: string) => { if (!confirm(`Delete model ${name}?`)) return; await api(`/aiplatform/v1/projects/us-central1/locations/us-central1/models/${name}`,{method:'DELETE'}); toast('Model deleted'); await refreshAll(true); };

  if (!models.length) return <div dangerouslySetInnerHTML={{__html: empty('psychology','No models','Register a model to use in Vertex AI.')}} />;

return (
    <>
      <div dangerouslySetInnerHTML={{__html: table(['Display name','Resource','State','Created',''], models.map(m => {
        const action = `<div class="flex justify-end">${iconBtn('model-delete','Delete','delete',{'data-name':((m.name||'').split('/').pop()||'')})}</div>`;
        return [
          `<span class="font-medium">${esc(m.displayName)}</span>`,
          esc((m.name||'').split('/').pop()||'—'),
          statusPill(m.state),
          esc(String(m.createTime||'').replace('T',' ').slice(0,19)),
          action
        ];
      }))}} />
      <button className="btn btn-primary" style={{marginTop:'16px'}} onClick={createModel}><span className="material-symbols-outlined">add</span> Register model</button>
    </>
  );
}

function CreateModelForm({ onSubmit }: { onSubmit: (data: {projectId:string;region:string;displayName:string})=>Promise<void> }) {
  const [form, setForm] = useState({ projectId: 'prod-core-infra-4012', region: 'us-central1', displayName: '' });
  return (
    <form onSubmit={e=>{e.preventDefault();onSubmit(form);}}>
      <div style={{display:'flex',flexDirection:'column',gap:'16px'}}>
        <div><label className="block text-xs font-medium mb-1">Display name</label><input value={form.displayName} onChange={e=>setForm({...form,displayName:e.target.value})} placeholder="gemini-finetune" required /></div>
      </div>
    </form>
  );
}
import { useState } from 'react';