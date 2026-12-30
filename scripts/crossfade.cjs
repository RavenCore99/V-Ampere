const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {mkdtempSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const {setTimeout:delay}=require('node:timers/promises');
const {Player}=require('../electron/player.cjs');

process.env.V_AMPERE_TEST_AUDIO='1';
const dir=mkdtempSync(join(tmpdir(),'amp-mix-'));
const player=new Player(()=>{});
const wait=async condition=>{
  for(let i=0;i<250;i++){
    assert(!player.state.error,player.state.error);
    if(condition())return;
    await delay(20);
  }
  throw Error('Timeout '+condition);
};
async function check(){
  const [a,b]=[220,880].map(hz=>{
    const path=join(dir,hz+'.wav');
    execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','sine=frequency='+hz+':duration=10',path]);
    return {path,duration:10,kind:'audio'};
  });
  player.play(a);
  await wait(()=>player.state.position>.1);
  const first=player.child;
  player.play(b,{crossfade:1.5});
  assert.equal(player.outgoing,first);
  await wait(()=>player.state.position>.2);
  player.control('volume',42);
  player.control('toggle');
  await wait(()=>player.state.paused);
  await delay(1550);
  assert.equal(player.outgoing,first);
  player.control('toggle');
  await wait(()=>!player.outgoing);
  assert.equal(player.state.volume,42);
  assert(!player.state.paused && first.killed);
  player.play(a,{crossfade:0});
  assert(!player.outgoing);
  player.play({...b,kind:'video'},{crossfade:12});
  assert(!player.outgoing);
  player.play(a,{crossfade:12});
  assert(!player.outgoing);
  player.play(b,{crossfade:12});
  assert(player.outgoing);
  player.control('seek',3);
  assert(!player.outgoing);
  player.control('stop');
  assert(!player.child);
  console.log('PASS: overlap, pause, resume, volume, disabled, video exclusion, seek and stop');
}
check().finally(()=>{player.close();rmSync(dir,{recursive:true,force:true});});
