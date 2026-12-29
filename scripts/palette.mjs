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
