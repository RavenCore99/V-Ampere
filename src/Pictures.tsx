import {useEffect,useRef,useState} from 'react';
import {ArrowUp,Folder,FolderPlus,RefreshCw} from 'lucide-react';
import {desktop,type PictureFolder,type Photo} from './desktop';

export function Pictures({open}:{open:(photo:Photo,image:HTMLImageElement)=>void}){
  const [folder,setFolder]=useState<PictureFolder>();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const grid=useRef<HTMLDivElement>(null);
  async function list(path?:string,add=false){
    setBusy(true);
    setError('');
    try {
      const next=await desktop?.pictures(path,add);
      if(next){
        setFolder(next);
        if(grid.current)grid.current.scrollTop=0;
      }
    } catch {setError('No se pudo leer la carpeta. Elige otra ruta.');}
    finally {setBusy(false);}
  }
  useEffect(()=>{void list()},[]);
  async function view(id:string,image:HTMLImageElement){
    setBusy(true);
    setError('');
    try {if(desktop)open(await desktop.picture(id),image);}
    catch {setError('Imagen no disponible o demasiado grande. Actualiza la carpeta.');}
    finally {setBusy(false);}
  }
  return <section className="picture-browser" aria-label="Galería de imágenes" aria-busy={busy}>
    <div className="picture-nav">
      <button disabled={busy||!folder?.parent} aria-label="Subir carpeta" onClick={()=>list(folder?.parent)}><ArrowUp/></button>
      <select aria-label="Ruta de imágenes" disabled={busy} value={folder?.path??''} onChange={e=>list(e.target.value)}>
        {folder?.path && !folder.roots.includes(folder.path) && <option>{folder.path}</option>}
        {folder?.roots.map(root=><option key={root}>{root}</option>)}
      </select>
      <button disabled={busy} aria-label="Actualizar imágenes" onClick={()=>list(folder?.path)}><RefreshCw/></button>
      <button disabled={busy} aria-label="Añadir carpeta de imágenes" onClick={()=>list(undefined,true)}><FolderPlus/>Añadir</button>
    </div>
    {error && <span role="alert">{error}</span>}
    <div className="picture-grid" ref={grid}>
      {folder?.entries.map(({name,path,id})=><button key={path||id} disabled={busy} title={name}
        onClick={e=>id?view(id,e.currentTarget.querySelector('img')!):list(path)}>
        {id?<img src={'ampart://pictures/'+id} decoding="async" loading="lazy" alt=""/>:<Folder/>}
        <span>{name}</span>
      </button>)}
    </div>
    {!folder?.entries.length && !busy && <p>Añade una carpeta, abre una imagen o arrástrala aquí.</p>}
  </section>;
}
