import { ThemeMotion } from './ThemeMotion';
import { memo, useEffect, useMemo, useState, type CSSProperties } from 'react';
import logo from '../assets/brand/logo.png';
import { coverPalette, type Skin } from './appearance';
import { tone } from './colors';

const frames = import.meta.glob<string>('../assets/themes/light/*.webp', { eager:true, query:'?url', import:'default' });
const storageKey = 'amp-wallpaper';
type Wallpaper = { image:string; main:string; accent:string };

function savedWallpaper(): Wallpaper | null {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey) || 'null');
    return data?.image?.startsWith('data:image/webp;base64,') &&
      [data.main,data.accent].every(c=>/^#[a-f0-9]{6}$/.test(c)) ? data : null;
  } catch { return null; }
}

async function prepare(file: File): Promise<Wallpaper> {
  if (!['image/png','image/jpeg','image/webp'].includes(file.type)) throw Error();
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  try {
    canvas.width = 80;
    canvas.height = 45;
    ctx.drawImage(bitmap,0,0,80,45);
    const pixels = new Uint8Array(ctx.getImageData(0,0,80,45).data.buffer);
    // The shared album sampler expects BGRA.
    for (let i=0;i<pixels.length;i+=4) [pixels[i],pixels[i+2]]=[pixels[i+2],pixels[i]];
    const [main,accent] = coverPalette(pixels);
    const scale = Math.min(1,2560/bitmap.width,1440/bitmap.height);
    canvas.width = Math.max(1, Math.round(bitmap.width*scale));
    canvas.height = Math.max(1, Math.round(bitmap.height*scale));
    ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
    let image = canvas.toDataURL('image/webp',.89);
    if (image.length>4000000) image = canvas.toDataURL('image/webp',.68);
    return {image,main,accent};
  } finally { bitmap.close(); }
}

export function useWallpaper() {
  const [custom,setCustom] = useState(savedWallpaper);
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  async function choose(file?:File) {
    setBusy(true);
    setError('');
    try {
      const result = file ? await prepare(file) : null;
      if (result) localStorage.setItem(storageKey,JSON.stringify(result));
      else localStorage.removeItem(storageKey);
      setCustom(result);
    } catch { setError('No se pudo guardar el fondo. Prueba con un JPG, PNG o WebP más pequeño.'); }
    finally { setBusy(false); }
  }
  const pair = (color:string,light:number,dark:number)=>`light-dark(${tone(color,light)}, ${tone(color,dark)})`;
  const style = useMemo(()=>custom ? {
    '--skin-wallpaper':`url("${custom.image}")`, '--skin-position':'center',
    '--skin-base':pair(custom.main,.91,-.85), '--skin-field':pair(custom.main,.79,-.73),
    '--skin-ink':pair(custom.main,-.85,.94), '--skin-muted':pair(custom.main,-.66,.73),
    '--skin-line':pair(custom.accent,.52,-.6), '--skin-accent':pair(custom.main,-.62,.66),
  } as CSSProperties : undefined,[custom]);
  return {custom,style,choose,busy,error};
}

export const Backdrop=memo(function Backdrop({skin,paused=false}:{skin?:Skin;paused?:boolean}) {
  return <div className="backdrop" aria-hidden="true">
    {skin && skin!=='nocturne' && [1,2].map(index=><i key={skin+index} style={{
      backgroundImage:`url("${frames['../assets/themes/light/'+skin+index+'.webp']}")`
    }}/>)}
    {skin && <ThemeMotion skin={skin} paused={paused}/>}
  </div>;
});

export function Launch({skin}:{skin?:Skin}) {
  const [visible,setVisible] = useState(()=>!matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(()=>{
    if (!visible) return;
    const dismiss = (event?:KeyboardEvent)=>{
      if (event && !event.ctrlKey && !event.metaKey && !event.altKey) event.preventDefault();
      setVisible(false);
    };
    const timer = window.setTimeout(dismiss,6300);
    window.addEventListener('keydown',dismiss,true);
    return ()=>{ clearTimeout(timer); window.removeEventListener('keydown',dismiss,true); };
  },[visible]);
  return visible ? <div className="launch" onPointerDown={()=>setVisible(false)} aria-hidden="true">
    <Backdrop skin={skin}/>
    <img src={logo} alt=""/>
  </div> : null;
}
