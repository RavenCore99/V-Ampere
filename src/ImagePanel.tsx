import {Pictures} from './Pictures';
import {useLayoutEffect,useEffect,useRef,useState,type PointerEvent} from 'react';
import {Crop,Download,Droplets,FolderOpen,Images,Pencil,RotateCw,Type,Undo2,X} from 'lucide-react';
import {desktop,type Photo} from './desktop';
import './images.css';

const tools = {Recortar:Crop, Dibujar:Pencil, Desenfocar:Droplets, Texto:Type};
type Tool = keyof typeof tools;
type Point = {x:number;y:number};
function rectangle(a:Point,b:Point) {
  return {x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),w:Math.abs(a.x-b.x),h:Math.abs(a.y-b.y)};
}
function copy(source:HTMLCanvasElement) {
  const next = source.cloneNode() as HTMLCanvasElement;
  next.getContext('2d')!.drawImage(source,0,0);
  return next;
}

// Extend the outer strips and corners independently. The middle half of this
// small texture shares its exact display bounds with the full-size photo.
function illuminate(source:HTMLCanvasElement, halo:HTMLCanvasElement) {
  const {width:w,height:h} = source;
  const ctx = halo.getContext('2d')!;
  ctx.clearRect(0,0,256,256);
  function strips(size:number) {
    const edge=Math.max(1,Math.round(size*.025));
    return [[0,edge,0,64],[0,size,64,128],[size-edge,edge,192,64]];
  }
  for (const [x,width,u,du] of strips(w))
    for (const [y,height,v,dv] of strips(h))
      ctx.drawImage(source,x,y,width,height,u,v,du,dv);
  const average=document.createElement('canvas');
  average.width=average.height=1;
  const small=average.getContext('2d')!;
  small.imageSmoothingQuality='high';
  small.drawImage(halo,64,64,128,128,0,0,1,1);
  const [r,g,b]=small.getImageData(0,0,1,1).data;
  halo.closest('dialog')!.style.setProperty('--photo',`rgb(${r} ${g} ${b})`);
}

export function ImagePanel({photo:external,close}:{photo?:Photo;close:()=>void}) {
  const [selected,setSelected]=useState<Photo>();
  const photo=external??selected;
  const tile=useRef<HTMLImageElement|null>(null);
  const opening=useRef(false);
  const moving=useRef<Animation|null>(null);
  const effects=useRef<Animation[]>([]);
  function clearMotion(){
    moving.current?.cancel();
    moving.current=null;
    effects.current.forEach(animation=>animation.cancel());
    effects.current=[];
    tile.current?.removeAttribute('data-flying');
    dialog.current?.removeAttribute('data-moving');
  }
  const dialog=useRef<HTMLDialogElement>(null);
  const surface=useRef<HTMLCanvasElement>(null);
  const halo=useRef<HTMLCanvasElement>(null);
  const history=useRef<HTMLCanvasElement[]>([]);
  const gesture=useRef<Point|null>(null);
  const [selection,select]=useState<ReturnType<typeof rectangle>>();
  const [size,resize]=useState({width:0,height:0});
  const [tool,choose]=useState<Tool>('Recortar');
  const [color,tint]=useState('#64ffde');
  const [text,write]=useState('');
  const [weight,setWeight]=useState(8);
  const [format,setFormat]=useState('png');
  const [status,report]=useState('');
  const [busy,setBusy]=useState(false);

  function fly(back:boolean){
    const image=tile.current,canvas=surface.current!;
    const finish=(returning=back)=>{
      clearMotion();
      if(returning){
        resize({width:0,height:0});
        setSelected(undefined);
        report('');
        history.current=[];
        requestAnimationFrame(()=>image?.closest('button')?.focus({preventScroll:true}));
      }
    };
    clearMotion();
    const start=image?.getBoundingClientRect(),end=canvas.getBoundingClientRect();
    if(!image || !start?.width || !end.width || matchMedia('(prefers-reduced-motion:reduce)').matches)return finish();
    const dx=start.x+start.width/2-end.x-end.width/2;
    const dy=start.y+start.height/2-end.y-end.height/2;
    const scale=Math.min(start.width/end.width,start.height/end.height);
    const bounds=canvas.parentElement!;
    const timing:KeyframeAnimationOptions={
      duration:back?820:1060,direction:back?'reverse':'normal',fill:'both',
      easing:back?'cubic-bezier(.4,0,.24,1)':'cubic-bezier(.28,.04,.16,1)'
    };
    dialog.current!.setAttribute('data-moving','');
    image.setAttribute('data-flying','');
    // Interpolate the whole lit surface from the actual contained thumbnail.
    const flight=bounds.animate([
      {transform:`translate3d(${dx}px,${dy}px,0) scale(${scale})`},
      {transform:'translate3d(0,0,0) scale(1)'}
    ],timing);
    const shade=dialog.current!.querySelector('.photo-shade')!;
    const toolbar=dialog.current!.querySelector('footer')!;
    effects.current=[
      shade.animate([{opacity:0},{opacity:1,offset:.9},{opacity:1}],timing),
      halo.current!.animate([{opacity:0},{opacity:0,offset:.18},{opacity:.82}],timing),
      toolbar.animate([{opacity:0,transform:'translateY(12px)'},{opacity:0,offset:.45},{opacity:1,transform:'none'}],timing)
    ];
    moving.current=flight;
    flight.onfinish=()=>finish(back || flight.playbackRate<0);
  }
  useLayoutEffect(()=>{
    if(opening.current && size.width && !external){
      opening.current=false;
      fly(false);
    }
  },[size,external]);
  function dismiss(){
    if(!external && selected){
      const flight=moving.current;
      if(flight && flight.playState==='running'){
        if(flight.playbackRate>0 && flight.effect?.getTiming().direction==='normal'){
          flight.reverse();
          effects.current.forEach(animation=>animation.reverse());
        }
        return;
      }
      opening.current=false;
      fly(true);
    } else close();
  }
  function refresh() {
    const canvas=surface.current!;
    resize({width:canvas.width,height:canvas.height});
    illuminate(canvas,halo.current!);
    select(undefined);
    gesture.current=null;
    report('');
  }
  function replace(source:HTMLCanvasElement|ImageBitmap) {
    const canvas=surface.current!;
    canvas.width=source.width;
    canvas.height=source.height;
    canvas.getContext('2d')!.drawImage(source,0,0);
    refresh();
  }
  useEffect(()=>{dialog.current!.showModal();},[]);
  useEffect(()=>{
    if (!photo) return;
    if(external){
      clearMotion();
    }
    let active=true;
    history.current=[];
    resize({width:0,height:0});
    report('Abriendo…');
    createImageBitmap(new Blob([new Uint8Array(photo.bytes)])).then(bitmap=>{
      try {
        if (!active) return;
        if (bitmap.width*bitmap.height>64000000 || Math.max(bitmap.width,bitmap.height)>32767)
          throw Error();
        replace(bitmap);
      } finally { bitmap.close(); }
    }).catch(()=>{if(active) report('Imagen dañada, incompatible o demasiado grande.');});
    return ()=>{active=false;};
  },[photo]);

  function remember() {
    const previous=copy(surface.current!);
    const stack=history.current;
    stack.push(previous);
    while (stack.length>1 && (stack.length>12 || stack.reduce((sum,c)=>sum+c.width*c.height,0)>32000000))
      stack.shift();
    return previous;
  }
  function undo() {
    const previous=history.current.pop();
    if (previous) replace(previous);
  }
  function rotate() {
    const previous=remember(), canvas=surface.current!;
    canvas.width=previous.height;
    canvas.height=previous.width;
    const ctx=canvas.getContext('2d')!;
    ctx.setTransform(0,1,-1,0,canvas.width,0);
    ctx.drawImage(previous,0,0);
    ctx.resetTransform();
    refresh();
  }
  function point(event:PointerEvent<HTMLCanvasElement>) {
    const box=event.currentTarget.getBoundingClientRect();
    const unit=(n:number)=>Math.min(1,Math.max(0,n));
    return {x:Math.round(unit((event.clientX-box.left)/box.width)*size.width),
      y:Math.round(unit((event.clientY-box.top)/box.height)*size.height)};
  }
  function start(event:PointerEvent<HTMLCanvasElement>) {
    if (!event.isPrimary || event.button!==0) return;
    const canvas=event.currentTarget, ctx=canvas.getContext('2d')!;
    const p=point(event);
    if (tool==='Texto') {
      if (!text.trim()) return report('Escribe un texto y pulsa sobre la imagen.');
      remember();
      ctx.fillStyle=color;
      ctx.font=`600 ${weight*5}px system-ui`;
      ctx.fillText(text,p.x,p.y);
      refresh();
      return;
    }
    canvas.setPointerCapture(event.pointerId);
    gesture.current=p;
    if (tool==='Dibujar') {
      remember();
      ctx.lineWidth=weight;
      ctx.lineCap='round';
      ctx.strokeStyle=color;
      move(event);
    }
  }
  function move(event:PointerEvent<HTMLCanvasElement>) {
    const a=gesture.current;
    if (!a || !event.isPrimary) return;
    const p=point(event);
    if (tool!=='Dibujar') return select(rectangle(a,p));
    const ctx=event.currentTarget.getContext('2d')!;
    ctx.beginPath();
    ctx.moveTo(a.x,a.y);
    ctx.lineTo(p.x,p.y);
    ctx.stroke();
    gesture.current=p;
  }
  function finish(event:PointerEvent<HTMLCanvasElement>) {
    if (!gesture.current || !event.isPrimary) return;
    const canvas=event.currentTarget,ctx=canvas.getContext('2d')!;
    const {x,y,w,h}=rectangle(gesture.current,point(event));
    if (w && h && tool==='Recortar') {
      const before=remember();
      canvas.width=w;
      canvas.height=h;
      ctx.drawImage(before,-x,-y);
    } else if (w && h && tool==='Desenfocar') {
      const before=remember();
      ctx.save();
      ctx.beginPath();
      ctx.rect(x,y,w,h);
      ctx.clip();
      ctx.filter=`blur(${weight}px)`;
      ctx.drawImage(before,0,0);
      ctx.restore();
    }
    refresh();
  }
  async function save() {
    if (!desktop || !photo) return;
    setBusy(true);
    try {
      const canvas=surface.current!;
      const blob=await new Promise<Blob|null>(done=>canvas.toBlob(done,'image/'+format,.95));
      if (!blob) throw Error();
      const saved=await desktop.saveImage(photo.name,format,new Uint8Array(await blob.arrayBuffer()));
      report(saved?'Copia guardada':'');
    } catch { report('No se pudo guardar la copia.'); }
    finally { setBusy(false); }
  }
  const ratio=size.width/size.height;
  return <dialog ref={dialog} className="images" aria-label="Editor de imágenes" onCancel={e=>{e.preventDefault();dismiss()}}
    onKeyDown={e=>{
      if (!e.ctrlKey) return;
      if (e.key==='o') {e.preventDefault(); desktop?.pickImage();}
      if (e.key==='z' && !(e.target instanceof HTMLInputElement)) {e.preventDefault(); undo();}
    }}>
    <header><Images size={18}/><strong>Imágenes</strong><span>{photo?.name}</span>
      <button onClick={()=>desktop?.pickImage()}><FolderOpen/>Abrir</button>
      <button aria-label={selected&&!external?"Volver a la galería":"Cerrar imágenes"} onClick={dismiss}><X/></button></header>
    {!external && <div className="gallery-layer" inert={!!selected}>
        <Pictures open={(file,image)=>{tile.current=image;opening.current=true;setSelected(file)}}/>
      </div>}
    <div className="picture-stack">
    <div className="photo-stage" hidden={!photo || (!!selected && !size.width && status==='Abriendo…')}>
      <div className="photo-shade"/>
      {!size.width && !!photo && <button className="photo-empty" onClick={()=>desktop?.pickImage()}>
        <Images/><strong>Abrir imagen</strong>o arrastra un archivo aquí</button>}
      <div hidden={!size.width} className="photo-bounds" style={{width:ratio?`min(88cqw, ${ratio*84}cqh)`:0,aspectRatio:String(ratio)}}>
        <canvas ref={halo} width="256" height="256" className="photo-light"/>
        <canvas ref={surface} className="photo-surface" onPointerDown={start} onPointerMove={move}
          onPointerUp={finish} onPointerCancel={refresh}/>
        {selection && <i style={{left:selection.x/size.width*100+'%',top:selection.y/size.height*100+'%',
          width:selection.w/size.width*100+'%',height:selection.h/size.height*100+'%'}}/>}
      </div>
    </div>
    </div>
    <footer hidden={!photo}>
      <div role="status">{!!size.width && <output>{size.width} × {size.height}</output>}
        {status || (!!size.width && (tool==='Texto'?'Pulsa para colocar el texto':tool==='Dibujar'?'Arrastra para dibujar':'Arrastra para '+tool.toLowerCase()))}</div>
      {!!size.width && <div className="photo-tools">
        {(Object.keys(tools) as Tool[]).map(key=>{
          const Icon=tools[key];
          return <button key={key} title={key} aria-label={key} aria-pressed={tool===key} onClick={()=>choose(key)}><Icon/></button>;
        })}
        {tool==='Texto' && <input placeholder="Texto" aria-label="Texto" value={text} onChange={e=>write(e.target.value)}/>}
        {(tool==='Texto'||tool==='Dibujar') && <input type="color" aria-label="Color" value={color} onChange={e=>tint(e.target.value)}/>}
        {tool!=='Recortar' && <input type="range" aria-label="Tamaño" min="1" max="80" value={weight} onChange={e=>setWeight(+e.target.value)}/>}
        <button title="Girar" aria-label="Girar" onClick={rotate}><RotateCw/></button>
        <button title="Deshacer" aria-label="Deshacer" disabled={!history.current.length} onClick={undo}><Undo2/></button>
        <select aria-label="Formato de imagen" value={format} onChange={e=>setFormat(e.target.value)}>
          {['png','jpeg','webp'].map(f=><option key={f} value={f}>{f.toUpperCase()}</option>)}
        </select>
        <button className="photo-save" disabled={busy} onClick={save}><Download/>Exportar</button>
      </div>}
    </footer>
  </dialog>;
}
