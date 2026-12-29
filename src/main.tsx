import { ambientLight } from './ambient';
import {
  Sun, Moon, SlidersVertical, FileOutput, AudioLines, ChevronDown, ChevronUp, Clapperboard, Disc3, Film, FolderOpen, FolderPlus,
  Layers, ListMusic, Maximize, Maximize2, Minimize, Minus, Music2,
  Pause, PictureInPicture2, Pin, Play, Plus, Repeat, Repeat1, Search, Shuffle,
  SkipBack, SkipForward, Square, SquareMinus, Volume2, VolumeX, X,
} from 'lucide-react';
import { type ComponentProps, type CSSProperties, type DragEvent, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import cover from '../assets/brand/cover.png';
import logo from '../assets/brand/logo.png';
import { basename, desktop, initialPlayback, type Library, type MediaItem, time } from './desktop';
import { usePages } from './pages';
import {AudioLight} from './AudioLight';
import {Equalizer} from './Equalizer';
import {Export} from './Export';
import './style.css';
import './themes.css';
import './phase3.css';

type View = 'tracks' | 'albums' | 'videos' | 'theater';
type Loop = 'off' | 'all' | 'one';
const views = {
  tracks: { label: 'Pistas', icon: Music2 },
  albums: { label: 'Álbumes', icon: Disc3 },
  videos: { label: 'Videos', icon: Film },
  theater: { label: 'Reproducción', icon: Clapperboard },
};

function IconButton({ label, children, ...props }: ComponentProps<'button'> & { label: string }) {
  return <button type="button" className="icon-button" aria-label={label} title={label} {...props}>{children}</button>;
}

function Slider({ label, fill, ...props }: ComponentProps<'input'> & { label: string; fill: number }) {
  return <input type="range" aria-label={label} className="slider" style={{ '--fill': `${fill}%` } as CSSProperties} {...props} />;
}

function Artwork({ item }: { item?: MediaItem }) {
  return <span className="artwork">{item?.art ? <img src={item.art} alt="" loading="lazy" /> : item?.kind === 'video' ? <Film /> : <Music2 />}</span>;
}

function Empty({ icon: Icon, title, children }: { icon: typeof Music2; title: string; children?: React.ReactNode }) {
  return <div className="empty"><span className="empty-icon"><Icon size={22} /></span><strong>{title}</strong>{children}</div>;
}

function App() {
  const [library, setLibrary] = useState<Library>({ items: [], folders: [], scanning: false });
  const [playback, setPlayback] = useState(initialPlayback);
  const [view, setView] = useState<View>('tracks');
  const [query, setQuery] = useState('');
  const [album, setAlbum] = useState<string | null>(null);
  const [queue, setQueue] = useState<string[]>([]);
  const [showQueue, setShowQueue] = useState(false);
  const [panel, setPanel] = useState<'glass' | 'folders' | 'eq' | 'export' | null>(null);
  const [sidebar,setSidebar] = useState(false);
  const [lightMode,setLightMode] = useState(()=>localStorage.getItem('amp-theme')==='light');
  function toggleTheme() {
    localStorage.setItem('amp-theme',lightMode?'dark':'light');
    setLightMode(!lightMode);
  }
  const [glass, setGlass] = useState(() => Number(localStorage.getItem('amp-glass') ?? '45'));
  const [shuffle, setShuffle] = useState(false);
  const [loop, setLoop] = useState<Loop>('off');
  const [dragging, setDragging] = useState(false);
  const [scrubbing, setScrubbing] = useState<number | null>(null);
  const ambient = useRef<HTMLCanvasElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const handledEnd = useRef('');
  const dragDepth = useRef(0);

  useEffect(() => {
    if (!desktop) return;
    const light = ambientLight(ambient.current!, canvas.current!);
    let path = '';
    const listeners = [
      light.dispose,
      desktop.onSeeking(light.reset),
      desktop.onLibrary(setLibrary),
      desktop.onState(state => {
        if (path !== state.path || state.error) light.reset();
        path = state.path;
        setPlayback(state);
      }),
      desktop.onFrame(({ width, height, rgba }) => {
        const target = canvas.current;
        if (!target || !width || !height || rgba.byteLength !== width * height * 4) return;
        const resized = target.width !== width || target.height !== height;
        if (target.width !== width) target.width = width;
        if (target.height !== height) target.height = height;
        const context = target.getContext('2d', { alpha: false });
        if (context) {
          const pixels = new Uint8ClampedArray(rgba.buffer as ArrayBuffer, rgba.byteOffset, rgba.byteLength);
          context.putImageData(new ImageData(pixels, width, height), 0, 0);
          light.frame(rgba, resized);
        }
      }),
    ];
    desktop.ready();
    return () => listeners.forEach(dispose => dispose());
  }, []);

  const active = library.items.find(item => item.path === playback.path);
  const activeTitle = active?.title || (playback.path ? basename(playback.path) : 'Sin reproducción');
  const isVideo = active?.kind === 'video';
  const showTheater = view === 'theater';
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const filtered = library.items.filter(item =>
    [item.title, item.artist, item.album, item.codec, basename(item.path)].join(' ').toLocaleLowerCase().includes(normalizedQuery));
  const tracks = filtered.filter(item => item.kind === 'audio');
  const videos = filtered.filter(item => item.kind === 'video');
  const albumKey = (item: MediaItem) => JSON.stringify([item.album, item.artist]);
  const albums = Map.groupBy(tracks.filter(item => item.album), albumKey);
  const items = view === 'videos' ? videos : view === 'albums' ? albums.get(album ?? '') ?? [] : tracks;
  const byPath = new Map(library.items.map(item => [item.path, item]));
  const availableQueue = queue.length ? queue : playback.path ? [playback.path] : [];
  const currentIndex = availableQueue.indexOf(playback.path);

  function switchView(destination: View) {
    setSidebar(false);
    setView(destination);
    setAlbum(null);
    setPanel(null);
  }

  function play(item: MediaItem, context: MediaItem[] = []) {
    if (context.length) setQueue(context.map(track => track.path));
    if (item.kind === 'video') setView('theater');
    desktop?.play(item.path);
  }

  function add(item: MediaItem) {
    setQueue(paths => [...new Set([...(paths.length ? paths : playback.path ? [playback.path] : []), item.path])]);
    setShowQueue(true);
  }

  function advance(direction: number, automatic = false) {
    const paths = availableQueue.length ? availableQueue : (items.length ? items : library.items).map(item => item.path);
    if (!paths.length) return;
    let next = currentIndex + direction;
    if (currentIndex < 0) next = direction < 0 ? paths.length - 1 : 0;
    if (automatic && loop === 'one') next = currentIndex;
    else if (shuffle && direction > 0 && paths.length > 1) {
      const choices = currentIndex < 0 ? paths : paths.filter(path => path !== playback.path);
      next = paths.indexOf(choices[Math.floor(Math.random() * choices.length)]);
    } else if (loop === 'all') next = (next + paths.length) % paths.length;
    const path = paths[next];
    if (!path) return;
    const item = byPath.get(path);
    if (item) play(item);
    else desktop?.play(path);
  }

  useEffect(() => {
    if (!playback.ended) {
      handledEnd.current = '';
    } else if (playback.path && handledEnd.current !== playback.path) {
      handledEnd.current = playback.path;
      advance(1, true);
    }
  }, [playback.ended, playback.path]);

  useEffect(() => {
    if (isVideo) setView('theater');
    if (playback.path) setQueue(paths => paths.includes(playback.path) ? paths : [playback.path]);
    setScrubbing(null);
  }, [playback.path, isVideo]);

  function toggle() {
    if (playback.path && !playback.ended && !playback.error) desktop?.control('toggle');
    else if (playback.path) desktop?.play(playback.path);
    else {
      const first = byPath.get(availableQueue[0]) ?? items[0] ?? library.items[0];
      if (first) play(first, availableQueue.length ? [] : items);
      else desktop?.open(false);
    }
  }

  function seek(position: number) {
    if (playback.ended && playback.path) desktop?.play(playback.path);
    desktop?.control('seek', Math.max(0, Math.min(playback.duration, position)));
  }

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target;
      const key = event.key.toLowerCase();
      if (key === 'escape') {
        if (panel) setPanel(null);
        else if (playback.fullscreen) desktop?.action('fullscreen');
        else if (showQueue) setShowQueue(false);
        return;
      }
      if (panel==='eq' || panel==='export') {
        if ((event.ctrlKey || event.metaKey) && key==='r') event.preventDefault();
        return;
      }
      if ((event.ctrlKey || event.metaKey) && key === 'r') {
        event.preventDefault();
        if (innerHeight>395) setPanel('export');
        return;
      }
      if ((event.ctrlKey || event.metaKey) && key === 'o') {
        event.preventDefault();
        desktop?.open(event.shiftKey);
        return;
      }
      if ((event.ctrlKey || event.metaKey) && key === 'f') {
        event.preventDefault();
        if (showTheater) setView('tracks');
        requestAnimationFrame(() => search.current?.focus());
        return;
      }
      if (event.altKey || event.ctrlKey || event.metaKey ||
        (target instanceof HTMLElement && (target.matches('input, textarea, select') || target.isContentEditable))) return;
      switch (key) {
        case ' ': event.preventDefault(); if (!event.repeat) toggle(); break;
        case 'f': if (!event.repeat) desktop?.action('fullscreen'); break;
        case 'm': if (!event.repeat) desktop?.control('mute'); break;
        case 'arrowleft': event.preventDefault(); seek(playback.position - 5); break;
        case 'arrowright': event.preventDefault(); seek(playback.position + 5); break;
        case 'arrowup': event.preventDefault(); desktop?.control('volume', Math.min(100, playback.volume + 5)); break;
        case 'arrowdown': event.preventDefault(); desktop?.control('volume', Math.max(0, playback.volume - 5)); break;
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  function onDrop(event: DragEvent) {
    event.preventDefault();
    dragDepth.current = 0;
    setDragging(false);
    const files = [...event.dataTransfer.files];
    if (files.length) desktop?.drop(files);
  }

  function moveQueued(path: string, direction: number) {
    const index = availableQueue.indexOf(path);
    const target = index + direction;
    if (target < 0 || target >= availableQueue.length) return;
    const reordered = [...availableQueue];
    [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
    setQueue(reordered);
  }

  function changeGlass(value: number) {
    setGlass(value);
    localStorage.setItem('amp-glass', String(value));
  }

  const count = view === 'albums' && album === null ? albums.size : items.length;
  const pages = usePages(count, JSON.stringify([view,album,query]), view==='videos'||(view==='albums' && !album)?'grid':'tracks');
  const queuePages = usePages(availableQueue.length, String(showQueue), 'queue');
  const countLabel = view === 'albums' && album === null ? 'álbumes' : view === 'videos' ? 'videos' : 'pistas';
  const position = scrubbing ?? playback.position;
  const displayDuration = playback.duration || active?.duration || 0;
  function pointerTime(event: React.PointerEvent<HTMLInputElement>) {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    const fraction = (event.clientX - left - 5.5) / Math.max(1, width - 11);
    return Math.max(0, Math.min(1, fraction)) * displayDuration;
  }
  const RepeatIcon = loop === 'one' ? Repeat1 : Repeat;
  const VolumeIcon = playback.muted || !playback.volume ? VolumeX : Volume2;
  const selectedAlbum = album && view === 'albums' ? library.items.filter(item => albumKey(item) === album) : [];
  const portrait = selectedAlbum.find(item => item.art) ?? selectedAlbum[0];
  const title = album && view === 'albums' ? portrait?.album ?? 'Álbumes' : views[view].label;

  const lit = playback.path && !playback.error && !playback.ended;
  return <div className={`app ${lightMode?'light':''} ${lit ? (isVideo?'lit':'lit audio-lit') : ''} ${playback.fullscreen ? 'is-fullscreen' : ''} ${showQueue ? 'queue-open' : ''}`}
    style={{ '--glass': glass / 100 } as CSSProperties}
    onDragEnter={event => {
      if (!event.dataTransfer.types.includes('Files')) return;
      if (++dragDepth.current === 1) setDragging(true);
    }}
    onDragLeave={() => { if (--dragDepth.current <= 0) { dragDepth.current = 0; setDragging(false); } }}
    onDragOver={event => { if (event.dataTransfer.types.includes('Files')) event.preventDefault(); }}
    onDrop={onDrop}>
    <header className="titlebar" onDoubleClick={() => desktop?.action('maximize')}>
      <div className="wordmark"><img src={logo} alt="" /><span>V–AMPERE</span></div>
      <div className="titlebar-path"><span>Biblioteca local</span><span className="titlebar-path-slash">/</span><span>{showTheater ? 'Reproducción' : title}</span></div>
      <div className="window-actions" onDoubleClick={event => event.stopPropagation()}>
        <IconButton className="icon-button studio-action" label="Ecualizador" onClick={()=>setPanel('eq')}><SlidersVertical size={15}/></IconButton>
        <IconButton className="icon-button studio-action" label="Convertir" title="Convertir (Ctrl+R)" onClick={()=>setPanel('export')}><FileOutput size={15}/></IconButton>
        <IconButton label={lightMode?'Modo oscuro':'Modo claro'} onClick={toggleTheme}>{lightMode?<Moon size={16}/>:<Sun size={16}/>}</IconButton>
        <IconButton label="Ajustar cristal" aria-pressed={panel === 'glass'} onClick={() => setPanel(panel === 'glass' ? null : 'glass')}><Layers size={15} /></IconButton>
        <IconButton label="Siempre encima" aria-pressed={playback.pinned} onClick={() => desktop?.action('pin')}><Pin size={15} /></IconButton>
        <IconButton label="Modo compacto" onClick={() => desktop?.action('mini')}><PictureInPicture2 size={16} /></IconButton>
        <span className="chrome-divider" />
        <IconButton label="Minimizar" onClick={() => desktop?.action('minimize')}><Minus size={16} /></IconButton>
        <IconButton label={playback.maximized ? 'Restaurar' : 'Maximizar'} onClick={() => desktop?.action('maximize')}>{playback.maximized ? <SquareMinus size={14} /> : <Square size={13} />}</IconButton>
        <IconButton label="Cerrar" className="icon-button window-close" onClick={() => desktop?.action('close')}><X size={17} /></IconButton>
      </div>
    </header>

    {panel === 'glass' && <section className="popover glass-panel" aria-label="Ajustes de cristal">
      <div className="popover-heading"><strong>Translucidez</strong><output>{glass} %</output></div>
      <Slider label="Translucidez" min={0} max={100} value={glass} fill={glass} onChange={e => changeGlass(+e.target.value)} />
      <div className="range-labels"><span>Mate</span><span>Cristal</span></div>
    </section>}

    <div className={`workspace ${sidebar?'sidebar-open':''} ${showTheater ? 'show-theater' : ''}`}>
      <button className="sidebar-reveal" aria-label="Mostrar navegación" onClick={()=>setSidebar(!sidebar)}/>
      <aside className="sidebar" onMouseLeave={()=>setSidebar(false)}>
        <div>
          <p className="navigation-label">BIBLIOTECA</p>
          <nav aria-label="Biblioteca">
            {(Object.keys(views) as View[]).map(destination => {
              const { label, icon: Icon } = views[destination];
              return <button key={destination} aria-current={view === destination ? 'page' : undefined} onClick={() => switchView(destination)}><Icon size={16} /><span>{label}</span></button>;
            })}
          </nav>
        </div>
        <div className="sidebar-bottom">
          <button className="sidebar-action" title="Gestionar carpetas" aria-expanded={panel === 'folders'} onClick={() => setPanel(panel === 'folders' ? null : 'folders')}><FolderOpen size={16} /><span>Carpetas</span><ChevronUp size={14} className="folder-chevron" /></button>
          <div className="library-status" role="status"><span className={library.scanning ? 'status-light scanning' : 'status-light'} />{library.scanning ? 'Indexando…' : desktop ? 'Biblioteca local' : 'Vista web'}</div>
        </div>
      </aside>

      {panel === 'folders' && <section className="popover folders-panel" aria-label="Carpetas de la biblioteca">
        <div className="popover-heading"><strong>Carpetas de la biblioteca</strong><IconButton label="Cerrar carpetas" onClick={() => setPanel(null)}><X size={16} /></IconButton></div>
        <div className="folders-list">{library.folders.length ? library.folders.map(path => <div key={path}><span title={path}>{path}</span><IconButton label={`Quitar ${path}`} onClick={() => desktop?.removeFolder(path)}><X size={14} /></IconButton></div>) : <p>Todavía no hay carpetas en la biblioteca.</p>}</div>
        <button className="text-button secondary" onClick={() => desktop?.open(true)}><FolderPlus size={16} />Añadir carpeta</button>
      </section>}

      <main className="library-view" hidden={showTheater}>
        <div className="library-header">
          {portrait && <Artwork item={portrait} />}
          <div className="library-heading">
            {album && view === 'albums' && <button className="back-link" onClick={() => setAlbum(null)}>‹ Álbumes</button>}
            <h1>{title}</h1>
            <span className="collection-count">{count} {countLabel}</span>
          </div>
          <label className="search">
            <Search size={16} /><input ref={search} type="search" aria-label="Buscar en la biblioteca" value={query} onChange={e => setQuery(e.target.value)} placeholder="Buscar en la biblioteca" />
            {!query && <kbd>Ctrl F</kbd>}
          </label>
        </div>

        {!library.items.length && !query && view === 'tracks' && <section className="import-banner">
          <img src={cover} alt="" draggable={false} />
          <div className="import-content">
            <h2>Abre tu biblioteca</h2>
            <p>Abre un archivo, añade una carpeta o arrastra tus medios a la ventana.</p>
            <div className="import-actions">
              <button className="text-button primary" onClick={() => desktop?.open(false)}><FolderOpen size={16} />Abrir archivo</button>
              <button className="text-button secondary" onClick={() => desktop?.open(true)}><FolderPlus size={16} />Añadir carpeta</button>
            </div>
          </div>
        </section>}

        {(library.items.length > 0 || view !== 'tracks' || query) && <div className="library-toolbar">
          <button className="text-button secondary" onClick={() => desktop?.open(false)}><FolderOpen size={15} />Abrir archivo</button>
          <button className="text-button quiet" onClick={() => desktop?.open(true)}><FolderPlus size={15} />Añadir carpeta</button>
        </div>}

        <div className="page-area" ref={pages.area}>
        {!library.items.length && !query && view==='tracks' ? null : view === 'albums' && album === null ? (
          albums.size ? <div className="media-grid">{Array.from(albums).slice(pages.start,pages.end).map(([key, group]) => <button className="media-tile" key={key} onClick={() => setAlbum(key)}>
            <Artwork item={group.find(item => item.art) ?? group[0]} /><strong>{group[0].album}</strong><span>{group[0].artist || `${group.length} pistas`}</span>
          </button>)}</div> : <Empty icon={Disc3} title={query ? 'No hay álbumes que coincidan' : 'Aún no hay álbumes'} />
        ) : view === 'videos' ? (
          videos.length ? <div className="media-grid videos-grid">{videos.slice(pages.start,pages.end).map(item => <article className="media-tile video-tile" key={item.path}>
            <button className="video-thumb" aria-label={`Reproducir ${item.title}`} onClick={() => play(item, videos)}><Artwork item={item} /><span className="video-play"><Play size={19} fill="currentColor" /></span><time>{item.duration ? time(item.duration) : '—'}</time></button>
            <div className="video-details"><strong title={item.title}>{item.title}</strong><IconButton label={`Añadir ${item.title} a la cola`} onClick={() => add(item)}><Plus size={16} /></IconButton></div>
            <span>{[item.height ? `${item.height}p` : '', item.codec].filter(Boolean).join(' · ')}</span>
          </article>)}</div> : <Empty icon={Film} title={query ? 'No hay videos que coincidan' : 'Aún no hay videos'}>{!library.items.length && <button className="text-button secondary" onClick={() => desktop?.open(false)}><FolderOpen size={16} />Abrir archivo</button>}</Empty>
        ) : (
          <div className="track-table" aria-label="Pistas">
            <div className="track-columns"><span>#</span><span>Título</span><span className="track-format">Formato</span><span>Duración</span><span /></div>
            {items.slice(pages.start,pages.end).map((item, index) => <div className={`track-row ${item.path === playback.path ? 'current' : ''}`} key={item.path}>
              <button className="track-play" aria-label={`Reproducir ${item.title}`} onClick={() => play(item, items)}>
                <span className="track-index">{item.path === playback.path && !playback.paused ? <AudioLines size={16} /> : String(pages.start + index + 1).padStart(2, '0')}</span>
                <span className="track-name"><strong>{item.title}</strong>{(item.artist || item.album) && <span>{[item.artist, item.album].filter(Boolean).join(' · ')}</span>}</span>
                <span className="track-format">{item.codec || '—'}</span>
                <time>{item.duration ? time(item.duration) : '—'}</time>
              </button>
              <IconButton label={`Añadir ${item.title} a la cola`} onClick={() => add(item)}><Plus size={16} /></IconButton>
            </div>)}
            {!items.length && (library.items.length > 0 || query) && <Empty icon={Music2} title={library.scanning ? 'Buscando archivos…' : query ? 'No hay pistas que coincidan' : 'Aún no hay pistas'} />}
          </div>
        )}
        {pages.pager}</div>
      </main>

      <main className="theater-view" hidden={!showTheater}>
        <div className="theater-heading"><h1>{activeTitle}</h1><IconButton label={playback.fullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'} onClick={() => desktop?.action('fullscreen')}>{playback.fullscreen ? <Minimize size={18} /> : <Maximize size={18} />}</IconButton></div>
        <div className={`media-stage ${isVideo ? 'video-stage' : 'audio-stage'}`} onDoubleClick={() => desktop?.action('fullscreen')}>
          <div className="spectrum" hidden={isVideo || !playback.path} aria-hidden="true">{Array.from({length:32},(_,i)=><i key={i}/>)}</div>
          <canvas id="video-frame" ref={canvas} hidden={!isVideo} aria-label="Video en reproducción" />
          {!isVideo && (playback.path ? <Artwork item={active} /> : <Empty icon={Clapperboard} title="Sin reproducción"><button className="text-button primary" onClick={() => desktop?.open(false)}><FolderOpen size={16} />Abrir archivo</button></Empty>)}
        </div>
      </main>

      {showQueue && <aside className="queue-panel" aria-label="Cola de reproducción">
        <div className="queue-heading"><h2>Cola</h2><span>{availableQueue.length}</span><button className="clear-queue" disabled={!queue.length} onClick={() => setQueue([])}>Vaciar</button><IconButton label="Cerrar cola" onClick={() => setShowQueue(false)}><X size={16} /></IconButton></div>
        <div className="page-area" ref={queuePages.area}>
        {availableQueue.length ? <ol>{availableQueue.slice(queuePages.start,queuePages.end).map((path, offset) => {
          const index = queuePages.start + offset;
          const item = byPath.get(path);
          const name = item?.title || basename(path);
          return <li key={path} className={path === playback.path ? 'current' : ''}>
            <button className="queue-track" aria-label={`Reproducir ${name}`} onClick={() => item ? play(item) : desktop?.play(path)}><Artwork item={item} /><span><strong>{name}</strong><small>{path === playback.path ? 'En reproducción' : item?.artist || (item?.duration ? time(item.duration) : '')}</small></span></button>
            <div className="queue-actions">
              <IconButton label={`Subir ${name}`} disabled={index === 0} onClick={() => moveQueued(path, -1)}><ChevronUp size={13} /></IconButton>
              <IconButton label={`Bajar ${name}`} disabled={index === availableQueue.length - 1} onClick={() => moveQueued(path, 1)}><ChevronDown size={13} /></IconButton>
              {path !== playback.path && <IconButton label={`Quitar ${name} de la cola`} onClick={() => setQueue(availableQueue.filter(entry => entry !== path))}><X size={14} /></IconButton>}
            </div>
          </li>;
        })}</ol> : <Empty icon={ListMusic} title="Cola vacía"><p>Añade pistas o videos desde la biblioteca.</p></Empty>}
        {queuePages.pager}</div>
      </aside>}
    </div>

    {playback.error && <div className="notice" role="status"><span>{playback.error}</span></div>}
    <footer className="player" aria-label="Controles de reproducción">
      <button className="now-playing" title="Ver reproducción actual" onClick={() => switchView('theater')}><Artwork item={active} /><span><strong>{activeTitle}</strong><small>{active?.artist || active?.album || (playback.path ? active?.codec : 'Abre un archivo para empezar')}</small></span></button>
      <div className="transport">
        <div className="transport-buttons">
          <IconButton label="Aleatorio" aria-pressed={shuffle} onClick={() => setShuffle(!shuffle)}><Shuffle size={16} /></IconButton>
          <IconButton label="Anterior" onClick={() => playback.position > 3 ? seek(0) : advance(-1)}><SkipBack size={17} fill="currentColor" /></IconButton>
          <IconButton label={playback.path && !playback.paused && !playback.ended ? 'Pausar' : 'Reproducir'} className="icon-button play-button" onClick={toggle}>{playback.path && !playback.paused && !playback.ended ? <Pause size={19} fill="currentColor" /> : <Play size={19} fill="currentColor" />}</IconButton>
          <IconButton label="Siguiente" onClick={() => advance(1)}><SkipForward size={17} fill="currentColor" /></IconButton>
          <IconButton label={`Repetición: ${loop === 'off' ? 'desactivada' : loop === 'all' ? 'toda la cola' : 'una pista'}`} aria-pressed={loop !== 'off'} onClick={() => setLoop(loop === 'off' ? 'all' : loop === 'all' ? 'one' : 'off')}><RepeatIcon size={17} /></IconButton>
        </div>
        <div className="timeline">
          <time>{time(position)}</time>
          <Slider label="Posición de reproducción" min={0} max={displayDuration || 1} step={0.1} value={Math.min(position, displayDuration)} fill={displayDuration ? position / displayDuration * 100 : 0} disabled={!displayDuration}
            onPointerDown={event => {
              if (!event.isPrimary || event.button !== 0) return;
              event.preventDefault();
              event.currentTarget.focus();
              event.currentTarget.setPointerCapture(event.pointerId);
              setScrubbing(pointerTime(event));
            }}
            onPointerMove={event => {
              if (event.currentTarget.hasPointerCapture(event.pointerId)) setScrubbing(pointerTime(event));
            }}
            onChange={event => seek(+event.target.value)}
            onPointerUp={event => {
              if (event.currentTarget.hasPointerCapture(event.pointerId)) seek(pointerTime(event));
              setScrubbing(null);
            }}
            onLostPointerCapture={() => setScrubbing(null)}
            onPointerCancel={() => setScrubbing(null)}
            onBlur={() => setScrubbing(null)} />
          <time>{time(displayDuration)}</time>
        </div>
      </div>
      <div className="player-tools">
        <IconButton label="Detener" disabled={!playback.path} onClick={() => desktop?.control('stop')}><Square size={14} fill="currentColor" /></IconButton>
        <IconButton className="icon-button speaker" label={playback.muted ? 'Restaurar sonido' : 'Silenciar'} aria-pressed={playback.muted} onClick={() => desktop?.control('mute')}><VolumeIcon size={18} /></IconButton>
        <Slider label="Volumen" min={0} max={100} value={playback.volume} fill={playback.muted ? 0 : playback.volume} onChange={event => desktop?.control('volume', +event.target.value)} />
        <span className="tools-divider" />
        <IconButton label="Cola de reproducción" aria-pressed={showQueue} onClick={() => setShowQueue(!showQueue)}><ListMusic size={20} /></IconButton>
        <IconButton label={playback.fullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'} className="icon-button fullscreen-button" onClick={() => desktop?.action('fullscreen')}>{playback.fullscreen ? <Minimize size={17} /> : <Maximize2 size={17} />}</IconButton>
        <IconButton label="Abrir archivo" className="icon-button compact-open" onClick={() => desktop?.open(false)}><FolderOpen size={17} /></IconButton>
      </div>
    </footer>
    <Equalizer open={panel==='eq'} close={()=>setPanel(null)}/>
    <Export open={panel==='export'} close={()=>setPanel(null)} currentPath={playback.path}/>
    <AudioLight path={lit && !isVideo?playback.path:undefined} art={active?.art}/>
    <canvas ref={ambient} className="ambient" aria-hidden="true" />
    {dragging && <div className="drop-target"><FolderPlus size={36} /><strong>Suelta tus archivos o carpetas</strong></div>}
  </div>;
}

createRoot(document.getElementById('root')!).render(<App />);
