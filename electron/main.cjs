const {app,BrowserWindow,dialog,ipcMain,protocol,net,screen} = require('electron');
const {join,resolve} = require('node:path');
const {pathToFileURL} = require('node:url');
const {Library} = require('./library.cjs');
const {Player} = require('./player.cjs');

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
  const player = new Player(send);
  const report = error=>player.update({error});
  const library = new Library(app,data=>send('library',data),report);
  protocol.handle('ampart',({url})=>{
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
  const open = async paths=>{
    const first = await library.add(paths);
    if (first) player.play(first);
  };
  let launch = process.argv.slice(2).filter(arg=>!arg.startsWith('-')).map(arg=>resolve(arg));
  on('ready',async()=>{
    library.notify(true);
    player.update({});
    const files = launch;
    launch = [];
    if (files.length) await open(files);
  });
  on('open',async folder=>{
    const result = await dialog.showOpenDialog(win,{properties:[folder?'openDirectory':'openFile','multiSelections']});
    if (!result.canceled) await open(result.filePaths);
  });
  on('drop',open);
  on('remove-folder',dir=>library.remove(dir));
  on('play',path=>{
    const item = library.items.get(path);
    if (item) player.play(item);
    else report('El archivo ya no está en la biblioteca.');
  });
  on('control',(name,value)=>player.control(name,value));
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
  win.on('closed',()=>{player.close();library.close();});
  const dev = process.env.V_AMPERE_DEV_URL;
  if (dev && /^http:\/\/127\.0\.0\.1:\d+\/$/.test(dev)) return win.loadURL(dev);
  return win.loadFile(join(__dirname,'../dist/index.html'));
}).catch(error=>{console.error(error);app.exit(1);});
app.on('window-all-closed',()=>app.quit());
