import {useEffect,useRef,useState} from 'react';
import {desktop} from './desktop';
import './network-source.css';

export function NetworkSource({close}:{close():void}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);

  useEffect(()=>{ dialog.current?.showModal(); },[]);

  return <dialog className="network-source" ref={dialog} aria-labelledby="network-source-title"
    onCancel={event=>{ event.preventDefault(); close(); }}>
    <form onSubmit={async event=>{
      event.preventDefault();
      if (!desktop || busy) return;
      const url = new FormData(event.currentTarget).get('url');
      if (typeof url !== 'string') return;
      setBusy(true);
      setError('');
      try {
        const result = await desktop.openNetwork(url);
        if (result.ok) close();
        else setError(result.error || 'No se pudo abrir la dirección de red.');
      } catch {
        setError('No se pudo abrir la dirección de red.');
      } finally {
        setBusy(false);
      }
    }}>
      <h2 id="network-source-title">Abrir ubicación de red</h2>
      <label htmlFor="network-url">Dirección HTTP o HTTPS</label>
      <input id="network-url" name="url" type="url" placeholder="https://" required autoFocus
        maxLength={8192} disabled={busy} />
      {error && <p role="alert">{error}</p>}
      <div className="network-source-actions">
        <button className="text-button" type="button" onClick={close}>Cancelar</button>
        <button className="text-button primary" disabled={busy}>Reproducir</button>
      </div>
    </form>
  </dialog>;
}
