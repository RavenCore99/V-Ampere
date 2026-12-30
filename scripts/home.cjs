// A real Chromium file drop, followed by a renderer restart on the same temporary profile.
const {app,nativeTheme}=require('electron');
const {execFileSync}=require('node:child_process');
const {once}=require('node:events');
const fs=require('node:fs');
const {join}=require('node:path');
const {setTimeout:delay}=require('node:timers/promises');
const assert=require('node:assert/strict');
const root=fs.mkdtempSync('/tmp/amp-home-');
console.log(root);
app.setPath('userData',root);
app.setPath('home',root);
process.env.HOME=process.env.XDG_CONFIG_HOME=root;
process.env.V_AMPERE_TEST_AUDIO='1';
delete process.env.V_AMPERE_DEV_URL;
for(const name of ['Music','Videos'])fs.mkdirSync(join(root,name));
const file=join(root,'Viaje.mkv'), sub=join(root,'CC.srt'), meta=join(root,'chapters.txt');
fs.writeFileSync(sub,'1\n00:23:00,000 --> 00:23:03,000\nHola\n');
fs.writeFileSync(meta,';FFMETADATA1\n[CHAPTER]\nTIMEBASE=1/1\nSTART=0\nEND=1380\ntitle=Inicio\n[CHAPTER]\nTIMEBASE=1/1\nSTART=1380\nEND=1440\ntitle=Llegada\n');
execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','testsrc2=s=160x90:d=1440:r=1',
  '-f','lavfi','-i','anullsrc=r=8000:cl=mono:d=1440','-i',sub,'-i',meta,
  '-map','0:v','-map','1:a','-map','1:a','-map','2:s','-map_chapters','3','-c:v','ffv1','-c:a','flac',
  '-metadata:s:a:0','language=eng','-metadata:s:a:1','language=jpn','-metadata:s:s:0','language=spa','-c:s','srt',file]);
for(const i of [1,2])execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','sine=d=20','-metadata','artist=Vela','-metadata','album=Horizonte',join(root,'Music',i+'.flac')]);
app.once('browser-window-created',(_,win)=>{
  const web=win.webContents,js=code=>web.executeJavaScript(code);
  const wait=async code=>{
    for(let i=0;i<120;i++){if(await js('Boolean('+code+')'))return;await delay(80)}
    throw Error(code);
  };
  const click=async selector=>{
    const node='document.querySelector('+JSON.stringify(selector)+')';
    await wait(node);await js(node+'.click()');
  };
  const capture=async name=>{
    await delay(350);
    fs.writeFileSync(join(root,name+'.jpg'),(await web.capturePage()).toJPEG(90));
  };
  async function init(){
    await js('amp.onState(s=>window.last=s);amp.onLibrary(l=>window.lib=l);amp.ready();document.querySelector(".launch")?.dispatchEvent(new PointerEvent("pointerdown",{bubbles:true}))');
    await wait('window.lib?.items.length>=2 && !document.querySelector(".launch")');
  }
  web.once('did-finish-load',async()=>{
    try{
      await init();
      await click('[data-view=albums]');await click('.albums-grid button');await click('.album-toolbar button');
      await wait('last.position>.4');
      web.debugger.attach();
      for(const type of ['dragEnter','dragOver','drop'])await web.debugger.sendCommand('Input.dispatchDragEvent',{type,x:380,y:290,data:{items:[],files:[file],dragOperationsMask:1}});
      web.debugger.detach();
      await wait('last.video && last.chapters.length===2 && last.position>0');
      const controls='document.querySelector(".cinema-controls")';
      const opacity='getComputedStyle('+controls+').opacity';
      const move=(x,y)=>web.sendInputEvent({type:'mouseMove',x,y});
      win.focus();
      move(330,280);
      await wait(opacity+'==="0"');
      const top=await js(controls+'.getBoundingClientRect().toJSON()');
      move(Math.round(top.left+25),Math.round(top.top+top.height/2));
      await wait(opacity+'==="1"');
      move(330,280);
      await wait(opacity+'==="0"');
      const press=key=>js('window.dispatchEvent(new KeyboardEvent("keydown",{key:'+JSON.stringify(key)+',cancelable:true}))');
      await press('PageDown');
      await wait('last.position>=1380 && '+opacity+'==="1"');
      await press('PageUp');
      await wait('last.position<5');
      await wait(opacity+'==="0"');
      await press('b');
      await wait('last.aid===2 && '+opacity+'==="1"');
      const initialSub=await js('last.sid');
      await press('v');
      await wait(controls+'.dataset.revealed && last.sid!=='+initialSub);
      for(const [label,value] of [['Audio de Cine',2],['CC de Cine',1],['Capítulo',1]]){
        await js(`{const input=document.querySelector('[aria-label="${label}"]');input.value=${value};input.dispatchEvent(new Event('change',{bubbles:true}))}`);
      }
      await wait('last.aid===2 && last.sid===1 && Math.abs(last.position-1380)<2');
      await js('amp.control("toggle")');await wait('last.paused');
      const saved=await js('last.position');
      assert(Math.abs(saved-1380)<=2);
      await js(`{const input=document.querySelector('.timeline input'),b=input.getBoundingClientRect();input.dispatchEvent(new PointerEvent('pointermove',{bubbles:true,clientX:b.right-7}))}`);
      await wait('document.querySelector(".timeline-hint img")?.naturalWidth>0 && document.querySelector(".timeline-hint").textContent.includes("Llegada")');
      await capture('chapters');
      await js('amp.control("stop")');await wait('!last.path');
      await click('[aria-label=Ajustes]');await click('input[value=nocturne]');
      await wait('localStorage.getItem("amp-skin")==="nocturne"');
      const ready=once(web,'did-finish-load');
      web.reload();await ready;await init();
      await wait('document.querySelector(".app").dataset.skin==="nocturne" && document.querySelectorAll(".recent").length===2');
      for(const mode of ['dark','light']){nativeTheme.themeSource=mode;await capture('home-'+mode)}
      // Record only actual atlas paints and verify reduced motion clears the canvas.
      const motion='document.querySelector(".app > .backdrop canvas")';
      await js(`{const c=${motion}.getContext('2d'),draw=c.drawImage;
        window.paintCost={ms:0,draws:0};c.drawImage=function(...args){
          const now=performance.now();draw.apply(this,args);paintCost.ms+=performance.now()-now;paintCost.draws++;
        };void 0}`);
      const reduced=await js('matchMedia("(prefers-reduced-motion:reduce)").matches');
      await delay(1500);
      console.log('Atlas drawImage over 1.5 s',await js('paintCost'));
      if(!reduced)assert(await js('paintCost.draws>0'));
      web.debugger.attach();
      await web.debugger.sendCommand('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
      await delay(150);
      const before=await js('paintCost.draws');
      await delay(250);
      assert.equal(await js('paintCost.draws'),before);
      assert(await js(`${motion}.getContext('2d').getImageData(0,0,1080,742).data.every(v=>!v)`));
      web.debugger.detach();
      win.setSize(540,420);
      await wait('innerWidth===540');
      await capture('home-small');
      win.setSize(1200,750);
      await wait('innerWidth===1200');
      await click('.recent-play');
      await wait('last.video && last.position>0');
      assert(Math.abs(await js('last.position')-saved)<=2,'Resume within two seconds of confirmed pause');
      await wait('last.aid===2 && last.sid===1');
      await click('[data-view=home]');await click('.recent-action');
      await wait('last.video && last.position>0 && last.position<2');
      await click('[data-view=home]');await click('.recent:last-child .recent-play');
      await wait('last.path.endsWith("1.flac") && last.position>0 && last.position<2');
      await click('[aria-label=Siguiente]');
      await wait('last.path.endsWith("2.flac") && last.position>0');
      await click('[aria-label=Ajustes]');
      await js('Array.from(document.querySelectorAll("button")).find(b=>b.textContent==="Borrar historial").click()');
      await click('[aria-label="Cerrar ajustes"]');await click('[data-view=home]');
      await wait('document.querySelector(".library-view .empty") && !document.querySelector(".recent")');
      assert.deepEqual(JSON.parse(fs.readFileSync(join(root,'history.json'))),[]);
      await click('[data-view=videos]');
      await wait('document.querySelector(".video-thumb img")?.naturalWidth>0');
      const thumb='document.querySelector(".video-thumb img")';
      await wait('!document.querySelector(".library-view .page-area").getAnimations().length');
      const from=await js(thumb+'.getBoundingClientRect().toJSON()');
      const floating='document.querySelector(".video-launch img")';
      await click('.video-thumb');
      if(!reduced){
        await wait(floating);
        await wait('document.querySelector(".video-launch:not([data-lift]) img")?.getAnimations().length');
        const sample=await js(`(()=>{
          const img=${floating}, motion=img.getAnimations()[0];
          motion.pause();
          const rect=t=>{motion.currentTime=t;return img.getBoundingClientRect().toJSON()};
          const box=document.querySelector('#video-frame').getBoundingClientRect().toJSON();
          const duration=motion.effect.getTiming().duration;
          return [rect(0),rect(duration),rect(duration*.54),box,duration];
        })()`);
        const [start,end,mid,box,duration]=sample;
        assert(duration>=1000 && duration<=1500);
        assert(Math.abs(start.left-from.left)<2 && start.top<from.top);
        assert(mid.width>start.width && end.width>mid.width);
        for(const rect of [mid,end]){
          assert(Math.abs(rect.left+rect.width/2-box.left-box.width/2)<2);
          assert(Math.abs(rect.top+rect.height/2-box.top-box.height/2)<2);
        }
        await delay(80); // Let the compositor present the paused midpoint.
        fs.writeFileSync(join(root,'flight.jpg'),(await web.capturePage()).toJPEG(90));
        await js(floating+'.getAnimations()[0].play()');
      }
      await wait('last.video && !'+floating);
      const gallery='document.querySelector("[data-view=videos]").getAttribute("aria-current")==="page"';
      const card='document.querySelector(".return-card")';
      async function returned(reason){
        if(!reduced){
          await wait(card+'?.getAnimations().length');
          const [first,last]=await js(`(()=>{
            const tile=${card},motion=tile.getAnimations()[0],duration=motion.effect.getTiming().duration;
            const bounds=t=>{motion.currentTime=t;return tile.getBoundingClientRect().toJSON()};
            const first=bounds(0),last=bounds(duration-1);
            motion.currentTime=duration*.45;
            return [first,last];
          })()`);
          assert(first.width>last.width);
          const dest=await js(thumb+'.getBoundingClientRect().toJSON()');
          for(const prop of ['left','top','width','height']) {
            assert(Math.abs(last[prop]-dest[prop])<2,reason+' '+prop+' '+last[prop]+' vs '+dest[prop]);
            assert(Math.abs(from[prop]-dest[prop])<2,'Gallery geometry changed at '+prop);
          }
          await capture('return-'+reason);
        }
        await wait(gallery+' && !'+card+' && !document.querySelector("[data-lifting]")');
      }
      await click('[aria-label=Detener]');
      await wait('!last.path');
      await returned('stop');
      await click('.video-thumb');
      await wait('last.video && !'+floating);
      await js('amp.control("seek",1439)');
      await wait('last.ended');
      await returned('end');
      await wait(thumb+'?.naturalWidth>0');
      web.debugger.attach();
      await web.debugger.sendCommand('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
      await wait('matchMedia("(prefers-reduced-motion: reduce)").matches');
      await click('.video-thumb');
      await wait('document.querySelector(".show-theater")');
      assert.equal(await js('!!'+floating),false);
      await wait('last.video && !last.ended');
      await press('s');
      await wait('!last.path && '+gallery);
      assert.equal(await js('!!'+floating),false);
      web.debugger.detach();
      // An automatic advance must go straight to the next video.
      fs.copyFileSync(file,join(root,'Videos','Segundo.mkv'));
      await wait('document.querySelectorAll(".video-thumb img").length===2');
      await click('.video-thumb');
      await wait('last.video && !last.ended && !'+floating);
      const firstVideo=await js('last.path');
      await js('amp.control("seek",1439)');
      await wait('last.video && !last.ended && last.path!=='+JSON.stringify(firstVideo));
      assert(await js('!!document.querySelector(".show-theater") && !'+card));
      await press('s');
      await wait('!last.path && '+gallery+' && !'+card);
      console.log('PASS: return to tile after Stop and EOF, continuous queue, keyboard stop');
      console.log('PASS: cinema controls on hover and keyboard, thumbnail lift, center, expansion and reduced motion');
      console.log('PASS: drag, cinema selectors, chapters, preview, persisted skin, resume, restart, album and clear');
      app.quit();
    }catch(e){console.error(e,await js('window.last'));await capture('failure');app.exit(1)}
  });
});
require('../electron/main.cjs');
