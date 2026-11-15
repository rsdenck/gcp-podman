import { useStore } from '../store';

export function Sidebar({ onToggleMenu }: { onToggleMenu: () => void }) {
  const { services, active, search, selectService } = useStore();
  const q = search.toLowerCase();

  const cats: Record<string, typeof services> = {};
  services.filter(s => !q || s.name.toLowerCase().includes(q) || s.category.toLowerCase().includes(q) || (s.subLinks||[]).some(l => l.toLowerCase().includes(q)))
    .forEach(s => { (cats[s.category] = cats[s.category] || []).push(s); });

  return (
    <aside className="sidebar" role="navigation" aria-label="Google Cloud products">
      <div className="sidebar-header">
        <button className="btn-icon" onClick={onToggleMenu} aria-label="All products">
          <span className="material-symbols-outlined">menu</span>
        </button>
      </div>
      <nav className="nav" aria-label="Services">
        {Object.entries(cats).map(([cat, items]) => (
          <div key={cat} className="nav-section">
            <div className="nav-title">{cat}</div>
            {items.map(s => (
              <button key={s.id} className={`nav-item ${active === s.id ? 'active' : ''}`} onClick={() => selectService(s.id)}>
                <span className="material-symbols-outlined" style={{color: s.color}}>{s.icon}</span>
                {s.name}
              </button>
            ))}
          </div>
        ))}
      </nav>
      <div style={{padding:'12px', borderTop:'1px solid var(--border)', fontSize:'11px', color:'var(--muted)'}}>
        <div className="flex items-center gap-2 font-medium" style={{color:'#202124', marginBottom:'4px'}}>
          <span className="material-symbols-outlined text-[16px]" style={{color:'#34a853'}}>verified</span>Real backend
        </div>
        <div>Every resource is served from the live simulator API. No mock data.</div>
      </div>
    </aside>
  );
}