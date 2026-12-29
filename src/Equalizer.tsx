import {useEffect,useRef,useState} from 'react';
import {X} from 'lucide-react';
import {desktop} from './desktop';

const centers=[31,62,125,250,500,1000,2000,4000,8000,16000];
const presets:Record<string,number[]>={
  Plano:centers.map(()=>0),
  Graves:[5,5,4,2,0,-1,-1,0,1,1],
  Voz:[-4,-3,-2,0,2,4,3,1,0,-2],
  Directo:[3,2,0,-1,-2,0,2,3,3,2],
};
function preset(name:string) {
  return {enabled:true,preamp:-Math.max(...presets[name]),
    bands:centers.map((hz,i)=>({hz,q:1.4,gain:presets[name][i]}))};
}
export type Settings=ReturnType<typeof preset>;
function restore():Settings {
  try {
    const saved=JSON.parse(localStorage.getItem('amp-eq')||'null');
    if (typeof saved?.enabled==='boolean' && Number.isFinite(saved.preamp) && Math.abs(saved.preamp)<=12 &&
        Array.isArray(saved.bands) && saved.bands.length===10 && saved.bands.every((b:Settings['bands'][number])=>
          [b.hz,b.q,b.gain].every(Number.isFinite) && b.hz>=20 && b.hz<=20000 && b.q>=.2 && b.q<=5 && Math.abs(b.gain)<=12)) return saved;
  } catch { /* Ignore malformed settings from earlier versions. */ }
  return preset('Plano');
}
const format=(hz:number)=>hz>=1000?+(hz/1000).toFixed(1)+'k':String(hz);

export function Equalizer({open,close}:{open:boolean;close:()=>void}) {
  const [eq,set]=useState(restore);
  const [selected,select]=useState(4);
  const [ok,status]=useState(true);
  const dialog=useRef<HTMLDialogElement>(null);
  const band=eq.bands[selected];
  const name=Object.keys(presets).find(n=>JSON.stringify(preset(n).bands)===JSON.stringify(eq.bands));
  useEffect(()=>desktop?.onEQ(status),[]);
  useEffect(()=>{
    if (open) dialog.current?.showModal();
    else dialog.current?.close();
  },[open]);
  useEffect(()=>{
    const timer=setTimeout(()=>{
      localStorage.setItem('amp-eq',JSON.stringify(eq));
      desktop?.equalizer(eq);
    },65);
    return ()=>clearTimeout(timer);
  },[eq]);
  function update(index:number,patch:Partial<typeof band>) {
    set({...eq,enabled:true,bands:eq.bands.map((b,i)=>i===index?{...b,...patch}:b)});
  }
  return <dialog className="eq" ref={dialog} aria-label="Ecualizador paramétrico" onCancel={close}>
    <header><h2>Ecualizador</h2>
      <button className="icon-button" aria-label="Cerrar ecualizador" onClick={close}><X size={17}/></button>
    </header>
    <div className="eq-toolbar">
      <label><input type="checkbox" checked={eq.enabled} onChange={()=>set({...eq,enabled:!eq.enabled})}/> Activo</label>
      <select aria-label="Perfil" value={name??''} onChange={e=>set(preset(e.target.value))}>
        <option value="" disabled>Personalizado</option>
        {Object.keys(presets).map(n=><option key={n}>{n}</option>)}
      </select>
      <button onClick={()=>set(preset('Plano'))}>Restablecer</button>
    </div>
    <div className="eq-bands">
      {[eq.preamp,...eq.bands.map(b=>b.gain)].map((gain,i)=>
        <label key={i} className={selected===i-1?'chosen':''}>
          <output>{gain>0?'+':''}{gain}</output>
          <input type="range" aria-label={i?'Ganancia '+i:'Preamplificador'} min="-12" max="12" step="1" value={gain}
            aria-valuetext={gain+' dB'} onFocus={()=>{if(i) select(i-1)}}
            onChange={e=>i?update(i-1,{gain:+e.target.value}):set({...eq,enabled:true,preamp:+e.target.value})}/>
          <span>{i?format(eq.bands[i-1].hz):'Pre'}</span>
        </label>)}
    </div>
    <div className="eq-detail">
      <strong>Banda {selected+1}</strong>
      <label>Hz <input type="number" key={selected+'-'+band.hz} min={20} max={20000} defaultValue={band.hz}
        onKeyDown={e=>{if(e.key==='Enter') e.currentTarget.blur()}}
        onBlur={e=>{if(e.target.value && e.target.validity.valid) update(selected,{hz:+e.target.value}); else e.target.value=String(band.hz)}}/></label>
      <label>Q <input type="range" min=".2" max="5" step=".1" value={band.q} onChange={e=>update(selected,{q:+e.target.value})}/>{band.q.toFixed(1)}</label>
    </div>
    <small role="status">{ok?'Ganancia en dB · Frecuencia en Hz':'No se pudo aplicar el filtro de audio.'}</small>
  </dialog>;
}
