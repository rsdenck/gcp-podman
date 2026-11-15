import { useStore } from '../store';
import { table, card, empty, esc, statusPill, iconBtn } from '../utils/format';
import { useModal } from '../components/Modal'
import { toast } from '../components/Toast';
import { api } from '../api';
import { useState } from 'react';

const COST_RATES = { instances: 24.0, gkeClusters: 73.0, buckets: 0.02, networks: 0.0, bigqueryDatasets: 0.0, vertexModels: 0.0, cloudRunServices: 0.0, serviceAccounts: 0.0 };

export function BillingView({ mode }: { mode?: 'overview'|'costs'|'budgets'|'pricing' } = {}) {
  const { budgets, inventory, refreshAll } = useStore();
  const { openModal } = useModal();
  const c = inventory?.counts || {};

  if (mode === 'overview') {
    return (
      <div>
        <div className="grid-4">
          {card('Billing account','linked','credit_card','billingEnabled = true')}
          {card('Running VMs', c.instancesRunning ?? 0,'dns')}
          {card('Buckets', c.buckets ?? 0,'folder_special')}
          {card('Datasets', c.bigqueryDatasets ?? 0,'analytics')}
        </div>
        <div style={{marginTop:'24px'}}><h2 className="font-google text-lg mb-2">Budgets</h2>{budgets.length?table(['Budget','Amount','Threshold','Created',''], budgets.map(b => {
          const action = `<div class="flex justify-end">${iconBtn('budget-delete','Delete','delete',{'data-name':b.name})}</div>`;
          return [`<span class="font-medium">${esc(b.name)}</span>`, `${esc(b.amount)} ${esc(b.currency||'USD')}`, `${Math.round((b.threshold||0)*100)}%`, esc(String(b.created||'').slice(0,19)), action];
        })):empty('payments','No budgets','Create a budget to track spend thresholds.')}</div>
        <button className="btn btn-primary" style={{marginTop:'16px'}} onClick={createBudget}><span className="material-symbols-outlined">add</span> Create budget</button>
      </div>
    );
  }
  if (mode === 'costs') {
    const rows = Object.entries(COST_RATES).map(([k, rate]) => { const qty = c[k] || 0; return [k, qty, `$${rate.toFixed(2)}`, `$${(qty * rate).toFixed(2)}`]; });
    const total = rows.reduce((sum, r) => sum + parseFloat(r[3].slice(1)), 0);
    return (
      <div>
        <div style={{fontSize:'12px',color:'#5f6368',marginBottom:'12px'}}>Estimated monthly cost derived from live resource counts (simulator rates).</div>
        {table(['Resource','Quantity','Rate / month','Estimate'], rows)}
        <div style={{marginTop:'16px',textAlign:'right'}}><span className="font-google text-lg">Estimated total: $${total.toFixed(2)}</span></div>
      </div>
    );
  }
  if (mode === 'budgets') {
    return budgets.length ? table(['Budget','Amount','Threshold','Created',''], budgets.map(b => {
      const action = `<div class="flex justify-end">${iconBtn('budget-delete','Delete','delete',{'data-name':b.name})}</div>`;
      return [`<span class="font-medium">${esc(b.name)}</span>`, `${esc(b.amount)} ${esc(b.currency||'USD')}`, `${Math.round((b.threshold||0)*100)}%`, esc(String(b.created||'').slice(0,19)), action];
    })) : empty('payments','No budgets','Create a budget to track spend thresholds.');
  }
  // pricing calculator
  const [form, setForm] = useState({ vms: 0, gke: 0, buckets: 0 });
  const calc = () => { const total = form.vms*COST_RATES.instances + form.gke*COST_RATES.gkeClusters + form.buckets*COST_RATES.buckets; setResult(`<div class="card" style="margin-top:16px;background:#e8f0fe;border-color:#d2e3fc">Estimated monthly total: <strong>$${total.toFixed(2)}</strong></div>`); };
  const [result, setResult] = useState('');
  return (
    <div className="card" style={{maxWidth:'480px'}}>
      <div style={{display:'flex',flexDirection:'column',gap:'16px'}}>
        <div><label className="block text-xs font-medium mb-1">Compute instances</label><input type="number" min="0" value={form.vms} onChange={e=>setForm({...form,vms:parseInt(e.target.value)||0})} /></div>
        <div><label className="block text-xs font-medium mb-1">GKE clusters</label><input type="number" min="0" value={form.gke} onChange={e=>setForm({...form,gke:parseInt(e.target.value)||0})} /></div>
        <div><label className="block text-xs font-medium mb-1">Buckets</label><input type="number" min="0" value={form.buckets} onChange={e=>setForm({...form,buckets:parseInt(e.target.value)||0})} /></div>
        <button className="btn btn-primary" onClick={calc}>Calculate estimate</button>
        <div dangerouslySetInnerHTML={{__html: result}} />
      </div>
    </div>
  );
}

const createBudget = async () => {
  const { openModal } = useModal();
  openModal({ title: 'Create a budget', submitLabel: 'Create', children: <CreateBudgetForm onSubmit={async (data) => { await api(`/billing/v1/projects/${data.projectId}/budgets`,{method:'POST',body:JSON.stringify({name:data.name,amount:data.amount,threshold:data.threshold})}); toast('Budget created: '+data.name); await refreshAll(true); }} /> });
};

function CreateBudgetForm({ onSubmit }: { onSubmit: (data: {projectId:string;name:string;amount:number;threshold:number})=>Promise<void> }) {
  const [form, setForm] = useState({ projectId: 'prod-core-infra-4012', name: '', amount: 1000, threshold: 0.8 });
  return (
    <form onSubmit={e=>{e.preventDefault();onSubmit(form);}}>
      <div style={{display:'flex',flexDirection:'column',gap:'16px'}}>
        <div><label className="block text-xs font-medium mb-1">Budget name</label><input value={form.name} onChange={e=>setForm({...form,name:e.target.value})} placeholder="monthly-prod" required /></div>
        <div><label className="block text-xs font-medium mb-1">Amount</label><input type="number" step="0.01" value={form.amount} onChange={e=>setForm({...form,amount:parseFloat(e.target.value)||1000})} /></div>
        <div><label className="block text-xs font-medium mb-1">Alert threshold (0-1)</label><input type="number" step="0.01" min="0" max="1" value={form.threshold} onChange={e=>setForm({...form,threshold:parseFloat(e.target.value)||0.8})} /></div>
      </div>
    </form>
  );
}