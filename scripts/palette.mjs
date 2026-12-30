import assert from 'node:assert/strict';
import {palette,hex,tone} from '../src/colors.ts';
import {sample} from '../src/ambient.ts';

for(let n=0;n<=0xffffff;n+=257) {
  assert.equal(hex(n>>16,n>>8&255,n&255),'#'+n.toString(16).padStart(6,'0'));
}
assert.equal(tone('#0062ff',1),'#ffffff');
assert.equal(tone('#0062ff',-1),'#000000');
assert.equal(tone('#0062ff',.5),'#80b1ff');
assert.deepEqual(palette(new Uint8Array([0,255,0,255,0,0,255,255,0,0,255,255])).slice(0,2),['#ff0000','#00ff00']);
assert.equal(palette()[0],'#0000f2');
for (const [width,height] of [[1,1],[1280,720],[180,320]]) {
  const frame=new Uint8Array(width*height*4);
  assert(sample(width,height,frame).every(v=>v===0));
  frame.fill(255);
  assert(sample(width,height,frame).every(v=>v===255));
  const border=width*Math.floor(height*.1)*4;
  frame.fill(0,0,border);
  frame.fill(0,frame.length-border);
  assert(sample(width,height,frame).every(v=>v===255));
}
console.log('PASS: 24-bit palette, tones, cover clustering, landscape/portrait, black, white and letterbox edges');

// A different color on each edge catches left/right and top/bottom swaps.
const size=256, pixels=new Uint8Array(size*size*4);
const edges=[[255,0,0],[0,255,0],[0,0,255],[255,180,0]];
for(let y=0;y<size;y++) for(let x=0;x<size;x++) {
  const side=x<8?0:x>=size-8?1:y<8?2:y>=size-8?3:-1;
  if(side>=0) pixels.set(edges[side],4*(y*size+x));
}
const buffer=sample(size,size,pixels);
edges.forEach((color,side)=>{
  const index=3*(64*side+32);
  assert.deepEqual(Array.from(buffer.slice(index,index+3)),color);
});
assert.equal(sample(size,size,pixels.fill(0),buffer),buffer);
assert(buffer.every(v=>v===0));
console.log('PASS: four independent edge colors, reusable frame buffers');

import {measureBands,releaseGain,releaseMs,oscilloscope} from '../src/waveform.ts';
const spectrum=new Uint8Array(512), levels=new Float32Array(3);
for (const [band,hz] of [80,800,5000].entries()) {
  spectrum.fill(0);
  spectrum[Math.round(hz*1024/24000)]=255;
  measureBands(spectrum,levels);
  assert.deepEqual(Array.from(levels),[0,1,2].map(i=>Number(i===band)));
}
assert.equal(releaseGain(0),1);
assert.equal(releaseGain(releaseMs/2),.5);
assert.equal(releaseGain(releaseMs),0);
for(let ms=1;ms<=releaseMs;ms++) assert(releaseGain(ms)<releaseGain(ms-1));
console.log('PASS: bass, mid and treble isolation and monotonic release');

// The waveform is one complete PCM path. Silence and a finished release
// both have the same stationary centreline, even after a full-scale signal.
let strokes=0;
const points=[];
const scope=oscilloscope({width:1440,height:104,getContext:()=>({
  clearRect(){points.length=0;},beginPath(){},lineTo(x,y){points.push([x,y]);},stroke(){strokes++;}
})});
const signal=Float32Array.from({length:1024},(_,i)=>Math.sin(2*Math.PI*i*800/24000));
scope.paint(signal,1);
assert.equal(strokes,1);
assert.equal(points[0][0],0);
assert.equal(points.at(-1)[0],1440);
assert(points.every(([,y])=>y>=2 && y<=102));
assert(points.some(([,y])=>y<10) && points.some(([,y])=>y>94));
scope.paint(signal,0);
assert(points.every(([,y])=>y===52));
scope.paint(signal.fill(0),1);
assert(points.every(([,y])=>y===52));
console.log('PASS: single PCM trace, full scale and stationary silence');

// A single bright mark in a cinema bar must not turn the whole perimeter black.
const marked=new Uint8Array(640*360*4);
marked.fill(255,640*40*4,640*320*4);
marked.set([255,255,255],4*(640*10+320));
assert(sample(640,360,marked).every(v=>v===255),'isolated mark in a black bar');

// Exercise the projection as well as the sampler. Four quadrants meet at
// the center, so every corner and both halves of each side have known colors.
const {ambientLight}=await import('../src/ambient.ts');
const rect=()=>({left:0,top:0,width:960,height:600});
const canvas=()=>({
  getBoundingClientRect:rect,parentElement:{getBoundingClientRect:rect},
  getContext(){return this},
  createImageData(w,h){return {data:new Uint8ClampedArray(w*h*4)}},
  putImageData(image){this.data=image.data},clearRect(){this.data.fill(0)}
});
globalThis.ResizeObserver=class {observe(){} disconnect(){}};
const halo=canvas(),bar=canvas(),video={...canvas(),width:256,height:160};
const engine=ambientLight(halo,video,{querySelector:()=>({getBoundingClientRect:()=>({width:0})})},()=>{},bar);
const frame=new Uint8Array(video.width*video.height*4);
for(let y=0;y<160;y++) for(let x=0;x<256;x++)
  frame.set(edges[Number(x>=128)+2*Number(y>=80)],4*(y*256+x));
engine.frame(frame,true);
for(const y of [0,14,45,59]) for(const x of [0,23,72,95]){
  const i=4*(y*96+x);
  assert.deepEqual([...halo.data.slice(i,i+3)],edges[Number(x>=48)+2*Number(y>=30)]);
}
assert.deepEqual([...bar.data.slice(0,3)],edges[2]);
assert.deepEqual([...bar.data.slice(-4,-1)],edges[3]);
engine.reset();
engine.frame(frame.fill(0),false);
assert(halo.data.every((v,i)=>i%4===3||v===0));
// A strong cut must bypass the 30 Hz budget even on consecutive calls.
engine.frame(frame.fill(255),false);
assert.deepEqual([...bar.data.slice(0,3)],[255,255,255]);
engine.frame(frame.fill(0),false);
assert.equal(bar.data[0],0);
engine.frame(frame.fill(40),true);
assert(bar.data[0]>0 && bar.data[0]<40);
assert.equal(bar.data[0],bar.data[2]);
engine.frame(frame.fill(0),true);
frame.set([255,255,255],4*128);
engine.frame(frame,false);
assert.equal(bar.data[0],0);
engine.dispose();
delete globalThis.ResizeObserver;
console.log('PASS: marked cinema bars, corners, four sides, transport and seek reset');
