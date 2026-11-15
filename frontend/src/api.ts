import type { VersionInfo, Health, Service, Inventory, Operation, VM, Bucket, Network, Cluster, Dataset, Model, RunService, ServiceAccount, Budget, ResourceItem, SimulatorStatus } from './types';

export async function api<T = any>(path: string, opts: RequestInit = {}): Promise<T> {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
    ...opts
  });
  if (!res.ok) {
    let msg = `${res.status} ${res.statusText}`;
    try { const j = await res.json(); msg = j.error?.message || j.error || msg; } catch {}
    throw new Error(msg);
  }
  if (res.status === 204) return {} as T;
  const text = await res.text();
  return text ? JSON.parse(text) : {} as T;
}

export const loadVersion = () => api<VersionInfo>('/api/v1/version');
export const loadHealth = () => api<Health>('/health');
export const loadServices = () => api<Service[]>('/api/v1/services');
export const loadInventory = () => api<Inventory>('/api/v1/inventory');
export const loadOperations = () => api<{ operations: Operation[] }>('/api/v1/operations').then(d => d.operations || []);
export const loadVMs = () => api<{ items: Record<string, { instances: VM[] }> }>(`/compute/v1/projects/${projectId()}/aggregated/instances`).then(d => {
  const out: VM[] = [];
  Object.entries(d.items || {}).forEach(([zone, group]) => (group.instances || []).forEach(i => {
    const net = (i.networkInterfaces || [])[0] || {};
    out.push({ name: i.name, zone, machine: (i.machineType || '').split('/').pop() || '', status: i.status, internalIp: net.networkIP || '', externalIp: (net.accessConfigs || [{}])[0]?.natIP || '', created: i.creationTimestamp || '' });
  }));
  return out;
});
export const loadBuckets = () => api<{ items: Bucket[] }>('/storage/v1/b').then(d => d.items || []);
export const loadNetworks = () => api<{ items: Network[] }>(`/compute/v1/projects/${projectId()}/global/networks`).then(d => d.items || []);
export const loadClusters = () => api<{ clusters: Cluster[] }>(`/container/v1/projects/${projectId()}/locations/${region()}/clusters`).then(d => d.clusters || []);
export const loadDatasets = () => api<{ datasets: Dataset[] }>(`/bigquery/v2/projects/${projectId()}/datasets`).then(d => d.datasets || []);
export const loadModels = () => api<{ models: Model[] }>(`/aiplatform/v1/projects/${projectId()}/locations/${region()}/models`).then(d => d.models || []);
export const loadRunServices = () => api<{ services: RunService[] }>(`/v2/projects/${projectId()}/locations/${region()}/services`).then(d => d.services || []);
export const loadServiceAccounts = () => api<{ accounts: ServiceAccount[] }>(`/iam/v1/projects/${projectId()}/serviceAccounts`).then(d => d.accounts || []);
export const loadBudgets = () => api<{ budgets: Budget[] }>(`/billing/v1/projects/${projectId()}/budgets`).then(d => d.budgets || []);
export const loadSimulator = () => api<SimulatorStatus>('/api/v1/simulator');
export const loadResources = (kind: string) => api<{ items: ResourceItem[] }>(`/api/v1/resources/${kind}`).then(d => d.items || []);

export function projectId() { return (typeof window !== 'undefined' && (window as any).__PROJECT_ID) || 'prod-core-infra-4012'; }
export function region() { return (typeof window !== 'undefined' && (window as any).__REGION) || 'us-central1'; }
export function setProjectInfo(v: VersionInfo) { (window as any).__PROJECT_ID = v.projectId; (window as any).__REGION = v.region; }