import type { TabDef, FieldDef, Service } from './types';

export const TABS: Record<string, TabDef[]> = {
  dashboard: [
    { id: 'overview', label: 'Dashboard', view: 'dashboard' },
    { id: 'activity', label: 'Activity', view: 'activity' },
    { id: 'operations', label: 'Operations', view: 'operations' }
  ],
  compute: [
    { id: 'vms', label: 'VM Instances', view: 'compute', action: 'create-compute', actionLabel: 'Create instance' },
    { id: 'templates', label: 'Instance Templates', kind: 'compute-instance-templates', actionLabel: 'Create template',
      cols: [['Name','name'],['Machine type','machineType'],['Image','image'],['Created','created']],
      fields: [{id:'name',label:'Name',type:'text'},{id:'machineType',label:'Machine type',type:'select',options:['e2-micro','e2-small','e2-medium','e2-standard-2','e2-standard-4','n2-standard-2']},{id:'image',label:'Image',type:'select',options:['debian:12','ubuntu:22.04','rockylinux:9','alpine:3.20']}] },
    { id: 'images', label: 'Machine Images', kind: 'compute-machine-images', actionLabel: 'Create image',
      cols: [['Name','name'],['Source','source'],['Created','created']],
      fields: [{id:'name',label:'Name',type:'text'},{id:'source',label:'Source disk / template',type:'text'}] },
    { id: 'disks', label: 'Disks & Snapshots', kind: 'compute-disks', actionLabel: 'Create disk',
      cols: [['Name','name'],['Size (GB)','sizeGb'],['Type','type'],['Zone','zone'],['Created','created']],
      fields: [{id:'name',label:'Name',type:'text'},{id:'sizeGb',label:'Size (GB)',type:'number'},{id:'type',label:'Type',type:'select',options:['pd-standard','pd-balanced','pd-ssd','pd-extreme']},{id:'zone',label:'Zone',type:'select',options:['us-central1-a','us-central1-b','us-central1-c','us-east1-b','us-east1-c','europe-west1-b','southamerica-east1-a']}] }
  ],
  gke: [
    { id: 'clusters', label: 'Clusters', view: 'gke', action: 'create-cluster', actionLabel: 'Create cluster' },
    { id: 'workloads', label: 'Workloads', view: 'gke-workloads', action: 'create-workload', actionLabel: 'Deploy' },
    { id: 'services', label: 'Services & Ingress', view: 'gke-services', action: 'create-service', actionLabel: 'Create service' },
    { id: 'config', label: 'Config', view: 'gke-config', action: 'create-config', actionLabel: 'Create' },
    { id: 'storage', label: 'Storage', view: 'gke-storage', action: 'create-pvc', actionLabel: 'Create PVC' },
    { id: 'network', label: 'Network', view: 'gke-network', action: 'create-ingress', actionLabel: 'Create Ingress' },
    { id: 'security', label: 'Security', view: 'gke-security', action: 'create-policy', actionLabel: 'Create policy' },
    { id: 'nodepools', label: 'Node pools', view: 'gke-nodepools', action: 'create-nodepool', actionLabel: 'Create node pool' },
    { id: 'backup', label: 'Backup for GKE', view: 'gke-backup', action: 'create-backup-plan', actionLabel: 'Create backup plan' },
    { id: 'fleet', label: 'Fleet Management', view: 'gke-fleet', action: 'register-membership', actionLabel: 'Register membership' },
    { id: 'configsync', label: 'Config Sync', view: 'gke-configsync', action: 'create-config-sync', actionLabel: 'Configure Config Sync' },
    { id: 'releases', label: 'Release channels', view: 'gke-releases' },
    { id: 'monitoring', label: 'Observability', view: 'gke-monitoring' },
    { id: 'autopilot', label: 'Autopilot', view: 'gke-autopilot' },
    { id: 'marketplace', label: 'Marketplace', view: 'gke-marketplace', action: 'deploy-app', actionLabel: 'Deploy app' },
    { id: 'helm', label: 'Helm releases', view: 'gke-helm', action: 'install-helm', actionLabel: 'Install Helm chart' },
    { id: 'upgrades', label: 'Upgrades', view: 'gke-upgrades' },
    { id: 'nodes', label: 'Nodes', view: 'gke-nodes' },
    { id: 'logs', label: 'Logs', view: 'gke-logs' },
  ],
  cloudrun: [
    { id: 'services', label: 'Services', view: 'run', action: 'create-run', actionLabel: 'Deploy service' },
    { id: 'jobs', label: 'Jobs', kind: 'run-jobs', actionLabel: 'Create job',
      cols: [['Name','name'],['Image','image'],['Schedule','schedule'],['Created','created']],
      fields: [{id:'name',label:'Name',type:'text'},{id:'image',label:'Image',type:'text'},{id:'schedule',label:'Schedule (cron)',type:'text'}] },
    { id: 'workers', label: 'Worker Pools', kind: 'run-worker-pools', actionLabel: 'Create worker pool',
      cols: [['Name','name'],['Size','size'],['Machine type','machineType'],['Created','created']],
      fields: [{id:'name',label:'Name',type:'text'},{id:'size',label:'Size',type:'number'},{id:'machineType',label:'Machine type',type:'select',options:['e2-micro','e2-small','e2-medium','e2-standard-2','e2-standard-4','n2-standard-2']}] },
    { id: 'integrations', label: 'Integrations', kind: 'run-integrations', actionLabel: 'Add integration',
      cols: [['Name','name'],['Type','type'],['Created','created']],
      fields: [{id:'name',label:'Name',type:'text'},{id:'type',label:'Type',type:'select',options:['Pub/Sub','Eventarc','Workflows','API Gateway']}] }
  ],
  storage: [
    { id: 'buckets', label: 'Buckets', view: 'storage', action: 'create-bucket', actionLabel: 'Create bucket' },
    { id: 'transfers', label: 'Transfer Service', kind: 'storage-transfers', actionLabel: 'Create transfer',
      cols: [['Name','name'],['Source','source'],['Destination','destination'],['Schedule','schedule']],
      fields: [{id:'name',label:'Name',type:'text'},{id:'source',label:'Source',type:'text'},{id:'destination',label:'Destination bucket',type:'text'},{id:'schedule',label:'Schedule',type:'text'}] },
    { id: 'insights', label: 'Storage Insights', kind: 'storage-insights', actionLabel: 'Create insight',
      cols: [['Name','name'],['Bucket','bucket'],['Finding','finding'],['Created','created']],
      fields: [{id:'name',label:'Name',type:'text'},{id:'bucket',label:'Bucket',type:'text'},{id:'finding',label:'Finding',type:'text'}] },
    { id: 'hmac', label: 'HMAC Keys', kind: 'hmac-keys', actionLabel: 'Create HMAC key',
      cols: [['Name','name'],['Service account','serviceAccount'],['Created','created']],
      fields: [{id:'name',label:'Name',type:'text'},{id:'serviceAccount',label:'Service account',type:'text'}] }
  ],
  bigquery: [
    { id: 'studio', label: 'BigQuery Studio', view: 'bigquery', action: 'create-dataset', actionLabel: 'Create dataset' },
    { id: 'transfers', label: 'Data Transfers', kind: 'bigquery-transfers', actionLabel: 'Create transfer',
      cols: [['Name','name'],['Dataset','dataset'],['Schedule','schedule'],['Created','created']],
      fields: [{id:'name',label:'Name',type:'text'},{id:'dataset',label:'Dataset',type:'text'},{id:'schedule',label:'Schedule',type:'text'}] },
    { id: 'scheduled', label: 'Scheduled Queries', kind: 'bigquery-scheduled-queries', actionLabel: 'Schedule query',
      cols: [['Name','name'],['Dataset','dataset'],['Query','query'],['Schedule','schedule']],
      fields: [{id:'name',label:'Name',type:'text'},{id:'dataset',label:'Dataset',type:'text'},{id:'query',label:'SQL query',type:'text'},{id:'schedule',label:'Schedule',type:'text'}] },
    { id: 'capacity', label: 'Capacity Management', kind: 'bigquery-capacity', actionLabel: 'Purchase capacity',
      cols: [['Name','name'],['Slots','slots'],['Commitment','commitment'],['Created','created']],
      fields: [{id:'name',label:'Name',type:'text'},{id:'slots',label:'Slots',type:'number'},{id:'commitment',label:'Commitment',type:'select',options:['NONE','MONTHLY','ANNUAL']}] }
  ],
  vertexai: [
    { id: 'models', label: 'Model Garden', view: 'vertex', action: 'create-model', actionLabel: 'Register model' },
    { id: 'studio', label: 'Vertex AI Studio', kind: 'vertex-notebooks', actionLabel: 'Create notebook',
      cols: [['Name','name'],['Runtime','runtime'],['Created','created']],
      fields: [{id:'name',label:'Name',type:'text'},{id:'runtime',label:'Runtime',type:'select',options:['Python 3.11','PyTorch 2.3','TensorFlow 2.16']}] },
    { id: 'agents', label: 'Agent Builder', kind: 'vertex-agents', actionLabel: 'Create agent',
      cols: [['Name','name'],['Model','model'],['Created','created']],
      fields: [{id:'name',label:'Name',type:'text'},{id:'model',label:'Model',type:'text'}] },
    { id: 'prediction', label: 'Online Prediction', kind: 'vertex-endpoints', actionLabel: 'Create endpoint',
      cols: [['Name','name'],['Model','model'],['Status','status'],['Created','created']],
      fields: [{id:'name',label:'Name',type:'text'},{id:'model',label:'Model',type:'text'}] },
    { id: 'pipelines', label: 'Pipelines', kind: 'vertex-pipelines', actionLabel: 'Create pipeline',
      cols: [['Name','name'],['Template','template'],['Status','status'],['Created','created']],
      fields: [{id:'name',label:'Name',type:'text'},{id:'template',label:'Template',type:'text'}] }
  ],
  vpc: [
    { id: 'networks', label: 'VPC Networks', view: 'vpc', action: 'create-network', actionLabel: 'Create VPC network' },
    { id: 'firewalls', label: 'Firewall Policies', kind: 'firewalls', actionLabel: 'Create firewall rule',
      cols: [['Name','name'],['Network','network'],['Direction','direction'],['Priority','priority'],['Allow','allow']],
      fields: [{id:'name',label:'Name',type:'text'},{id:'network',label:'Network',type:'text'},{id:'direction',label:'Direction',type:'select',options:['INGRESS','EGRESS']},{id:'priority',label:'Priority',type:'number'},{id:'allow',label:'Allow (tcp:80,tcp:443)',type:'text'}] },
    { id: 'addresses', label: 'IP Addresses', kind: 'addresses', actionLabel: 'Reserve IP address',
      cols: [['Name','name'],['Address','address'],['Type','type'],['Region','region']],
      fields: [{id:'name',label:'Name',type:'text'},{id:'address',label:'Address',type:'text'},{id:'type',label:'Type',type:'select',options:['INTERNAL','EXTERNAL']},{id:'region',label:'Region',type:'select',options:['us-central1','us-east1','europe-west1','southamerica-east1']}] },
    { id: 'routes', label: 'Routes', kind: 'routes', actionLabel: 'Create route',
      cols: [['Name','name'],['Network','network'],['Dest range','destRange'],['Next hop','nextHop']],
      fields: [{id:'name',label:'Name',type:'text'},{id:'network',label:'Network',type:'text'},{id:'destRange',label:'Destination range',type:'text'},{id:'nextHop',label:'Next hop',type:'text'}] },
    { id: 'nat', label: 'Cloud NAT', kind: 'cloud-nat', actionLabel: 'Create NAT gateway',
      cols: [['Name','name'],['Network','network'],['Region','region'],['IP allocation','ipAllocation']],
      fields: [{id:'name',label:'Name',type:'text'},{id:'network',label:'Network',type:'text'},{id:'region',label:'Region',type:'select',options:['us-central1','us-east1','europe-west1','southamerica-east1']},{id:'ipAllocation',label:'IP allocation',type:'select',options:['AUTO_ONLY','MANUAL_ONLY']}] }
  ],
  iam: [
    { id: 'bindings', label: 'IAM', kind: 'iam-bindings', actionLabel: 'Grant access',
      cols: [['Name','name'],['Role','role'],['Member','member'],['Created','created']],
      fields: [{id:'name',label:'Name',type:'text'},{id:'role',label:'Role',type:'text'},{id:'member',label:'Member',type:'text'}] },
    { id: 'accounts', label: 'Service Accounts', view: 'iam', action: 'create-sa', actionLabel: 'Create service account' },
    { id: 'orgpolicies', label: 'Organization Policies', kind: 'org-policies', actionLabel: 'Add policy',
      cols: [['Name','name'],['Constraint','constraint'],['Enforcement','enforcement']],
      fields: [{id:'name',label:'Name',type:'text'},{id:'constraint',label:'Constraint',type:'text'},{id:'enforcement',label:'Enforcement',type:'select',options:['ENFORCED','NOT_ENFORCED']}] },
    { id: 'audit', label: 'Audit Logs', kind: 'audit-logs', actionLabel: 'Create log config',
      cols: [['Name','name'],['Service','service'],['Log type','logType'],['Created','created']],
      fields: [{id:'name',label:'Name',type:'text'},{id:'service',label:'Service',type:'text'},{id:'logType',label:'Log type',type:'select',options:['ADMIN_READ','DATA_READ','DATA_WRITE']}] }
  ],
  billing: [
    { id: 'overview', label: 'Overview', view: 'billingoverview', action: 'create-budget', actionLabel: 'Create budget' },
    { id: 'costs', label: 'Cost Table', view: 'costtable' },
    { id: 'budgets', label: 'Budgets & Alerts', view: 'budgets', action: 'create-budget', actionLabel: 'Create budget' },
    { id: 'calculator', label: 'Pricing Calculator', view: 'pricing' }
  ],
  simulator: [
    { id: 'overview', label: 'Overview', view: 'simulatoroverview' },
    { id: 'agent', label: 'Agent Control', view: 'simulatoragent' },
    { id: 'logs', label: 'Logs', view: 'simulatorlogs' }
  ]
};

export function slug(s: string) { return s.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,''); }

export function tabsFor(id: string, services: Service[]): TabDef[] {
  if (TABS[id]) return TABS[id];
  const svc = services.find(s => s.id === id);
  if (!svc) return TABS.dashboard;
  return (svc.subLinks || ['Overview']).map((label, i) => ({
    id: slug(label) || `tab-${i}`,
    label,
    kind: `${id}-${slug(label)}`,
    actionLabel: `Create ${label.replace(/s$/, '')}`,
    cols: [['Name','name'],['Status','status'],['Created','created']],
    fields: [{id:'name',label:'Name',type:'text'}]
  }));
}

export const OPTION_SOURCES: Record<string, () => string[]> = {
  machineTypes: () => ['e2-micro','e2-small','e2-medium','e2-standard-2','e2-standard-4','n2-standard-2'],
  images: () => ['debian:12','ubuntu:22.04','rockylinux:9','alpine:3.20'],
  zones: () => ['us-central1-a','us-central1-b','us-central1-c','us-east1-b','us-east1-c','europe-west1-b','southamerica-east1-a'],
  regions: () => ['us-central1','us-east1','europe-west1','southamerica-east1'],
  diskTypes: () => ['pd-standard','pd-balanced','pd-ssd','pd-extreme']
};