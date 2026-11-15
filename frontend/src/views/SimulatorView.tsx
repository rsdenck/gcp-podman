import { useStore } from '../store';
import { card, table, esc, statusPill } from '../utils/format';
import { toast } from '../components/Modal';

export function SimulatorView({ mode }: { mode?: 'overview'|'agent'|'logs' } = {}) {
  const { simulator, refreshAll, simulatorPause, simulatorResume, simulatorRefreshLogs } = useStore();
  const sim = simulator;
  const a = sim?.agent || {};
  const c = sim?.counts || {};
  const sdir = sim?.stateDir || '/var/lib/gcp-sim';

  if (mode === 'overview') {
    return (
      <div>
        <div className="grid-4">
          {card('Host agent', a.online ? 'online' : 'offline', 'smart_toy', a.paused ? 'paused' : (a.online ? 'processing queue' : 'start scripts/gcp-agent.sh'))}
          {card('Pending requests', c.pending ?? 0, 'pending_actions', 'queued for the host agent')}
          {card('Completed requests', c.completed ?? 0, 'task_alt', 'processed by the host agent')}
          {card('Live resources', c.instances ?? 0, 'inventory_2', 'instances + clusters on disk')}
        </div>
        <div style={{marginTop:'24px',display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(200px,1fr))',gap:'16px'}}>
          {card('Operations', c.operations ?? 0, 'history')}
          {card('Generic resources', c.resources ?? 0, 'category')}
        </div>
        <div style={{marginTop:'24px',padding:'16px',background:'#e6f4ea',border:'1px solid #a8d5ba',borderRadius:'8px',fontSize:'12px',color:'#137333',display:'flex',gap:'8px',alignItems:'flex-start'}}>
          <span className="material-symbols-outlined" style={{color:'#34a853',fontSize:'18px'}}>verified</span>
          <span>API e frontend são reais (mock=false). O agente no host converte cada requisição em contêineres/arquivos Podman reais em <code>{esc(sdir)}</code>.</span>
        </div>
        <SimulatorAgentView sim={sim} onPause={simulatorPause} onResume={simulatorResume} />
      </div>
    );
  }
  if (mode === 'agent') {
    return <SimulatorAgentView sim={sim} onPause={simulatorPause} onResume={simulatorResume} />;
  }
  return <SimulatorLogsView sim={sim} onRefresh={simulatorRefreshLogs} />;
}

function SimulatorAgentView({ sim, onPause, onResume }: { sim: any; onPause: ()=>Promise<void>; onResume: ()=>Promise<void> }) {
  const a = sim?.agent || {};
  const last = a.lastSeen ? String(a.lastSeen).replace('T',' ').slice(0,19) : '—';
  const rows = [
    ['Status', a.online ? 'ONLINE' : 'OFFLINE'],
    ['Paused', a.paused ? 'YES' : 'NO'],
    ['Agent PID', a.pid || '—'],
    ['Started', a.started ? String(a.started).replace('T',' ').slice(0,19) : '—'],
    ['Last heartbeat', last],
  ];
  return (
    <div className="card" style={{marginTop:'16px'}}>
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-google text-base">Host agent control loop</h3>
        <div className="flex gap-2">
          <button className="btn btn-secondary" disabled={a.paused} onClick={onPause}><span className="material-symbols-outlined" style={{fontSize:'16px'}}>pause</span> Pause processing</button>
          <button className="btn btn-primary" disabled={!a.paused} onClick={onResume}><span className="material-symbols-outlined" style={{fontSize:'16px'}}>play_arrow</span> Resume processing</button>
        </div>
      </div>
      <div style={{borderTop:'1px solid #f1f3f4',fontSize:'13px'}}>
        {rows.map(([k,v])=>(<div key={k} style={{display:'flex',justifyContent:'space-between',padding:'8px 0',borderBottom:'1px solid #f1f3f4'}}><span style={{color:'#5f6368'}}>{k}</span><code>{v}</code></div>))}
      </div>
      <div style={{marginTop:'16px',fontSize:'11px',color:'#5f6368'}}>
        Start the agent on the host with <code style={{background:'#f1f3f4',padding:'2px 6px',borderRadius:'4px'}}>./scripts/deploy.sh up</code>. Pause/resume here are real: they toggle the agent control file in the shared state volume.
      </div>
    </div>
  );
}

function SimulatorLogsView({ sim, onRefresh }: { sim: any; onRefresh: ()=>Promise<void> }) {
  const sdir = sim?.stateDir || '/var/lib/gcp-sim';
  // logs fetched via refreshAll; we just show placeholder
  return (
    <div className="card" style={{marginTop:'16px',background:'#202124',color:'#ccc'}}>
      <div style={{padding:'8px 16px',borderBottom:'1px solid #3c4043',fontSize:'11px',color:'#888',display:'flex',justifyContent:'space-between'}}>
        <span>{esc(sdir)}/agent.log</span>
        <span>tail 400</span>
      </div>
      <pre style={{padding:'16px',fontSize:'11px',fontFamily:'inherit',whiteSpace:'pre-wrap',maxHeight:'60vh',overflow:'auto',margin:0}}>
{`Simulator logs will appear here after the host agent runs.
Start the agent with ./scripts/deploy.sh up to see live activity.`}
      </pre>
      <button className="btn btn-primary" style={{margin:'16px'}} onClick={onRefresh}><span className="material-symbols-outlined">refresh</span> Refresh logs</button>
    </div>
  );
}