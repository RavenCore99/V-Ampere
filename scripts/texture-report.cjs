// Summarize paired runs only. The quality and energy gates still require review.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const rows=fs.readFileSync(process.argv[2],'utf8').trim().split('\n').map(line=>JSON.parse(line));
assert(rows.length>=2 && rows.length%2===0,'Incomplete benchmark pairs');
const stable=rows[1].diagnostics.route.rgbaMode==='shm';
console.log(stable?'RGBA pipe → RGBA shm':'RGBA → DMA-BUF');
const runs=new Set();
const summary=[];
for(let i=0;i<rows.length;i+=2){
  const a=rows[i],b=rows[i+1];
  assert.equal(a.diagnostics.route.transport,'rgba');
  if(stable){
    assert.equal(a.diagnostics.route.rgbaMode,'pipe');
    assert.equal(b.diagnostics.route.transport,'rgba');
    assert.equal(b.diagnostics.route.rgbaMode,'shm');
    assert.equal(a.diagnostics.route.decoder,b.diagnostics.route.decoder);
    assert(!a.textures && !b.textures);
  }else{
    assert.equal(b.diagnostics.route.transport,'dma-buf');
    assert.equal(b.frames,b.textures);
  }
  assert.equal(b.diagnostics.route.renderNode,rows[1].diagnostics.route.renderNode,'Changed DMA-BUF device');
  assert.deepEqual(a.diagnostics.env,rows[0].diagnostics.env,'Changed environment');
  assert(!runs.has(a.run));
  runs.add(a.run);
  for(const x of [a,b]){
    assert(x.cpu>0 && x.minBars>=4 && x.frames>0 && !x.ended);
    assert(x.rows.some(p=>p.type===(stable||x===a?'player':'player-gl')));
    assert(Math.abs(x.seconds-x.progress)<.5);
  }
  for(const key of ['run','clip','mode','canvas','box','warmup'])assert.deepEqual(a[key],b[key]);
  for(const key of ['clip','mode','canvas','box','warmup'])assert.deepEqual(a[key],rows[0][key]);
  assert.deepEqual(a.diagnostics.env,b.diagnostics.env);
  for(const key of ['powerProfile','governor','energyPreference']){
    for(const r of [a,b]){
      assert.equal(r.before?.[key],rows[0].before?.[key],'Changed '+key);
      assert.equal(r.sensors?.[key],rows[0].before?.[key],'Changed '+key);
    }
  }
  assert.equal(a.diagnostics.stats.fps,b.diagnostics.stats.fps);
  assert(Math.abs(a.seconds-b.seconds)<.5);
  summary.push({run:a.run,cpuBase:a.cpu,cpuTest:b.cpu,reduction:100*(1-b.cpu/a.cpu),
    fpsBase:a.frames/a.seconds,fpsTest:b.frames/b.seconds,dropsBase:a.drops,dropsTest:b.drops,
    p95Base:a.p95,p95Test:b.p95,p99Base:a.p99,p99Test:b.p99});
}
console.table(summary.map(row=>Object.fromEntries(Object.entries(row).map(([k,v])=>[k,+v.toFixed(3)]))));
const mean=k=>summary.reduce((total,r)=>total+r[k],0)/summary.length;
const reduction=100*(1-mean('cpuTest')/mean('cpuBase'));
const accelerated=rows.filter((_,i)=>i%2===1);
const expected=accelerated.reduce((n,r)=>n+r.progress*r.diagnostics.stats.fps,0);
const dropRate=100*accelerated.reduce((n,r)=>n+r.drops,0)/expected;
console.log('Mean CPU reduction (%)', reduction.toFixed(2));
console.log('CPU por dibujo (ms)',(1000*mean('cpuBase')/mean('fpsBase')).toFixed(2),'→',(1000*mean('cpuTest')/mean('fpsTest')).toFixed(2));
console.log('Meta CPU ≥20 %',reduction>=20?'alcanzada en la muestra':'pendiente');
console.log('Descartes de la candidata sobre cuadros esperados (%)',dropRate.toFixed(4));
if(!(dropRate<0.1) || mean('p95Test')>mean('p95Base') || mean('p99Test')>mean('p99Base'))
  console.warn('Revisar fluidez. Los descartes o los tiempos p95/p99 superan el criterio.');
console.log('Falta verificar calidad visual, sincronía, energía y estabilidad en el equipo.');
if(runs.size<3 || rows.some(r=>r.warmup<30||r.seconds<120))
  console.warn('Short series. Repeat with 30 s warm-up and three 120 s windows per route.');
