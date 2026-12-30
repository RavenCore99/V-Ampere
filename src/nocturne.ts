// One cel sheet, one 12 second clock. All coordinates are in the 1672 × 941 painting.
type Brush=CanvasRenderingContext2D;
export const nocturne={fps:24,duration:12,region:[592,0,1080,742]};
const count=nocturne.fps*nocturne.duration;
const tau=2*Math.PI;
const {sin,cos}=Math;

type Pose='neutral'|'half'|'blink'|'comfy'|'smile'|'blush';
// Change the inked eyes on a frame boundary to avoid doubled pupils during a blink.
const poses:[number,Pose][]=[
  [0,'neutral'],[29,'half'],[31,'blink'],[33,'half'],[35,'neutral'],
  [52,'half'],[55,'comfy'],[102,'half'],[105,'neutral'],
  [128,'half'],[130,'blink'],[132,'half'],[134,'smile'],
  [179,'half'],[181,'blink'],[184,'half'],[187,'blush'],
  [237,'half'],[240,'comfy'],[251,'half'],[254,'neutral'],
  [268,'half'],[269,'blink'],[271,'half'],[272,'neutral']
];

// The cel edges stay inside the hair, headphone, nose contour and chin.
function cut(atlas:HTMLImageElement,sx:number,sy:number,w:number,h:number,path:string,blur:number) {
  const part=document.createElement('canvas');
  part.width=w; part.height=h;
  const c=part.getContext('2d')!;
  c.filter='blur('+blur+'px)';
  c.fill(new Path2D(path));
  c.filter='none';
  c.globalCompositeOperation='source-in';
  c.drawImage(atlas,sx,sy,w,h,0,0,w,h);
  return part;
}

// Glass panes exclude the wooden crossbars, the plant and the silhouette.
const panes='M914 2L1050 51L1084 0Z M1070 56L1202 106L1278 0H1108Z '+
  'M901 32L1033 77L906 295L857 287L833 237L777 220Z '+
  'M1057 86L1190 132L1155 182Q1084 204 1033 315L934 302Z';

function makeRain() {
  // A fixed seed keeps droplets on the same tracks after a remount.
  let seed=83;
  const random=()=>((seed=seed*16807%2147483647)/2147483647);
  const drops=Array.from({length:178},(_,i)=>({
    x:788+random()*545,phase:random(),cycles:1+i%5,
    r:.8+random()*1.65,drift:.13+random()*.24,trail:10+random()*62,
  }));
  // Precompute positions once. A bead hesitates on the glass, then speeds up.
  return Array.from({length:count},(_,frame)=>{
    const points=[];
    for(const d of drops){
      const u=(d.phase+d.cycles*frame/count)%1;
      const t=u-.029*sin(4*tau*u);
      const y=-12+430*t**1.35;
      if(y>390)continue;
      const x=d.x-y*d.drift+1.6*sin(y*.056+d.phase*tau);
      points.push({x,y,r:d.r,dx:d.drift*d.trail,trail:d.trail});
    }
    return points;
  });
}
let rain:ReturnType<typeof makeRain>|undefined;

function glow(color:string) {
  const sprite=document.createElement('canvas');
  sprite.width=sprite.height=384;
  const c=sprite.getContext('2d')!;
  const gradient=c.createRadialGradient(192,192,0,192,192,192);
  gradient.addColorStop(0,color);gradient.addColorStop(.36,color+'9a');gradient.addColorStop(1,color+'00');
  c.fillStyle=gradient;
  c.fillRect(0,0,384,384);
  return sprite;
}

export function prepareNocturne(atlas:HTMLImageElement) {
  const glass=new Path2D(panes);
  const water=rain??=makeRain();
  const facePath='M11 34L37 42L54 26L78 17L132 28L146 88L102 133L52 143L25 108L19 90L40 70L19 83Z';
  const [comfy,smile,blush,half]=[0,160,320,480].map(x=>cut(atlas,x,259,160,150,facePath,2));
  const expressions={comfy,smile,blush,half};
  const blink=cut(atlas,0,0,126,78,'M6 24H115V61L8 70Z',3);
  const crt=cut(atlas,126,0,148,242,'M20 23Q66 31 125 57Q149 140 129 223Q99 232 28 214Z',4);
  const lamp=cut(atlas,274,0,162,186,'M25 100A73 73 0 1 1 167 110L150 158L64 164Z',5);
  const shoulder=cut(atlas,436,0,286,259,'M38 100L179 21L268 116L257 223L61 240Z',15);
  const amber=glow('#ff9c47'),blue=glow('#5adfff');
  const screen=new Path2D('M729 424Q778 435 832 457Q851 520 837 621Q820 632 737 615Z');
  const frames=water.map((drops,i)=>{
    const p=tau*i/count;
    return {drops,pose:poses.findLast(([start])=>start<=i)![1],
      lamp:.49+.24*sin(3*p)+.14*cos(5*p)+.07*sin(17*p)+.035*cos(41*p),
      crt:.48+.29*cos(4*p)+.14*sin(7*p)+.05*cos(31*p),
      sweep:390+280*((i*5%count)/count),breath:.5-.5*cos(3*p)};
  });
  return (ctx:Brush,seconds:number)=>{
    const f=frames[Math.floor(seconds*nocturne.fps)%count];
    ctx.save();
    ctx.clip(glass);
    ctx.lineCap='round';
    ctx.beginPath();
    for(const {x,y,dx,trail} of f.drops){
      ctx.moveTo(x,y);ctx.lineTo(x+dx,y-trail);
    }
    ctx.strokeStyle='#a8dfff65';ctx.lineWidth=1.35;ctx.stroke();
    ctx.beginPath();
    for(const {x,y,r} of f.drops){
      ctx.moveTo(x+r,y);ctx.ellipse(x,y,r,1.85*r,.21,0,tau);
    }
    ctx.fillStyle='#d7f2ffda';ctx.fill();
    ctx.strokeStyle='#151c7099';ctx.lineWidth=.9;ctx.stroke();
    ctx.restore();

    ctx.globalAlpha=f.breath;ctx.drawImage(shoulder,1286,471);
    ctx.globalAlpha=1;
    if(f.pose==='blink')ctx.drawImage(blink,1124,332);
    else if(f.pose!=='neutral')ctx.drawImage(expressions[f.pose],1116,319);

    ctx.globalAlpha=1-f.lamp;ctx.drawImage(lamp,1510,91);
    ctx.globalAlpha=f.crt;ctx.drawImage(crt,709,399);
    ctx.globalCompositeOperation='screen';
    ctx.globalAlpha=.16+.58*f.lamp;ctx.drawImage(amber,1391,-20,424,424);
    ctx.globalAlpha=.08+.22*f.lamp;ctx.drawImage(amber,1310,258,355,345);
    ctx.globalAlpha=.13+.43*f.crt;ctx.drawImage(blue,563,312,434,434);
    ctx.globalAlpha=.04+.16*f.crt;ctx.drawImage(blue,801,493,392,287);
    ctx.globalAlpha=.025+.085*f.crt;ctx.drawImage(blue,952,275,325,284);
    ctx.clip(screen);
    ctx.globalAlpha=.19;
    const scan=ctx.createLinearGradient(0,f.sweep-24,0,f.sweep+24);
    scan.addColorStop(0,'#ffffff00');scan.addColorStop(.5,'#ebffff');scan.addColorStop(1,'#ffffff00');
    ctx.fillStyle=scan;ctx.fillRect(720,f.sweep-24,142,48);
  };
}
