import {useEffect, useRef, useState} from 'react';
import {ArrowRightLeft, ChevronLeft, ChevronRight, File, FolderOpen, Plus, X} from 'lucide-react';
import {basename, desktop} from './desktop';
import './export.css';

const formats = {
  mp4: {label: 'MP4', video: 'H.264', audio: 'AAC'},
  mkv: {label: 'MKV', video: 'H.264', audio: 'AAC'},
  webm: {label: 'WebM', video: 'VP9', audio: 'Opus'},
  mp3: {label: 'MP3', audio: 'MP3'},
  flac: {label: 'FLAC', audio: 'FLAC', lossless: true},
  opus: {label: 'Opus', audio: 'Opus'},
  wav: {label: 'WAV', audio: 'PCM 16 bits', lossless: true},
} satisfies Record<string, {label: string; video?: string; audio: string; lossless?: boolean}>;

type Format = keyof typeof formats;
type FileState = {
  path: string;
  status: 'pending' | 'running' | 'done' | 'error' | 'cancelled';
  progress: number;
  output?: string;
  error?: string;
  encoder?: string;
};

export interface ExportRequest {
  files: string[];
  destination: string;
  format: Format;
  videoBitrate: number;
  audioBitrate: number;
  height: number;
  hardware: boolean;
}

export interface ExportState {
  status: 'running' | 'done' | 'error' | 'cancelled';
  files: FileState[];
  error?: string;
}

const labels: Record<FileState['status'], string> = {
  pending: 'En espera', running: 'Convirtiendo', done: 'Listo', error: 'Error', cancelled: 'Cancelado',
};
const batchLabels = {running: 'Convirtiendo', done: 'Conversión completada', error: 'Conversión con errores', cancelled: 'Conversión cancelada'};

export function Export({open, close, currentPath}: {open: boolean; close: () => void; currentPath?: string}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [files, setFiles] = useState<string[]>([]);
  const [destination, setDestination] = useState('');
  const [format, setFormat] = useState<Format>('mp4');
  const [videoBitrate, setVideoBitrate] = useState(8000);
  const [audioBitrate, setAudioBitrate] = useState(192);
  const [height, setHeight] = useState(0);
  const [hardware, setHardware] = useState(true);
  const [state, setState] = useState<ExportState>();
  const [starting, setStarting] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState('');
  const [page, setPage] = useState(0);
  const [detail, setDetail] = useState('');
  const profile = formats[format];
  const video = 'video' in profile ? profile.video : 'Sin video';
  const isVideo = 'video' in profile;
  const lossless = 'lossless' in profile;
  const busy = starting || state?.status === 'running';
  const compact = useRef(window.matchMedia('(max-height: 500px)'));
  const [pageSize, setPageSize] = useState(compact.current.matches ? 1 : 3);
  const pageCount = Math.max(1, Math.ceil(files.length / pageSize));
  const visiblePage = Math.min(page, pageCount - 1);
  const visibleFiles = files.slice(visiblePage * pageSize, (visiblePage + 1) * pageSize);
  const current = state?.files.findIndex(file => file.status === 'running') ?? -1;
  const finished = state?.files.filter(file => file.status === 'done').length ?? 0;
  const progress = state ? Math.round(state.files.reduce((total, file) => {
    return total + (file.status === 'error' ? 100 : file.progress);
  }, 0) / state.files.length) : 0;

  useEffect(() => desktop?.onExportState(update => {
    setState(update);
    if (update.status !== 'running') setCancelling(false);
  }), []);

  useEffect(() => {
    const element = dialog.current;
    if (open && !element?.open) element?.showModal();
    if (!open && element?.open) element.close();
  }, [open]);

  useEffect(() => {
    const query = compact.current;
    const update = () => { setPageSize(query.matches ? 1 : 3); setPage(0); };
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  function replaceFiles(paths: string[]) {
    setFiles(paths);
    setState(undefined);
    setDetail('');
    setError('');
  }

  async function chooseFiles() {
    try {
      const chosen = await desktop?.pickExportFiles();
      if (chosen?.length) replaceFiles([...new Set([...files, ...chosen])]);
    } catch {
      setError('No se pudo abrir el selector de archivos.');
    }
  }

  async function chooseFolder() {
    try {
      const chosen = await desktop?.pickExportFolder();
      if (chosen) setDestination(chosen);
    } catch {
      setError('No se pudo abrir el selector de carpetas.');
    }
  }

  async function start() {
    setStarting(true);
    setDetail('');
    setError('');
    setPage(0);
    try {
      const result = await desktop?.startExport({files, destination, format, videoBitrate, audioBitrate, height, hardware});
      if (!result?.ok) setError(result?.error || 'No se pudo iniciar la conversión.');
    } catch {
      setError('No se pudo iniciar la conversión.');
    } finally {
      setStarting(false);
    }
  }

  async function cancel() {
    setCancelling(true);
    try { await desktop?.cancelExport(); }
    catch {
      setCancelling(false);
      setError('No se pudo cancelar la conversión.');
    }
  }

  const activeFile = current >= 0 ? state?.files[current] : undefined;
  const message = error || state?.error || (state ? `${batchLabels[state.status]} · ${activeFile ? `${current + 1}/${files.length} · ${progress}%` : `${finished}/${files.length}`}` : '');
  const canAddCurrent = currentPath && !files.includes(currentPath);

  return <dialog ref={dialog} className="export-panel" aria-labelledby="export-title"
    onCancel={event => { event.preventDefault(); close(); }}>
    <div className="export-content">
      <header className="export-header">
        <h2 id="export-title"><ArrowRightLeft size={18} aria-hidden="true" /> Convertir y exportar</h2>
        <button className="icon-button" aria-label="Cerrar conversión" title="Cerrar" onClick={close}><X size={18} /></button>
      </header>
      <section className="export-queue" aria-label="Archivos de origen">
        <div className="export-queue-heading">
          <h3>Archivos <span>{files.length}</span></h3>
          <div className="export-actions">
            {canAddCurrent && <button className="text-button quiet" disabled={busy} onClick={() => replaceFiles([...files, currentPath])}>Usar actual</button>}
            <button className="text-button secondary" disabled={!desktop || busy} onClick={chooseFiles}><Plus size={15} /> Añadir</button>
          </div>
        </div>
        {files.length ? <>
          <ul className="export-files">
            {visibleFiles.map(path => {
              const result = state?.files.find(file => file.path === path);
              const description = [result?.error || result?.output || path, result?.encoder].filter(Boolean).join('\n');
              return <li key={path}>
                <File size={15} aria-hidden="true" />
                <button className="export-filename" title={description} onClick={() => setDetail(detail === description ? '' : description)}
                  aria-expanded={detail === description}>{basename(path)}</button>
                {result && <span className={`export-file-status ${result.status}`} title={result.encoder || labels[result.status]}>
                  {result.status === 'running' ? `${result.progress}%` : labels[result.status]}
                </span>}
                <button className="icon-button" title="Quitar archivo" aria-label={`Quitar ${basename(path)}`}
                  disabled={busy} onClick={() => replaceFiles(files.filter(file => file !== path))}><X size={14} /></button>
              </li>;
            })}
          </ul>
          {pageCount > 1 && <div className="export-pagination">
            <button className="icon-button" aria-label="Archivos anteriores" disabled={visiblePage === 0}
              onClick={() => { setPage(visiblePage - 1); setDetail(''); }}><ChevronLeft size={16} /></button>
            <output aria-label="Página de archivos">{visiblePage + 1}/{pageCount}</output>
            <button className="icon-button" aria-label="Archivos siguientes" disabled={visiblePage + 1 === pageCount}
              onClick={() => { setPage(visiblePage + 1); setDetail(''); }}><ChevronRight size={16} /></button>
          </div>}
        </> : <p className="export-empty">Añade los archivos que quieras convertir.</p>}
      </section>
      <div className="export-settings" tabIndex={0} aria-label="Ajustes de exportación">
        {detail && <p className="export-detail">{detail}</p>}
        <h3>Perfil de salida</h3>
        <fieldset disabled={busy} className="export-fields">
          <label>Formato<select value={format} onChange={event => setFormat(event.target.value as Format)}>
            {Object.entries(formats).map(([value, item]) => <option value={value} key={value}>{item.label}</option>)}
          </select></label>
          <label>Códec de video<output>{video}</output></label>
          <label>Audio {profile.audio}
            {lossless ? <output>Bitrate automático</output> : <select value={audioBitrate} onChange={event => setAudioBitrate(Number(event.target.value))}>
              {[32, 64, 96, 128, 160, 192, 224, 256].map(value => <option key={value} value={value}>{value} kb/s</option>)}
            </select>}
          </label>
          {isVideo && <>
            <label>Resolución<select value={height} onChange={event => setHeight(Number(event.target.value))}>
              <option value={0}>Original</option>
              {[360, 480, 720, 1080, 1440, 2160].map(value => <option key={value} value={value}>{value}p</option>)}
            </select></label>
            <label>Bitrate de video<select value={videoBitrate} onChange={event => setVideoBitrate(Number(event.target.value))}>
              {[500, 1000, 2000, 4000, 8000, 12000, 20000, 35000, 50000].map(value =>
                <option key={value} value={value}>{value / 1000} Mb/s</option>)}
            </select></label>
            <label>Codificador<select value={hardware ? 'auto' : 'cpu'} onChange={event => setHardware(event.target.value === 'auto')}>
              <option value="auto">Automático (GPU/CPU)</option><option value="cpu">CPU</option>
            </select></label>
          </>}
        </fieldset>
        <section className="export-destination" aria-label="Destino">
          <div><h3>Destino</h3><p title={destination}>{destination || 'Elige la carpeta de salida'}</p></div>
          <button className="text-button secondary" disabled={!desktop || busy} onClick={chooseFolder}><FolderOpen size={15} /> Elegir carpeta</button>
        </section>
      </div>
      <footer className="export-footer">
        <div className="export-summary">
          <p role="status" title={message}>{cancelling ? 'Cancelando…' : message || `${files.length} ${files.length === 1 ? 'archivo en cola' : 'archivos en cola'}`}</p>
          {state?.status === 'running' && <progress max={100} value={progress} aria-label="Progreso del lote"
            title={activeFile ? basename(activeFile.path) : undefined} />}
        </div>
        {busy && state?.status === 'running' ?
          <button className="text-button secondary" disabled={cancelling} onClick={cancel}>Cancelar lote</button> :
          <button className="text-button primary" disabled={busy || !desktop || !files.length || !destination}
            onClick={start}>Iniciar conversión</button>}
      </footer>
    </div>
  </dialog>;
}
