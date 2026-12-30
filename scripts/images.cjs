const {app,dialog,nativeImage}=require('electron');
const fs=require('node:fs');
const {join}=require('node:path');
const assert=require('node:assert/strict');
const {setTimeout:delay}=require('node:timers/promises');
const root=fs.mkdtempSync('/tmp/amp-images-');
console.log(root);
process.env.XDG_CONFIG_HOME=process.env.HOME=root;
app.setPath('home',root);
app.setPath('userData',root);
delete process.env.V_AMPERE_DEV_URL;
const source=join(root,'original.png'),out=join(root,'copy.png');
const photos=join(root,'Fototeca');
fs.mkdirSync(join(photos,'Viajes'),{recursive:true});
dialog.showOpenDialog=async(_,options)=>({filePaths:[options.properties.includes('openDirectory')?photos:source]});
dialog.showSaveDialog=async()=>({filePath:out});
setTimeout(()=>app.exit(1),30000).unref();
app.once('browser-window-created',(_,win)=>{
  const web=win.webContents;
  const js=code=>web.executeJavaScript(code);
  async function wait(condition){
    for(let i=0;i<200;i++){
      if(await js(condition)) return;
      await delay(50);
    }
    throw Error(condition);
  }
  const click=label=>js(`document.querySelector('[aria-label="${label}"]').click()`);
  const drag=()=>js(`(()=>{
    const r=c.getBoundingClientRect();
    for (const [type,k] of [['pointerdown',.25],['pointermove',.5],['pointerup',.75]])
      c.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:1,isPrimary:true,clientX:r.x+r.width*k,clientY:r.y+r.height*k}));
  })()`);
  web.once('did-finish-load',async()=>{
    try {
      await wait('document.querySelector(".sidebar") && !document.querySelector(".launch")');
      await click('Imágenes');
      await wait('document.querySelector("dialog.images[open]")');
      const png=await js(`(()=>{
        const a=document.createElement('canvas');a.width=800;a.height=400;
        const ctx=a.getContext('2d');ctx.fillStyle='red';ctx.fillRect(0,0,400,400);
        ctx.fillStyle='blue';ctx.fillRect(400,0,400,400);return a.toDataURL().split(',')[1];
      })()`);
      fs.writeFileSync(source,Buffer.from(png,'base64'));
      fs.copyFileSync(source,join(photos,'Viajes','Paisaje.png'));
      await wait('!document.querySelector(".picture-nav button:last-child").disabled');
      await click('Añadir carpeta de imágenes');
      await wait('document.querySelector(".picture-grid button")?.textContent==="Viajes"');
      await js('document.querySelector(".picture-grid button").click()');
      await wait('document.querySelector(".picture-grid img")?.naturalWidth===800');
      await js('document.querySelector(".picture-grid button").click()');
      const moving='document.querySelector(".images").hasAttribute("data-moving")';
      const reduced=await js('matchMedia("(prefers-reduced-motion:reduce)").matches');
      if(!reduced)await wait(moving);
      await wait('!'+moving+' && document.querySelector(".photo-surface").clientWidth>0');
      await click('Volver a la galería');
      if(!reduced)await wait(moving);
      await wait('!'+moving+' && !document.querySelector(".gallery-layer").inert');
      assert.equal(await js('document.querySelector(".picture-grid button").textContent'),'Paisaje.png');
      await click('Subir carpeta');
      await wait('document.querySelector(".picture-grid button")?.textContent==="Viajes"');
      await js('window.c=document.querySelector(".photo-surface");amp.pickImage()');
      await wait('c.width===800 && c.clientWidth>0');
      assert.deepEqual(await js(`[10,245].map(x=>Array.from(document.querySelector('.photo-light').getContext('2d').getImageData(x,128,1,1).data))`),[[255,0,0,255],[0,0,255,255]]);
      await drag();
      await wait('c.width===400 && c.height===200');
      await click('Girar');
      await wait('c.width===200');
      win.setSize(780,580);
      await delay(300);
      assert(await js('Math.abs(c.clientWidth/c.clientHeight-.5)<.01'));
      fs.writeFileSync(join(root,'editor.png'),(await web.capturePage()).toPNG());
      await click('Deshacer');
      await wait('c.width===400');
      for(const label of ['Desenfocar','Dibujar','Texto']){
        await click(label);
        await delay(70);
        if(label==='Texto') await js(`const input=document.querySelector('.images input[placeholder]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'V');input.dispatchEvent(new Event('input',{bubbles:true}))`);
        const before=await js('c.toDataURL()');
        await drag();
        assert.notEqual(await js('c.toDataURL()')===before,true,label);
      }
      await js('document.querySelector(".photo-save").click()');
      await wait('document.querySelector(".images footer").textContent.includes("guardada")');
      assert.deepEqual(nativeImage.createFromPath(out).getSize(),{width:400,height:200});
      assert.equal(fs.readFileSync(source).toString('base64'),png);
      await click('Cerrar imágenes');
      await wait('!document.querySelector(".images")');
      console.log('PASS image lighting, crop, rotate, resize, undo, blur, pen, type and export');
      app.exit(0);
    }catch(err){console.error(err);app.exit(1);}
  });
});
require('../electron/main.cjs');
