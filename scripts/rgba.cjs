// Compare the original and shared paths at identical source frames.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {execFileSync}=require('node:child_process');
const {setTimeout:delay}=require('node:timers/promises');
const {Player}=require('../electron/player.cjs');
const dir=fs.mkdtempSync('/tmp/amp-rgba-');
const item={kind:'video',path:dir+'/bars.mkv',duration:15,hasAudio:true};
process.env.V_AMPERE_TEST_AUDIO='1';
process.env.V_AMPERE_VIDEO='1080';
let level,frames=0,pausedReports=0;
const player=new Player((type,data)=>{
  if(type==='audio-level')level=data;
  if(type==='state' && data.paused)pausedReports++;
  if(type==='frame'){
    frames++;
    player.control('ack',data.generation);
  }
});
async function wait(condition){
  for(let i=0;i<240;i++){
    assert(!player.state.error,player.state.error);
    if(condition())return;
    await delay(25);
  }
  throw Error('Timeout '+condition);
}
async function run(){
  execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','smptebars=s=1920x1080:r=24:d=15',
    '-f','lavfi','-i','sine=frequency=800:d=15','-c:v','ffv1','-c:a','pcm_s16le',item.path]);
  let reference;
  for(const mode of ['pipe','shm']){
    process.env.V_AMPERE_RGBA=mode;
    player.viewport(1920,1080);
    player.play(item);
    await wait(()=>player.state.position>.6 && player.latestFrame?.width===1920);
    assert.equal(player.route.rgbaMode,mode);
    assert.equal(player.route.audioMonitor,mode==='pipe'?'pcm':'mpv');
    if(mode==='pipe'){
      reference=Buffer.from(player.latestFrame.rgba);
      player.control('stop');
      continue;
    }
    assert.equal(Buffer.compare(reference,player.latestFrame.rgba),0);
    assert(level>.08 && level<.1);
    assert(!player.monitor.process);
    player.control('equalizer',{enabled:true,preamp:-6,bands:Array(10).fill({hz:800,gain:0,q:1})});
    await wait(()=>level>.04 && level<.05);
    for(let i=0;i<2;i++)player.control('stepAudioDelay',.05);
    await wait(()=>player.state.audioDelay===.1);
    for(let i=0;i<2;i++)player.control('stepAudioDelay',-.05);
    await wait(()=>player.state.audioDelay===0);
    player.control('toggle');
    await wait(()=>player.state.paused);
    player.viewport(640,360);
    await wait(()=>player.latestFrame.width===640);
    player.viewport(1920,1080);
    await wait(()=>player.latestFrame.width===1920);
    await delay(500);
    const reports=pausedReports;
    await delay(1200);
    assert(pausedReports-reports<=1);
    player.control('toggle');
    await wait(()=>!player.state.paused);
    player.visibility(true);
    await delay(250);
    const count=frames;
    await delay(350);
    assert.equal(frames,count);
    player.visibility(false);
    await wait(()=>frames>count);
    player.control('stop');
  }
  console.log('PASS RGBA byte equality, mpv meter, EQ, idle, resize, hide and restore');
}
run().finally(()=>{player.close();fs.rmSync(dir,{recursive:true,force:true})});
