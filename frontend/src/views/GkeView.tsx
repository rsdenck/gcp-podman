import { useStore } from '../store';
import { table, iconBtn, statusPill, empty, esc } from '../utils/format';
import { useModal } from '../components/Modal';
import { toast } from '../components/Toast';
import { api } from '../api';
import { useState } from 'react';

export function GkeView() {
  const { clusters, loadKind, refreshAll } = useStore();
  const { openModal } = useModal();

  const createCluster = async () => {
    openModal({ title: 'Create a GKE cluster', submitLabel: 'Create', children: <CreateClusterForm onSubmit={async (data) => { await api('/container/v1/projects/' + data.projectId + '/locations/' + data.location + '/clusters',{method:'POST',body:JSON.stringify({name:data.name,initialNodeCount:data.nodes})}); toast('Cluster creation requested: ' + data.name); await refreshAll(true); }} /> });
  };
  const deleteCluster = async (name: string, location: string) => { if (!confirm('Delete cluster ' + name + '?')) return; await api('/container/v1/projects/' + name + '/locations/' + location + '/clusters/' + name,{method:'DELETE'}); toast('Cluster deleted'); await refreshAll(true); };

  if (!clusters.length) {
    const emptyHtml = empty('hub','No GKE clusters','Create a cluster - the host agent launches a real pause container.');
    return <div dangerouslySetInnerHTML={{__html: emptyHtml}} />;
  }

  return (
    <>
      <div dangerouslySetInnerHTML={{__html: table(['Name','Location','Version','Nodes','Status',''], clusters.map(c => {
        const action = '<div class="flex justify-end">' + iconBtn('cluster-delete','Delete','delete',{'data-name':c.name,'data-location':c.location}) + '</div>';
        return [
          '<span class="font-medium">' + esc(c.name) + '</span>',
          esc(c.location),
          '<code class="font-mono-code" style="font-size:11px">' + esc(c.currentMasterVersion || '-') + '</code>',
          esc(String(c.currentNodeCount || '-')),
          statusPill(c.status),
          action
        ];
      }))}} />
      <button className="btn btn-primary" style={{marginTop:'16px'}} onClick={createCluster}><span className="material-symbols-outlined">add</span> Create cluster</button>
    </>
  );
}

function CreateClusterForm({ onSubmit }: { onSubmit: (data: {projectId:string;name:string;location:string;nodes:number})=>Promise<void> }) {
  const [form, setForm] = useState({ projectId: 'prod-core-infra-4012', name: '', location: 'us-central1', nodes: 3 });
  const regions = ['us-central1','us-east1','europe-west1','southamerica-east1'];
  return (
    <form onSubmit={e=>{e.preventDefault();onSubmit(form);}}>
      <div style={{display:'flex',flexDirection:'column',gap:'16px'}}>
        <div><label className="block text-xs font-medium mb-1">Cluster name</label><input value={form.name} onChange={e=>setForm({...form,name:e.target.value})} placeholder="prod-gke" required /></div>
        <div><label className="block text-xs font-medium mb-1">Region</label><select value={form.location} onChange={e=>setForm({...form,location:e.target.value})}>{regions.map(r=><option key={r} value={r}>{r}</option>)}</select></div>
        <div><label className="block text-xs font-medium mb-1">Initial node count</label><input type="number" value={form.nodes} onChange={e=>setForm({...form,nodes:parseInt(e.target.value)||3})} min="1" max="100" /></div>
      </div>
    </form>
  );
}
