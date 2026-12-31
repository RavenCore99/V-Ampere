// Pass the synthetic 1080-60.mkv created by benchmark.cjs.
const {Player}=require('../electron/player.cjs');
const {snapshot,usage}=require('./metrics.cjs');
const {setTimeout:delay}=require('node:timers/promises');
const {resolve}=require('node:path');
const assert=require('node:assert/strict');
process.env.V_AMPERE_TEST_AUDIO='1';
let frames=0;
const player=new Player((type,data)=>{
  if(type==='frame'){
    frames++;
    player.control('ack',data.generation);
  }
});
const app={getAppMetrics:()=>[{pid:process.pid,type:'node'}]};
async function run(){
  player.play({kind:'video',hasAudio:true,path:resolve(process.argv[2]),duration:20});
  await delay(1500);
  for(const hidden of [false,true,false]){
    player.visibility(hidden);
    await delay(450);
    const start=frames,t=player.state.position,base=snapshot(app);
    await delay(3000);
    const progress=player.state.position-t;
    console.log(JSON.stringify({hidden,frames:frames-start,progress,...usage(base,snapshot(app))}));
    assert(progress>2.5 && (hidden?frames===start:frames>start));
  }
}
run().finally(()=>player.close());
