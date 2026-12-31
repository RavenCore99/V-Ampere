const {app,BrowserWindow,dialog,ipcMain,protocol,net,screen,powerMonitor,nativeImage} = require('electron');
const {join,resolve,basename,extname} = require('node:path');
const {pathToFileURL} = require('node:url');
const {writeFile,readFile,stat} = require('node:fs/promises');
const {Library} = require('./library.cjs');
const {createExporter} = require('./export.cjs');
const {Player} = require('./player.cjs');
const {History} = require('./history.cjs');
const {networkURL} = require('./network.cjs');

app.setName('V-Ampere');
app.commandLine.appendSwitch('enable-transparent-visuals');
protocol.registerSchemesAsPrivileged([{scheme:'ampart',privileges:{standard:true,secure:true}}]);

app.whenReady().then(()=>{
  const {width,height} = screen.getPrimaryDisplay().workAreaSize;
  const win = new BrowserWindow({
    frame:false, autoHideMenuBar:true, show:false, backgroundColor:'#0d0d24',
    title:'V-Ampere', icon:join(__dirname,'../assets/brand/logo.png'),
    width:Math.min(width,1320),height:Math.min(height,840),minWidth:360,minHeight:132,
    webPreferences:{contextIsolation:true,nodeIntegration:false,sandbox:true,
      preload:join(__dirname,'preload.cjs')},
  });
  win.setMenu(null);
  win.once('ready-to-show',()=>win.show());
  const web = win.webContents;
  web.setWindowOpenHandler(()=>({action:'deny'}));
  web.on('will-navigate',event=>event.preventDefault());
  const send = (channel,data) => { if (!web.isDestroyed()) web.send(channel,data); };
  const history = new History(app.getPath('userData'),rows=>send('history',rows));
  const player = new Player(send,history);
  if(process.env.V_AMPERE_TEXTURE==='1'){
    try{
      const {transport}=require('./texture.cjs');
      const {renderNode}=require('./performance.cjs');
      player.texture=()=>process.env.V_AMPERE_TEXTURE==='1'
        ?transport(web,process.env.AMP_RENDER_NODE || renderNode(player.policy?.env)):undefined;
    }catch(e){console.warn('Texture backend unavailable:',e.message)}
  }
  const report = error=>player.update({error});
  const library = new Library(app,data=>{
    send('library',data);
    if (!data.scanning) history.notify();
  },report);
  protocol.handle('ampart',async({url})=>{
    const photo=/^ampart:\/\/pictures\/([a-f0-9-]+)$/.exec(url);
    if(photo){
      try {return await net.fetch(pathToFileURL(await gallery.file(photo[1])).href);}
      catch {return new Response('',{status:404});}
    }
    const file = /^ampart:\/\/cache\/([a-f0-9]{64}\.jpg)$/.exec(url);
    return file ? net.fetch(pathToFileURL(join(library.cache,file[1])).href) : new Response('',{status:404});
  });
  function on(channel,handler) {
    ipcMain.on(channel,async(event,...args)=>{
      if (event.sender !== web || event.senderFrame !== web.mainFrame) return;
      try { await handler(...args); }
      catch { report('No se pudo completar la operación.'); }
    });
  }
  function handle(channel,handler) {
    ipcMain.handle(channel,(event,...args)=>{
      if (event.sender !== web || event.senderFrame !== web.mainFrame) throw Error('Origen no válido');
      return handler(...args);
    });
  }
  const {Policy,detect}=require('./performance.cjs');
  const policy=player.policy=new Policy(app.getPath('userData'));
  let version=0;
  async function refresh(){
    const id=++version;
    policy.env=null;
    const env=await detect(app,screen.getDisplayMatching(win.getBounds()),powerMonitor.isOnBatteryPower()).catch(()=>null);
    if(id===version)policy.env=env;
  }
  void refresh();
  for(const event of ['resume','on-ac','on-battery'])powerMonitor.on(event,refresh);
  screen.on('display-metrics-changed',refresh);
  win.on('moved',refresh);
  win.on('minimize',()=>player.visibility(true));
  win.on('restore',()=>player.visibility(false));
  handle('performance',async action=>{
    policy.configure(action);
    if(action==='reset')await refresh();
    const frame=player.latestFrame;
    return {mode:policy.mode,env:policy.env,route:player.child?player.route:null,
      canvas:frame?[frame.width,frame.height]:null,stats:player.state.stats};
  });
  const exporter = createExporter(state=>send('export-state',state));
  const sources = new Set();
  let destination;
  handle('export:pick-files',async()=>{
    const result = await dialog.showOpenDialog(win,{properties:['openFile','multiSelections']});
    if (result.canceled) return [];
    result.filePaths.forEach(path=>sources.add(path));
    return result.filePaths;
  });
  handle('export:pick-folder',async()=>{
    const result = await dialog.showOpenDialog(win,{properties:['openDirectory','createDirectory']});
    if (result.canceled) return '';
    return destination = result.filePaths[0];
  });
  handle('export:start',request=>{
    if (!destination || request?.destination!==destination || !Array.isArray(request.files) ||
        !request.files.every(path=>sources.has(path) || library.items.has(path)))
      return {ok:false,error:'Vuelve a seleccionar los archivos y la carpeta de destino.'};
    return exporter.start(request);
  });
  handle('export:cancel',()=>exporter.cancel());
  handle('art-colors',path=>{
    const art = library.items.get(path)?.art;
    if (!art) return null;
    const image = nativeImage.createFromPath(join(library.cache,new URL(art).pathname.slice(1)));
    if (image.isEmpty()) return null;
    return image.resize({width:32,height:32}).toBitmap();
  });
  const images = ['png','jpg','jpeg','webp','avif','bmp','gif','ico','apng','jfif'];
  const isImage = path=>images.includes(extname(path).slice(1).toLowerCase());
  const gallery=require('./pictures.cjs').pictures(app,dialog,win,isImage);
  handle('pictures:list',gallery.list);
  handle('pictures:open',gallery.open);
  async function showImage(path) {
    const info = await stat(path);
    if (!info.isFile()) return false;
    if (info.size > 128*1024*1024) throw Error('Imagen demasiado grande');
    send('image',{name:basename(path),bytes:await readFile(path)});
    return true;
  }
  on('pick-image',async()=>{
    const result = await dialog.showOpenDialog(win,{properties:['openFile'],filters:[{name:'Imágenes',extensions:images}]});
    if (!result.canceled) await showImage(result.filePaths[0]);
  });
  handle('save-image',async(name,format,data)=>{
    if (!['png','jpeg','webp'].includes(format) || !(data instanceof Uint8Array)) return false;
    const result = await dialog.showSaveDialog(win,{
      defaultPath:join(app.getPath('pictures'),basename(name,extname(name))+'-edit.'+format),
      filters:[{name:format.toUpperCase(),extensions:[format]}],
    });
    if (result.canceled) return false;
    await writeFile(result.filePath,data);
    return true;
  });
  let playRequest = 0;
  const open = async paths=>{
    const request = ++playRequest;
    const photo = paths.find(isImage);
    if (photo && await showImage(photo)) {
      paths = paths.filter(path=>!isImage(path));
      if (!paths.length) return;
    }
    const first = await library.add(paths);
    if (first && request===playRequest) player.play(first);
  };
  let launch = process.argv.slice(2).filter(arg=>!arg.startsWith('-')).map(arg=>resolve(arg));
  on('ready',async()=>{
    library.notify(true);
    history.notify();
    player.update({});
    const files = launch;
    launch = [];
    if (files.length) await open(files);
  });
  on('open',async folder=>{
    const result = await dialog.showOpenDialog(win,{properties:[folder?'openDirectory':'openFile','multiSelections']});
    if (!result.canceled) await open(result.filePaths);
  });
  let networkItem;
  handle('open-network',value=>{
    const path = networkURL(value);
    if (!path) return {ok:false,error:'Introduce una dirección HTTP o HTTPS válida.'};
    networkItem = {path,duration:0,network:true};
    playRequest++;
    player.play(networkItem);
    return {ok:true};
  });
  let savingFrame = false;
  handle('save-frame',async capture=>{
    if (savingFrame) return {ok:false};
    const latest=player.latestFrame;
    if(!latest)return {ok:false,error:'Todavía no hay un fotograma de video para guardar.'};
    const {width,height}=latest;
    if(latest.texture && (capture?.generation!==latest.generation ||
        capture.width!==width || capture.height!==height ||
        !(capture.rgba instanceof Uint8Array) || capture.rgba.length!==width*height*4))
      return {ok:false,error:'La imagen ha cambiado. Repite la captura.'};
    // Snapshot before the dialog. A subsequent frame may reuse the same storage.
    const bgra=Buffer.from(latest.texture?capture.rgba:latest.rgba);
    savingFrame = true;
    try {
      const stamp = new Date().toISOString().replace(/[:.]/g,'-');
      const result = await dialog.showSaveDialog(win,{
        title:'Guardar captura de video',
        defaultPath:join(app.getPath('pictures'),'V-Ampere-'+stamp+'.png'),
        filters:[{name:'Imagen PNG',extensions:['png']}],
      });
      if (result.canceled || !result.filePath) return {ok:false};
      for(let i=0;i<bgra.length;i+=4){
        const r=bgra[i];
        bgra[i]=bgra[i+2];
        bgra[i+2]=r;
      }
      const image = nativeImage.createFromBitmap(bgra,{width,height});
      await writeFile(result.filePath,image.toPNG());
      return {ok:true};
    } catch {
      return {ok:false,error:'No se pudo guardar la captura.'};
    } finally {
      savingFrame = false;
    }
  });
  handle('preview',require('./preview.cjs')(player));
  on('drop',open);
  on('remove-folder',dir=>library.remove(dir));
  if (player.maxHeight>720) {
    const [w,h] = win.getContentSize();
    const scale = screen.getDisplayMatching(win.getBounds()).scaleFactor;
    player.viewport(w*scale,h*scale);
    on('viewport',(width,height)=>player.viewport(width,height));
  }
  on('languages',(audio,sub)=>{
    if (typeof audio==='string' && typeof sub==='string') {
      player.audioLanguage = audio;
      player.subLanguage = sub;
    }
  });
  on('history:remove',(path,album)=>history.remove(path,album));
  on('history:clear',()=>history.clear());
  on('play',async(path,options)=>{
    const request = ++playRequest;
    if (networkItem && path===networkItem.path) return player.play(networkItem);
    // Dropped files outside watched folders are not indexed on the next launch.
    let item = library.items.get(path);
    if (!item && history.entries.some(row=>row.path===path || row.queue.includes(path))) {
      item = await library.enqueue(path,true);
      library.notify(true);
      if (request!==playRequest) return;
    }
    if (!item) {
      history.notify();
      return report('El archivo ya no está en la biblioteca.');
    }
    const queue = Array.isArray(options?.queue) && options.queue.includes(path)
      ? options.queue.filter(p=>library.items.has(p) || history.entries.some(row=>row.queue.includes(p))) : [];
    player.play(item,{resume:options?.resume===true,queue,crossfade:options?.crossfade});
  });
  on('texture-error',generation=>{
    if(player.generation===generation)player.failTexture?.();
  });
  on('control',(name,value)=>{
    if (name==='stop') playRequest++;
    player.control(name,value);
  });
  const sync = ()=>player.update({maximized:win.isMaximized(),pinned:win.isAlwaysOnTop(),fullscreen:win.isFullScreen()});
  for (const event of ['maximize','unmaximize','enter-full-screen','leave-full-screen','always-on-top-changed']) win.on(event,sync);
  let restore;
  on('action',name=>{
    switch (name) {
      case 'close': win.close(); break;
      case 'minimize': win.minimize(); break;
      case 'maximize': win.isMaximized()?win.unmaximize():win.maximize(); break;
      case 'pin': win.setAlwaysOnTop(!win.isAlwaysOnTop()); sync(); break;
      case 'fullscreen': win.setFullScreen(!win.isFullScreen()); break;
      case 'mini':
        if (win.isFullScreen()) win.setFullScreen(false);
        if (win.isMaximized()) win.unmaximize();
        if (win.getBounds().height <= 395) {
          win.setSize(...(restore || [Math.min(width,1180),Math.min(height,760)]));
        } else {
          restore = win.getSize();
          win.setSize(480,156);
        }
    }
  });
  win.on('close',event=>{
    if (!exporter.running) return;
    event.preventDefault();
    exporter.cancel().then(()=>{ if (!win.isDestroyed()) win.close(); });
  });
  win.on('closed',()=>{playRequest++;player.close();library.close();});
  const dev = process.env.V_AMPERE_DEV_URL;
  if (dev && /^http:\/\/127\.0\.0\.1:\d+\/$/.test(dev)) return win.loadURL(dev);
  return win.loadFile(join(__dirname,'../dist/index.html'));
}).catch(error=>{console.error(error);app.exit(1);});
app.on('window-all-closed',()=>app.quit());
