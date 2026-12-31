// Summarize paired runs only. The quality and energy gates still require review.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const rows=fs.readFileSync(process.argv[2],'utf8').trim().split('\n').map(line=>JSON.parse(line));
assert(rows.length>=2 && rows.length%2===0,'Incomplete benchmark pairs');
const runs=new Set();
const summary=[];
for(let i=0;i<rows.length;i+=2){
  const a=rows[i],b=rows[i+1];
  assert.equal(a.diagnostics.route.transport,'rgba');
  assert.equal(b.diagnostics.route.transport,'dma-buf');
  assert.equal(b.frames,b.textures);
  assert(!runs.has(a.run));
  runs.add(a.run);
  for(const x of [a,b]){
    assert(x.cpu>0 && x.minBars>=4 && x.frames>0 && !x.ended);
    assert(x.rows.some(p=>p.type===(x===a?'player':'player-gl')));
    assert(Math.abs(x.seconds-x.progress)<.5);
  }
  for(const key of ['run','clip','mode','canvas','box','warmup'])assert.deepEqual(a[key],b[key]);
  for(const key of ['clip','mode','canvas','box','warmup'])assert.deepEqual(a[key],rows[0][key]);
  assert.deepEqual(a.diagnostics.env,b.diagnostics.env);
  assert.equal(a.diagnostics.stats.fps,b.diagnostics.stats.fps);
  assert(Math.abs(a.seconds-b.seconds)<.5);
  summary.push({run:a.run,cpuRGBA:a.cpu,cpuDMA:b.cpu,reduction:100*(1-b.cpu/a.cpu),
    fpsRGBA:a.frames/a.seconds,fpsDMA:b.frames/b.seconds,dropsRGBA:a.drops,dropsDMA:b.drops,
    p95RGBA:a.p95,p95DMA:b.p95,p99RGBA:a.p99,p99DMA:b.p99});
}
console.table(summary.map(row=>Object.fromEntries(Object.entries(row).map(([k,v])=>[k,+v.toFixed(3)]))));
const mean=k=>summary.reduce((total,r)=>total+r[k],0)/summary.length;
console.log('Mean CPU reduction (%)', (100*(1-mean('cpuDMA')/mean('cpuRGBA'))).toFixed(2));
if(runs.size<3 || rows.some(r=>r.warmup<30||r.seconds<120))
  console.warn('Short series. Repeat with 30 s warm-up and three 120 s windows per route.');
