// Optional integration test for the episode described in AGENT.md.
// Pass an absolute file path. No frames or metadata are written to disk.
const assert = require('node:assert/strict');
const {setTimeout: delay} = require('node:timers/promises');
const {Player} = require('../electron/player.cjs');
process.env.V_AMPERE_TEST_AUDIO='1';
let frame, count=0;
const player=new Player((event,data)=>{
  if (event==='frame') {
    frame=data.rgba;
    count++;
    player.control('ack',data.generation);
  }
});
const state=player.state;
async function wait(condition,label) {
  for(let i=0;i<200;i++){
    if (state.error) throw Error(state.error);
    if(condition()) return;
    await delay(30);
  }
  throw Error('Timeout: '+label);
}
async function select(name,id) {
  player.control(name,id);
  await wait(()=>state[name]===id,name+' '+id);
}
async function render(sid,position) {
  await select('sid',sid);
  const start=count;
  player.control('seek',position);
  await wait(()=>count>start && Math.abs(state.position-position)<.1,'seek '+position);
  await delay(350);
  return frame;
}
function changed(a,b) {
  let pixels=0;
  for(let i=0;i<a.length;i+=4) if(Math.abs(a[i]-b[i])>25) pixels++;
  return pixels;
}
async function test(){
  assert(process.argv[2]?.startsWith('/'),'Expected an absolute MKV path');
  player.play({path:process.argv[2],duration:0,hasAudio:true});
  await wait(()=>state.duration>100,'duration');
  player.control('seek',100);
  await wait(()=>state.position>=100 && frame,'start');
  assert.deepEqual(state.tracks.filter(t=>t.type==='audio').map(t=>t.lang),['spa','spa','jpn']);
  assert.equal(state.tracks.filter(t=>t.type==='sub').length,3);
  for(const id of [2,3,1]){
    const before=state.position;
    await select('aid',id);
    await wait(()=>state.position>before+.15,'advancing audio');
    assert(state.position<before+2);
  }
  player.control('toggle');
  await wait(()=>state.paused,'pause');
  for(const [sid,time] of [[2,97.5],[3,94]]){
    const clean=await render(0,time);
    const subtitled=await render(sid,time);
    const restored=await render(0,time);
    const delta=changed(clean,subtitled);
    console.log({sid,time,delta,restored:changed(clean,restored)});
    assert(delta>100 && changed(clean,restored)===0);
  }
  await select('sid',1);
  await select('audioDelay',.05);
  await select('subDelay',-.1);
  assert.equal(state.audioDelay,.05);
  console.log('PASS: audio switching, ASS composition, subtitles off and independent delays');
}
test().catch(error=>{console.error(error);process.exitCode=1}).finally(()=>player.close());
