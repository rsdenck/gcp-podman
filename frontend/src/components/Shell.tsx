import { useState, useRef, useEffect } from 'react';
import { useStore } from '../store';
import * as api from '../api';

export function Shell({ onClose }: { onClose: () => void }) {
  const { version, vms, buckets, networks, clusters, datasets, runServices, serviceAccounts, projectId, region } = useStore();
  const [input, setInput] = useState('');
  const [history, setHistory] = useState<string[]>([]);
  const outputRef = useRef<HTMLDivElement>(null);

  const print = (html: string) => setHistory(h => [...h, html]);
  const echo = (cmd: string) => print(`<div><span style="color:#4ade80">${projectId()}@cloudshell:~$</span> <span style="color:#fff">${escapeHtml(cmd)}</span></div>`);
  const pre = (text: string) => `<pre style="color:#bbb;white-space:pre-wrap;font-family:inherit">${escapeHtml(text)}</pre>`;

  const scrollDown = () => { if (outputRef.current) outputRef.current.scrollTop = outputRef.current.scrollHeight; };
  useEffect(scrollDown, [history]);

  const run = async (cmd: string) => {
    echo(cmd);
    const tokens = tokenize(cmd);
    if (!tokens.length) return;
    const base = tokens[0];
    const args = parseFlags(tokens.slice(1));

    try {
      if (cmd === 'clear') { setHistory([]); return; }
      if (base === 'echo') { print(pre(tokens.slice(1).join(' '))); return; }
      if (base === 'pwd') { print(pre('/home/' + projectId())); return; }
      if (base === 'whoami') { print(pre('rsdenck@' + projectId())); return; }
      if (base === 'date') { print(pre(new Date().toString())); return; }
      if (cmd === 'help') {
        print(pre([
          'Simulator Cloud Shell — commands execute against the live REST API.',
          '',
          'gcloud config list',
          'gcloud projects list',
          'gcloud services list',
          'gcloud compute instances list|describe|create|delete|start|stop [NAME] [--zone=Z] [--machine-type=M] [--image=I]',
          'gcloud compute networks list|create|delete [NAME] [--subnet=CIDR]',
          'gcloud compute firewall-rules list|create|delete [NAME] [--network=N] [--allow=tcp:80]',
          'gcloud container clusters list|create|delete [NAME] [--region=R] [--num-nodes=N]',
          'gcloud storage buckets list|create|delete [gs://NAME]  (aliases: gsutil ls|mb|rb)',
          'gcloud run services list|deploy|delete [NAME] [--image=I]',
          'gcloud iam service-accounts list|create|delete [ID|EMAIL]',
          'bq ls | bq mk DATASET | bq rm DATASET',
          'kubectl get clusters|pods|services',
          'gcloud <group> <resource> list|create|delete [NAME]   (any catalog product)',
          'curl /health',
          'clear | help'
        ].join('\n'))); return;
      }

      if (cmd === 'curl /health' || cmd === 'curl health') {
        const d = await api.api('/health'); print(pre(JSON.stringify(d, null, 2))); return;
      }

      // gcloud commands
      if (base === 'gcloud') {
        const g = tokens[1]; const grp = tokens[2] || ''; const act = tokens[3] || 'list';
        const isList = act === 'list' || act === 'ls';
        if (g === 'config' && grp === 'list') {
          print(pre(table(['SECTION','PROPERTY','VALUE'],[
            ['core','project',projectId()],
            ['compute','region',region()],
            ['compute','zone',region()+'-a'],
            ['auth','account','rsdenck@simulator'],
            ['api_endpoint_overrides','compute',window.location.origin+'/']
          ]))); return;
        }
        if (g === 'projects' && isList) { const d = await api.api('/cloudresourcemanager/v1/projects'); print(pre(table(['PROJECT_ID','NAME','PROJECT_NUMBER'],(d.projects||[]).map(p=>[p.projectId,p.displayName,p.projectNumber])))); return; }
        if (g === 'services' && isList) { const d = await api.api('/api/v1/services'); print(pre(table(['NAME','CATEGORY','STATUS'],d.map((s:any)=>[s.id,s.category,'ENABLED'])))); return; }
        if (g === 'compute' && grp === 'instances') {
          if (isList) { const d = await api.api('/compute/v1/projects/'+projectId()+'/aggregated/instances'); const out: any[] = []; Object.entries(d.items||{}).forEach(([z,g])=>(g.instances||[]).forEach((i:any)=>{const net=(i.networkInterfaces||[])[0]||{};out.push({name:i.name,zone:z,machine:(i.machineType||'').split('/').pop(),internal:net.networkIP||'-',external:(net.accessConfigs||[{}])[0]?.natIP||'-',status:i.status});})); print(pre(out.length?table(['NAME','ZONE','MACHINE_TYPE','INTERNAL_IP','EXTERNAL_IP','STATUS'],out.map(r=>[r.name,r.zone,r.machine,r.internal,r.external,r.status])):'Listed 0 items.')); return; }
        if (g === 'compute' && grp === 'networks') {
          if (isList) { const d = await api.api('/compute/v1/projects/'+projectId()+'/global/networks'); print(pre(d.items?.length?table(['NAME','SUBNET','MODE'],d.items.map((n:any)=>[n.name,n.subnet||'-',n.autoCreateSubnetworks?'auto':'custom'])):'Listed 0 items.')); return; }
        }
        if (g === 'compute' && grp === 'firewall-rules') {
          if (isList) { const d = await api.api('/api/v1/resources/firewalls'); print(pre((d.items||[]).length?table(['NAME','NETWORK','DIRECTION','ALLOW'],d.items.map((r:any)=>[r.name,r.network||'-',r.direction||'-',r.allow||'-'])):'Listed 0 items.')); return; }
        }
        if (g === 'container' && grp === 'clusters') {
          if (isList) { const d = await api.api('/container/v1/projects/'+projectId()+'/locations/'+region()+'/clusters'); print(pre(d.clusters?.length?table(['NAME','LOCATION','NODES','STATUS'],d.clusters.map((x:any)=>[x.name,x.location,x.currentNodeCount??'-',x.status])):'Listed 0 items.')); return; }
        }
        if (g === 'storage' && grp === 'buckets') {
          if (isList) { const d = await api.api('/storage/v1/b'); print(pre(d.items?.map((b:any)=>`gs://${b.name}/`).join('\n')||'No buckets.')); return; }
        }
        if (g === 'run' && grp === 'services') {
          if (isList) { const d = await api.api('/v2/projects/'+projectId()+'/locations/'+region()+'/services'); print(pre(d.services?.length?table(['SERVICE','URL','STATE'],d.services.map((s:any)=>[(s.name||'').split('/').pop(),s.uri||'-',s.state])):'Listed 0 items.')); return; }
        }
        if (g === 'iam' && grp === 'service-accounts') {
          if (isList) { const d = await api.api('/iam/v1/projects/'+projectId()+'/serviceAccounts'); print(pre(d.accounts?.length?table(['EMAIL','DISPLAY_NAME','DISABLED'],d.accounts.map((a:any)=>[a.email,a.displayName,a.disabled?'True':'False'])):'Listed 0 items.')); return; }
        }
        // generic
        if (g && grp) {
          const kind = `${g}-${grp}`;
          const d = await api.api(`/api/v1/resources/${kind}`);
          if (isList) { print(pre((d.items||[]).length?table(['NAME','STATUS','CREATED'],d.items.map((r:any)=>[r.name,r.status||'-',(r.created||'').slice(0,19)])):'Listed 0 items.')); return; }
        }
        print(pre(`Command not recognized: ${cmd}\nType 'help'.`)); return;
      }

      if (base === 'gsutil') {
        const sub = tokens[1] || 'ls';
        if (sub === 'ls') { const d = await api.api('/storage/v1/b'); print(pre(d.items?.map((b:any)=>`gs://${b.name}/`).join('\n')||'No buckets.')); return; }
        if (sub === 'mb') { const n = stripGs(tokens[2]); await api.api('/storage/v1/b',{method:'POST',body:JSON.stringify({name:n,location:'US'})}); print(pre(`Creating gs://${n}/...\nBucket gs://${n}/ created.`)); return; }
        if (sub === 'rb') { const n = stripGs(tokens[2]); await api.api('/storage/v1/b/'+n,{method:'DELETE'}); print(pre(`Removing gs://${n}/...\nBucket gs://${n}/ removed.`)); return; }
      }
      if (base === 'bq') {
        const sub = tokens[1] || 'ls';
        const d = await api.api('/bigquery/v2/projects/'+projectId()+'/datasets');
        if (sub === 'ls') { print(pre(d.datasets?.length?table(['dataset'],d.datasets.map((x:any)=>[x.datasetReference.datasetId])):'No datasets.')); return; }
        if (sub === 'mk') { const ds = tokens[2]; await api.api('/bigquery/v2/projects/'+projectId()+'/datasets',{method:'POST',body:JSON.stringify({datasetReference:{datasetId:ds},location:'US'})}); print(pre(`Dataset '${projectId()}:${ds}' created.`)); return; }
        if (sub === 'rm') { const ds = tokens[2]; await api.api('/bigquery/v2/projects/'+projectId()+'/datasets/'+ds,{method:'DELETE'}); print(pre(`Dataset '${projectId()}:${ds}' removed.`)); return; }
      }
      if (base === 'kubectl') {
        const what = tokens[2] || tokens[1] || 'pods';
        if (what === 'clusters' || what === 'cluster') { const d = await api.api('/container/v1/projects/'+projectId()+'/locations/'+region()+'/clusters'); print(pre(d.clusters?.length?table(['NAME','LOCATION','NODES','STATUS'],d.clusters.map((x:any)=>[x.name,x.location,x.currentNodeCount??'-',x.status])):'No clusters.')); return; }
        const kind = what==='pods'?'gke-workloads':'gke-services';
        const d = await api.api(`/api/v1/resources/${kind}`);
        print(pre((d.items||[]).length?table(['NAME','STATUS','CREATED'],d.items.map((r:any)=>[r.name,r.status||'-',(r.created||'').slice(0,19)])):`No resources (${kind}).`)); return;
      }
      print(pre(`Command not found: ${base}. Type 'help'.`));
    } } catch (e: any) { print(pre('ERROR: ' + e.message)); }
  };

  const handleSubmit = (e: React.FormEvent) => { e.preventDefault(); if (input.trim()) { run(input.trim()); setInput(''); } };
  const handleKey = (e: React.KeyboardEvent) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSubmit(e as any); } };

  return (
    <div className="shell-drawer" role="dialog" aria-label="Cloud Shell">
      <div className="shell-header">
        <div className="flex items-center gap-2 text-sm"><span className="material-symbols-outlined text-[18px]" style={{color:'#34a853'}}>terminal</span><span className="font-google">Cloud Shell</span><span style={{fontSize:'11px',color:'#888'}}>· live simulator API</span></div>
        <button className="btn-icon" onClick={onClose} aria-label="Close"><span className="material-symbols-outlined">close</span></button>
      </div>
      <div className="shell-output" ref={outputRef} dangerouslySetInnerHTML={{__html: history.join('')}} />
      <form onSubmit={handleSubmit} style={{display:'flex',padding:'8px 16px',background:'#171717',borderTop:'1px solid #3c4043'}}>
        <span className="shell-prompt" style={{fontSize:'12px',fontFamily:'inherit',marginRight:'8px'}}>{projectId()}@cloudshell:~$</span>
        <input className="shell-input" value={input} onChange={e=>setInput(e.target.value)} onKeyDown={handleKey} placeholder="type 'help'" autoFocus />
      </form>
    </div>
  );
}

function tokenize(s: string) {
  const out: string[] = []; const re = /"([^"]*)"|'([^']*)'|(\S+)/g; let m: RegExpExecArray | null;
  while ((m = re.exec(s))) out.push(m[1] ?? m[2] ?? m[3]);
  return out;
}
function parseFlags(tokens: string[]) {
  const pos: string[] = []; const flags: Record<string,string|true> = {};
  for (let i=0;i<tokens.length;i++) {
    const t = tokens[i];
    if (t.startsWith('--')) {
      const [k, ...rest] = t.slice(2).split('=');
      if (rest.length) flags[k] = rest.join('=');
      else if (tokens[i+1] && !tokens[i+1].startsWith('--')) flags[k] = tokens[++i];
      else flags[k] = true;
    } else pos.push(t);
  }
  return { pos, flags };
}
function stripGs(name: string) { return (name||'').replace(/^gs:\/\//,'').replace(/\/$/,''); }
function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => {
    if (c === '&') return '&';
    if (c === '<') return '<';
    if (c === '>') return '>';
    if (c === '"') return '"';
    if (c === "'") return "'";
    return c;
  });
}
function table(headers: string[], rows: string[][]) {
  const widths = headers.map((h,i)=>Math.max(h.length,...rows.map(r=>(r[i]||'').length)));
  const line = (r: string[]) => r.map((c,i)=>(c||'').padEnd(widths[i])).join('  ');
  return line(headers) + '\n' + rows.map(line).join('\n');
}