import {PerformanceSettings} from './PerformanceSettings';
import {useEdgePanel} from './useEdgePanel';
import {useVideoLaunch} from './VideoLaunch';
import {Home} from './Home';
import {Images,House} from 'lucide-react';
import {ImagePanel} from './ImagePanel';
import type {Photo} from './desktop';
import {MediaInfo} from './MediaInfo';
import {TimelineHint} from './TimelineHint';
import {CinemaControls,TrackSettings, TrackNotice} from './Tracks';
import { titleInk } from './colors';
import { ambientLight } from './ambient';
import {
  Sun, Moon, SlidersVertical, FileOutput, AudioLines, ChevronDown, ChevronUp, Clapperboard, Disc3, Film, FolderOpen, FolderPlus,
  Layers, ListMusic, Maximize, Maximize2, Minimize, Minus, Music2,
  Pause, PictureInPicture2, Pin, Play, Plus, Repeat, Repeat1, Search, Settings2, Shuffle,
  SkipBack, SkipForward, Square, SquareMinus, Volume2, VolumeX, X,
} from 'lucide-react';
import { memo, type ComponentProps, type CSSProperties, type DragEvent, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import cover from '../assets/brand/cover.png';
import logo from '../assets/brand/logo.png';
import { basename, desktop, initialPlayback, type HistoryEntry, type Library, type MediaItem, time } from './desktop';
import { usePages } from './pages';
import { skins, skinWallpaper, useAlbumColors, useAppearance, type ColorMode, type PlayerLayout, type Skin } from './appearance';
import { FeedbackSettings, playSliderFeedback } from './feedback';
import { usePlaybackShortcuts } from './shortcuts';
import {AudioLight,AudioSpectrum} from './AudioLight';
import {Equalizer} from './Equalizer';
import {Export} from './Export';
import {NetworkSource} from './NetworkSource';
import { Backdrop, Launch, useWallpaper } from './Wallpaper';
import './style.css';
import './themes.css';
import './phase3.css';
import './appearance.css';
import './interaction.css';

import './playback.css';

type View = 'home' | 'tracks' | 'albums' | 'videos' | 'theater';
type Loop = 'off' | 'all' | 'one';
const views = {
  home: { label: 'Inicio', icon: House },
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

const Artwork=memo(function Artwork({ item }: { item?: MediaItem }) {
  return <span className="artwork">{item?.art ? <img src={item.art} alt="" loading="lazy" /> : item?.kind === 'video' ? <Film /> : <Music2 />}</span>;
});

function Empty({ icon: Icon, title, children }: { icon: typeof Music2; title: string; children?: React.ReactNode }) {
  return <div className="empty"><span className="empty-icon"><Icon size={22} /></span><strong>{title}</strong>{children}</div>;
}

const albumOrder=(a:MediaItem,b:MediaItem)=>(a.disc??1)-(b.disc??1) || (a.track??0)-(b.track??0)
  || a.path.localeCompare(b.path,'es',{numeric:true});
const albumKey = (item: MediaItem) => JSON.stringify([item.album, item.artist]);

function App() {
  const [library, setLibrary] = useState<Library>({ items: [], folders: [], scanning: false });
  const [playback, setPlayback] = useState(initialPlayback);
  const [history,setHistory]=useState<HistoryEntry[]>([]);
  const initialView=useRef(true);
  const albumQueue=useRef<string[]>([]);
  const [requestedView, setView] = useState<View>('tracks');
  const [query, setQuery] = useState('');
  const [album, setAlbum] = useState<string | null>(null);
  const [queue, setQueue] = useState<string[]>([]);
  const [queuePinned, pinQueue] = useState(false);
  const [photo,setPhoto] = useState<Photo>();
  const [panel, setPanel] = useState<'images' | 'info' | 'codecs' | 'glass' | 'folders' | 'eq' | 'export' | 'settings' | 'network' | null>(null);
  const [captureError,setCaptureError] = useState('');
  useEffect(()=>{
    if (!captureError) return;
    const timeout=setTimeout(()=>setCaptureError(''),3000);
    return ()=>clearTimeout(timeout);
  },[captureError]);
  const appearance = useAppearance();
  const wallpaper = useWallpaper();
  const animatedSkin = wallpaper.custom ? undefined : appearance.skin;
  const { skin, mode, layout, hideTitle, lightMode } = appearance;
  const [glass, setGlass] = useState(() => Number(localStorage.getItem('amp-glass') ?? '45'));
  const [crossfade,setCrossfade]=useState(()=>Math.min(12,Math.max(0,Number(localStorage.getItem('amp-crossfade'))||0)));
  const mixing=useRef('');
  const [shuffle, setShuffle] = useState(false);
  const [loop, setLoop] = useState<Loop>('off');
  const [dragging, setDragging] = useState(false);
  const [hint,setHint]=useState<{seconds:number;x:number}>();
  const [scrubbing, setScrubbing] = useState<number | null>(null);
  const heading = useRef<HTMLDivElement>(null);
  const playerLight = useRef<HTMLCanvasElement>(null);
  const ambient = useRef<HTMLCanvasElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const handledEnd = useRef('');
  const dragDepth = useRef(0);

  useEffect(() => {
    if (!desktop) return;
    const light = ambientLight(ambient.current!, canvas.current!, heading.current!, titleInk, playerLight.current!);
    let path = '';
    const target=canvas.current!;
    const api=desktop;
    function measure(){
      api.viewport(Math.ceil(target.clientWidth*devicePixelRatio),Math.ceil(target.clientHeight*devicePixelRatio));
    }
    const observer=new ResizeObserver(measure);
    observer.observe(target);
    window.addEventListener('resize',measure);
    const draw:Parameters<typeof api.onFrame>[0]=({width,height,rgba,texture,resized:changed})=>{
      if(texture)return light.frame(rgba,!!changed,192,108);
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
    };
    function receive(event:MessageEvent){
      const frame=event.data?.ampFrame;
      if(event.source!==window || !frame?.transfer || !(frame.rgba instanceof Uint8Array))return;
      try{draw(frame)}finally{api.control('ack',frame.generation)}
    }
    window.addEventListener('message',receive);
    const listeners = [
      ()=>window.removeEventListener('message',receive),
      ()=>observer.disconnect(),
      ()=>window.removeEventListener('resize',measure),
      light.dispose,
      desktop.onImage(file=>{setPhoto(file); setPanel('images');}),
      desktop.onSeeking(light.reset),
      desktop.onLibrary(setLibrary),
      desktop.onHistory(entries=>{
        setHistory(entries);
        if(initialView.current && entries.length) setView('home');
        initialView.current=false;
      }),
      desktop.onState(state => {
        if (path !== state.path || state.error) light.reset();
        if(state.path) initialView.current=false;
        path = state.path;
        setPlayback(state);
      }),
      desktop.onFrame(draw),
    ];
    desktop.languages(localStorage.getItem('amp-audio')||'',localStorage.getItem('amp-sub')||'');
    desktop.ready();
    return () => listeners.forEach(dispose => dispose());
  }, []);

  // Playback position updates should not rebuild the library indexes.
  const byPath = useMemo(() => new Map(library.items.map(item => [item.path, item])), [library.items]);
  const networkItem: MediaItem | undefined = playback.network ? {
    path:playback.path, title:new URL(playback.path).hostname, artist:'', album:'',
    kind:playback.video ? 'video' : 'audio', duration:playback.duration,
    codec:'Red', width:canvas.current?.width ?? 0, height:canvas.current?.height ?? 0,
  } : undefined;
  const active = networkItem ?? byPath.get(playback.path);
  const activeTitle = active?.title || (playback.path ? basename(playback.path) : 'Sin reproducción');
  const isVideo = active?.kind === 'video';
  const videoLaunch=useVideoLaunch(canvas,playback,requestedView==='theater');
  const view=videoLaunch.lifting?'videos':requestedView;
  const showTheater=view==='theater';
  const autoTitle=showTheater && !!playback.path && !playback.fullscreen;
  const topBar=useEdgePanel(autoTitle);
  const navigation=useEdgePanel(showTheater);
  const queuePeek=useEdgePanel(showTheater && !queuePinned && !!playback.path);
  const showQueue=queuePinned || queuePeek.open;
  function setShowQueue(value:boolean){
    queuePeek.request(false);
    pinQueue(value);
  }
  const [cinemaCue,setCinemaCue]=useState(0);
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const {tracks, videos, albums} = useMemo(() => {
    const filtered = normalizedQuery ? library.items.filter(item =>
      [item.title, item.artist, item.album, item.codec, basename(item.path)].join(' ').toLocaleLowerCase().includes(normalizedQuery)) : library.items;
    const tracks = filtered.filter(item => item.kind === 'audio');
    const videos = filtered.filter(item => item.kind === 'video');
    return {tracks, videos, albums: Map.groupBy(tracks.filter(item => item.album).sort(albumOrder), albumKey)};
  }, [library.items, normalizedQuery]);
  const items = view === 'videos' ? videos : view === 'albums' ? albums.get(album ?? '') ?? [] : tracks;
  const availableQueue = useMemo(()=>queue.length ? queue : playback.path ? [playback.path] : [],[queue,playback.path]);
  const currentIndex = availableQueue.indexOf(playback.path);

  function switchView(destination: View) {
    initialView.current=false;
    navigation.request(false);
    queuePeek.request(false);
    setView(destination);
    setAlbum(null);
    setPanel(null);
  }

  function play(item: MediaItem, context: MediaItem[] = []) {
    if (context.length) {
      const paths=context.map(track=>track.path);
      albumQueue.current=view==='albums' && album ? paths : [];
      setQueue(paths);
    }
    if (item.kind === 'video') setView('theater');
    desktop?.play(item.path,{crossfade,queue:albumQueue.current.includes(item.path)?albumQueue.current:[]});
  }

  function add(item: MediaItem) {
    setQueue(paths => [...new Set([...(paths.length ? paths : playback.path ? [playback.path] : []), item.path])]);
    setShowQueue(true);
  }

  function returnToGallery(){
    if(requestedView!=='theater' || !active || active.kind!=='video' || playback.network || !videos.includes(active))return;
    videoLaunch.finish(active);
    setShowQueue(false);
    switchView('videos');
  }

  function stop(){
    returnToGallery();
    desktop?.control('stop');
  }

  function advance(direction: number, automatic = false, overlap=false) {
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
    if (!path) {
      if(automatic)returnToGallery();
      return;
    }
    const item = byPath.get(path);
    if(overlap && (item?.kind!=='audio' || path===playback.path))return;
    if (item) play(item);
    else desktop?.play(path);
  }

  useEffect(()=>{
    if(mixing.current!==playback.path)mixing.current='';
    if(!crossfade || active?.kind!=='audio' || loop==='one' || playback.paused || playback.ended ||
      playback.error || playback.network || playback.position<=0 || currentIndex<0 || availableQueue.length<2)return;
    const remaining=playback.duration-playback.position;
    if(remaining>0 && remaining<=Math.min(crossfade,playback.duration/2) && !mixing.current){
      mixing.current=playback.path;
      advance(1,true,true);
    }
  },[playback,crossfade,loop,queue,active]);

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
    setHint(undefined);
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

  const toggleQueue = () => setShowQueue(!queuePinned);
  const toggleShuffle = () => setShuffle(!shuffle);
  const cycleLoop = () => setLoop(loop === 'off' ? 'all' : loop === 'all' ? 'one' : 'off');
  usePlaybackShortcuts({
    stop,
    openInfo: setPanel,
    revealCinema:()=>setCinemaCue(n=>n+1),
    playback, openSettings:()=>setPanel('settings'),
    toggleQueue, toggleShuffle, cycleLoop,
    openEqualizer: () => { if (innerHeight > 395) setPanel('eq'); },
    panel,
    fullscreen: playback.fullscreen,
    showQueue,
    position: playback.position,
    volume: playback.volume,
    closePanel: () => setPanel(null),
    closeQueue: () => setShowQueue(false),
    openExport: () => { if (innerHeight > 395) setPanel('export'); },
    openNetwork: () => { if (desktop) setPanel('network'); },
    saveFrame: () => {
      setCaptureError('');
      void desktop?.saveFrame().then(result=>setCaptureError(result.error || ''),
        ()=>setCaptureError('No se pudo guardar la captura.'));
    },
    focusSearch: () => {
      if (showTheater) setView('tracks');
      requestAnimationFrame(() => search.current?.focus());
    },
    toggle,
    seek,
    advance,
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
  const returnIndex=view==='videos' && videoLaunch.returnPath
    ? videos.findIndex(item=>item.path===videoLaunch.returnPath) : -1;
  const pages = usePages(count, JSON.stringify([view,album,query]), view==='videos'?'grid':view==='albums' && !album?'albums':'tracks',returnIndex);
  const queuePages = usePages(availableQueue.length, String(showQueue), 'queue');
  const countLabel = view === 'albums' && album === null ? (count === 1 ? 'álbum' : 'álbumes')
    : view === 'videos' ? (count === 1 ? 'video' : 'videos') : (count === 1 ? 'pista' : 'pistas');
  const position = scrubbing ?? playback.position;
  const displayDuration = playback.duration || active?.duration || 0;
  function pointerTime(event: React.PointerEvent<HTMLInputElement>) {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    const fraction = (event.clientX - left - 5.5) / Math.max(1, width - 11);
    return Math.max(0, Math.min(1, fraction)) * displayDuration;
  }
  const RepeatIcon = loop === 'one' ? Repeat1 : Repeat;
  const VolumeIcon = playback.muted || !playback.volume ? VolumeX : Volume2;
  const selectedAlbum = useMemo(() => album && view === 'albums'
    ? library.items.filter(item => item.kind === 'audio' && albumKey(item) === album).sort(albumOrder) : [], [library.items, album, view]);
  const portrait = selectedAlbum.find(item => item.art) ?? selectedAlbum[0];
  const albumColors = useAlbumColors(portrait);
  const title = album && view === 'albums' ? portrait?.album ?? 'Álbumes' : views[view].label;

  const trackRows=useMemo(()=>items.slice(pages.start,pages.end).map((item, index) => <div className={`track-row ${item.path === playback.path ? 'current' : ''}`} key={item.path}>
      <button className="track-play" aria-label={`Reproducir ${item.title}`} onClick={() => play(item, items)}>
        <span className="track-index">{item.path === playback.path && !playback.paused ? <AudioLines size={16} /> : String(pages.start + index + 1).padStart(2, '0')}</span>
        <span className="track-info">
          {!portrait && <Artwork item={item.art ? item : albums.get(albumKey(item))?.find(track=>track.art) ?? item} />}
          <span className="track-name"><strong>{item.title}</strong>{(item.artist || item.album) && <span>{[item.artist, item.album].filter(Boolean).join(' · ')}</span>}</span>
        </span>
        <span className="track-format">{item.codec || '—'}</span>
        <time>{item.duration ? time(item.duration) : '—'}</time>
      </button>
      <IconButton label={`Añadir ${item.title} a la cola`} onClick={() => add(item)}><Plus size={16} /></IconButton>
    </div>),
    [items,pages.start,pages.end,playback.path,playback.paused,portrait,albums,view,album,crossfade]);

  const queueRows=useMemo(()=>showQueue ? availableQueue.slice(queuePages.start,queuePages.end).map((path, offset) => {
          const index = queuePages.start + offset;
          const item = path === networkItem?.path ? networkItem : byPath.get(path);
          const name = item?.title || basename(path);
          return <li key={path} className={path === playback.path ? 'current' : ''}>
            <button className="queue-track" aria-label={`Reproducir ${name}`} onClick={() => item ? play(item) : desktop?.play(path)}><Artwork item={item} /><span><strong>{name}</strong><small>{path === playback.path ? 'En reproducción' : item?.artist || (item?.duration ? time(item.duration) : '')}</small></span></button>
            <div className="queue-actions">
              <IconButton label={`Subir ${name}`} disabled={index === 0} onClick={() => moveQueued(path, -1)}><ChevronUp size={13} /></IconButton>
              <IconButton label={`Bajar ${name}`} disabled={index === availableQueue.length - 1} onClick={() => moveQueued(path, 1)}><ChevronDown size={13} /></IconButton>
              {path !== playback.path && <IconButton label={`Quitar ${name} de la cola`} onClick={() => setQueue(availableQueue.filter(entry => entry !== path))}><X size={14} /></IconButton>}
            </div>
          </li>;
        }) : null,
    [showQueue,availableQueue,queuePages.start,queuePages.end,byPath,playback.path,playback.network,playback.video,playback.duration,crossfade]);

  const albumTiles=useMemo(()=>view==='albums' && album===null ? Array.from(albums).slice(pages.start,pages.end).map(([key, group]) => <button className="media-tile" title={[group[0].album,group[0].artist].filter(Boolean).join(" · ")} key={key} onClick={() => setAlbum(key)}>
            <Artwork item={group.find(item => item.art) ?? group[0]} /><strong>{group[0].album}</strong><span>{group[0].artist || (group.length === 1 ? '1 pista' : `${group.length} pistas`)}</span>
          </button>) : null,
    [view,album,albums,pages.start,pages.end]);

  const videoTiles=useMemo(()=>view==='videos' ? videos.slice(pages.start,pages.end).map(item => <article className="media-tile video-tile" key={item.path}>
            <button ref={item.path===videoLaunch.returnPath?videoLaunch.destination:undefined} className="video-thumb" aria-label={`Reproducir ${item.title}`} onClick={event=>{videoLaunch.launch(event.currentTarget,item);play(item,videos)}}><Artwork item={item} /><span className="video-play"><Play size={19} fill="currentColor" /></span><time>{item.duration ? time(item.duration) : '—'}</time></button>
            <div className="video-details"><strong title={item.title}>{item.title}</strong><IconButton label={`Añadir ${item.title} a la cola`} onClick={() => add(item)}><Plus size={16} /></IconButton></div>
            <span>{[item.height ? `${item.height}p` : '', item.codec].filter(Boolean).join(' · ')}</span>
          </article>) : null,
    [view,videos,pages.start,pages.end,videoLaunch.returnPath,playback.path,crossfade]);

  const [idleBar,setIdleBar]=useState(false);
  const hideBar=autoTitle && !isVideo && !playback.paused && !playback.error && !playback.ended;
  useEffect(()=>{
    setIdleBar(false);
    if(!hideBar)return;
    const timer=setTimeout(()=>setIdleBar(true),3000);
    return ()=>clearTimeout(timer);
  },[hideBar,playback.path]);
  const lit = playback.path && !playback.error && !playback.ended;
  return <div data-audio-view={showTheater && !!lit && !isVideo || undefined} data-auto-title={autoTitle || undefined}
    data-top-open={autoTitle && (topBar.open || panel==='settings' || panel==='glass') || undefined}
    onPointerLeave={()=>{
      topBar.request(false,220);
      navigation.request(false,220);
      queuePeek.request(false,220);
    }}
    data-skin={animatedSkin ?? 'custom'} data-player={layout} data-color-mode={mode}
    className={`app ${hideTitle && !playback.fullscreen && playback.path ? 'hide-playback-title' : ''} ${lightMode?'light':''} ${lit ? (isVideo?'lit':'lit audio-lit') : ''} ${playback.fullscreen ? 'is-fullscreen' : ''} ${showQueue ? 'queue-open' : ''}`}
    style={{ '--glass': glass / 100, '--skin-wallpaper': skinWallpaper(skin), ...wallpaper.style } as CSSProperties}
    onKeyDownCapture={event=>{
      if (event.key==='Tab' || event.key.startsWith('Arrow')) event.currentTarget.dataset.keyboard='true';
    }}
    onPointerMove={event=>{
      if(showTheater && event.pointerType!=='touch' && !event.buttons && innerHeight>395){
        const {clientX:x,clientY:y}=event;
        if(autoTitle)topBar.request(y<=(topBar.open?56:16),y>56?220:0);
        const left=innerWidth<=760?54:176;
        const edge=x<=24 || event.nativeEvent.getCoalescedEvents?.().some(p=>p.clientX<=24);
        if(y>16 && x<=left+12 && (navigation.open || edge))navigation.request(true);
        else navigation.request(false,220);
        if(!queuePinned && playback.path){
          const distance=innerWidth-x;
          if(queuePeek.open && distance<=Math.min(264,innerWidth*.85)+12)queuePeek.request(true);
          else if(distance<=16 && y>80 && y<innerHeight-100 && !panel)queuePeek.request(true,160);
          else queuePeek.request(false,240);
        }
      }
      if (event.currentTarget.dataset.keyboard) delete event.currentTarget.dataset.keyboard;
    }}
    onPointerDown={event=>{delete event.currentTarget.dataset.keyboard}}
    onDragEnter={event => {
      if (!event.dataTransfer.types.includes('Files')) return;
      if (++dragDepth.current === 1) setDragging(true);
    }}
    onDragLeave={() => { if (--dragDepth.current <= 0) { dragDepth.current = 0; setDragging(false); } }}
    onDragOver={event => { if (event.dataTransfer.types.includes('Files')) event.preventDefault(); }}
    onDrop={onDrop}>
    <Backdrop skin={animatedSkin} paused={!!lit && (showTheater || isVideo || animatedSkin!=='nocturne')}/>
    <Launch skin={animatedSkin}/>
    <header className="titlebar" onDoubleClick={() => desktop?.action('maximize')}>
      <div className="wordmark"><img src={logo} alt="" /><span>V–AMPERE</span></div>
      <div className="titlebar-path"><span>Biblioteca local</span><span className="titlebar-path-slash">/</span><span>{showTheater ? 'Reproducción' : title}</span></div>
      <div className="window-actions" onDoubleClick={event => event.stopPropagation()}>
        <IconButton className="icon-button studio-action" label="Ecualizador" onClick={()=>setPanel('eq')}><SlidersVertical size={15}/></IconButton>
        <IconButton className="icon-button studio-action" label="Convertir" title="Convertir (Ctrl+R)" onClick={()=>setPanel('export')}><FileOutput size={15}/></IconButton>
        <IconButton label={lightMode?'Modo oscuro':'Modo claro'} onClick={() => appearance.setMode(lightMode ? 'dark' : 'light')}>{lightMode?<Moon size={16}/>:<Sun size={16}/>}</IconButton>
        <IconButton label="Ajustar cristal" aria-pressed={panel === 'glass'} onClick={() => setPanel(panel === 'glass' ? null : 'glass')}><Layers size={15} /></IconButton>
        <IconButton label="Siempre encima" aria-pressed={playback.pinned} onClick={() => desktop?.action('pin')}><Pin size={15} /></IconButton>
        <IconButton label="Modo compacto" onClick={() => desktop?.action('mini')}><PictureInPicture2 size={16} /></IconButton>
        <IconButton label="Ajustes" aria-expanded={panel === 'settings'} onClick={() => setPanel(panel === 'settings' ? null : 'settings')}><Settings2 size={16} /></IconButton>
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

    {panel === 'settings' && <section className="popover appearance-panel" aria-label="Ajustes">
      <div className="popover-heading"><h2>Ajustes</h2><IconButton label="Cerrar ajustes" onClick={() => setPanel(null)}><X size={16} /></IconButton></div>
      <label className="setting-row">Modo de color
        <select value={mode} onChange={event => appearance.setMode(event.target.value as ColorMode)}>
          <option value="system">Seguir al sistema</option>
          <option value="dark">Oscuro</option>
          <option value="light">Claro</option>
        </select>
      </label>
      <PerformanceSettings/>
      <TrackSettings state={playback}/>
      {(['audio','sub'] as const).map(kind=><label className="setting-row" key={kind}>
        {kind==='audio'?'Audio preferido':'Subtítulos preferidos'}
        <select defaultValue={localStorage.getItem('amp-'+kind)||''} onChange={e=>{
          localStorage.setItem('amp-'+kind,e.target.value);
          desktop?.languages(localStorage.getItem('amp-audio')||'',localStorage.getItem('amp-sub')||'');
        }}>
          <option value="">Automático</option>
          {kind==='sub'&&<option value="no">Desactivados</option>}
          {Object.entries({spa:'Español',jpn:'Japonés',eng:'Inglés',por:'Portugués',fra:'Francés',deu:'Alemán',kor:'Coreano',zho:'Chino'}).map(([code,name])=><option key={code} value={code}>{name}</option>)}
        </select>
      </label>)}
      <button className="text-button secondary" disabled={!history.length} onClick={()=>desktop?.clearHistory()}>Borrar historial</button>
      <fieldset className="skin-selector">
        <legend>Tema visual</legend>
        {(Object.keys(skins) as Skin[]).map(id => <label key={id} style={{ '--wallpaper': skinWallpaper(id) } as CSSProperties}>
          <input type="radio" name="skin" value={id} disabled={wallpaper.busy} checked={id === animatedSkin} onChange={() => { void wallpaper.choose(); appearance.setSkin(id); }} />
          <span>{skins[id]}</span>
        </label>)}
        <label className="custom-wallpaper" data-selected={!!wallpaper.custom}>
          <input type="file" aria-label="Cargar fondo propio" disabled={wallpaper.busy} accept="image/png,image/jpeg,image/webp"
            onChange={event=>{
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) void wallpaper.choose(file);
            }}/>
          {wallpaper.busy ? 'Procesando…' : wallpaper.custom ? 'Cambiar fondo' : '+ Fondo propio'}
        </label>
      </fieldset>
      <small>JPG, PNG o WebP · 2560 × 1440 (16:9) · Recorte centrado</small>
      {wallpaper.error && <p role="alert">{wallpaper.error}</p>}
      {wallpaper.custom && <button className="text-button" onClick={()=>void wallpaper.choose()} disabled={wallpaper.busy}>Quitar fondo</button>}
      <label className="setting-row">Diseño del reproductor
        <select aria-label="Diseño del reproductor" value={layout} onChange={event => appearance.setLayout(event.target.value as PlayerLayout)}>
          <option value="classic">Clásico</option>
          <option value="music">Inspirado en Apple Music</option>
        </select>
      </label>
      <label className="setting-row">Ocultar título sobre el contenido
        <input type="checkbox" checked={hideTitle} onChange={event => appearance.setHideTitle(event.target.checked)} />
      </label>
      <label className="setting-row mix-setting">Crossfade de audio
        <input aria-label="Crossfade de audio" type="range" min="0" max="12" step="1" value={crossfade}
          onChange={event=>{setCrossfade(+event.target.value);localStorage.setItem('amp-crossfade',event.target.value)}}/>
        <output>{crossfade ? crossfade+' s' : 'Off'}</output>
      </label>
      <FeedbackSettings />
    </section>}

    <div className={`workspace ${navigation.open?'sidebar-open':''} ${showTheater ? 'show-theater' : ''}`}>
      <button className="sidebar-reveal" aria-label="Mostrar navegación" aria-expanded={navigation.open}
        onClick={()=>navigation.request(true)}/>
      <aside className="sidebar">
        <div>
          <p className="navigation-label">BIBLIOTECA</p>
          <nav aria-label="Biblioteca">
            {(Object.keys(views) as View[]).map(destination => {
              const { label, icon: Icon } = views[destination];
              return <button key={destination} data-view={destination} aria-current={view === destination ? 'page' : undefined} onClick={() => switchView(destination)}><Icon size={16} /><span>{label}</span></button>;
            })}
            <button aria-label="Imágenes" title="Imágenes" onClick={()=>setPanel('images')}><Images size={16}/><span>Imágenes</span></button>
          </nav>
        </div>
        <div className="sidebar-bottom">
          <button className="sidebar-action" title="Gestionar carpetas" aria-expanded={panel === 'folders'} onClick={() => setPanel(panel === 'folders' ? null : 'folders')}><FolderOpen size={16} /><span>Carpetas</span><ChevronUp size={14} className="folder-chevron" /></button>
          <div className={`library-status ${library.scanning ? 'shimmer' : ''}`} role="status"><span className={library.scanning ? 'status-light scanning' : 'status-light'} />{library.scanning ? 'Indexando…' : desktop ? 'Biblioteca local' : 'Vista web'}</div>
        </div>
      </aside>

      {panel === 'folders' && <section className="popover folders-panel" aria-label="Carpetas de la biblioteca">
        <div className="popover-heading"><strong>Carpetas de la biblioteca</strong><IconButton label="Cerrar carpetas" onClick={() => setPanel(null)}><X size={16} /></IconButton></div>
        <div className="folders-list">{library.folders.length ? library.folders.map(path => <div key={path}><span title={path}>{path}</span><IconButton label={`Quitar ${path}`} onClick={() => desktop?.removeFolder(path)}><X size={14} /></IconButton></div>) : <p>Todavía no hay carpetas en la biblioteca.</p>}</div>
        <button className="text-button secondary" onClick={() => desktop?.open(true)}><FolderPlus size={16} />Añadir carpeta</button>
      </section>}

      <main className={`library-view ${portrait ? 'album-view' : ''}`} style={albumColors} hidden={showTheater}>
        <div className="library-header">
          {portrait && <Artwork item={portrait} />}
          <div className="library-heading">
            {album && view === 'albums' && <button className="back-link" onClick={() => setAlbum(null)}>‹ Álbumes</button>}
            <h1>{title}</h1>
            {portrait?.artist && <span className="album-artist">{portrait.artist}</span>}
            <span className="collection-count">{view==='home'?history.length+' recientes':count+' '+countLabel}</span>
          </div>
          <label className="search">
            <Search size={16} /><input ref={search} type="search" aria-label="Buscar en la biblioteca" value={query} onChange={e => setQuery(e.target.value)} placeholder="Buscar en la biblioteca" />
            {!query && <kbd>Ctrl F</kbd>}
          </label>
        </div>

        {!library.items.length && library.scanning && <div className="scan-skeleton" role="status" aria-label="Indexando biblioteca">
          {[0,1,2,3].map(row => <i key={row} className="shimmer" />)}
        </div>}
        {!library.items.length && !library.scanning && !query && view === 'tracks' && <section className="import-banner">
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

        {portrait && selectedAlbum.length > 0 && <div className="library-toolbar album-toolbar">
          <button className="text-button primary" onClick={() => play(selectedAlbum[0], selectedAlbum)}><Play size={14} fill="currentColor" />Reproducir álbum</button>
        </div>}

        {!portrait && (library.items.length > 0 || view !== 'tracks' || query) && <div className="library-toolbar">
          <button className="text-button secondary" onClick={() => desktop?.open(false)}><FolderOpen size={15} />Abrir archivo</button>
          <button className="text-button quiet" onClick={() => desktop?.open(true)}><FolderPlus size={15} />Añadir carpeta</button>
        </div>}

        {view==='home' && <Home entries={history.filter(item=>[item.title,item.artist,item.album].join(' ').toLocaleLowerCase().includes(normalizedQuery))} play={(item,resume)=>{
          const paths=item.queue.length?item.queue:[item.path];
          albumQueue.current=item.queue;
          setQueue(paths);
          desktop?.play(paths[0],{resume,crossfade,queue:item.queue});
          switchView('theater');
        }}/>}
        <div className="page-area" hidden={view==='home'} ref={pages.area}>
        {view==='home' || !library.items.length && (library.scanning || (!query && view==='tracks')) ? null : view === 'albums' && album === null ? (
          albums.size ? <div className="media-grid albums-grid">{albumTiles}</div> : <Empty icon={Disc3} title={query ? 'No hay álbumes que coincidan' : 'Aún no hay álbumes'} />
        ) : view === 'videos' ? (
          videos.length ? <div className="media-grid videos-grid">{videoTiles}</div> : <Empty icon={Film} title={query ? 'No hay videos que coincidan' : 'Aún no hay videos'}>{!library.items.length && <button className="text-button secondary" onClick={() => desktop?.open(false)}><FolderOpen size={16} />Abrir archivo</button>}</Empty>
        ) : (
          <div className="track-table" aria-label="Pistas">
            <div className="track-columns"><span>#</span><span>Título</span><span className="track-format">Formato</span><span>Duración</span><span /></div>
            {trackRows}
            {!items.length && (library.items.length > 0 || query) && <Empty icon={Music2} title={library.scanning ? 'Buscando archivos…' : query ? 'No hay pistas que coincidan' : 'Aún no hay pistas'} />}
          </div>
        )}
        {pages.pager}</div>
      </main>

      <main className="theater-view" hidden={!showTheater}>
        <div className="theater-heading" ref={heading}>
          <h1 hidden={hideTitle && !playback.fullscreen && !!playback.path}>{activeTitle}</h1>
          {isVideo&&<CinemaControls key={playback.path} state={playback} cue={cinemaCue}/>}
          {!playback.fullscreen && <IconButton label="Pantalla completa" onClick={() => desktop?.action('fullscreen')}><Maximize size={18} /></IconButton>}
        </div>
        <div data-playing={!!playback.path && !playback.paused && !playback.ended || undefined} className={`media-stage ${isVideo ? 'video-stage' : 'audio-stage'}`} onDoubleClick={event => {
          if (event.button === 0) desktop?.action('fullscreen');
        }}>
          <AudioSpectrum hidden={isVideo}/>
          {!isVideo && playback.path && <div className="listening">
            <strong>{activeTitle}</strong>
            <span>{[active?.artist,active?.album].filter(Boolean).join(' · ')}</span>
          </div>}
          <canvas id="video-frame" ref={canvas} hidden={!isVideo} aria-label="Video en reproducción" />
          {!isVideo && (playback.path ? <Artwork item={active} /> : <Empty icon={Clapperboard} title="Sin reproducción"><button className="text-button primary" onClick={() => desktop?.open(false)}><FolderOpen size={16} />Abrir archivo</button></Empty>)}
        </div>
      </main>

      {showQueue && <aside className="queue-panel" aria-label="Cola de reproducción">
        <div className="queue-heading"><h2>Cola</h2><span>{availableQueue.length}</span><button className="clear-queue" disabled={!queue.length} onClick={() => setQueue([])}>Vaciar</button><IconButton label="Cerrar cola" onClick={() => setShowQueue(false)}><X size={16} /></IconButton></div>
        <div className="page-area" ref={queuePages.area}>
        {availableQueue.length ? <ol>{queueRows}</ol> : <Empty icon={ListMusic} title="Cola vacía"><p>Añade pistas o videos desde la biblioteca.</p></Empty>}
        {queuePages.pager}</div>
      </aside>}
    </div>

    {videoLaunch.overlay}
    <TrackNotice state={playback}/>
    {(panel==='info' || panel==='codecs') && <MediaInfo item={active} state={playback} page={panel}
      change={setPanel} close={()=>setPanel(null)}/>}
    {playback.error && <div className="notice" role="status"><span>{playback.error}</span></div>}
    {captureError && !playback.error && <div className="notice" role="status"><span>{captureError}</span></div>}
    <footer className="player" data-auto-hidden={hideBar && idleBar || undefined} data-idle={!playback.path || undefined} aria-label="Controles de reproducción">
      <div className="player-light" aria-hidden="true"><canvas ref={playerLight} width={64} height={1} /></div>
      <button className="now-playing" aria-label="Ver reproducción actual" title="Ver reproducción actual" onClick={() => switchView('theater')}>
        {!playback.path && layout === 'music' && <img className="idle-logo" src={logo} alt="" />}
        <Artwork item={active} /><span><strong>{activeTitle}</strong><small>{active?.artist || active?.album || (playback.path ? active?.codec : 'Abre un archivo para empezar')}</small></span></button>
      <div className="transport">
        <div className="transport-buttons">
          <IconButton label="Aleatorio" aria-pressed={shuffle} onClick={toggleShuffle}><Shuffle size={16} /></IconButton>
          <IconButton label="Anterior" onClick={() => playback.position > 3 ? seek(0) : advance(-1)}><SkipBack size={17} fill="currentColor" /></IconButton>
          <IconButton label={playback.path && !playback.paused && !playback.ended ? 'Pausar' : 'Reproducir'} className="icon-button play-button" onClick={toggle}>{playback.path && !playback.paused && !playback.ended ? <Pause size={19} fill="currentColor" /> : <Play size={19} fill="currentColor" />}</IconButton>
          <IconButton label="Siguiente" onClick={() => advance(1)}><SkipForward size={17} fill="currentColor" /></IconButton>
          <IconButton label={`Repetición: ${loop === 'off' ? 'desactivada' : loop === 'all' ? 'toda la cola' : 'una pista'}`} aria-pressed={loop !== 'off'} onClick={cycleLoop}><RepeatIcon size={17} /></IconButton>
        </div>
        <div className="timeline">
          {hint&&displayDuration>0&&<TimelineHint state={playback} {...hint}/>}
          <time>{time(position)}</time>
          <Slider label="Posición de reproducción" min={0} max={displayDuration || 1} step={0.1} value={Math.min(position, displayDuration)} fill={displayDuration ? position / displayDuration * 100 : 0} disabled={!displayDuration}
            onPointerDown={event => {
              if (!event.isPrimary || event.button !== 0) return;
              event.preventDefault();
              event.currentTarget.focus();
              event.currentTarget.setPointerCapture(event.pointerId);
              setScrubbing(pointerTime(event));
            }}
            onPointerLeave={()=>setHint(undefined)}
            onPointerMove={event => {
              const parent=event.currentTarget.parentElement!.getBoundingClientRect();
              setHint({seconds:pointerTime(event),x:Math.min(innerWidth-100,Math.max(100,event.clientX))-parent.left});
              if (event.currentTarget.hasPointerCapture(event.pointerId)) setScrubbing(pointerTime(event));
            }}
            onChange={event => seek(+event.target.value)}
            onPointerUp={event => {
              if (event.currentTarget.hasPointerCapture(event.pointerId)) {
                seek(pointerTime(event));
                playSliderFeedback();
              }
              setScrubbing(null);
            }}
            onLostPointerCapture={() => setScrubbing(null)}
            onPointerCancel={() => setScrubbing(null)}
            onBlur={() => setScrubbing(null)} />
          <time>{time(displayDuration)}</time>
        </div>
      </div>
      <div className="player-tools">
        <IconButton label="Detener" disabled={!playback.path} onClick={stop}><Square size={14} fill="currentColor" /></IconButton>
        <IconButton className="icon-button speaker" label={playback.muted ? 'Restaurar sonido' : 'Silenciar'} aria-pressed={playback.muted} onClick={() => desktop?.control('mute')}><VolumeIcon size={18} /></IconButton>
        <Slider label="Volumen" min={0} max={100} value={playback.volume} fill={playback.muted ? 0 : playback.volume} onChange={event => desktop?.control('volume', +event.target.value)} />
        <span className="tools-divider" />
        <IconButton label="Cola de reproducción" aria-pressed={queuePinned} onClick={toggleQueue}><ListMusic size={20} /></IconButton>
        <IconButton label={playback.fullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'} className="icon-button fullscreen-button" onClick={() => desktop?.action('fullscreen')}>{playback.fullscreen ? <Minimize size={17} /> : <Maximize2 size={17} />}</IconButton>
        <IconButton label="Abrir archivo" className="icon-button compact-open" onClick={() => desktop?.open(false)}><FolderOpen size={17} /></IconButton>
      </div>
    </footer>
    {panel==='images' && <ImagePanel photo={photo} close={()=>{setPhoto(undefined); setPanel(null);}}/>}
    <Equalizer open={panel==='eq'} close={()=>setPanel(null)}/>
    <Export open={panel==='export'} close={()=>setPanel(null)} currentPath={playback.path}/>
    {panel==='network' && <NetworkSource close={()=>setPanel(null)}/>}
    <AudioLight path={lit && !isVideo?playback.path:undefined} art={active?.art}/>
    <canvas ref={ambient} className="ambient" aria-hidden="true" />
    {dragging && <div className="drop-target"><FolderPlus size={36} /><strong>Suelta tus archivos o carpetas</strong></div>}
  </div>;
}

createRoot(document.getElementById('root')!).render(<App />);
