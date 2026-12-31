// Real Linux compositor, isolated Electron profile, no user media.
const {app,dialog,nativeImage}=require('electron');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {join}=require('node:path');
const {execFileSync}=require('node:child_process');
const {setTimeout:delay}=require('node:timers/promises');
const root=fs.mkdtempSync('/tmp/amp-texture-');
console.log(root);
app.setPath('userData',root);
app.setPath('home',root);
process.env.HOME=process.env.XDG_CONFIG_HOME=root;
process.env.V_AMPERE_TEST_AUDIO=process.env.V_AMPERE_TEXTURE='1';
process.env.V_AMPERE_VIDEO='1080';
delete process.env.V_AMPERE_DEV_URL;
const device=process.env.AMP_RENDER_NODE;
for(const dir of ['Music','Videos'])fs.mkdirSync(join(root,dir));
const file=join(root,'Videos','bars.mkv'),sub=join(root,'caption.srt');
fs.writeFileSync(sub,'1\n00:00:00,000 --> 00:00:19,000\nV-Ampere CC\n');
execFileSync('ffmpeg',['-loglevel','error','-f','lavfi','-i','smptebars=s=1280x720:r=24:d=20',
  '-f','lavfi','-i','sine=d=20','-i',sub,'-map','0:v','-map','1:a','-map','2:s',
  '-c:v','libx264','-preset','ultrafast','-c:a','aac','-c:s','srt',file]);
let path;
dialog.showSaveDialog=async()=>({canceled:false,filePath:path});
app.once('browser-window-created',(_,win)=>{
  const web=win.webContents,js=code=>web.executeJavaScript(code);
  async function wait(code){
    for(let i=0;i<150;i++){
      if(await js('Boolean('+code+')'))return;
      await delay(60);
    }
    throw Error('Timeout '+code);
  }
  async function open(texture){
    await js('amp.control("stop")');
    await wait('!state.path');
    process.env.V_AMPERE_TEXTURE=texture?'1':'0';
    await js('amp.play('+JSON.stringify(file)+')');
    await wait('state.video && state.position>.6');
    return js('amp.performance()');
  }
  async function save(label){
    await delay(350);
    path=join(root,label+'.png');
    assert((await js('amp.saveFrame()')).ok);
    const image=nativeImage.createFromPath(path);
    assert.deepEqual(image.getSize(),{width:1280,height:720});
    return image.toBitmap();
  }
  function difference(a,b){
    let sum=0,changed=0;
    for(let i=0;i<a.length;i+=4){
      assert.equal(b[i+3],255);
      for(let j=0;j<3;j++){
        const delta=Math.abs(a[i+j]-b[i+j]);
        sum+=delta;
        if(delta>30)changed++;
      }
    }
    return {mean:sum/(a.length*.75),changed};
  }
  web.once('did-finish-load',async()=>{
    try{
      await js('amp.onState(s=>window.state=s);amp.onLibrary(l=>window.lib=l);amp.ready()');
      await wait('window.lib?.items.length===1 && !document.querySelector(".launch")');
      await js('document.querySelector("[data-view=theater]").click();amp.action("fullscreen")');
      await wait('state.fullscreen');
      let reference;
      for(const texture of [false,true]){
        const info=await open(texture);
        assert.equal(info.route.transport,texture?'dma-buf':'rgba');
        await js('amp.control("toggle")');
        await wait('state.paused');
        await js('amp.control("sid",0);amp.control("seek",3)');
        await wait('!state.sid && Math.abs(state.position-3)<.1');
        const label=info.route.transport;
        const base=await save(label);
        if(!texture)reference=base;
        else {
          const diff=difference(reference,base);
          console.log('RGB difference',diff);
          assert(diff.mean<4 && diff.changed<1280*720*.03);
        }
        await js('amp.control("sid",1)');
        await wait('state.sid===1');
        const caption=await save(label+'-cc');
        assert(difference(base,caption).changed>500,'subtitle missing');
        const position=await js('state.position');
        await js('amp.control("frame-step")');
        await wait('state.paused && state.position>'+position);
        assert(Math.abs(await js('state.position')-position-1/24)<.01);
        if(!texture)continue;
        const lit=await js('document.querySelector(".ambient").getContext("2d").getImageData(0,0,96,60).data.some((v,i)=>i%4!==3 && v>50)');
        assert(lit,'halo missing');
        await js('amp.action("fullscreen")');
        await wait('!state.fullscreen');
        await js('amp.action("mini")');
        await wait('innerHeight<230');
        await js('amp.action("mini")');
        await wait('innerHeight>230');
        await js('amp.control("toggle")');
        await wait('state.position>3.5');
        assert.equal((await js('amp.performance()')).route.transport,'dma-buf');
      }
      process.env.AMP_RENDER_NODE='/dev/dri/renderD999999';
      const recovered=await open(true);
      assert.equal(recovered.route.transport,'rgba');
      assert.match(recovered.route.reason,/Textura/);
      if(device)process.env.AMP_RENDER_NODE=device;
      else delete process.env.AMP_RENDER_NODE;
      const cached=await open(true);
      assert.equal(cached.route.transport,'rgba');
      assert.match(cached.route.reason,/Fallo anterior de DMA-BUF/);
      await js('amp.performance("reset")');
      assert.equal((await open(true)).route.transport,'dma-buf');
      await js('amp.performance("compat")');
      assert.equal((await open(true)).route.transport,'rgba');
      console.log('PASS textures, color, opacity, PNG, CC, pause, step, seek, halo, mini, fallback, compatibility');
      app.quit();
    }catch(error){console.error(error);app.exit(1)}
  });
});
require('../electron/main.cjs');
