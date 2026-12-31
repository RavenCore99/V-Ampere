const fs=require('node:fs');
function frameFile(){
  // Linux O_TMPFILE | O_RDWR. The descriptor has no pathname, even on a crash.
  try{return fs.openSync('/dev/shm',0x410000|fs.constants.O_RDWR,0o600)}
  catch{return undefined}
}
const {spawn} = require('node:child_process');
const {createInterface} = require('node:readline');
const {join} = require('node:path');

const {Monitor,filterGraph} = require('./audio.cjs');

const {select} = require('./history.cjs');
const trackDefaults = {chapters:[],stats:undefined,tracks:[],aid:0,sid:0,audioDelay:0,subDelay:0,network:false,video:false};
class Player {
  constructor(send,history) {
    this.history = history;
    const mode=process.env.V_AMPERE_VIDEO;
    this.autoHD=!mode && process.env.XDG_SESSION_TYPE==='wayland';
    this.maxHeight = mode==='2160' ? 2160 : mode==='1080' || this.autoHD ? 1080 : 720;
    this.maxWidth = this.maxHeight*16/9;
    this.send = send;
    this.graph = '';
    this.monitor = new Monitor(send);
    this.state = {...trackDefaults,path:'', paused:true, ended:false, position:0, duration:0,
      volume:70, muted:false, error:'', pinned:false, maximized:false, fullscreen:false};
    this.generation = 0;
  }
  update(patch) {
    Object.assign(this.state,patch);
    this.send('state',this.state);
  }
  finishMix(){
    if(!this.outgoing)return;
    clearInterval(this.mixTimer);
    this.outgoing.kill();
    this.outgoing=null;
    this.child?.stdin.write('mix 1\n');
  }
  startMix(seconds){
    // Begin only when the incoming decoder has opened its stream.
    let last=performance.now(), elapsed=0;
    this.mixTimer=setInterval(()=>{
      const now=performance.now();
      if(!this.state.paused)elapsed+=now-last;
      last=now;
      const t=Math.min(1,elapsed/(seconds*1000));
      if(t>=1)return this.finishMix();
      this.outgoing.stdin.write('mix '+Math.cos(Math.PI*t/2)+'\n');
      this.child.stdin.write('mix '+Math.sin(Math.PI*t/2)+'\n');
    },20);
  }
  close() {
    this.finishMix();
    this.history?.finish();
    this.monitor.stop();
    if(this.failTexture)this.send('texture-generation',0);
    this.failTexture=undefined;
    this.latestFrame = null;
    const child = this.child;
    this.child = null;
    if (child) child.kill();
  }
  viewport(width,height) {
    if (this.maxHeight===720 || !Number.isFinite(width) || !Number.isFinite(height)) return;
    // A hidden stage still feeds the halo, but never needs more than the compatibility budget.
    const visible = width>=1 && height>=1;
    const w = visible ? Math.min(this.maxWidth,Math.round(width)) : 1280;
    const h = visible ? Math.min(this.maxHeight,Math.round(height)) : 720;
    const command = 'viewport '+w+' '+h+'\n';
    if (command===this.viewportCommand) return;
    this.viewportCommand = command;
    if (!this.autoHD || this.hd) this.child?.stdin.write(command);
  }
  visibility(hidden) {
    this.hidden=hidden;
    if(hidden)this.monitor.stop();
    this.child?.stdin.write(hidden?'hide\n':'show\n');
  }
  play(item,options,recovery) {
    const seconds=Number.isFinite(options?.crossfade) && this.audio && item.kind==='audio'
      && this.child && !this.state.paused && this.state.path!==item.path
      ? Math.min(12,options.crossfade,this.state.duration-this.state.position,item.duration/2) : 0;
    const overlap=seconds>.15;
    this.finishMix();
    const previous=this.child;
    if(overlap)this.child=null;
    this.close();
    this.audio=item.kind==='audio';
    if(overlap)this.outgoing=previous;
    const previousEntry = this.history?.begin(item,options);
    const saved = recovery || previousEntry;
    const route=this.route=this.policy?.choose(item) || {};
    if(recovery?.textureFailed){
      route.reason='Textura no disponible. Ruta estable de libmpv.';
    }else if(recovery){
      route.software=true;
      route.reason='Recuperación tras fallo de auto-safe';
    }
    route.source=[item.width,item.height];
    route.codec=item.codec;
    route.profile=item.profile;
    route.pixelFormat=item.pixelFormat;
    let recorded=false,lastPaused;
    let initial = true;
    let awaitingSeek = !!saved;

    const generation = ++this.generation;
    let texture;
    if(!recovery && !route.software && !route.textureBlocked && item.kind==='video' && !item.network){
      try{texture=this.texture?.()}catch(e){console.warn(e.message)}
    }
    route.transport=texture?'dma-buf':'rgba';
    const meter=item.kind==='video' && item.hasAudio && !item.network && !route.software &&
      !recovery && process.env.V_AMPERE_RGBA!=='pipe';
    const shared=!texture && !route.software && item.kind==='video' && process.env.V_AMPERE_RGBA!=='pipe' ? frameFile():undefined;
    const child = this.child = spawn(join(__dirname,'../node_modules/.v-ampere/',texture?'player-gl':'player'),
      [item.path,String(this.state.volume),this.state.muted?'yes':'no',this.graph,...(overlap?['mix']:[])],
      {stdio:['pipe','pipe','inherit','pipe',...(texture?[texture.peer]:shared!==undefined?[shared]:[])],env:{...process.env,
        AMP_VIDEO_LEVEL:meter?'1':undefined,
        AMP_FRAME_FD:shared!==undefined?'4':undefined,
        AMP_RENDER_NODE:texture?.node,V_AMPERE_SOFTWARE:route.software?'1':undefined}});
    if(shared!==undefined)child.once('close',()=>fs.closeSync(shared));
    if(texture){
      route.renderNode=texture.node;
      route.reason='Prueba de textura compartida mediante EGL y DMA-BUF.';
      this.send('texture-generation',generation);
      require('node:fs').closeSync(texture.peer);
      child.once('close',(code,signal)=>{
        if(code || (signal && signal!=='SIGTERM'))console.warn('DMA-BUF player exit',code,signal);
        texture.close();
      });
    }
    this.update({...trackDefaults,network:!!item.network,path:item.path,position:0,duration:item.duration,paused:false,ended:false,error:''});
    if(this.hidden)child.stdin.write('hide\n');
    this.hd=false;
    let baselineDrops;
    if (!this.autoHD && this.viewportCommand) child.stdin.write(this.viewportCommand);
    if (saved) child.stdin.write('seek '+saved.position+'\n');
    const fail = () => {
      if (this.child !== child) return;
      const state=this.state;
      if(this.policy && !route.software && item.kind==='video' && !item.network &&
          (texture || initial || (route.decoder && !['unknown','no'].includes(route.decoder)))) {
        const restore=awaitingSeek&&saved?saved:{position:state.position,paused:state.paused,
          audio:state.tracks.find(t=>t.type==='audio'&&t.id===state.aid),
          sub:state.sid?state.tracks.find(t=>t.type==='sub'&&t.id===state.sid):initial?undefined:null,
          audioDelay:state.audioDelay,subDelay:state.subDelay};
        return this.play(item,options,{...restore,textureFailed:!!texture});
      }
      this.close();
      this.update({paused:true,error:item.network?'No se pudo reproducir la dirección de red.':'No se pudo reproducir. Comprueba el archivo y libmpv.'});
    };
    if(texture)this.failTexture=fail;
    child.on('error',fail);
    child.on('close',fail);
    child.stdin.on('error',fail);
    child.stdio[3].on('error',fail);
    createInterface({input:child.stdout}).on('line',line=>{
      if (this.child !== child) return;
      if (line.startsWith('decoder ')) {
        route.decoder=line.slice(8);
      } else if (line === 'seeking') {
        awaitingSeek = false;
        this.monitor.stop();
        this.send('seeking');
      } else if (line === 'eq-error' || line === 'eq-ok') {
        this.send('eq-result',line === 'eq-ok');
      } else if (line.startsWith('chapter ')) {
        const [time,title] = line.slice(8).split('\t');
        this.state.chapters = [...this.state.chapters,{time:Number(time),title}];
      } else if (line === 'ended') {
        this.finishMix();
        this.history?.finish(true);
        this.monitor.stop();
        this.child = null;
        this.update({ended:true,paused:true,position:this.state.duration});
      } else if (line.startsWith('track ')) {
        const [type,id,lang,codec,forced,title] = line.slice(6).split('\t');
        this.state.tracks = [...this.state.tracks,{type,id:Number(id),lang,codec,forced:forced==='yes',title}];
      } else if (line.startsWith('time ')) {
        const [,position,duration,paused,volume,muted,audioIndex,aid,sid,audioDelay,subDelay,
          sampleRate,channels,audioRate,videoRate,fps,drops,level,renderUs,alphaUs,sendUs,sent,decoderDrops] = line.split(' ').map(Number);
        if(paused && line===lastPaused && !awaitingSeek)return;
        lastPaused=paused?line:undefined;
        // Only raise the default budget for the measured cinema cadence.
        // Leave high-rate, network and unknown sources on the compatible path.
        if (this.autoHD && !item.network && this.viewportCommand && fps>=23.97 && fps<=24 && position>0) {
          if (baselineDrops===undefined) {
            this.hd=true;
            baselineDrops=drops;
            child.stdin.write(this.viewportCommand);
          } else if (this.hd && drops-baselineDrops>=4) {
            this.hd=false;
            child.stdin.write('viewport 1280 720\n');
          }
        }
        const stats={sampleRate,channels,audioRate,videoRate,fps,drops};
        if(sent!==undefined)stats.trace={renderUs,alphaUs,sendUs,sent,decoderDrops};
        if(!texture && !recorded && this.state.video && position>0 && route.decoder && route.decoder!=='unknown' && (recovery || !route.software)){
          recorded=true;
          this.policy?.record(route.key,!!recovery&&!recovery.textureFailed,route.decoder,!!recovery?.textureFailed);
        }
        this.update({stats,aid,sid,audioDelay,subDelay,position,duration:duration||this.state.duration,paused:!!paused,volume,muted:!!muted});
        if(initial && this.outgoing)this.startMix(seconds);
        if (initial && !item.network) {
          initial = false;
          if(recovery){
            if(recovery.paused&&!paused)this.control('toggle');
            this.control('audioDelay',recovery.audioDelay);
            this.control('subDelay',recovery.subDelay);
          }
          const audio = select(this.state.tracks,'audio',saved?.audio,this.audioLanguage);
          const sub = select(this.state.tracks,'sub',saved?.sub,this.subLanguage);
          if (audio!==undefined && audio!==aid) this.control('aid',audio);
          if (sub!==undefined && sub!==sid) this.control('sid',sub);
        }
        // Do not overwrite a saved position with mpv's pre-seek startup report.
        if (awaitingSeek && Math.abs(position-saved.position)<2) awaitingSeek = false;
        if (!awaitingSeek) this.history?.confirm(this.state);
        if(!this.hidden && item.hasAudio){
          if(meter && level>=0 && this.state.video){
            if(this.monitor.process)this.monitor.stop();
            route.audioMonitor='mpv';
            this.send('audio-level',level);
          }else if(!meter || (this.state.video && position>.4)){
            this.monitor.tick(this.state,this.graph,audioIndex);
            if(this.monitor.process)route.audioMonitor='pcm';
          }
        }
      } else fail();
    });
    // The helper waits for the renderer's acknowledgement before sending another frame.
    const header=Buffer.alloc(texture?28:8);
    const reduced=texture?Buffer.alloc(192*108*4):null;
    let spare, packet = header, offset = 0, width = 0, height = 0;
    child.stdio[3].on('data',chunk=>{
      if (child !== this.child) return;
      while (chunk.length) {
        const n = chunk.copy(packet,offset);
        offset += n;
        chunk = chunk.subarray(n);
        if (offset !== packet.length) continue;
        offset = 0;
        if (!width) {
          const rawWidth=packet.readUInt32LE();
          const mapped=!texture && rawWidth>=0x80000000;
          width=rawWidth & 0x7fffffff;
          height = packet.readUInt32LE(4);
          if (!width || !height || width>this.maxWidth || height>this.maxHeight) return fail();
          // A dedicated backing store is completely filled before IPC.
          packet = reduced ?? (spare?.length===width*height*4 ? spare : Buffer.allocUnsafeSlow(width*height*4));
          if(!mapped){
            if(!texture)route.rgbaMode='pipe';
            continue;
          }
          if(shared===undefined)return fail();
          route.rgbaMode='shm';
          try{
            if(fs.readSync(shared,packet,0,packet.length,0)!==packet.length)return fail();
          }catch{return fail()}
        }
        if(texture){
          this.latestFrame={width,height,texture:true,generation};
          if(!this.state.video)this.update({video:true});
          void texture.send(width,height,header,new Uint8Array(packet.buffer),generation,
            ()=>{if(this.child===child)child.stdin.write('ack\n')},fail);
          packet=header;
          width=0;
          continue;
        }
        // Keep the last complete frame immutable while filling its successor.
        spare=this.latestFrame && Buffer.from(this.latestFrame.rgba.buffer);
        this.latestFrame = {width,height,rgba:new Uint8Array(packet.buffer),generation};
        if (!this.state.video) this.update({video:true});
        this.send('frame',{...this.latestFrame,transfer:route.rgbaMode==='shm'});
        packet = header;
        width = 0;
      }
    });
  }
  control(name,value) {
    if(name==='seek')this.finishMix();
    if(name==='toggle'||name==='mute')this.outgoing?.stdin.write(name+'\n');
    if (name === 'aid' || name === 'sid') {
      const type = name === 'aid' ? 'audio' : 'sub';
      if (name === 'sid' && value === 0) this.child?.stdin.write('sid no\n');
      else if (this.state.tracks.some(t=>t.type===type && t.id===value && Number.isSafeInteger(value)))
        this.child?.stdin.write(name+' '+value+'\n');
      return;
    }
    if(name==='stepAudioDelay' || name==='stepSubDelay'){
      if(value!==.05 && value!==-.05)return;
      const property=name==='stepAudioDelay'?'audio-delay':'sub-delay';
      this.child?.stdin.write('adjust '+property+' '+value+'\n');
      return;
    }
    if (name === 'audioDelay' || name === 'subDelay') {
      if (!Number.isFinite(value)) return;
      const seconds=Math.round(Math.max(-10,Math.min(10,value))*1000)/1000;
      this.child?.stdin.write((name==='audioDelay'?'audio-delay ':'sub-delay ')+seconds+'\n');
      return;
    }
    if (name === 'frame-step') {
      this.child?.stdin.write('frame-step\n');
      return;
    }
    if (name === 'equalizer') {
      this.graph = filterGraph(value);
      this.monitor.stop();
      this.child?.stdin.write('eq '+this.graph+'\n');
      return;
    }
    if (name === 'stop') {
      this.close();
      this.update({...trackDefaults,paused:true,position:0,ended:false,path:'',duration:0,error:''});
      return;
    }
    if (name === 'volume' || name === 'seek') {
      if (!Number.isFinite(value)) return;
      value = Math.max(0,Math.min(value,name==='volume'?100:this.state.duration));
      if (name === 'volume') {
        this.update({volume:value});
        this.outgoing?.stdin.write('volume '+value+'\n');
      }
      this.child?.stdin.write(name+' '+value+'\n');
    } else if (name === 'toggle' || name === 'mute') {
      if (name === 'mute') this.update({muted:!this.state.muted});
      this.child?.stdin.write(name+'\n');
    } else if (name === 'ack' && value === this.generation) this.child?.stdin.write('ack\n');
  }
}
module.exports = { Player };
