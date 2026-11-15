export interface Service {
  id: string;
  name: string;
  category: string;
  icon: string;
  color: string;
  tagline: string;
  subLinks: string[];
}

export interface TabDef {
  id: string;
  label: string;
  view?: string;
  kind?: string;
  action?: string;
  actionLabel?: string;
  cols?: [string, string][];
  fields?: FieldDef[];
}

export interface FieldDef {
  id: string;
  label: string;
  type?: 'text' | 'number' | 'select';
  options?: string[];
}

export interface VersionInfo {
  version: string;
  project: string;
  projectId: string;
  projectNumber: string;
  region: string;
  networkCidr: string;
  zones: string[];
  regions: string[];
  machineTypes: string[];
  images: string[];
  mock: boolean;
}

export interface Health { status: string; version: string; service: string; mock: boolean; }

export interface Project { projectId: string; displayName: string; projectNumber: string; state: string; }

export interface Inventory {
  project: { projectId: string; projectNumber: string; name: string; state: string };
  region: string;
  counts: {
    instances: number;
    instancesRunning: number;
    gkeClusters: number;
    buckets: number;
    networks: number;
    bigqueryDatasets: number;
    vertexModels: number;
    cloudRunServices: number;
    serviceAccounts: number;
    budgets: number;
  };
  mock: boolean;
}

export interface Operation {
  action: string;
  name?: string;
  zone?: string;
  location?: string;
  status?: string;
  created?: string;
}

export interface VM {
  name: string;
  zone: string;
  machine: string;
  status: string;
  internalIp: string;
  externalIp: string;
  created: string;
}

export interface Bucket {
  name: string;
  location: string;
  storageClass: string;
  timeCreated: string;
}

export interface Network {
  name: string;
  subnet?: string;
  autoCreateSubnetworks: boolean;
  created?: string;
}

export interface Cluster {
  name: string;
  location: string;
  currentMasterVersion: string;
  currentNodeCount: number;
  status: string;
}

export interface Dataset {
  datasetReference: { datasetId: string };
  location: string;
}

export interface Model { displayName: string; name: string; state: string; createTime: string; }

export interface RunService {
  name: string;
  uri: string;
  image: string;
  state: string;
}

export interface ServiceAccount { email: string; displayName: string; disabled: boolean; }

export interface Budget { name: string; amount: number; currency: string; threshold: number; created: string; }

export interface ResourceItem { name: string; id: string; status?: string; created?: string; [k: string]: any; }

export interface SimulatorStatus {
  agent: { online: boolean; paused: boolean; pid: string; started: string; lastSeen: string };
  counts: { pending: number; completed: number; instances: number; operations: number; resources: number };
  stateDir: string;
  version: string;
  projectId: string;
  mock: boolean;
}

export type ResourceKind = string;