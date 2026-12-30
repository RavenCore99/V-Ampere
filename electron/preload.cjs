const {contextBridge, ipcRenderer, webUtils} = require('electron');
function listen(channel, fn) {
  const listener = (_, data) => {
    try { fn(data); }
    finally {
      if (channel === 'frame') ipcRenderer.send('control','ack',data.generation);
    }
  };
  ipcRenderer.on(channel,listener);
  return () => ipcRenderer.removeListener(channel,listener);
}
contextBridge.exposeInMainWorld('amp',{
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
  onPCM:fn=>listen('pcm',fn),
  onEQ:fn=>listen('eq-result',fn),
  artColors:path=>ipcRenderer.invoke('art-colors',path),
  equalizer:eq=>ipcRenderer.send('control','equalizer',eq),
  ready:()=>ipcRenderer.send('ready'),
  open:folder=>ipcRenderer.send('open',folder),
  openNetwork:url=>ipcRenderer.invoke('open-network',url),
  saveFrame:()=>ipcRenderer.invoke('save-frame'),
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
  onFrame:fn=>listen('frame',fn),
});
