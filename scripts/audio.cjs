const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {mkdtempSync,rmSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const {filterGraph}=require('../electron/audio.cjs');

const work=mkdtempSync(join(tmpdir(),'amp-eq-'));
const eq={enabled:true,preamp:0,bands:[31,62,125,250,500,1000,2000,4000,8000,16000].map(hz=>({hz,gain:0,q:1.4}))};
const input=join(work,'test.wav');
function level(settings){
  const graph=filterGraph(settings);
  const out=join(work,'output.wav');
  execFileSync('mpv',['--no-config','--no-video','--ao=pcm','--ao-pcm-file='+out,
    ...(graph?['--af=lavfi=['+graph+']']:[]),input],{timeout:5000,killSignal:'SIGKILL'});
  const pcm=execFileSync('ffmpeg',['-v','error','-i',out,'-f','f32le','-ac','1','pipe:1']);
  let sum=0;
  for(let i=0;i<pcm.length;i+=4) sum+=pcm.readFloatLE(i)**2;
  return 10*Math.log10(sum/(pcm.length/4));
}
try {
  assert.throws(()=>filterGraph({...eq,bands:[]}));
  assert.throws(()=>filterGraph({...eq,preamp:'1,anull'}));
  for(const band of eq.bands){
    execFileSync('ffmpeg',['-v','error','-y','-f','lavfi','-i','sine=frequency='+band.hz+':sample_rate=48000:duration=0.6',input]);
    band.gain=-9;
    const delta=level(eq)-level({...eq,enabled:false});
    assert(Math.abs(delta+9)<.8,band.hz+' Hz: '+delta+' dB');
    band.gain=0;
  }
  assert(Math.abs(level({...eq,preamp:4})-level(eq)-4)<.1);
  console.log('PASS: mpv PCM output, all ten -9 dB bands, bypass, preamp and filter validation');
} finally { rmSync(work,{recursive:true,force:true}); }
