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
