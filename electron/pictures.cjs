const {join,dirname,basename,sep}=require('node:path');
const {readFile,writeFile,readdir,realpath,stat}=require('node:fs/promises');
const {randomUUID}=require('node:crypto');

function pictures(app,dialog,win,isImage){
  const config=join(app.getPath('userData'),'pictures.json');
  const home=app.getPath('home');
  const files=new Map();
  let roots;
  async function defaults(){
    let saved=[];
    try { saved=JSON.parse(await readFile(config,'utf8')); } catch {}
    const paths=new Set();
    for(const path of [app.getPath('pictures'),...['Imágenes','Imagenes','Pictures'].map(n=>join(home,n)),...saved]){
      try {
        const dir=await realpath(path);
        if(dir!==home && (await stat(dir)).isDirectory())paths.add(dir);
      } catch {}
    }
    return [...paths];
  }
  async function list(path,add){
    roots??=await defaults();
    if(add){
      const pick=await dialog.showOpenDialog(win,{properties:['openDirectory']});
      if(pick.canceled)return null;
      path=await realpath(pick.filePaths[0]);
      if(!roots.includes(path)){
        roots.push(path);
        await writeFile(config,JSON.stringify(roots));
      }
    }
    path=path??roots[0];
    if(!path)return {roots,entries:[],path:''};
    if(typeof path!=='string' || await realpath(path)!==path)throw Error('Ruta no válida');
    const root=roots.filter(r=>r===path || path.startsWith(r+sep)).sort((a,b)=>b.length-a.length)[0];
    if(!root)throw Error('Carpeta no registrada');
    const items=await readdir(path,{withFileTypes:true});
    files.clear();
    const entries=[];
    for(const item of items){
      if(item.name.startsWith('.'))continue;
      const full=join(path,item.name);
      if(item.isDirectory())entries.push({name:item.name,path:full});
      else if(item.isFile() && isImage(full)){
        const id=randomUUID();
        files.set(id,full);
        entries.push({name:item.name,id});
      }
    }
    entries.sort((a,b)=>Number(!!a.id)-Number(!!b.id)||a.name.localeCompare(b.name,'es',{numeric:true}));
    return {roots,path,parent:path===root?undefined:dirname(path),entries};
  }
  async function file(id){
    const path=files.get(id);
    if(!path || await realpath(path)!==path || (await stat(path)).size>128*1024*1024)throw Error('Imagen no disponible');
    return path;
  }
  async function open(id){
    const path=await file(id);
    return {name:basename(path),bytes:await readFile(path)};
  }
  return {list,file,open};
}
module.exports={pictures};
