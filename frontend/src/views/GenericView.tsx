import { useStore } from '../store';
import { table, iconBtn, esc, fmtCell, empty, statusPill } from '../utils/format';
import { useModal } from '../components/Modal'
import { toast } from '../components/Toast';
import { api } from '../api';
import { useState } from 'react';
import type { TabDef } from '../types';

export function GenericView({ tab }: { tab: TabDef }) {
  const { resources, loadKind, refreshAll } = useStore();
  const items = resources[tab.kind || ''] || [];
  const { openModal } = useModal();

  const create = async () => {
    openModal({ title: tab.actionLabel || 'Create resource', submitLabel: 'Create', children: <GenericForm fields={tab.fields || []} onSubmit={async (data) => { await api(`/api/v1/resources/${tab.kind}`,{method:'POST',body:JSON.stringify(data)}); toast('Created: '+data.name); await loadKind(tab.kind!); }} /> });
  };
  const del = async (name: string) => { if (!confirm(`Delete ${name}?`)) return; await api(`/api/v1/resources/${tab.kind}/${encodeURIComponent(name)}`,{method:'DELETE'}); toast('Deleted'); await loadKind(tab.kind!); };

  if (!items.length) {
    const emptyTitle = `No ${tab.label.toLowerCase()}`;
    const emptyHint = `Click "${tab.actionLabel}" to create one. Stored by the simulator API.`;
    return <div dangerouslySetInnerHTML={{__html: empty('inbox', emptyTitle, emptyHint)}} />;
  }

  return (
    <>
      <div dangerouslySetInnerHTML={{__html: table(
        tab.cols?.map(([h])=>h).concat('').filter(Boolean) || ['Name','Status','Created',''],
        items.map(it => {
          const cells = tab.cols?.map(([,key])=>fmtCell(key, it[key])) || ['name','status','created'].map(key=>fmtCell(key, it[key]));
          const action = `<div class="flex justify-end">${iconBtn('generic-delete','Delete','delete',{'data-kind':tab.kind||'','data-name':it.name})}</div>`;
          cells.push(action);
          return cells;
        })
      )}} />
      <button className="btn btn-primary" style={{marginTop:'16px'}} onClick={create}>
        <span className="material-symbols-outlined">add</span> {tab.actionLabel || 'Create'}
      </button>
    </>
  );
}

function GenericForm({ fields, onSubmit }: { fields: any[]; onSubmit: (data: Record<string,any>)=>Promise<void> }) {
  const [form, setForm] = useState<Record<string,any>>({});
  return (
    <form onSubmit={e=>{e.preventDefault();onSubmit(form);}}>
      <div style={{display:'flex',flexDirection:'column',gap:'16px'}}>
        {fields.map(f => (
          <div key={f.id}>
            <label className="block text-xs font-medium mb-1">{f.label}</label>
            {f.type === 'select' ? (
              <select value={form[f.id]||''} onChange={e=>setForm({...form,[f.id]:e.target.value})} style={{width:'100%',padding:'8px 12px',border:'1px solid #dadce0',borderRadius:'4px'}}>
                {(f.options||[]).map((o:string)=><option key={o} value={o}>{o}</option>)}
              </select>
            ) : f.type === 'number' ? (
              <input type="number" value={form[f.id]||''} onChange={e=>setForm({...form,[f.id]:parseFloat(e.target.value)})} style={{width:'100%',padding:'8px 12px',border:'1px solid #dadce0',borderRadius:'4px'}} />
            ) : (
              <input type="text" value={form[f.id]||''} onChange={e=>setForm({...form,[f.id]:e.target.value})} placeholder={f.label} style={{width:'100%',padding:'8px 12px',border:'1px solid #dadce0',borderRadius:'4px'}} />
            )}
          </div>
        ))}
      </div>
    </form>
  );
}