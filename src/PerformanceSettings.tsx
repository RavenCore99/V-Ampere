import {memo,useEffect,useState} from 'react';
import {desktop,type Diagnostics} from './desktop';

export const PerformanceSettings=memo(function PerformanceSettings(){
  const [info,set]=useState<Diagnostics>();
  const [open,expand]=useState(false);
  useEffect(()=>{
    if(!desktop)return;
    let live=true;
    const refresh=()=>desktop?.performance().then(value=>{if(live)set(value)});
    refresh();
    const timer=open?window.setInterval(refresh,1500):undefined;
    return ()=>{live=false;clearInterval(timer)};
  },[open]);
  if(!info)return null;
  const {env,route,canvas,stats}=info;
  const change=(action:string)=>desktop?.performance(action).then(set);
  return <div className="performance-settings">
    <label className="setting-row">Rendimiento
      <select value={info.mode} onChange={e=>change(e.target.value)}>
        <option value="auto">Automático</option>
        <option value="compat">Compatibilidad</option>
      </select>
    </label>
    <details onToggle={event=>expand(event.currentTarget.open)}>
      <summary>Diagnóstico de reproducción</summary>
      <p>El modo se aplica al abrir el siguiente archivo. {route?.reason}</p>
      <p>{env?.cpu || 'CPU desconocida'} · {env?.session || 'Sesión desconocida'} · {env?.screen.width} × {env?.screen.height} · escala {env?.scale ?? '?'}</p>
      <p>GPU visibles · {env?.devices.map(d=>[d.id,d.driver,d.version].filter(Boolean).join(' ')).join(' / ') || 'desconocidas'}</p>
      <p>Composición de Electron · {env?.composition || 'desconocida'} · {env?.adapter || 'adaptador desconocido'}</p>
      {route && <><p>Decodificación solicitada · {route.software?'CPU':'auto-safe'}<br/>
        Activa · {route.decoder==='no'?'CPU':route.decoder || 'sin confirmar'} · dispositivo desconocido</p>
        <p>{[route.codec,route.profile,route.pixelFormat].filter(Boolean).join(' · ')} {route.source[0]?route.source.join(' × '):''}</p>
        {canvas && <p>{route.transport==='dma-buf'?'OpenGL · DMA-BUF (experimental) · '+route.renderNode:route.rgbaMode==='shm'?'RGBA · memoria compartida':'RGBA · tubería'} · Canvas {canvas.join(' × ')} · {stats?.fps?.toFixed(2)} FPS de origen · {stats?.drops} descartes</p>}
        {route.audioMonitor && <p>Medidor de audio · {route.audioMonitor==='mpv'?'libmpv':'PCM de FFmpeg'}</p>}</>}
      <button className="text-button" onClick={()=>change('reset')}>Restablecer detección</button>
    </details>
  </div>;
});
