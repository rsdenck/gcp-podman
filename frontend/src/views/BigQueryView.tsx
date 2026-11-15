import { useStore } from '../store';
import { table, iconBtn, statusPill, empty, esc, operationsTable, card } from '../utils/format';
import { useModal } from '../components/Modal'
import { toast } from '../components/Toast';
import { api } from '../api';

export function BigQueryView() {
  const { datasets, loadKind, refreshAll } = useStore();
  const { openModal } = useModal();

  const createDataset = async () => {
    openModal({ title: 'Create a BigQuery dataset', submitLabel: 'Create', children: <CreateDatasetForm onSubmit={async (data) => { await api(`/bigquery/v2/projects/${data.projectId}/datasets`,{method:'POST',body:JSON.stringify({datasetReference:{datasetId:data.datasetId},location:data.location})}); toast('Dataset created: '+data.datasetId); await refreshAll(true); }} /> });
  };
  const deleteDataset = async (datasetId: string) => { if (!confirm(`Delete dataset ${datasetId}?`)) return; await api(`/bigquery/v2/projects/us-central1/datasets/${datasetId}`,{method:'DELETE'}); toast('Dataset deleted'); await refreshAll(true); };

  if (!datasets.length) return <div dangerouslySetInnerHTML={{__html: empty('analytics','No datasets','Create a dataset to start querying with BigQuery.')}} />;

  return (
    <div>
      <div style={{display:'flex',flexWrap:'wrap',gap:'8px',marginBottom:'16px'}}>
        {datasets.map(d => {
          const tablesBtn = iconBtn('dataset-tables','Tables','visibility',{'data-dataset':d.datasetReference.datasetId});
          const deleteBtn = iconBtn('dataset-delete','Delete','delete',{'data-dataset':d.datasetReference.datasetId});
          return (
            <div key={d.datasetReference.datasetId} className="card" style={{flex:'1 1 300px',minWidth:'280px'}}>
              <div className="flex items-center justify-between"><span className="font-medium">{esc(d.datasetReference.datasetId)}</span><span className="text-xs text-[#5f6368]">{esc(d.location)}</span></div>
              <div className="mt-2 flex gap-1">{tablesBtn} {deleteBtn}</div>
            </div>
          );
        })}
      </div>
      <button className="btn btn-primary" style={{marginTop:'16px'}} onClick={createDataset}><span className="material-symbols-outlined">add</span> Create dataset</button>
    </div>
  );
}

function CreateDatasetForm({ onSubmit }: { onSubmit: (data: {projectId:string;datasetId:string;location:string})=>Promise<void> }) {
  const [form, setForm] = useState({ projectId: 'prod-core-infra-4012', datasetId: '', location: 'US' });
  const locs = ['US','EU','us-central1','europe-west1'];
  return (
    <form onSubmit={e=>{e.preventDefault();onSubmit(form);}}>
      <div style={{display:'flex',flexDirection:'column',gap:'16px'}}>
        <div><label className="block text-xs font-medium mb-1">Dataset ID</label><input value={form.datasetId} onChange={e=>setForm({...form,datasetId:e.target.value})} placeholder="analytics_prod" required /></div>
        <div><label className="block text-xs font-medium mb-1">Location</label><select value={form.location} onChange={e=>setForm({...form,location:e.target.value})}>{locs.map(l=><option key={l} value={l}>{l}</option>)}</select></div>
      </div>
    </form>
  );
}
import { useState } from 'react';