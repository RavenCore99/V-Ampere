const fs=require('node:fs');
const os=require('node:os');
const {join}=require('node:path');
const {createHash}=require('node:crypto');

async function detect(app,display,battery){
  const read=path=>fs.promises.readFile(path,'utf8').then(s=>s.trim()).catch(()=>null);
  const cards=await fs.promises.readdir('/sys/class/drm').catch(()=>[]);
  const devices=await Promise.all(cards.filter(c=>/^card\d+$/.test(c)).map(async card=>{
    const dir='/sys/class/drm/'+card+'/device/';
    const info=await read(dir+'uevent');
    const nodes=await fs.promises.readdir(dir+'drm').catch(()=>[]);
    const node=nodes.find(name=>/^renderD\d+$/.test(name));
    return {renderNode:node && '/dev/dri/'+node,id:info?.match(/^PCI_ID=(.+)$/m)?.[1],driver:info?.match(/^DRIVER=(.+)$/m)?.[1],
      version:await read(dir+'driver/module/version')};
  }));
  const gpu=await app.getGPUInfo('basic').catch(()=>null);
  const active=gpu?.gpuDevice?.find(d=>d.active);
  return {devices,cpu:os.cpus()[0]?.model,kernel:os.release(),electron:process.versions.electron,
    mpv:await fs.promises.realpath('/usr/lib/libmpv.so').catch(()=>null),
    session:process.env.XDG_SESSION_TYPE,battery,screen:display.size,scale:display.scaleFactor,
    display:display.id,hz:display.displayFrequency,composition:app.getGPUFeatureStatus().gpu_compositing,
    adapter:active?[active.vendorId,active.deviceId].map(n=>n.toString(16)).join(':'):null};
}

// Never assume that renderD128 is the integrated GPU or that two hosts
// enumerate adapters in the same order. Ambiguity keeps the stable backend.
function renderNode(env){
  const devices=env?.devices?.filter(d=>d.renderNode && d.driver) || [];
  if(!env?.adapter)return devices.length===1?devices[0].renderNode:undefined;
  const pci=env.adapter.split(':').map(s=>s.padStart(4,'0')).join(':').toUpperCase();
  const matches=devices.filter(d=>d.id?.toUpperCase()===pci);
  return matches.length===1?matches[0].renderNode:undefined;
}

function candidates(devices,codec){
  if(!['h264','hevc','vp9','av1','mpeg2video'].includes(codec))return [];
  return [...new Set(devices.filter(d=>d.driver).map(d=>({
    '8086':'VA-API','1002':'VA-API','10DE':'NVDEC'
  })[d.id?.split(':')[0]]).filter(Boolean))];
}

const textureVersion=3;
class Policy {
  constructor(dir){
    this.file=join(dir,'performance.json');
    let data;
    try{data=JSON.parse(fs.readFileSync(this.file,'utf8'))}catch{}
    this.mode=data?.mode==='compat'?'compat':'auto';
    this.entries=Array.isArray(data?.entries)?data.entries.filter(e=>e?.until>Date.now()).slice(0,64):[];
  }
  save(){
    try{
      fs.writeFileSync(this.file+'.tmp',JSON.stringify({mode:this.mode,entries:this.entries}),{mode:0o600});
      fs.renameSync(this.file+'.tmp',this.file);
    }catch{console.warn('No se pudo guardar el ajuste de rendimiento')}
  }
  configure(action){
    if(action==='reset')this.entries=[];
    else if(['auto','compat'].includes(action))this.mode=action;
    else return;
    this.save();
  }
  choose(item){
    const {codec,profile,pixelFormat,width,height,rate}=item;
    const video=item.kind==='video'&&!item.network;
    const key=video&&this.env?createHash('sha256').update(JSON.stringify([1,this.env,codec,profile,pixelFormat,width,height,rate])).digest('hex'):null;
    const cached=this.entries.find(e=>e.key===key&&e.until>Date.now());
    const software=this.mode==='compat'||!!cached?.failed;
    // Retry texture failures after changing the EGL initialization paths.
    const textureBlocked=!!cached?.textureFailed && cached.textureVersion===textureVersion;
    return {key,software,textureBlocked,candidates:candidates(this.env?.devices||[],codec),
      reason:this.mode==='compat'?'Compatibilidad manual':software?'Fallo anterior con auto-safe':
        textureBlocked?'Fallo anterior de DMA-BUF. Se usa la ruta RGBA hasta restablecer la detección o vencer la caché.':
        'Ruta estable de libmpv. Sin alternativa validada para este entorno.'};
  }
  record(key,failed,decoder,textureFailed=false){
    if(!key)return;
    const previous=this.entries.find(e=>e.key===key&&e.until>Date.now());
    // Successful RGBA playback must not erase or extend a failed GPU trial.
    if(previous?.textureFailed && previous.textureVersion===textureVersion && !failed && !textureFailed)return;
    this.entries=[{key,failed,decoder,textureFailed,textureVersion,until:Date.now()+86400000},...this.entries.filter(e=>e.key!==key)].slice(0,64);
    this.save();
  }
}
module.exports={Policy,detect,candidates,renderNode};
