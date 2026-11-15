import { useState, useEffect, createContext, useContext, ReactNode } from 'react';

export function toast(message: string) {
  window.dispatchEvent(new CustomEvent('gcp-toast', { detail: message }));
}

export function ToastContainer() {
  const [toasts, setToasts] = useState<Array<{id:number,msg:string}>>([]);
  useEffect(() => {
    const handler = (e: CustomEvent) => { const id=Date.now(); setToasts(t=>[...t,{id,msg:e.detail}]); setTimeout(()=>setToasts(t=>t.filter(x=>x.id!==id)),4000); };
    window.addEventListener('gcp-toast', handler as EventListener);
    return () => window.removeEventListener('gcp-toast', handler as EventListener);
  }, []);
  return (
    <div className="toast-container" role="status" aria-live="polite">
      {toasts.map(t => (
        <div key={t.id} className="toast">
          <span className="material-symbols-outlined" style={{color:'#64b5f6'}}>info</span>
          <span>{t.msg}</span>
        </div>
      ))}
    </div>
  );
}