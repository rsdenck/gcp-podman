import { createContext, useContext, useState, ReactNode } from 'react';

interface ModalState {
  open: boolean;
  title: string;
  children: ReactNode;
  onSubmit: () => Promise<void>;
  onCancel: () => void;
  submitLabel: string;
  showSubmit: boolean;
}

const ModalContext = createContext<{
  state: ModalState;
  openModal: (config: Omit<ModalState,'open'>) => void;
  closeModal: () => void;
} | null>(null);

export function ModalProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<ModalState>({ open:false, title:'', children:null, onSubmit:async()=>{}, onCancel:()=>{}, submitLabel:'Create', showSubmit:true });
  const openModal = (config: Omit<ModalState,'open'>) => setState({ ...config, open:true });
  const closeModal = () => setState(s => ({ ...s, open:false }));
  return (
    <ModalContext.Provider value={{ state, openModal, closeModal }}>
      {children}
      {state.open && (
        <div className="modal-overlay" onClick={closeModal} role="dialog" aria-modal="true" aria-labelledby="modal-title">
          <div className="modal" onClick={e=>e.stopPropagation()}>
            <div className="modal-header">
              <h3 id="modal-title" className="font-google text-lg">{state.title}</h3>
              <button className="btn-icon" onClick={closeModal} aria-label="Close"><span className="material-symbols-outlined">close</span></button>
            </div>
            <div className="modal-body">{state.children}</div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={closeModal}>Cancel</button>
              {state.showSubmit && <button className="btn btn-primary" onClick={async()=>{await state.onSubmit();closeModal();}} disabled={false}>{state.submitLabel}</button>}
            </div>
          </div>
        </div>
      )}
    </ModalContext.Provider>
  );
}

export function useModal() {
  const ctx = useContext(ModalContext);
  if (!ctx) throw new Error('useModal must be used within ModalProvider');
  return ctx;
}