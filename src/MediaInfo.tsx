import {useEffect,useRef} from 'react';
import {X} from 'lucide-react';
import {time,type Playback,type MediaItem} from './desktop';
import {language} from './Tracks';
import './media-info.css';

type Page='info'|'codecs';
type Props={item?:MediaItem; state:Playback; page:Page; change:(page:Page)=>void; close:()=>void};

export function MediaInfo({item,state,page,change,close}:Props) {
  const dialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{dialog.current?.showModal()},[]);
  const stats=state.stats;
  const audio=state.tracks.find(t=>t.type==='audio' && t.id===state.aid);
  const sub=state.tracks.find(t=>t.type==='sub' && t.id===state.sid);
  const bitrate=(rate?:number)=>rate?Math.round(rate/1000)+' kb/s':'—';
  const video=item?.kind==='video';
  const fields=page==='info' ? [
    ['Artista',item?.artist], ['Álbum',item?.album], ['Contenedor',item?.container],
    ['Duración',state.duration?time(state.duration):null],
    ['Tamaño',item?.size?(item.size/1048576).toFixed(1)+' MiB':null],
    ['Ubicación',item?.path?.startsWith('/')?item.path:'En red'],
  ] : [
    ['Vídeo',video?[item.codec.toUpperCase(),item.width && item.width+' × '+item.height,stats?.fps && stats.fps.toFixed(2)+' fps'].filter(Boolean).join(' · '):null],
    ['Audio',audio && [audio.codec.toUpperCase(),language(audio.lang),stats?.sampleRate && stats.sampleRate+' Hz',stats?.channels && stats.channels+' canales'].filter(Boolean).join(' · ')],
    ['Subtítulos',sub?sub.codec.toUpperCase()+' · '+language(sub.lang):'Desactivados'],
    ['Bitrate de vídeo',bitrate(stats?.videoRate)],['Bitrate de audio',bitrate(stats?.audioRate)],
    ['Fotogramas perdidos',video?stats?.drops:null],
  ];
  return <dialog className="media-info" ref={dialog} aria-label="Información del medio" onCancel={close}>
    <header>
      <button aria-pressed={page==='info'} onClick={()=>change('info')}>Información</button>
      <button aria-pressed={page==='codecs'} onClick={()=>change('codecs')}>Códecs</button>
      <button aria-label="Cerrar información" onClick={close}><X size={17}/></button>
    </header>
    <h2 title={item?.title}>{item?.title || 'Sin reproducción'}</h2>
    {item && <dl>{fields.map(([label,value])=><div key={String(label)}>
      <dt>{label}</dt><dd title={String(value??'')}>{value==null || value===''?'—':value}</dd>
    </div>)}</dl>}
  </dialog>;
}
