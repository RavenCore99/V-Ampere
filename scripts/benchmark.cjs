// Run after build with electron scripts/benchmark.cjs. Only synthetic media.
const {app,screen,nativeTheme}=require('electron');
const fs=require('node:fs');
const {execFileSync}=require('node:child_process');
const {join}=require('node:path');
const {setTimeout:delay}=require('node:timers/promises');
const root=fs.mkdtempSync('/tmp/amp-bench-');
console.log(root);
app.setPath('userData',root);
app.setPath('home',root);
process.env.HOME=process.env.XDG_CONFIG_HOME=root;
process.env.V_AMPERE_TEST_AUDIO='1';
delete process.env.V_AMPERE_DEV_URL;
fs.writeFileSync(join(root,'user-dirs.dirs'),'XDG_MUSIC_DIR="'+root+'/audio"\nXDG_VIDEOS_DIR="'+root+'/video"\n');
for(const dir of ['audio','video'])fs.mkdirSync(join(root,dir));
const gen=(src,...args)=>execFileSync('ffmpeg',['-loglevel','error','-f','lavfi','-i',src,...args]);
const song=join(root,'audio','Song.flac');
gen('sine=d=30','-f','lavfi','-i','color=blue:s=200x200:r=1:d=1','-map','0:a','-map','1:v','-c:v','png','-disposition:v','attached_pic',song);
const clips=[];
for(const [w,h,f] of [[1920,1080,24],[1920,1080,60],[3840,2160,24]]){
  const file=join(root,'video',h+'-'+f+'.mkv');
  gen('testsrc2=s='+w+'x'+h+':r='+f+':d=10', '-f','lavfi','-i','anullsrc=d=10','-map','0:v','-map','1:a','-map','1:a',
    '-metadata:s:a:0','language=spa','-metadata:s:a:1','language=jpn','-vf',"drawbox=y=0:h=ih/8:t=fill:color=black,drawbox=y=0:h=ih/8:t=fill:color=white:enable='mod(floor(t),2)'",
    '-c:v','libx264','-preset','ultrafast','-crf','17','-c:a','aac',file);
  clips.push(file);
}
const hz=Number(execFileSync('getconf',['CLK_TCK']));
app.once('browser-window-created',(_,win)=>{
 const web=win.webContents, js=code=>web.executeJavaScript(code);
 async function wait(code){
  for(let i=0;i<150;i++){if(await js('Boolean('+code+')'))return;await delay(80)}
  throw Error(code);
 }
 async function capture(label){
  for(const mode of ['light','dark']){
   nativeTheme.themeSource=mode;
   await delay(550);
   fs.writeFileSync(join(root,label+'-'+mode+'.jpg'),(await web.capturePage()).toJPEG(88));
  }
 }
 web.once('did-finish-load',async()=>{
  try {
   const display=screen.getDisplayMatching(win.getBounds());
   console.log(display.size,display.displayFrequency,display.scaleFactor,process.env.XDG_SESSION_TYPE,app.getGPUFeatureStatus().gpu_compositing);
   await js('amp.onState(s=>window.state=s);amp.onLibrary(l=>window.lib=l);amp.ready()');
   await wait('window.lib?.items.length===4 && !document.querySelector(".launch")');
   await capture('library');
   await js('amp.play('+JSON.stringify(song)+');(document.querySelector("[data-view=theater]")||document.querySelectorAll("nav button")[3]).click()');
   await wait('state.position>.5');
   await capture('audio');
   await js('amp.play('+JSON.stringify(clips[0])+')');
   await wait('state.video && state.position>.3');
   await capture('cine');
   await js('amp.action("mini")'); await wait('innerHeight<230'); await capture('mini');
   await js('amp.action("mini")'); await wait('innerHeight>230');
   await js('amp.action("fullscreen")');await wait('state.fullscreen');await capture('full');
   // Time the renderer writes to the two canvases, without GPU readback.
   await js(`window.sample={};
    const proto=CanvasRenderingContext2D.prototype, put=proto.putImageData;
    proto.putImageData=function(image,...rest){
      const start=performance.now(), video=this.canvas.id==='video-frame', halo=this.canvas.matches('.ambient');
      const result=put.call(this,image,...rest);
      if(video){
        sample.frames++;
        sample.draw+=performance.now()-start;
        const bright=image.data[4*Math.floor(image.width/2)]>190;
        if(bright&&!sample.bright)sample.cut=start;
        sample.bright=bright;
      }
      if(halo&&sample.cut&&image.data[4*48]>100){
        sample.lag.push(performance.now()-sample.cut);sample.cut=0;
      }
      return result;
    };void 0`);
   for(const file of clips){
    await js('amp.control("stop")');await wait('!state.path');
    await js('amp.play('+JSON.stringify(file)+')');await wait('state.video && state.position>1.3');
    const pid=execFileSync('pgrep',['-P',String(process.pid),'-x','player']).toString().trim();
    const ticks=()=>fs.readFileSync('/proc/'+pid+'/stat','utf8').split(' ').slice(13,15).map(Number).reduce((a,b)=>a+b);
    const start=ticks(),now=performance.now();
    app.getAppMetrics();
    await js('window.sample={frames:0,lag:[],draw:0,start:state.stats.drops}');
    await delay(6000);
    const cpu=app.getAppMetrics().reduce((a,b)=>a+b.cpu.percentCPUUsage,0);
    const helper=(ticks()-start)/hz*100000/(performance.now()-now);
    const data=await js(`(()=>{const c=document.querySelector('#video-frame');return {...sample,drops:state.stats.drops-sample.start,canvas:[c.width,c.height],box:[c.clientWidth,c.clientHeight]}})()`);
    console.log(JSON.stringify({clip:file.split('/').pop(),cpu,helper,...data}));
   }
   app.quit();
  }catch(error){console.error(error);app.exit(1)}
 });
});
require('../electron/main.cjs');
