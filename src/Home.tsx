import {useLayoutEffect,useRef,useState} from 'react';
import {ChevronLeft,ChevronRight,Film,Music2,RotateCcw,X} from 'lucide-react';
import {desktop,time,type HistoryEntry} from './desktop';

type Props={entries:HistoryEntry[];play:(item:HistoryEntry,resume:boolean)=>void};
function Shelf({entries,play}:Props) {
  const video=entries[0].kind==='video';
  const node=useRef<HTMLElement>(null);
  const [count,resize]=useState(1);
  const [page,change]=useState(0);
  useLayoutEffect(()=>{
    const observer=new ResizeObserver(([{contentRect}])=>resize(Math.max(1,Math.floor((contentRect.width+12)/(video?310:206)))));
    observer.observe(node.current!);
    return ()=>observer.disconnect();
  },[video]);
  const pages=Math.ceil(entries.length/count), index=Math.min(page,pages-1);
  const label=video?'Continuar viendo':'Volver a escuchar';
  return <section className="recent" ref={node} aria-label={label}>
    <header><h2>{label}</h2>
      {pages>1 && <div>
        <button disabled={!index} aria-label={label+' · Anterior'} onClick={()=>change(index-1)}><ChevronLeft size={15}/></button>
        {index+1} / {pages}
        <button disabled={index===pages-1} aria-label={label+' · Siguiente'} onClick={()=>change(index+1)}><ChevronRight size={15}/></button>
      </div>}
    </header>
    <div className="recent-items" style={{gridTemplateColumns:'repeat('+count+',minmax(0,1fr))'}}>
      {entries.slice(index*count,(index+1)*count).map(item=>{
        const album=!!item.queue.length;
        const title=album?item.album:item.title;
        return <article key={JSON.stringify([album,item.path])}>
          <button className="recent-play" disabled={item.missing} onClick={()=>play(item,video)}>
            <span className={video?'recent-video':'recent-cover'}>
              {item.art?<img src={item.art} alt=""/>:video?<Film/>:<Music2/>}
              {video&&item.duration>0&&<progress max={item.duration} value={item.position}/>}
            </span>
            <strong title={title}>{title}</strong>
            <small>{item.missing?'Archivo ausente':video?time(item.position)+' / '+time(item.duration):
              [album?'Álbum':'Pista',item.artist].filter(Boolean).join(' · ')}</small>
          </button>
          {item.missing?<button className="recent-action" aria-label={'Quitar del historial '+title} onClick={()=>desktop?.removeHistory(item.path,album)}><X size={16}/></button>:
            video&&<button className="recent-action" title="Empezar de nuevo" aria-label={'Empezar de nuevo '+title} onClick={()=>play(item,false)}><RotateCcw size={15}/></button>}
        </article>;
      })}
    </div>
  </section>;
}
export function Home({entries,play}:Props) {
  if(!entries.length)return <div className="empty">Aquí aparecerán tus vídeos pendientes y tu música reciente.</div>;
  return <div className="home-shelves">{['video','audio'].map(kind=>{
    const items=entries.filter(entry=>entry.kind===kind);
    return items.length?<Shelf key={kind} entries={items} play={play}/>:null;
  })}</div>;
}
