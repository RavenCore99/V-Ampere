const {spawn} = require('node:child_process');

function filterGraph(eq) {
  const valid = (n,min,max) => Number.isFinite(n) && n>=min && n<=max;
  if (typeof eq?.enabled !== 'boolean' || !valid(eq.preamp,-12,12) ||
      !Array.isArray(eq.bands) || eq.bands.length!==10 ||
      !eq.bands.every(b=>valid(b?.hz,20,20000) && valid(b.q,.2,5) && valid(b.gain,-12,12)))
    throw Error('Ecualizador no válido');
  if (!eq.enabled) return '';
  return ['volume='+eq.preamp+'dB',...eq.bands.filter(b=>b.gain).map(b=>
    'equalizer=f='+b.hz+':t=q:w='+b.q+':g='+b.gain)].join(',');
}

// Only read ~half a second ahead of mpv. Node's pipe backpressure bounds memory
// even on long files. No audio reaches the speakers from this decoder.
class Monitor {
  constructor(send) { this.send=send; }
  stop() {
    this.process?.kill('SIGKILL');
    this.process=null;
    this.position=undefined;
  }
  tick(state,graph,audioIndex) {
    const {path,position,paused,muted,volume}=state;
    if (paused || muted || !volume) return this.stop();
    if (this.audioIndex!==audioIndex || this.position===undefined || position<this.position-.04 || position>this.position+.55) {
      this.stop();
      this.audioIndex=audioIndex;
      this.cursor=position;
      this.first=true;
      const child=this.process=spawn('ffmpeg',['-v','error','-nostdin','-protocol_whitelist','file,pipe',
        '-ss',String(position),'-i',path,'-map',audioIndex>=0?'0:'+audioIndex:'0:a:0','-vn',...(graph?['-af',graph]:[]),
        '-ac','1','-ar','24000','-f','s16le','pipe:1'],{stdio:['ignore','pipe','ignore']});
      child.on('error',()=>{}); // Visualization failure must not interrupt playback.
      child.stdout.on('readable',()=>{ if (child===this.process) this.pump(); });
    }
    this.position=position;
    this.pump();
  }
  pump() {
    while (this.cursor<this.position+.45) {
      const data=this.process.stdout.read(4800);
      if (!data) break;
      const aligned=data.byteOffset%2 ? Buffer.from(data) : data;
      this.send('pcm',{time:this.cursor,first:this.first,pcm:new Int16Array(aligned.buffer,aligned.byteOffset,aligned.length/2)});
      this.first=false;
      this.cursor+=data.length/48000;
    }
  }
}
module.exports={Monitor,filterGraph};
