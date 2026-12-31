const {contextBridge, ipcRenderer, webUtils} = require('electron');
let onTexture,textureGeneration=0,drawnGeneration=0;
ipcRenderer.on('texture-generation',(_,generation)=>{
  textureGeneration=generation;
  drawnGeneration=0;
});
require('electron').sharedTexture?.setSharedTextureReceiver(async ({importedSharedTexture},data)=>{
  let frame;
  try{
    frame=importedSharedTexture.getVideoFrame();
    if(data.generation!==textureGeneration || !onTexture)return;
    const canvas=document.getElementById('video-frame');
    if(!canvas)return;
    const start=performance.now();
    const bitmap=await createImageBitmap(frame);
    let resized=false;
    try{
      if(data.generation!==textureGeneration || !onTexture)return;
      resized=canvas.width!==data.width || canvas.height!==data.height;
      if(canvas.width!==data.width)canvas.width=data.width;
      if(canvas.height!==data.height)canvas.height=data.height;
      canvas.getContext('2d',{alpha:false}).drawImage(bitmap,0,0);
      drawnGeneration=data.generation;
    }finally{bitmap.close()}
    if(data.benchmark)canvas.dispatchEvent(new CustomEvent('amp-draw',{detail:JSON.stringify([start,performance.now()-start,data.rgba[384],data.rgba.byteLength])}));
    onTexture({...data,texture:true,resized});
  }catch{
    ipcRenderer.send('texture-error',data.generation);
  }finally{
    frame?.close();
    importedSharedTexture.release();
  }
});
function listen(channel, fn) {
  const listener = (_, data) => {
    try { fn(data); }
    finally {
      if (channel === 'frame' && !data.transfer) ipcRenderer.send('control','ack',data.generation);
    }
  };
  ipcRenderer.on(channel,listener);
  return () => ipcRenderer.removeListener(channel,listener);
}
contextBridge.exposeInMainWorld('amp',{
  performance:action=>ipcRenderer.invoke("performance",action),
  viewport:(w,h)=>ipcRenderer.send('viewport',w,h),
  preview:(path,seconds)=>ipcRenderer.invoke('preview',path,seconds),
  pictures:(path,add)=>ipcRenderer.invoke('pictures:list',path,add),
  picture:id=>ipcRenderer.invoke('pictures:open',id),
  pickImage:()=>ipcRenderer.send('pick-image'),
  onImage:fn=>listen('image',fn),
  saveImage:(name,format,data)=>ipcRenderer.invoke('save-image',name,format,data),
  pickExportFiles:()=>ipcRenderer.invoke('export:pick-files'),
  pickExportFolder:()=>ipcRenderer.invoke('export:pick-folder'),
  startExport:request=>ipcRenderer.invoke('export:start',request),
  cancelExport:()=>ipcRenderer.invoke('export:cancel'),
  onExportState:fn=>listen('export-state',fn),
  onSeeking:fn=>listen('seeking',fn),
  onLevel:fn=>listen('audio-level',fn),
  onPCM:fn=>listen('pcm',fn),
  onEQ:fn=>listen('eq-result',fn),
  artColors:path=>ipcRenderer.invoke('art-colors',path),
  equalizer:eq=>ipcRenderer.send('control','equalizer',eq),
  ready:()=>ipcRenderer.send('ready'),
  open:folder=>ipcRenderer.send('open',folder),
  openNetwork:url=>ipcRenderer.invoke('open-network',url),
  saveFrame:()=>{
    if(!drawnGeneration)return ipcRenderer.invoke('save-frame');
    const canvas=document.getElementById('video-frame');
    const {width,height}=canvas;
    const pixels=canvas.getContext('2d').getImageData(0,0,width,height);
    return ipcRenderer.invoke('save-frame',{generation:drawnGeneration,width,height,rgba:new Uint8Array(pixels.data.buffer)});
  },
  action:name=>ipcRenderer.send('action',name),
  drop:files=>ipcRenderer.send('drop',Array.from(files,file=>webUtils.getPathForFile(file))),
  removeFolder:path=>ipcRenderer.send('remove-folder',path),
  play:(path,options)=>ipcRenderer.send('play',path,options),
  onHistory:fn=>listen('history',fn),
  removeHistory:(path,album)=>ipcRenderer.send('history:remove',path,album),
  clearHistory:()=>ipcRenderer.send('history:clear'),
  languages:(audio,sub)=>ipcRenderer.send('languages',audio,sub),
  control:(name,value)=>ipcRenderer.send('control',name,value),
  onLibrary:fn=>listen('library',fn),
  onState:fn=>listen('state',fn),
  onFrame:fn=>{
    onTexture=fn;
    const off=listen('frame',data=>{
      if(!data.transfer)return fn(data);
      // Transfer ownership to the app world instead of cloning a full image
      // through contextBridge. The app acknowledges after painting.
      try{
        window.postMessage({ampFrame:data},'*',[data.rgba.buffer]);
      }catch{
        try{fn(data)}finally{ipcRenderer.send('control','ack',data.generation)}
      }
    });
    return ()=>{onTexture=undefined;off()};
  },
});
