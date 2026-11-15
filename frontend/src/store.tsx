import { createContext, useContext, useEffect, useReducer, useCallback, ReactNode } from 'react';
import * as api from './api';
import type { VersionInfo, Health, Service, Inventory, Operation, VM, Bucket, Network, Cluster, Dataset, Model, RunService, ServiceAccount, Budget, ResourceItem, SimulatorStatus, TabDef } from './types';
import { TABS, OPTION_SOURCES, tabsFor } from './catalog';

interface State {
  version: VersionInfo | null;
  health: Health | null;
  services: Service[];
  inventory: Inventory | null;
  project: Inventory['project'] | null;
  operations: Operation[];
  vms: VM[];
  buckets: Bucket[];
  networks: Network[];
  clusters: Cluster[];
  datasets: Dataset[];
  models: Model[];
  runServices: RunService[];
  serviceAccounts: ServiceAccount[];
  budgets: Budget[];
  simulator: SimulatorStatus | null;
  resources: Record<string, ResourceItem[]>;
  active: string;
  tab: Record<string, string>;
  search: string;
  loading: boolean;
  error: string | null;
}

const initialState: State = {
  version: null, health: null, services: [], inventory: null, project: null,
  operations: [], vms: [], buckets: [], networks: [], clusters: [], datasets: [],
  models: [], runServices: [], serviceAccounts: [], budgets: [], simulator: null,
  resources: {}, active: 'dashboard', tab: {}, search: '', loading: true, error: null
};

type Action =
  | { type: 'SET_VERSION'; payload: VersionInfo }
  | { type: 'SET_HEALTH'; payload: Health }
  | { type: 'SET_SERVICES'; payload: Service[] }
  | { type: 'SET_INVENTORY'; payload: Inventory }
  | { type: 'SET_OPERATIONS'; payload: Operation[] }
  | { type: 'SET_VMS'; payload: VM[] }
  | { type: 'SET_BUCKETS'; payload: Bucket[] }
  | { type: 'SET_NETWORKS'; payload: Network[] }
  | { type: 'SET_CLUSTERS'; payload: Cluster[] }
  | { type: 'SET_DATASETS'; payload: Dataset[] }
  | { type: 'SET_MODELS'; payload: Model[] }
  | { type: 'SET_RUN_SERVICES'; payload: RunService[] }
  | { type: 'SET_SERVICE_ACCOUNTS'; payload: ServiceAccount[] }
  | { type: 'SET_BUDGETS'; payload: Budget[] }
  | { type: 'SET_SIMULATOR'; payload: SimulatorStatus }
  | { type: 'SET_RESOURCES'; payload: { kind: string; items: ResourceItem[] } }
  | { type: 'SET_ACTIVE'; payload: string }
  | { type: 'SET_TAB'; payload: { service: string; tabId: string } }
  | { type: 'SET_SEARCH'; payload: string }
  | { type: 'SET_LOADING'; payload: boolean }
  | { type: 'SET_ERROR'; payload: string | null };

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'SET_VERSION': return { ...state, version: action.payload, loading: false };
    case 'SET_HEALTH': return { ...state, health: action.payload };
    case 'SET_SERVICES': return { ...state, services: action.payload };
    case 'SET_INVENTORY': return { ...state, inventory: action.payload, project: action.payload?.project || null };
    case 'SET_OPERATIONS': return { ...state, operations: action.payload };
    case 'SET_VMS': return { ...state, vms: action.payload };
    case 'SET_BUCKETS': return { ...state, buckets: action.payload };
    case 'SET_NETWORKS': return { ...state, networks: action.payload };
    case 'SET_CLUSTERS': return { ...state, clusters: action.payload };
    case 'SET_DATASETS': return { ...state, datasets: action.payload };
    case 'SET_MODELS': return { ...state, models: action.payload };
    case 'SET_RUN_SERVICES': return { ...state, runServices: action.payload };
    case 'SET_SERVICE_ACCOUNTS': return { ...state, serviceAccounts: action.payload };
    case 'SET_BUDGETS': return { ...state, budgets: action.payload };
    case 'SET_SIMULATOR': return { ...state, simulator: action.payload };
    case 'SET_RESOURCES': return { ...state, resources: { ...state.resources, [action.payload.kind]: action.payload.items } };
    case 'SET_ACTIVE': return { ...state, active: action.payload };
    case 'SET_TAB': return { ...state, tab: { ...state.tab, [action.payload.service]: action.payload.tabId } };
    case 'SET_SEARCH': return { ...state, search: action.payload };
    case 'SET_LOADING': return { ...state, loading: action.payload };
    case 'SET_ERROR': return { ...state, error: action.payload, loading: false };
    default: return state;
  }
}

interface StoreContextValue extends State {
  refreshAll: (silent?: boolean) => Promise<void>;
  loadKind: (kind: string) => Promise<void>;
  selectService: (id: string) => void;
  selectTab: (serviceId: string, tabId: string) => void;
  setSearch: (q: string) => void;
  simulatorPause: () => Promise<void>;
  simulatorResume: () => Promise<void>;
  simulatorRefreshLogs: () => Promise<void>;
  getTabs: (id: string) => TabDef[];
  currentTab: () => TabDef | null;
}

const StoreContext = createContext<StoreContextValue | null>(null);

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used within StoreProvider');
  return ctx;
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, initialState);

  const refreshAll = useCallback(async (silent = false) => {
    if (!silent) dispatch({ type: 'SET_LOADING', payload: true });
    try {
      const [version, health, services, inventory, operations, vms, buckets, networks, clusters, datasets, models, runServices, serviceAccounts, budgets, simulator] = await Promise.all([
        api.loadVersion().then(v => { api.setProjectInfo(v); return v; }),
        api.loadHealth(),
        api.loadServices(),
        api.loadInventory(),
        api.loadOperations(),
        api.loadVMs(),
        api.loadBuckets(),
        api.loadNetworks(),
        api.loadClusters(),
        api.loadDatasets(),
        api.loadModels(),
        api.loadRunServices(),
        api.loadServiceAccounts(),
        api.loadBudgets(),
        api.loadSimulator()
      ]);
      dispatch({ type: 'SET_VERSION', payload: version });
      dispatch({ type: 'SET_HEALTH', payload: health });
      dispatch({ type: 'SET_SERVICES', payload: services });
      dispatch({ type: 'SET_INVENTORY', payload: inventory });
      dispatch({ type: 'SET_OPERATIONS', payload: operations });
      dispatch({ type: 'SET_VMS', payload: vms });
      dispatch({ type: 'SET_BUCKETS', payload: buckets });
      dispatch({ type: 'SET_NETWORKS', payload: networks });
      dispatch({ type: 'SET_CLUSTERS', payload: clusters });
      dispatch({ type: 'SET_DATASETS', payload: datasets });
      dispatch({ type: 'SET_MODELS', payload: models });
      dispatch({ type: 'SET_RUN_SERVICES', payload: runServices });
      dispatch({ type: 'SET_SERVICE_ACCOUNTS', payload: serviceAccounts });
      dispatch({ type: 'SET_BUDGETS', payload: budgets });
      dispatch({ type: 'SET_SIMULATOR', payload: simulator });
    } catch (e: any) {
      dispatch({ type: 'SET_ERROR', payload: e.message });
    }
  }, []);

  const loadKind = useCallback(async (kind: string) => {
    try {
      const items = await api.loadResources(kind);
      dispatch({ type: 'SET_RESOURCES', payload: { kind, items } });
    } catch {
      dispatch({ type: 'SET_RESOURCES', payload: { kind, items: [] } });
    }
  }, []);

  const selectService = (id: string) => { dispatch({ type: 'SET_ACTIVE', payload: id }); };
  const selectTab = (serviceId: string, tabId: string) => { dispatch({ type: 'SET_TAB', payload: { service: serviceId, tabId } }); };
  const setSearch = (q: string) => { dispatch({ type: 'SET_SEARCH', payload: q }); };

  const simulatorPause = async () => { await api.api('/api/v1/simulator/pause', { method: 'POST' }); await refreshAll(true); };
  const simulatorResume = async () => { await api.api('/api/v1/simulator/resume', { method: 'POST' }); await refreshAll(true); };
  const simulatorRefreshLogs = async () => { await refreshAll(true); };

  const getTabs = (id: string) => tabsFor(id, state.services);
  const currentTab = () => {
    const tabs = getTabs(state.active);
    const tabId = state.tab[state.active] || tabs[0]?.id;
    return tabs.find(t => t.id === tabId) || null;
  };

  useEffect(() => { refreshAll(); }, [refreshAll]);

  return (
    <StoreContext.Provider value={{ ...state, refreshAll, loadKind, selectService, selectTab, setSearch, simulatorPause, simulatorResume, simulatorRefreshLogs, getTabs, currentTab }}>
      {children}
    </StoreContext.Provider>
  );
}