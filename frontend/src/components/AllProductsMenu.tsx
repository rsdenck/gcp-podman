import { useStore } from '../store';

export function AllProductsMenu({ onClose }: { onClose: () => void }) {
  const { services, active, selectService, search, setSearch } = useStore();
  const q = search.toLowerCase().trim();

  const cats: Record<string, typeof services> = {};
  services.filter(s => !q || s.name.toLowerCase().includes(q) || s.category.toLowerCase().includes(q) || (s.subLinks||[]).some(l => l.toLowerCase().includes(q)))
    .forEach(s => { (cats[s.category] = cats[s.category] || []).push(s); });

  const total = Object.values(cats).reduce((a,b) => a+b.length, 0);

  return (
    <div className="all-menu" role="dialog" aria-modal="true" aria-label="All Google Cloud products">
      <header className="all-menu-header">
        <button className="btn-icon" onClick={onClose} aria-label="Close"><span className="material-symbols-outlined">close</span></button>
        <span className="font-google text-lg" style={{color:'#5f6368'}}>Google Cloud</span>
        <div className="all-search" style={{position:'relative'}}>
          <span className="material-symbols-outlined" style={{position:'absolute',left:'12px',top:'50%',transform:'translateY(-50%)',color:'#5f6368'}}>search</span>
          <input className="search-input all-search" placeholder="Search all products" value={search} onChange={e => setSearch(e.target.value)} autoFocus />
        </div>
        <span style={{fontSize:'12px',color:'#5f6368'}}>{total} product{total!==1?'s':''}</span>
      </header>
      <div className="all-catalog">
        {Object.entries(cats).map(([cat, items]) => (
          <section key={cat} className="catalog-section">
            <h3 className="catalog-title">{cat}</h3>
            <div className="catalog-grid">
              {items.map(s => (
                <button key={s.id} className="catalog-card" onClick={() => { selectService(s.id); onClose(); }}>
                  <div className="catalog-card-header">
                    <span className="catalog-card-icon material-symbols-outlined" style={{color: s.color}}>{s.icon}</span>
                    <span className="catalog-card-name">{s.name}</span>
                  </div>
                  <p className="catalog-card-tagline">{s.tagline}</p>
                  <div className="catalog-tags">
                    {(s.subLinks || []).slice(0,4).map(l => <span key={l} className="catalog-tag">{l}</span>)}
                  </div>
                </button>
              ))}
            </div>
          </section>
        ))}
        {total === 0 && <div style={{textAlign:'center',padding:'48px',color:'#5f6368'}}><span className="material-symbols-outlined" style={{fontSize:'48px',display:'block',marginBottom:'16px',color:'#dadce0'}}>search_off</span>No products match "{q}".</div>}
      </div>
    </div>
  );
}