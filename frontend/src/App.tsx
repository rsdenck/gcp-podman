import { useEffect, useState, useCallback } from 'react';
import { useStore } from './store';
import { TopBar } from './components/TopBar';
import { Sidebar } from './components/Sidebar';
import { AllProductsMenu } from './components/AllProductsMenu';
import { Shell } from './components/Shell';
import { ToastContainer } from './components/Toast';
import { ModalProvider } from './components/Modal';
import { DashboardView } from './views/DashboardView';
import { ComputeView } from './views/ComputeView';
import { GkeView } from './views/GkeView';
import { CloudRunView } from './views/CloudRunView';
import { StorageView } from './views/StorageView';
import { BigQueryView } from './views/BigQueryView';
import { VertexView } from './views/VertexView';
import { VpcView } from './views/VpcView';
import { IamView } from './views/IamView';
import { BillingView } from './views/BillingView';
import { SimulatorView } from './views/SimulatorView';
import { GenericView } from './views/GenericView';

function App() {
  const { active, tab, getTabs, currentTab, services } = useStore();
  const [shellOpen, setShellOpen] = useState(false);
  const [allMenuOpen, setAllMenuOpen] = useState(false);

  useEffect(() => {
    const hash = window.location.hash.slice(1);
    if (hash) {
      const [svc, tb] = hash.split('/');
      if (services.some(s => s.id === svc)) {
        // trigger navigation via store would need dispatch; for now just sync on mount
      }
    }
  }, [services]);

  const tabDef = currentTab();
  const tabs = getTabs(active);

  const renderContent = () => {
    if (!tabDef) return <div>Loading tabs…</div>;
    if (tabDef.kind) return <GenericView tab={tabDef} />;
    switch (tabDef.view) {
      case 'dashboard': return <DashboardView />;
      case 'activity': return <DashboardView mode="activity" />;
      case 'operations': return <DashboardView mode="operations" />;
      case 'compute': return <ComputeView />;
      case 'gke': return <GkeView />;
      case 'run': return <CloudRunView />;
      case 'storage': return <StorageView />;
      case 'bigquery': return <BigQueryView />;
      case 'vertex': return <VertexView />;
      case 'vpc': return <VpcView />;
      case 'iam': return <IamView />;
      case 'billingoverview': return <BillingView mode="overview" />;
      case 'costtable': return <BillingView mode="costs" />;
      case 'budgets': return <BillingView mode="budgets" />;
      case 'pricing': return <BillingView mode="pricing" />;
      case 'simulatoroverview': return <SimulatorView mode="overview" />;
      case 'simulatoragent': return <SimulatorView mode="agent" />;
      case 'simulatorlogs': return <SimulatorView mode="logs" />;
      default: return <DashboardView />;
    }
  };

  return (
    <ModalProvider>
      <div style={{ display: 'flex', minHeight: '100vh' }}>
        <Sidebar onToggleMenu={() => setAllMenuOpen(true)} />
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
          <TopBar onShellClick={() => setShellOpen(true)} onSearchChange={q => {}} searchValue="" />
          <main className="main" role="main">{renderContent()}</main>
        </div>
        {shellOpen && <Shell onClose={() => setShellOpen(false)} />}
        {allMenuOpen && <AllProductsMenu onClose={() => setAllMenuOpen(false)} />}
        <ToastContainer />
      </div>
    </ModalProvider>
  );
}

export default App;