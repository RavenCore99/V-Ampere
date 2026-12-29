const {spawn} = require('node:child_process');
const {createInterface} = require('node:readline');
const {join} = require('node:path');

const {Monitor,filterGraph} = require('./audio.cjs');

const trackDefaults = {stats:undefined,tracks:[],aid:0,sid:0,audioDelay:0,subDelay:0,network:false,video:false};
class Player {
  constructor(send) {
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
  close() {
    this.monitor.stop();
    this.latestFrame = null;
    const child = this.child;
    this.child = null;
    if (child) child.kill();
  }
  play(item) {
    this.close();
    const generation = ++this.generation;
    const child = this.child = spawn(join(__dirname,'../node_modules/.v-ampere/player'),
      [item.path,String(this.state.volume),this.state.muted?'yes':'no',this.graph],
      {stdio:['pipe','pipe','inherit','pipe']});
    this.update({...trackDefaults,network:!!item.network,path:item.path,position:0,duration:item.duration,paused:false,ended:false,error:''});
    const fail = () => {
      if (this.child !== child) return;
      this.close();
      this.update({paused:true,error:item.network?'No se pudo reproducir la dirección de red.':'No se pudo reproducir. Comprueba el archivo y libmpv.'});
    };
    child.on('error',fail);
    child.on('close',fail);
    child.stdin.on('error',fail);
    child.stdio[3].on('error',fail);
    createInterface({input:child.stdout}).on('line',line=>{
      if (this.child !== child) return;
      if (line === 'seeking') {
        this.monitor.stop();
        this.send('seeking');
      } else if (line === 'eq-error' || line === 'eq-ok') {
        this.send('eq-result',line === 'eq-ok');
      } else if (line === 'ended') {
        this.monitor.stop();
        this.child = null;
        this.update({ended:true,paused:true,position:this.state.duration});
      } else if (line.startsWith('track ')) {
        const [type,id,lang,codec,forced,title] = line.slice(6).split('\t');
        this.state.tracks = [...this.state.tracks,{type,id:Number(id),lang,codec,forced:forced==='yes',title}];
      } else if (line.startsWith('time ')) {
        const [,position,duration,paused,volume,muted,audioIndex,aid,sid,audioDelay,subDelay,
          sampleRate,channels,audioRate,videoRate,fps,drops] = line.split(' ').map(Number);
        const stats={sampleRate,channels,audioRate,videoRate,fps,drops};
        this.update({stats,aid,sid,audioDelay,subDelay,position,duration:duration||this.state.duration,paused:!!paused,volume,muted:!!muted});
        if (item.hasAudio) this.monitor.tick(this.state,this.graph,audioIndex);
      } else fail();
    });
    // The helper waits for the renderer's acknowledgement before sending another frame.
    let packet = Buffer.alloc(8), offset = 0, width = 0, height = 0;
    child.stdio[3].on('data',chunk=>{
      if (child !== this.child) return;
      while (chunk.length) {
        const n = chunk.copy(packet,offset);
        offset += n;
        chunk = chunk.subarray(n);
        if (offset !== packet.length) continue;
        offset = 0;
        if (!width) {
          width = packet.readUInt32LE();
          height = packet.readUInt32LE(4);
          if (!width || !height || width>1280 || height>720) return fail();
          packet = Buffer.alloc(width*height*4);
        } else {
          this.latestFrame = {width,height,rgba:new Uint8Array(packet.buffer),generation};
          if (!this.state.video) this.update({video:true});
          this.send('frame',this.latestFrame);
          packet = Buffer.alloc(8);
          width = 0;
        }
      }
    });
  }
  control(name,value) {
    if (name === 'aid' || name === 'sid') {
      const type = name === 'aid' ? 'audio' : 'sub';
      if (name === 'sid' && value === 0) this.child?.stdin.write('sid no\n');
      else if (this.state.tracks.some(t=>t.type===type && t.id===value && Number.isSafeInteger(value)))
        this.child?.stdin.write(name+' '+value+'\n');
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
      if (name === 'volume') this.update({volume:value});
      this.child?.stdin.write(name+' '+value+'\n');
    } else if (name === 'toggle' || name === 'mute') {
      if (name === 'mute') this.update({muted:!this.state.muted});
      this.child?.stdin.write(name+'\n');
    } else if (name === 'ack' && value === this.generation) this.child?.stdin.write('ack\n');
  }
}
module.exports = { Player };
