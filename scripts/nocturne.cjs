// Render exactly the same atlas and painter used by ThemeMotion, at every frame.
const {app,BrowserWindow}=require('electron');
const {strict:assert}=require('node:assert');
const fs=require('node:fs');
const {join}=require('node:path');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const ts=require('typescript');
const root=fs.mkdtempSync('/tmp/va-nocturne-');
app.setPath('userData',root);
console.log(root);
app.whenReady().then(async()=>{
  const win=new BrowserWindow({show:false,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false}});
  await win.loadURL('data:text/html,<canvas width="1672" height="941"></canvas>');
  const js=code=>win.webContents.executeJavaScript(code);
  const image=path=>'data:image/webp;base64,'+fs.readFileSync(join(__dirname,'../assets/themes',path)).toString('base64');
  const {outputText}=ts.transpileModule(fs.readFileSync(join(__dirname,'../src/nocturne.ts'),'utf8'),
    {compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}});
  const count=await js(`(async()=>{
    const exports={};
    ${outputText}
    const bg=new Image(), atlas=new Image();
    bg.src="${image('nocturne.webp')}"; atlas.src="${image('light/nocturne-atlas.webp')}";
    await Promise.all([bg.decode(),atlas.decode()]);
    const {fps,duration,region:[x,y,w,h]}=exports.nocturne;
    const paint=exports.prepareNocturne(atlas);
    const canvas=document.querySelector('canvas'), c=canvas.getContext('2d',{willReadFrequently:true});
    const part=document.createElement('canvas');part.width=w;part.height=h;
    const b=part.getContext('2d',{willReadFrequently:true});
    window.render=i=>{
      b.clearRect(0,0,w,h); b.save(); b.translate(-x,-y);paint(b,i/fps);b.restore();
      c.drawImage(bg,0,0);c.drawImage(part,x,y);
      return canvas.toDataURL('image/jpeg',.94).split(',')[1];
    };
    return fps*duration;
  })()`);
  assert.equal(count,288);
  const probe=async i=>Buffer.from(await js('render('+i+')'),'base64');
  await probe(0); // Warm the decoded atlas and canvas backing stores.
  const still=await probe(0);
  for(const i of [0,30,32,68,146,211,287])fs.writeFileSync(join(root,i+'.jpg'),await probe(i));
  assert(still.equals(await probe(count)),'Loop closes on the exact same pixels');
  for(const [x,y,w,h] of [[870,140,50,60],[1540,135,104,86],[750,462,65,120],[1185,350,55,48],[1152,428,52,36],[1186,392,50,26]]){
    const distinct=await js(`new Set([0,68,146,211].map(i=>{
      render(i);return document.querySelector("canvas").getContext("2d").getImageData(${x},${y},${w},${h}).data.join();
    })).size`);
    assert(distinct>=3,'Static patch at '+x+','+y);
  }
  if(process.env.V_AMPERE_PREVIEW){
    const ff=spawn('ffmpeg',['-loglevel','error','-f','image2pipe','-framerate','24','-vcodec','mjpeg','-i','-',
      '-vf','scale=1440:810','-pix_fmt','yuv420p','-c:v','libx264','-preset','veryfast','-crf','16','-movflags','+faststart',join(root,'Nocturno-CRT.mp4')],{stdio:['pipe','ignore','inherit']});
    const finish=once(ff,'exit');
    for(let i=0;i<count;i++)if(!ff.stdin.write(await probe(i)))await once(ff.stdin,'drain');
    ff.stdin.end();
    assert.equal((await finish)[0],0);
  }
  console.log('PASS: Nocturno CRT, rain, lighting, expressions and loop');
  app.quit();
}).catch(error=>{console.error(error);app.exit(1)});
