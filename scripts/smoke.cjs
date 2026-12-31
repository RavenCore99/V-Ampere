const {app,dialog,nativeTheme} = require('electron');
const {execFileSync} = require('node:child_process');
const fs = require('node:fs');
const {tmpdir} = require('node:os');
const {join} = require('node:path');
const assert = require('node:assert/strict');
const {setTimeout: delay} = require('node:timers/promises');

const root = fs.mkdtempSync(join(tmpdir(),'v-ampere-e2e-'));
console.log('Isolated profile',root);
process.env.XDG_CONFIG_HOME = process.env.HOME = root;
process.env.V_AMPERE_TEST_AUDIO = '1';
delete process.env.V_AMPERE_DEV_URL;
app.setPath('userData',root);
app.setPath('home',root);
const music = join(root,'Sonidos'), videos = join(root,'Cine');
fs.mkdirSync(music);
fs.mkdirSync(videos);
fs.writeFileSync(join(root,'user-dirs.dirs'),'XDG_MUSIC_DIR="'+music+'"\nXDG_VIDEOS_DIR="'+videos+'"\n');
const audio = join(music,'Prueba ñ.flac');
function generate(input, ...args) {
  execFileSync('ffmpeg',['-v','error','-f','lavfi','-i',input,...args]);
}
generate('sine=frequency=330:duration=24','-f','lavfi','-i','color=blue:s=120x120:r=1:d=1','-map','0:a','-map','1:v','-c:v','png','-disposition:v','attached_pic','-metadata','title=Pulso','-metadata','album=Test',audio);
generate('testsrc2=size=480x270:rate=24:duration=12,hue=h=30*t','-c:v','ffv1',join(videos,'Color.mkv'));
const output=join(root,'Export');
fs.mkdirSync(output);
dialog.showOpenDialog=async (_win,options)=>({canceled:false,filePaths:options.properties.includes('openDirectory')?[output]:[audio]});
setTimeout(()=>app.exit(1),100000).unref();
app.once('browser-window-created',(_,win)=>{
  const web = win.webContents;
  const metrics=[];
  const profile=setInterval(()=>{
    const processes=app.getAppMetrics();
    metrics.push(processes.reduce((sum,m)=>({
      rss:sum.rss+m.memory.workingSetSize/1024,
      cpu:sum.cpu+m.cpu.percentCPUUsage
    }),{rss:0,cpu:0}));
  },1000);
  profile.unref();
  const js = code=>web.executeJavaScript(code);
  const wait = async (code,attempts=75)=>{
    for (let i=0;i<attempts;i++) {
      if (await js('Boolean('+code+')')) return;
      await delay(80);
    }
    throw Error('Timed out: '+code);
  };
  const button = label=>"document.querySelector('[aria-label=\""+label+"\"]')";
  const click = async label=>{ await wait(button(label)); await js(button(label)+'.click()'); };
  const capture = async name=>{
    await delay(200);
    fs.writeFileSync(join(root,name+'.png'),(await web.capturePage()).toPNG());
  };
  async function overlay(kind) {
    const [width,height]=await js('[innerWidth,innerHeight]');
    const move=y=>web.sendInputEvent({type:'mouseMove',x:Math.floor(width/2),y});
    const opacity=selector=>'getComputedStyle(document.querySelector("'+selector+'")).opacity';
    const both=value=>wait(['.theater-heading','.player'].map(s=>opacity(s)+'==='+JSON.stringify(value)).join(' && '));
    const stage='document.querySelector(".media-stage").getBoundingClientRect().height';
    move(200);
    await both('0');
    const before=await js(stage);
    assert.equal(before,height);
    const center=await js('document.querySelector(".player").getBoundingClientRect().toJSON()');
    move(Math.round(center.top+center.height/2));
    await delay(350); // Let the fullscreen hover transition settle before polling.
    await both('1');
    assert.equal(await js(stage),before);
    assert.equal(await js('getComputedStyle(document.querySelector(".theater-heading")).backgroundColor'),'rgba(0, 0, 0, 0)');
    await capture('overlay-'+kind);
    move(200);
    await both('0');
  }
  // Compose foreground/background extremes with the renderer's actual CSS.
  // Both endpoints bound each sRGB channel over any 24-bit media color.
  async function contrast() {
    const surfaces=await js(`['.player','.titlebar','.sidebar','.library-view','.queue-panel'].map(s=>{
      const el=document.querySelector(s);
      if (!el) return null;
      const css=getComputedStyle(el);
      return [s,css.backgroundColor,css.color,getComputedStyle(document.querySelector('.timeline')).color];
    })`);
    const rgb=color=>color.match(/[.0-9]+/g).map(Number);
    const lum=values=>values.slice(0,3).reduce((sum,v,i)=>{
      const c=v/255;
      return sum+[.2126,.7152,.0722][i]*(c<=.04045?c/12.92:((c+.055)/1.055)**2.4);
    },0);
    for (const [name,bg,...texts] of surfaces.filter(Boolean)) {
      const channels=rgb(bg), alpha=channels[3]??1;
      for (const back of [0,255]) for (const color of texts) {
        const a=lum(channels.map(c=>c*alpha+back*(1-alpha))),b=lum(rgb(color));
        const ratio=(Math.max(a,b)+.05)/(Math.min(a,b)+.05);
        assert(ratio>=4.5,name+' '+color+' over '+bg+' contrast '+ratio);
      }
    }
  }
  web.once('did-finish-load',async()=>{
    try {
      await wait('window.amp && document.querySelector(".titlebar")');
      const reducedMotion=await js('matchMedia("(prefers-reduced-motion: reduce)").matches');
      if (!reducedMotion) {
        await wait('document.querySelector(".launch img")');
        assert.equal(await js('getComputedStyle(document.querySelector(".launch img")).animationDuration'),'5s');
      }
      await js('window.amp.onEQ(ok=>window.eqOK=ok);window.amp.onState(s=>window.last=s);window.amp.onLibrary(l=>window.lib=l);window.amp.ready()');
      await wait('window.lib?.items.length===2 && !lib.scanning');
      await wait('document.querySelector(".app").dataset.colorMode==="system"');
      nativeTheme.themeSource='light';
      await wait('document.querySelector(".app.light")');
      nativeTheme.themeSource='dark';
      await wait('document.querySelector(".app:not(.light)")');
      await delay(450);
      if (await js('!!document.querySelector(".launch")')) {
        await delay(1400);
        await capture('launch');
        await wait('!document.querySelector(".launch")');
      }
      // Hold transient IPC states long enough to inspect the computed animation.
      const checkSweep=async selector=>{
        await wait('document.querySelector('+JSON.stringify(selector)+')');
        if (!reducedMotion) assert.equal(await js('getComputedStyle(document.querySelector('+JSON.stringify(selector)+')).animationName'),'sweep');
      };
      const library=await js('lib'), idle=await js('last');
      web.send('library',{...library,items:[],scanning:true});
      await checkSweep('.scan-skeleton .shimmer');
      web.send('library',library);
      await wait('lib.items.length===2 && !lib.scanning');
      web.send('state',{...idle,path:audio,paused:false});
      await checkSweep('.spectrum[data-loading]');
      const bands='Array.from(document.querySelectorAll(".spectrum meter"),m=>m.value)';
      assert.deepEqual(await js('Array.from(document.querySelectorAll(".band-levels label"),l=>l.textContent)'),['Graves','Medios','Agudos']);
      assert.equal(await js('getComputedStyle(document.querySelector(".band-levels")).clipPath'),'inset(50%)');
      // Drive the real Web Audio FFT with isolated PCM. Inspect its output path
      // during this test only, before any UI feedback sound is triggered.
      await js(`window.monitorOutputs=[];
        window.originalConnect=AudioNode.prototype.connect;
        AudioNode.prototype.connect=function(target,...args) {
          if(target===this.context.destination && this.context.sampleRate===24000)
            monitorOutputs.push(this instanceof GainNode ? this.gain.value : -1);
          return originalConnect.call(this,target,...args);
        };void 0`);
      for (const [band,hz] of [80,800,5000].entries()) {
        const pcm=Int16Array.from({length:24000},(_,i)=>Math.round(8000*Math.sin(2*Math.PI*i*hz/24000)));
        web.send('state',{...idle,path:audio,paused:false,position:0});
        web.send('pcm',{time:0,first:true,pcm});
        await wait(bands+'.every((n,i)=>i==='+band+' ? n>55 : n<35)');
        web.send('seeking');
        await wait(bands+'.every(n=>n===0)');
      }
      assert.deepEqual(await js('AudioNode.prototype.connect=originalConnect;monitorOutputs'),[0]);
      console.log('PASS: 80 Hz, 800 Hz and 5 kHz via silent Web Audio analyser, seek reset');
      web.send('state',idle);
      await wait('!document.querySelector(".spectrum[data-loading]")');
      await capture('library');
      await js('document.querySelector("[data-view=albums]").click()');
      await wait('document.querySelector(".media-tile img")?.naturalWidth>0');
      await js('document.querySelector(".media-tile").click()');
      await wait('document.querySelector(".library-header .artwork img")?.naturalWidth>0');
      await wait('document.querySelector(".album-view").style.getPropertyValue("--album-main").startsWith("#0000f")');
      await capture('album');
      if (!reducedMotion) {
        const settings=button('Ajustes');
        const bounds=await js(settings+'.getBoundingClientRect().toJSON()');
        win.focus();
        web.sendInputEvent({type:'mouseMove',x:Math.round(bounds.x+bounds.width/2),y:Math.round(bounds.y+bounds.height/2)});
        const transform='getComputedStyle('+settings+'.querySelector("svg")).transform';
        await wait(transform+'!=="none"');
        web.sendInputEvent({type:'mouseMove',x:560,y:200});
        await wait(transform+'==="none"');
      }
      await click('Ajustes');
      await wait('document.querySelector(".performance-settings select")');
      await js('document.querySelector(".performance-settings summary").click()');
      for(const mode of ['compat','auto']){
        await js(`{const el=document.querySelector('.performance-settings select'); el.value='${mode}'; el.dispatchEvent(new Event('change',{bubbles:true}))}`);
        await wait(`document.querySelector(".performance-settings select").value==='${mode}'`);
        assert.equal(await js('amp.performance().then(info=>info.mode)'),mode);
      }
      await js('document.querySelector(".performance-settings button").click();document.querySelector(".performance-settings summary").click()');
      const selectSetting=(index,value)=>js(`{
        const field=document.querySelector(${index}?'[aria-label="Diseño del reproductor"]':'.appearance-panel select');
        field.value='${value}';field.dispatchEvent(new Event('change',{bubbles:true}));
      }`);
      assert.equal(await js('document.querySelector(".app").dataset.player'),'music');
      await selectSetting(1,'classic');
      await wait('document.querySelector(".app").dataset.player==="classic"');
      await selectSetting(1,'music');
      await wait('document.querySelector(".app").dataset.player==="music"');
      const railColors=new Set();
      for(const skin of ['anime','retro','solaris','abyss','nocturne','cyber']) {
        await js(`document.querySelector('input[value="${skin}"]').click()`);
        await wait(`document.querySelector('.app').dataset.skin==='${skin}'`);
        await js(`(async()=>{
          const image=new Image();
          image.src=getComputedStyle(document.querySelector('.app')).getPropertyValue('--skin-wallpaper').split('"')[1];
          await image.decode();
          const keys=document.querySelectorAll('.app > .backdrop i');
          if(keys.length!==(${skin==='nocturne'?0:2})) throw Error('Missing light frames');
          for (const key of keys) {
            image.src=key.style.backgroundImage.split('"')[1];
            await image.decode();
          }
        })()`);
        railColors.add(await js('getComputedStyle(document.querySelector(".timeline input")).getPropertyValue("--accent")'));
        const motion='document.querySelector(".app > .backdrop canvas")';
        await wait(motion+'.width>0');
        if (!await js('matchMedia("(prefers-reduced-motion: reduce)").matches')) {
          const signature=motion+'.toDataURL("image/webp",.25)';
          const still=await js(signature);
          await delay(160);
          if(skin==='anime') {
            // Both expression layers must actually paint, even if we join a loop mid-blink.
            const pixel=(x,y)=>motion+'.getContext("2d").getImageData('+x+','+y+',1,1).data[3]';
            await js(`document.querySelector('.album-view').style.visibility='hidden';
              document.querySelector('.appearance-panel').style.visibility='hidden'`);
            await wait(pixel(172,45)+'>100',160);
            fs.writeFileSync(join(root,'blink.png'),(await web.capturePage()).toPNG());
            await wait(pixel(114,164)+'>200',160);
            await capture('smile');
          } else assert(still!==await js(signature),skin+' motion');
          await js(`document.querySelector('.album-toolbar .primary').focus();
            document.querySelector('.album-view').style.visibility='hidden';
            document.querySelector('.appearance-panel').style.visibility='hidden'`);
          await capture('motion-'+skin);
          await js(`document.querySelector('.album-view').style.visibility='';
            document.querySelector('.appearance-panel').style.visibility=''`);
        }
        for(const mode of ['light','dark']) {
          await selectSetting(0,mode);
          await wait(`document.querySelector('.app').dataset.colorMode==='${mode}'`);
          assert(await js('getComputedStyle(document.querySelector(".album-view")).backgroundImage.includes("gradient")'));
        }
      }
      await js(`(async()=>{
        const c=document.createElement('canvas'), ctx=c.getContext('2d');
        ctx.fillStyle='#cc3300'; ctx.fillRect(0,0,c.width,c.height);
        const files=new DataTransfer();
        files.items.add(new File([await new Promise(resolve=>c.toBlob(resolve))],'test.png',{type:'image/png'}));
        const input=document.querySelector('.custom-wallpaper input');
        input.files=files.files;
        input.dispatchEvent(new Event('change',{bubbles:true}));
      })()`);
      await wait('document.querySelector(".app").dataset.skin==="custom"');
      assert.equal(await js('JSON.parse(localStorage.getItem("amp-wallpaper")).main'),'#cc3300');
      await js(`document.querySelector('input[value="cyber"]').click()`);
      await wait('!localStorage.getItem("amp-wallpaper")');
      await web.executeJavaScript(`{
        const start=OscillatorNode.prototype.start;
        window.feedbackClicks=0;
        OscillatorNode.prototype.start=function(...args) {
          window.feedbackClicks++;
          return start.apply(this,args);
        };
        const probe=document.createElement("button");
        document.body.append(probe);
        probe.click();
        probe.remove();
        OscillatorNode.prototype.start=start;
        void 0;
      }`,true);
      assert.equal(await js('window.feedbackClicks'),1,'A UI click starts one haptic oscillator');
      await js('document.querySelector(".feedback-settings input").click()');
      await wait('localStorage.getItem("amp-feedback-muted")==="true" && document.querySelector(".feedback-settings input[type=range]").disabled');
      await js('document.querySelector(".feedback-settings input").click()');
      assert.equal(railColors.size,6);
      await capture('settings');
      await click('Cerrar ajustes');
      await capture('music-album');
      assert(await js('document.querySelector(".idle-logo").clientWidth>0'));
      await js('document.querySelector(".album-toolbar button").click()');
      await wait('last.position>0.25 && document.querySelector(".now-playing img")?.naturalWidth>0');
      await wait('getComputedStyle(document.querySelector(".player-light")).backgroundImage.includes("gradient")');
      await capture('music-playing');
      const bar=await js('document.querySelector(".player").getBoundingClientRect().toJSON()');
      assert(bar.width<=840 && bar.left>0);
      await contrast();
      await click('Detener');
      await wait('!last.path');

      await js('document.querySelector("[data-view=tracks]").click()');
      await click('Maximizar');
      await wait('last.maximized');
      await click('Restaurar');
      await wait('!last.maximized');
      await click('Reproducir Pulso');
      await wait('last.position>0.25 && last.duration>=11');
      const energy='Number(document.querySelector(".speaker").style.getPropertyValue("--energy"))';
      await wait(energy+'>0.15');
      await wait('document.querySelector(".mesh i").dataset.color.startsWith("#0000f")');
      await js('document.querySelector(".now-playing").click()');
      await wait('document.querySelector(".audio-stage img")?.naturalWidth>0');
      const mesh='document.querySelector(".mesh i").style.transform';
      const before=await js(mesh);
      await contrast();
      const chrome='document.querySelector(".titlebar")';
      const stageHeight='document.querySelector(".media-stage").offsetHeight';
      const initialHeight=await js(stageHeight);
      win.focus();
      const moveTop=y=>web.sendInputEvent({type:'mouseMove',x:600,y});
      moveTop(220);
      await wait(chrome+'.getBoundingClientRect().bottom<2');
      assert.equal(await js('getComputedStyle(document.querySelector(".app > .backdrop")).display'),'none');
      await capture('audio-lit');
      const barOpacity='getComputedStyle(document.querySelector(".player")).opacity';
      await wait(barOpacity+'==="0"');
      await capture('audio-hidden');
      const bottom=await js('innerHeight-3');
      moveTop(bottom);
      await wait(barOpacity+'==="1"');
      moveTop(220);
      await wait(barOpacity+'==="0"');
      assert.equal(await js(stageHeight),initialHeight);
      const right=await js('innerWidth-4');
      const moveSide=x=>web.sendInputEvent({type:'mouseMove',x,y:210});
      moveSide(right);
      await wait('document.querySelector(".queue-panel")');
      moveSide(right-120);
      await delay(320);
      assert(await js('!!document.querySelector(".queue-panel")'));
      moveSide(460);
      await wait('!document.querySelector(".queue-panel")');
      await click('Cola de reproducción');
      moveSide(480);
      await delay(320);
      assert(await js('!!document.querySelector(".queue-panel")'));
      await click('Cerrar cola');
      console.log('PASS: idle audio controls, bottom hover, stable stage and temporary vs pinned queue');
      moveTop(8);
      await wait(chrome+'.getBoundingClientRect().bottom>=43');
      moveTop(28);
      await capture('audio-title');
      assert.equal(await js(stageHeight),initialHeight);
      moveTop(220);
      await wait(chrome+'.getBoundingClientRect().bottom<2');
      assert(await js('document.querySelector(".spectrum").offsetWidth>500'));
      const trace='document.querySelector(".spectrum canvas").toDataURL()';
      const wave=await js(trace);
      await delay(120);
      if (reducedMotion) assert.equal(await js('getComputedStyle(document.querySelector(".spectrum canvas")).display'),'none');
      else assert(wave!==await js(trace),'Audio trace follows the live signal');
      assert(await js('document.querySelector(".theater-heading h1").hidden'));
      await click('Ajustes');
      await js('document.querySelector(".setting-row input[type=checkbox]").click()');
      await wait('!document.querySelector(".theater-heading h1").hidden');
      await click('Cerrar ajustes');
      if (!reducedMotion) assert.notEqual(before,await js(mesh),'Audio mesh follows playback');
      await wait(bands+'[1]>35');
      await click('Pantalla completa');
      await wait('last.fullscreen');
      await delay(350);
      win.focus();
      await overlay("audio");
      web.sendInputEvent({type:'mouseMove',x:21,y:170});
      await delay(35); // Cross into the panel before its 160 ms slide completes.
      web.sendInputEvent({type:'mouseMove',x:112,y:170});
      await wait('document.querySelector(".sidebar").getBoundingClientRect().right>150');
      web.sendInputEvent({type:'mouseMove',x:480,y:170});
      await wait('document.querySelector(".sidebar").getBoundingClientRect().right<2');
      await click('Salir de pantalla completa');
      await wait('!last.fullscreen');
      await click('Modo claro');
      await wait('document.querySelector(".app.light.audio-lit")');
      await contrast();
      await capture('light');
      await click('Ecualizador');
      await wait('document.querySelector(".eq").open');
      await js(`window.eqOK=null;
        const input=document.querySelector('[aria-label="Ganancia 5"]');
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,-9);
        input.dispatchEvent(new Event('input',{bubbles:true}));`);
      await wait('window.eqOK===true');
      await capture('equalizer');
      await js(`window.eqOK=null;
        const hz=document.querySelector(".eq-detail input[type=number]");
        hz.value="330";hz.dispatchEvent(new FocusEvent("focusout",{bubbles:true}));`);
      await wait('window.eqOK===true && JSON.parse(localStorage.getItem("amp-eq")).bands[4].hz===330');
      await wait(energy+'<.25');
      await js('window.eqOK=null;document.querySelector(".eq-toolbar input").click()');
      await wait('window.eqOK===true');
      await click('Cerrar ecualizador');
      await wait('!document.querySelector(".eq").open');
      const key=(key,ctrlKey=false)=>js(`window.dispatchEvent(new KeyboardEvent("keydown",{key:${JSON.stringify(key)},ctrlKey:${ctrlKey},cancelable:true}))`);
      await key('r');
      await wait(button('Aleatorio')+'.getAttribute("aria-pressed")==="true"');
      await key('r');
      await key('l',true);
      await wait('document.querySelector(".queue-panel")');
      await key('l',true);
      await wait('!document.querySelector(".queue-panel")');
      await key('r',true);
      await wait('document.querySelector(".export-panel").open');
      await js(`document.querySelector(".export-actions button.secondary").click()`);
      await wait('document.querySelector(".export-filename")');
      await js(`document.querySelector(".export-destination button").click();
        const format=document.querySelector(".export-fields select");
        format.value="wav";format.dispatchEvent(new Event("change",{bubbles:true}))`);
      await wait('document.querySelector(".export-footer button:enabled")');
      await capture('export');
      web.send('export-state',{status:'running',files:[{path:audio,status:'running',progress:12}]});
      await checkSweep('.export-summary:has(progress)');
      web.send('export-state',{status:'cancelled',files:[]});
      await wait('document.querySelector(".export-footer button.primary:enabled")');
      await js('document.querySelector(".export-footer button").click()');
      await wait('document.querySelector(".export-file-status.done")');
      assert(fs.readdirSync(output).some(f=>f.endsWith('.wav')));
      await click('Cerrar conversión');
      await click('Modo oscuro');
      await wait(energy+'>.12');
      const release='document.querySelector(".spectrum[data-release]")';
      await key(' ');
      if (!reducedMotion) {
        await wait(release);
        const startEnergy=await js(energy);
        const coasting=await js(trace);
        await delay(950);
        const halfway=await js(energy);
        assert.notEqual(await js(trace),coasting,"Orb keeps moving during release");
        assert(halfway>0 && halfway<startEnergy,'Wave coasts after pause');
      }
      await wait(energy+'===0');
      await wait('!'+release);
      const settled=await js(trace);
      await delay(160);
      assert.equal(settled===await js(trace),true,'Wave is stationary');
      await wait('last.paused');
      await js('window.amp.control("seek",5);window.amp.control("volume",34)');
      await wait('Math.abs(last.position-5)<0.3 && last.volume===34');
      await key('m');
      await wait('last.muted');
      await click('Reproducir');
      await wait('last.position>5.3');
      assert.equal(await js(energy),0);
      await click('Restaurar sonido');
      await wait(energy+'>0.08');
      await click('Detener');
      await wait('!last.path');
      if (!reducedMotion) {
        await wait(release+'?.offsetWidth>0');
        await delay(750);
        assert(await js(energy+'>0 && '+release+'.style.opacity<1'),'Wave fades after stop');
      }
      await wait('!'+release+' && '+energy+'===0');
      await js('document.querySelector("[data-view=videos]").click()');
      await wait('document.querySelector(".video-thumb img")?.naturalWidth>0');
      await click('Reproducir Color');
      await wait('document.querySelector("#video-frame")?.width===480 && last.position>0.4');
      const frame = 'document.querySelector("#video-frame").toDataURL()';
      const first = await js(frame);
      const strip='document.querySelector(".player-light canvas").getContext("2d").getImageData(0,0,64,1).data';
      const startGlow=await js('Array.from('+strip+')');
      assert(startGlow[1]>startGlow[0], "Floating bar starts under the green stripe, inside the red video edge");
      await capture('theater');
      assert.notDeepEqual(startGlow,await js('Array.from('+strip+')'));
      assert(first.length>1000 && first !== await js(frame),'Moving pixels');
      const ambient = 'document.querySelector(".ambient")';
      assert(await js('getComputedStyle('+ambient+').opacity>0'));
      const colors = await js('Array.from('+ambient+'.getContext("2d").getImageData(0,0,96,60).data)');
      assert(new Set(colors).size > 50, 'Spatially distinct lighting');
      await click('Pausar');
      await wait('last.paused');
      await key('Home');
      await wait('last.position<0.4');
      await key('ArrowRight');
      await wait('last.paused && Math.abs(last.position-5)<.4');
      await key('ArrowLeft');
      await wait('last.position<0.4');
      const volume=await js('last.volume');
      await key('ArrowUp');
      await wait('last.volume===' + Math.min(100,volume+5));
      await key('ArrowDown');
      await wait('last.volume===' + volume);
      const rect = await js('document.querySelector(".timeline input").getBoundingClientRect().toJSON()');
      function pointer(type, fraction, dy=0) {
        web.sendInputEvent({type,button:'left',clickCount:1,x:Math.round(rect.left+fraction*rect.width),
          y:Math.round(rect.top+rect.height/2+dy),modifiers:type==='mouseMove'?['leftButtonDown']:[]});
      }
      win.focus();
      pointer('mouseDown',.75);
      pointer('mouseUp',.75);
      await wait('last.paused && Math.abs(last.position-9)<.4');
      pointer('mouseDown',.75);
      pointer('mouseMove',.25,-30);
      pointer('mouseUp',.25,-30);
      await wait('last.paused && Math.abs(last.position-3)<.4');
      const framePath=join(root,'frame.png');
      dialog.showSaveDialog=async()=>({filePath:framePath,canceled:false});
      await js('window.dispatchEvent(new KeyboardEvent("keydown",{key:"S",shiftKey:true,cancelable:true}))');
      for(let i=0;i<60 && (!fs.existsSync(framePath) || !fs.readFileSync(framePath).subarray(-8,-4).equals(Buffer.from("IEND")));i++) await delay(50);
      assert.deepEqual(require('electron').nativeImage.createFromPath(framePath).getSize(),{width:480,height:270});
      assert(await js('last.paused && !!last.path'));
      const beforeStep=await js('last.position');
      await key('e');
      await wait('last.paused && last.position>'+beforeStep);

      await click('Reproducir');
      await key('f');
      await wait('last.fullscreen && document.querySelector("#video-frame").clientHeight>300');
      const sidebar='document.querySelector(".sidebar").getBoundingClientRect().right';
      await wait(sidebar+'<=2');
      await delay(350);
      win.focus();
      await overlay("video");
      web.sendInputEvent({type:'mouseMove',x:5,y:180});
      await wait(sidebar+'>150');
      web.sendInputEvent({type:'mouseMove',x:450,y:180});
      await wait(sidebar+'<=2');
      await js('document.querySelector("#video-frame").dispatchEvent(new MouseEvent("dblclick",{bubbles:true,button:0}))');
      await wait('!last.fullscreen');
      await delay(320);
      await click('Modo claro');
      await capture('light-video');
      await click('Modo oscuro');
      await click('Modo compacto');
      await wait('innerHeight<=200');
      await wait('getComputedStyle('+ambient+').opacity>0');
      await capture('mini');
      await click('Modo compacto');
      await wait('innerHeight>230');
      await click('Detener');
      await wait('getComputedStyle('+ambient+').opacity==="0"');
      const subFile=join(root,'cue.srt');
      fs.writeFileSync(subFile,'1\n00:00:00,000 --> 00:00:08,000\nTest\n');
      const syncFile=join(videos,'Sincronía.mp4');
      generate('color=black:s=320x180:r=60:d=9','-f','lavfi','-i','anullsrc=d=9',
        '-f','lavfi','-i','sine=frequency=220:duration=9','-i',subFile,'-map','0:v','-map','1:a','-map','2:a','-map','3:s','-c:s','mov_text',
        '-disposition:a:0','0','-disposition:a:1','default',
        '-vf', "drawbox=color=white:t=fill:enable='between(t,3,6)'",
        '-af', "volume=0:enable='between(t,3,6)'",'-c:v','libx264','-g','180','-c:a','aac',syncFile);
      await wait('lib.items.length===3 && !lib.scanning');
      await js('window.amp.play('+JSON.stringify(syncFile)+')');
      await wait('last.position>.3 && '+energy+'>.1');
      await wait('last.aid===2');
      await key('b');
      await wait('last.aid===1');
      await wait('document.querySelector(".track-notice")?.textContent.includes("Audio 1")');
      await capture('audio-cue');
      await key('i',true);
      await wait('document.querySelector(".media-info[open]")?.textContent.includes("Sincronía")');
      await key('j',true);
      await wait('document.querySelector(".media-info")?.textContent.includes("Hz")');
      await capture('codecs');
      await key('Escape');
      await wait('!document.querySelector(".media-info")');
      if(await js('last.sid===1')) { await key('v'); await wait('last.sid===0'); }
      await key('v');
      await wait('last.sid===1 && document.querySelector(".track-notice svg.lucide-closed-caption")');
      await capture('sub-cue');
      assert(await js('getComputedStyle(document.querySelector(".track-notice")).pointerEvents==="none"'));
      await key('v');
      await wait('last.sid===0 && document.querySelector(".track-notice")?.textContent.includes("desactivados")');
      await key('p',true);
      await wait('document.querySelector(".track-settings select")?.value==="1"');
      await js('const selectAudio=document.querySelector(".track-settings select");selectAudio.value="2";selectAudio.dispatchEvent(new Event("change",{bubbles:true}))');
      await wait('last.aid===2');
      await key('Escape');
      await wait('!document.querySelector(".track-settings")');
      await key('k');
      await wait('last.audioDelay===0.05');
      await key('j');
      await wait('last.audioDelay===0');
      const red=ambient+'.getContext("2d").getImageData(48,0,1,1).data[0]';
      await js('window.amp.control("seek",4)');
      await wait('last.position>4.3 && last.position<5.9 && '+energy+'<.01 && '+red+'>200');
      await wait('document.querySelector(".theater-heading").dataset.ink==="dark"');
      await js('window.amp.control("seek",7)');
      await wait('last.position>7.1 && last.position<8.9 && '+energy+'>.1 && '+red+'<10');
      await wait('document.querySelector(".theater-heading").dataset.ink==="light"');
      await wait('last.ended && !last.error');
      pointer('mouseDown',.5);
      pointer('mouseUp',.5);
      await wait('!last.ended && last.position>=4 && last.position<5.9');
      await click('Detener');
      fs.unlinkSync(syncFile);
      await wait('lib.items.length===2');
      const sample=join(videos,'Color.mkv');
      const server=require('node:http').createServer((req,res)=>{
        res.writeHead(200,{'Content-Type':'video/x-matroska','Content-Length':fs.statSync(sample).size});
        fs.createReadStream(sample).pipe(res);
      });
      server.listen(0,'127.0.0.1');
      await require('node:events').once(server,'listening');
      try {
        await key('n',true);
        await wait('document.querySelector(".network-source[open]")');
        const submit=url=>js(`{const input=document.querySelector('#network-url');input.value=${JSON.stringify(url)};input.form.requestSubmit()}`);
        await submit('file:///tmp/invalid');
        await wait('document.querySelector(".network-source [role=alert]")');
        await submit('http://127.0.0.1:'+server.address().port+'/sample.mkv');
        await wait('last.network && last.video && last.position>.3 && !last.error');
        await key('s');
        await wait('!last.path && !last.tracks.length');
      } finally { server.close(); server.closeAllConnections(); }
      console.log('PASS: inspector, CC, audio, frame step, PNG and HTTP playback');
      const longFile = join(videos,'Largo.mkv');
      generate('color=red:size=64x36:rate=1:duration=7200','-c:v','ffv1',longFile);
      await wait('lib.items.length===3 && !lib.scanning');
      await js('window.amp.play('+JSON.stringify(longFile)+');window.amp.control("seek",7000)');
      await wait('last.duration>=7200 && last.position>=6999 && last.position<7006');
      await wait('document.querySelector("#video-frame").width===64');
      await wait(ambient+'.getContext("2d").getImageData(48,0,1,1).data[0]>180');
      assert(await js(ambient+'.getContext("2d").getImageData(48,0,1,1).data[2]<10'));
      await js('window.amp.control("seek",3600);window.amp.control("seek",10);window.amp.control("seek",7100)');
      await wait('last.position>=7100 && last.position<7106');
      await click('Detener');
      fs.unlinkSync(longFile);
      await wait('lib.items.length===2');
      await click('Ajustar cristal');
      await wait(button('Translucidez'));
      await js(`const slider=document.querySelector('[aria-label="Translucidez"]');
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(slider,83);
        slider.dispatchEvent(new Event('input',{bubbles:true}));`);
      await wait('document.querySelector("output").textContent.includes("83")');
      await click('Ajustar cristal');
      const extra=join(music,'new.flac');
      fs.copyFileSync(audio,extra);
      await wait('lib.items.length===3');
      fs.unlinkSync(extra);
      await wait('lib.items.length===2');
      await js('document.querySelector("[data-view=tracks]").click()');
      const covers=['anime','retro','cyber','solaris','abyss'];
      for(let i=0;i<16;i++) execFileSync('ffmpeg',['-v','error','-i',audio,
        '-i',join(__dirname,'../assets/themes/'+covers[i%5]+'.webp'),'-map','0:a','-map','1:v',
        '-c:a','copy','-vf',i%2?'scale=240:-1':'crop=ih:ih,scale=240:240','-c:v','png','-disposition:v','attached_pic',
        '-metadata','album=Collection '+i,'-metadata','artist=Artist '+i,join(music,i+'.flac')]);
      await wait('lib.items.length===18 && !lib.scanning');
      await js('document.querySelector("[data-view=albums]").click()');
      await wait('document.querySelectorAll(".albums-grid img").length>2');
      await capture('all-albums');
      assert(await js(`Array.from(document.querySelectorAll('.albums-grid img')).every(img=>{
        const rect=img.getBoundingClientRect();
        return img.naturalWidth>0 && rect.width>108 && Math.abs(rect.width-rect.height)<1 &&
          getComputedStyle(img).objectFit==='contain' && rect.bottom<document.querySelector('.player').getBoundingClientRect().top;
      })`),'Uncropped album covers above the transport');
      await click('Página siguiente');
      await wait('document.querySelector(".pager span").textContent.startsWith("2 /")');
      await js('document.querySelector("[data-view=tracks]").click()');
      await wait('document.querySelector(".track-info img")?.naturalWidth>0');
      await click('Página siguiente');
      await wait('document.querySelector(".pager span").textContent.startsWith("2 /")');
      await click('Página anterior');
      await click('Añadir Pulso a la cola');
      await click('Cerrar cola');
      await click('Reproducir Pulso');
      await click('Cola de reproducción');
      await wait('document.querySelector(".queue-panel .pager")');
      await contrast();
      await capture('pages');
      await click('Cerrar cola');
      for(const [width,height] of [[840,550],[540,420],[360,396],[360,500],[360,132]]) {
        win.setSize(width,height);
        await wait('innerWidth==='+width);
        await capture('size-'+width+'-'+height);
        if (height===396) {
          for(const [label,selector,close] of [['Ecualizador','.eq','Cerrar ecualizador'],['Convertir','.export-panel','Cerrar conversión']]) {
            await click(label);
            await wait('document.querySelector("'+selector+'").open');
            await capture('small-'+label);
            assert(await js('Array.from(document.querySelectorAll("dialog[open]")).every(el=>el.scrollWidth<=el.clientWidth && el.scrollHeight<=el.clientHeight)'));
            await click(close);
          }
        }
        assert(await js('document.body.scrollWidth<=innerWidth && document.querySelector(".play-button").getBoundingClientRect().bottom<=innerHeight'));
      }
      clearInterval(profile);
      console.log('Electron metrics (1s samples, summed process working sets in MiB, CPU %)',{
        count:metrics.length,peakMiB:Math.round(Math.max(...metrics.map(m=>m.rss))),
        meanCPU:(metrics.reduce((n,m)=>n+m.cpu,0)/metrics.length).toFixed(2)
      });
      console.log('PASS: six wallpapers, album colors, system appearance, player layouts, title, feedback settings and shortcuts');
      console.log('PASS: audio FFT, EQ, export, light and dark, sidebar, XDG scan/watch, tags, album art, FLAC, controls, click/drag seek, 2h startup seek, ambient glow, MKV frames, thumbnail, mini, glass, resizing');
      await click('Cerrar');
    } catch(error) {
      console.error(error,await js('JSON.stringify([window.last,window.lib?.items,innerWidth,innerHeight])'));
      await capture('failure');
      app.exit(1);
    }
  });
});
require('../electron/main.cjs');
