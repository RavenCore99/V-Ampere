const assert=require('node:assert/strict');
const fs=require('node:fs');
const {join}=require('node:path');
const {execFileSync}=require('node:child_process');
const {setTimeout:delay}=require('node:timers/promises');
const {Policy,candidates,renderNode}=require('../electron/performance.cjs');
const {Player}=require('../electron/player.cjs');
const dir=fs.mkdtempSync('/tmp/amp-policy-');
process.env.V_AMPERE_TEST_AUDIO='1';
let frames=0,opaque=true;
const player=new Player((channel,data)=>{
  if(channel!=='frame')return;
  frames++;
  for(let i=3;i<data.rgba.length;i+=4)if(data.rgba[i]!==255)opaque=false;
  player.control('ack',data.generation);
});
async function wait(fn){
  for(let i=0;i<200;i++){
    assert(!player.state.error,player.state.error);
    if(fn())return;
    await delay(25);
  }
  throw Error(String(fn));
}
async function check(){
  const intel={id:'8086:1234',driver:'i915'},nvidia={id:'10DE:1234',driver:'nvidia'};
  const devices=[{...intel,renderNode:'/dev/dri/renderD131'},{...nvidia,renderNode:'/dev/dri/renderD128'}];
  assert.equal(renderNode({devices,adapter:'8086:1234'}),'/dev/dri/renderD131');
  assert.equal(renderNode({devices,adapter:'10de:1234'}),'/dev/dri/renderD128');
  assert.equal(renderNode({devices}),undefined);
  assert.equal(renderNode({devices,adapter:'1002:1234'}),undefined);
  assert.equal(renderNode({devices:[devices[0]]}),'/dev/dri/renderD131');
  assert.deepEqual(candidates([intel],'h264'),['VA-API']);
  assert.deepEqual(candidates([intel,nvidia],'hevc'),['VA-API','NVDEC']);
  assert.deepEqual(candidates([{id:intel.id}],'vp9'),[]);
  assert.deepEqual(candidates([nvidia],'ffv1'),[]);
  const item={kind:'video',path:join(dir,'private.mkv'),codec:'h264',duration:12,hasAudio:true};
  const policy=player.policy=new Policy(dir);
  policy.env={devices:[intel],scale:1};
  const {key}=policy.choose(item);
  policy.record(key,false,'nvdec-copy',true);
  policy.record(key,false,'nvdec-copy');
  assert(policy.choose(item).textureBlocked);
  assert(!policy.choose(item).software);
  for(const change of [{battery:true},{display:2},{scale:1.25},{session:'x11'},{kernel:'new'}]){
    const saved=policy.env;
    policy.env={...saved,...change};
    assert(!policy.choose(item).textureBlocked);
    policy.env=saved;
  }
  assert(!policy.choose({...item,codec:'vp9'}).textureBlocked);
  policy.entries[0].textureVersion=2;
  assert(!policy.choose(item).textureBlocked);
  delete policy.entries[0].textureVersion;
  assert(!policy.choose(item).textureBlocked);
  policy.record(key,false,'nvdec-copy',true);
  policy.entries[0].until=Date.now()-1;
  assert(!policy.choose(item).textureBlocked);
  policy.record(key,true,'no');
  assert(!fs.readFileSync(policy.file,'utf8').includes('private'));
  assert(policy.choose(item).software);
  policy.env.scale=2;
  assert(!policy.choose(item).software);
  policy.configure('compat');
  assert.equal(new Policy(dir).mode,'compat');
  policy.configure('auto');
  policy.configure('reset');
  execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','testsrc2=s=320x180:d=12','-f','lavfi','-i','sine=d=12','-c:v','libx264',item.path]);
  player.play(item);
  // Simulate failure before the first native status. Only one retry is allowed.
  player.child.kill('SIGKILL');
  await wait(()=>player.generation===2 && frames>3 && player.monitor.process && player.route.decoder==='no');
  await wait(()=>policy.choose(item).software);
  player.visibility(true);
  await delay(200);
  const count=frames,position=player.state.position;
  await delay(350);
  assert.equal(frames,count);
  assert(!player.monitor.process);
  assert(player.state.position>position);
  player.visibility(false);
  await wait(()=>frames>count && player.monitor.process);
  assert(opaque);
  assert.equal(player.generation,2);
  player.control('stop');
  assert(!player.monitor.process&&!player.child);
  console.log('PASS GPU candidates, cache, software retry, opaque frames, hidden playback and restore');
}
check().finally(()=>{player.close();fs.rmSync(dir,{recursive:true,force:true})});
