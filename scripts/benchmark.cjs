// Run after build with electron scripts/benchmark.cjs. Only synthetic media.
const {app,screen,nativeTheme}=require('electron');
const fs=require('node:fs');
const {execFileSync}=require('node:child_process');
const {join}=require('node:path');
const {setTimeout:delay}=require('node:timers/promises');
const {snapshot,usage}=require('./metrics.cjs');
const duration=Number(process.env.AMP_SECONDS||6),warmup=Number(process.env.AMP_WARMUP||1.3);
const firstRun=Number(process.env.AMP_FIRST_RUN||1);
if(!Number.isSafeInteger(firstRun)||firstRun<1||firstRun>1000)throw Error("Invalid run index");
const repeats=Number(process.env.AMP_REPEATS||1);
if(!(duration>=1&&duration<=900&&warmup>=0&&warmup<=120&&Number.isInteger(repeats)&&repeats>=1&&repeats<=10))throw Error('Invalid benchmark configuration');
const stable=process.env.AMP_COMPARE==='rgba';
const compare=stable || process.env.AMP_COMPARE==='1';
const windowed=process.env.AMP_WINDOWED==='1';
if(compare)process.env.V_AMPERE_TEXTURE=stable?'0':'1';
const length=Math.ceil(duration+warmup+12);
const root=fs.mkdtempSync(join(require('node:os').tmpdir(),'amp-bench-'));
console.log(root);
const output=process.env.AMP_REPORT_DIR||root;
function memory(){
  return Object.values(snapshot(app).processes).map(({type,rssKiB})=>({type,rssKiB}));
}
app.setPath('userData',root);
app.setPath('home',root);
process.env.HOME=process.env.XDG_CONFIG_HOME=root;
process.env.V_AMPERE_TEST_AUDIO='1';
process.env.AMP_BENCH='1';
delete process.env.V_AMPERE_DEV_URL;
fs.writeFileSync(join(root,'user-dirs.dirs'),'XDG_MUSIC_DIR="'+root+'/audio"\nXDG_VIDEOS_DIR="'+root+'/video"\n');
for(const dir of ['audio','video'])fs.mkdirSync(join(root,dir));
const gen=(src,...args)=>execFileSync('ffmpeg',['-loglevel','error','-f','lavfi','-i',src,...args]);
const song=join(root,'audio','Song.flac');
gen('sine=d=30','-f','lavfi','-i','color=blue:s=200x200:r=1:d=1','-map','0:a','-map','1:v','-c:v','png','-disposition:v','attached_pic',song);
const clips=[];
for(const [w,h,f] of [[1920,1080,24],[1920,1080,60],[3840,2160,24]]){
  const file=join(root,'video',h+'-'+f+'.mkv');
  if(process.env.AMP_CLIP&&process.env.AMP_CLIP!==h+'-'+f)continue;
  if(process.env.AMP_FIXTURE_DIR){
    fs.linkSync(join(process.env.AMP_FIXTURE_DIR,h+'-'+f+'.mkv'),file);
  }else gen('testsrc2=s='+w+'x'+h+':r='+f+':d='+length, '-f','lavfi','-i','anullsrc=d='+length,'-map','0:v','-map','1:a','-map','1:a',
    '-metadata:s:a:0','language=spa','-metadata:s:a:1','language=jpn','-vf',"drawbox=y=0:h=ih/8:t=fill:color=black,drawbox=y=0:h=ih/8:t=fill:color=white:enable='mod(floor(t),2)'",
    '-c:v','libx264','-preset','ultrafast','-crf','17','-c:a','aac',file);
  clips.push(file);
}
if(!clips.length)throw Error('Invalid AMP_CLIP');
app.once('browser-window-created',(_,win)=>{
 win.webContents.on('render-process-gone',(_,info)=>{console.error('Renderer exited',info);app.exit(1)});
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
   if(process.env.AMP_FAST)await js('document.querySelector(".launch")?.dispatchEvent(new PointerEvent("pointerdown",{bubbles:true}))');
   await wait('window.lib?.items.length==='+ (clips.length+1)+' && !document.querySelector(".launch")');
   if(process.env.AMP_FAST || windowed){
     await js('document.querySelector("[data-view=theater]").click()');
     if(!windowed){await js('amp.action("fullscreen")');await wait('state.fullscreen');}
   }else{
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
   }
   // Time the renderer writes to the two canvases, without GPU readback.
   await js(`window.sample={};
    document.querySelector('#video-frame').addEventListener('amp-draw',event=>{
      if(!sample.intervals)return;
      const [start,draw,value,bytes]=JSON.parse(event.detail);
      if(sample.last)sample.intervals.push(start-sample.last);
      sample.last=start;
      sample.frames++;
      sample.textures=(sample.textures||0)+1;
      sample.bytes+=bytes;
      sample.draw+=draw;
      if(value>190&&!sample.bright)sample.cut=start;
      sample.bright=value>190;
    });
    const proto=CanvasRenderingContext2D.prototype, put=proto.putImageData;
    proto.putImageData=function(image,...rest){
      const start=performance.now(), video=this.canvas.id==='video-frame', halo=this.canvas.matches('.ambient');
      const result=put.call(this,image,...rest);
      if(video){
        if(!sample.intervals)return result;
        if(sample.last)sample.intervals.push(start-sample.last);
        sample.last=start;
        sample.frames++;
        sample.bytes+=image.data.byteLength;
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
   for(let run=firstRun;run<firstRun+repeats;run++)for(const file of clips)for(const trial of compare?['0','1']:[process.env.V_AMPERE_TEXTURE||'0']){
    const texture=stable?'0':trial;
    const rgbaMode=stable?(trial==='0'?'pipe':'shm'):undefined;
    if(stable)process.env.V_AMPERE_RGBA=rgbaMode;
    process.env.V_AMPERE_TEXTURE=texture;
    console.log('Sampling',run,rgbaMode || (texture==='1'?'DMA-BUF':'RGBA'));
    await js('amp.control("stop")');await wait('!state.path');
    await js('amp.play('+JSON.stringify(file)+')');await wait('state.video && state.position>0');
    if(!windowed)await wait('state.fullscreen');
    if(windowed && process.env.V_AMPERE_VIDEO==='1080'){
      await delay(400);
      await js('amp.viewport(1920,1080)');
    }
    if(process.env.V_AMPERE_VIDEO==='1080' && (windowed || display.size.width===1920 && display.size.height===1080)){
      await wait('document.querySelector("#video-frame").width===1920 && document.querySelector("#video-frame").height===1080');
    }
    const startup=memory();
    await delay(warmup*1000);
    function validateRoute(diagnostics,mixed=false){
      const expected=texture==='1'?'dma-buf':'rgba';
      if(!mixed && diagnostics?.route?.transport===expected &&
          (!stable || diagnostics.route.rgbaMode===rgbaMode))return;
      fs.writeFileSync(join(output,'fallback.json'),JSON.stringify({run,expected,rgbaMode,diagnostics,mixed},null,2));
      throw Error('Unexpected transport: '+expected+' → '+diagnostics?.route?.transport+' '+diagnostics?.route?.reason);
    }
    if(compare)validateRoute(await js('amp.performance()'));
    const dimensions=await js('(()=>{const c=document.querySelector("#video-frame");return [c.width,c.height,c.clientWidth,c.clientHeight]})()');
    const warm=memory();
    const before=snapshot(app);
    await js('window.sample={frames:0,bytes:0,intervals:[],lag:[],draw:0,position:state.position,start:state.stats.drops,trace:state.stats.trace}');
    const deadline=performance.now()+duration*1000;
    const watchdog=setTimeout(()=>{console.error('Renderer timeout');app.exit(1)},(duration+30)*1000);
    while(deadline-performance.now()>11000){
      await delay(10000);
      console.log('Progress',await js('[state.position,sample.frames,state.stats.drops-sample.start]'));
    }
    await delay(Math.max(0,deadline-performance.now()));
    const data=await js(`(()=>{const c=document.querySelector('#video-frame');return {...sample,drops:state.stats.drops-sample.start,canvas:[c.width,c.height],box:[c.clientWidth,c.clientHeight],progress:state.position-sample.position,end:state.stats.trace,ended:state.ended}})()`);
    const metrics=usage(before,snapshot(app));
    if((!windowed && !win.isFullScreen()) || String(dimensions)!==String([...data.canvas,...data.box]))throw Error('Viewport changed during measurement');
    const {intervals,trace,end,...values}=data;
    if(!intervals.length||data.ended||Math.abs(data.progress-duration)>.5)throw Error('Incomplete sample');
    intervals.sort((a,b)=>a-b);
    const percentile=p=>intervals[Math.ceil(intervals.length*p)-1];
    const native=end&&trace?Object.fromEntries(Object.keys(end).map(key=>[key,end[key]-trace[key]])):null;
    const record={run,windowed,memory:{startup,warm,end:memory()},clip:file.split('/').pop(),warmup,mode:process.env.V_AMPERE_VIDEO||'default',
      ...metrics,...values,native,p95:percentile(.95),p99:percentile(.99),before:before.sensors,
      diagnostics:await js('amp.performance?.()')};

    for(let i=0;i<20;i++){
      await delay(100);
      const bitmap=await web.capturePage();
      const {width,height}=bitmap.getSize();
      const pixels=bitmap.toBitmap();
      const colors=Array.from({length:6},(_,j)=>{
        const pos=4*(Math.floor(height*.45)*width+Math.floor(width*(j+.5)/6));
        return Array.from(pixels.subarray(pos,pos+3)).reverse();
      });
      // At least four of the six bars must retain their primary/secondary
      // colors. The moving synthetic objects may cover the other two.
      const expected=[4,2,6,1,5,3];
      const matches=colors.filter(([r,g,b],j)=>4*(r>128)+2*(g>128)+(b>128)===expected[j]).length;
      record.minBars=Math.min(record.minBars??6,matches);
      if(matches<4)throw Error('Incorrect output colors: '+JSON.stringify(colors));
      if(!i)fs.writeFileSync(join(output,record.clip+'-'+trial+'-'+run+'.png'),bitmap.toPNG());
    }
    validateRoute(record.diagnostics,texture==='1'?record.textures!==record.frames:!!record.textures);
    console.log(JSON.stringify(record));
    clearTimeout(watchdog);
    fs.appendFileSync(join(output,'results.jsonl'),JSON.stringify(record)+'\n');
   }
   app.quit();
  }catch(error){console.error(error);app.exit(1)}
 });
});
require('../electron/main.cjs');
