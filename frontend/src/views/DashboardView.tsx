import { useStore } from '../store';
import { operationsTable, statusPill, card, empty } from './common';
import { Formatters } from '../utils/format';

export function DashboardView({ mode }: { mode?: 'overview'|'activity'|'operations' } = {}) {
  const { inventory, operations, vms, buckets, networks, datasets, models, runServices, serviceAccounts, simulator } = useStore();
  const c = inventory?.counts || {};
  const sim = simulator;
  const simCounts = sim?.counts || {};
  const simAgent = sim?.agent || {};

  if (mode === 'activity') {
    return operations.length ? operationsTable(operations.slice(0,25)) : empty('timeline','No activity','Operations will appear as you create resources.');
  }
  if (mode === 'operations') {
    return operations.length ? operationsTable(operations) : empty('history','No operations','Operations processed by the host agent appear here.');
  }

  const cards = [
    card('Compute instances', c.instances ?? vms.length, 'dns', `${c.instancesRunning ?? 0} running`),
    card('GKE clusters', c.gkeClusters ?? clusters.length, 'hub'),
    card('Storage buckets', c.buckets ?? buckets.length, 'folder_special'),
    card('VPC networks', c.networks ?? networks.length, 'lan'),
    card('BigQuery datasets', c.bigqueryDatasets ?? datasets.length, 'analytics'),
    card('Vertex AI models', c.vertexModels ?? models.length, 'psychology'),
    card('Cloud Run services', c.cloudRunServices ?? runServices.length, 'rocket_launch'),
    card('Service accounts', c.serviceAccounts ?? serviceAccounts.length, 'badge'),
  ].join('');

  const opsHtml = operations.length ? operationsTable(operations.slice(0,6)) : empty('history','No operations yet','Create a resource and it will appear here.');

  return (
    <div>
      <div className="grid-4">{cards}</div>
      <div style={{marginTop:'24px'}}><h2 className="font-google text-lg mb-2">Recent operations</h2>{opsHtml}</div>
      <div style={{marginTop:'24px',padding:'16px',background:'#e8f0fe',border:'1px solid #d2e3fc',borderRadius:'8px',fontSize:'12px',color:'#3c4043',display:'flex',gap:'8px',alignItems:'flex-start'}}>
        <span className="material-symbols-outlined" style={{color:'#1a73e8',fontSize:'18px'}}>info</span>
        <span>This console reads exclusively from the simulator REST API; a host agent provisions real Podman containers.</span>
      </div>
      {sim && (
        <div style={{marginTop:'24px',padding:'16px',background:'#e6f4ea',border:'1px solid #a8d5ba',borderRadius:'8px',fontSize:'12px',color:'#137333',display:'flex',gap:'8px',alignItems:'flex-start'}}>
          <span className="material-symbols-outlined" style={{color:'#34a853',fontSize:'18px'}}>verified</span>
          <span>Simulator: Agent {simAgent.online?'online':'offline'} {simAgent.paused?'(paused)':''} · Pending {simCounts.pending} · Completed {simCounts.completed} · Resources {simCounts.resources}</span>
        </div>
      )}
    </div>
  );
}