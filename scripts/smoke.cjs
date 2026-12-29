const {app} = require('electron');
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
generate('sine=frequency=330:duration=12','-metadata','title=Pulso','-metadata','album=Test',audio);
generate('testsrc2=size=480x270:rate=24:duration=12','-c:v','ffv1',join(videos,'Color.mkv'));
setTimeout(()=>app.exit(1),45000).unref();
app.once('browser-window-created',(_,win)=>{
  const web = win.webContents;
  const js = code=>web.executeJavaScript(code);
  const wait = async code=>{
    for (let i=0;i<75;i++) {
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
  web.once('did-finish-load',async()=>{
    try {
      await wait('window.amp && document.querySelector(".titlebar")');
      await js('window.amp.onState(s=>window.last=s);window.amp.onLibrary(l=>window.lib=l);window.amp.ready()');
      await wait('window.lib?.items.length===2 && !lib.scanning');
      await capture('library');
      await click('Maximizar');
      await wait('last.maximized');
      await click('Restaurar');
      await wait('!last.maximized');
      await click('Reproducir Pulso');
      await wait('last.position>0.25 && last.duration>=11');
      await click('Pausar');
      await wait('last.paused');
      await js('window.amp.control("seek",5);window.amp.control("volume",34)');
      await wait('Math.abs(last.position-5)<0.3 && last.volume===34');
      await click('Silenciar');
      await wait('last.muted');
      await click('Reproducir');
      await wait('last.position>5.3');
      await click('Detener');
      await wait('!last.path');
      await js('document.querySelectorAll("nav button")[2].click()');
      await wait('document.querySelector(".video-thumb img")?.naturalWidth>0');
      await click('Reproducir Color');
      await wait('document.querySelector("canvas")?.width===480 && last.position>0.4');
      const frame = 'document.querySelector("canvas").toDataURL()';
      const first = await js(frame);
      await capture('theater');
      assert(first.length>1000 && first !== await js(frame),'Moving pixels');
      await click('Pantalla completa');
      await wait('last.fullscreen && document.querySelector("canvas").clientHeight>300');
      await click('Salir de pantalla completa');
      await wait('!last.fullscreen');
      await delay(320);
      await click('Modo compacto');
      await wait('innerHeight<=200');
      await capture('mini');
      await click('Modo compacto');
      await wait('innerHeight>230');
      await click('Detener');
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
      await js('document.querySelector("nav button").click()');
      for(let i=0;i<16;i++) fs.copyFileSync(audio,join(music,i+'.flac'));
      await wait('lib.items.length===18 && !lib.scanning');
      await click('Página siguiente');
      await wait('document.querySelector(".pager span").textContent.startsWith("2 /")');
      await click('Página anterior');
      await click('Añadir Pulso a la cola');
      await click('Cerrar cola');
      await click('Reproducir Pulso');
      await click('Cola de reproducción');
      await wait('document.querySelector(".queue-panel .pager")');
      await capture('pages');
      await click('Cerrar cola');
      for(const [width,height] of [[840,550],[540,420],[360,396],[360,500],[360,132]]) {
        win.setSize(width,height);
        await wait('innerWidth==='+width);
        await capture('size-'+width+'-'+height);
        assert(await js('document.body.scrollWidth<=innerWidth && document.querySelector(".play-button").getBoundingClientRect().bottom<=innerHeight'));
      }
      console.log('PASS: XDG scan/watch, tags, FLAC, controls, MKV frames, thumbnail, mini, glass, resizing');
      await click('Cerrar');
    } catch(error) {
      console.error(error,await js('JSON.stringify([window.last,window.lib?.items,innerWidth,innerHeight])'));
      await capture('failure');
      app.exit(1);
    }
  });
});
require('../electron/main.cjs');
