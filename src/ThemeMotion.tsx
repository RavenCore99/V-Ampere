import { useEffect, useRef } from 'react';
import {nocturne,prepareNocturne} from './nocturne';
import nightUrl from '../assets/themes/light/nocturne-atlas.webp';
import expressionUrl from '../assets/themes/light/expression.webp';
import plumeUrl from '../assets/themes/light/plume.webp';
import type { Skin } from './appearance';

type Brush = CanvasRenderingContext2D;
const tau = 2*Math.PI;
const { sin, cos, PI } = Math;

// Work in original wallpaper coordinates. All phase multipliers are integers,
// so positions and velocities agree on both sides of the loop.
function ribbons(ctx:Brush, phase:number, silk:boolean) {
  const count = silk ? 18 : 24;
  const gradient = ctx.createLinearGradient(0,0,1672,0);
  const colors = silk ? ['#ffd7bc','#fff','#a1ccff','#ffb58d','#fff'] :
    ['#03b9d4','#87ffed','#14ced8','#fcf8bf','#17fff9'];
  colors.forEach((color,i)=>gradient.addColorStop(i/4,color));
  ctx.strokeStyle=gradient;
  ctx.fillStyle=gradient;
  ctx.globalCompositeOperation=silk?'source-over':'lighter';
  for(let band=0;band<2;band++) {
    for(let i=0;i<count;i++) {
      const k=i/(count-1)-.5;
      ctx.beginPath();
      for(let x=0;x<=1680;x+=8) {
        const u=x/1672, a=phase-band*PI;
        const y=silk
          ? 640+band*210-400*u+130*sin(6*u-a+k)+k*(180+135*cos(8*u+a))
          : 845+band*260-u*(685-band*160)+68*sin(10*u-a)+
            42*cos(17*u-2*a+k)+k*(85+76*cos(14*u+a));
        ctx.lineTo(x,y);
      }
      ctx.globalAlpha=(silk ? .23 : .52)*(1-Math.abs(k));
      ctx.lineWidth=silk?2+9*(k+.5):1.6;
      ctx.stroke();
      if(silk) {
        ctx.lineTo(1680,1100);
        ctx.lineTo(0,1100);
        ctx.globalAlpha=.019;
        ctx.fill();
      }
    }
  }
}

function meter(ctx:Brush,p:number) {
  ctx.transform(1,-.008,0,1,858,443);
  const glass=ctx.createLinearGradient(0,0,430,0);
  glass.addColorStop(0,'#29160400');
  glass.addColorStop(.1,'#1a0c03');
  glass.addColorStop(.8,'#101003');
  glass.addColorStop(1,'#171c04');
  ctx.fillStyle=glass;
  ctx.fillRect(0,-65,430,67);
  const leds=ctx.createLinearGradient(0,0,430,0);
  leds.addColorStop(0,'#ff7411');
  leds.addColorStop(.55,'#ffca28');
  leds.addColorStop(1,'#baff17');
  ctx.fillStyle=leds;
  for(let i=0;i<39;i++) {
    const x=i*11, beat=(1+cos(12*p-i*.18))/2;
    const h=4+beat*19+13*(1+sin(3*p+i*.38))+8*sin(7*p+i*.8);
    ctx.globalAlpha=.17;
    ctx.fillRect(x-3,-h,10,h);
    ctx.globalAlpha=.97;
    ctx.fillRect(x,-h,4,h);
    ctx.fillRect(x,-h-5,4,2);
  }
}

function plume(ctx:Brush,p:number,smoke:HTMLImageElement) {
  if(!smoke.naturalWidth) return;
  // Overlapping billows expand as they rise. Fade each particle before wrapping.
  for(let i=0;i<38;i++) {
    const age=(p/tau+i*.618034)%1;
    const radius=28+age*127;
    const x=1517+age*79+sin(9*age+i*3)*radius*.46+sin(11*age-p)*26;
    const y=352-age*453;
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(sin(i*3.7+age*4)*.95);
    ctx.globalAlpha=.72*sin(PI*age);
    ctx.drawImage(smoke,-radius,-radius,2*radius,2*radius);
    ctx.restore();
  }
  ctx.fillStyle='#ffbc79';
  for(let i=0;i<42;i++) {
    const age=(p/tau*3+i*.381966)%1;
    ctx.globalAlpha=sin(age*PI);
    ctx.fillRect(1520+sin(i*16)*age*124+age*32,358-age*(118+80*cos(i)),2,4);
  }
}

// Precompute soft-edged cutouts once, leaving the original face untouched
// outside the lids and mouth. Each part can then move on its own schedule.
function expressionPart(face:HTMLImageElement,x:number,y:number,w:number,h:number,angle:number) {
  const part=document.createElement('canvas');
  part.width=part.height=360;
  const brush=part.getContext('2d')!;
  brush.translate(x,y);
  brush.rotate(angle);
  brush.scale(w,h);
  const mask=brush.createRadialGradient(0,0,0,0,0,1);
  mask.addColorStop(.76,'black');
  mask.addColorStop(1,'transparent');
  brush.fillStyle=mask;
  brush.fillRect(-1,-1,2,2);
  brush.resetTransform();
  brush.globalCompositeOperation='source-in';
  brush.drawImage(face,0,0,360,360);
  return part;
}

function portrait(ctx:Brush,parts:HTMLCanvasElement[],seconds:number) {
  if(!parts.length) return;
  ctx.translate(1160,90);
  const ease=(v:number)=>.5-.5*cos(PI*Math.max(0,Math.min(1,v)));
  const blink=Math.max(...[1.8,5.4,5.73,9.2].map(t=>ease((.16-Math.abs(seconds-t))/.12)));
  const smile=ease((2.6-Math.abs(seconds-6))/1.4);
  if(blink) {
    ctx.globalAlpha=blink;
    ctx.drawImage(parts[0],0,0);
    ctx.drawImage(parts[1],0,0);
  }
  if(smile) {
    ctx.globalAlpha=smile;
    ctx.drawImage(parts[2],0,0);
  }
}

const regions = {
  nocturne:nocturne.region, cyber:[0,0,1672,941], solaris:[0,0,1672,941], retro:[830,351,480,110],
  abyss:[1320,0,352,373], anime:[1260,190,240,210],
};

export function ThemeMotion({skin,paused}:{skin:Skin;paused:boolean}) {
  const canvas=useRef<HTMLCanvasElement>(null);
  const [x,y,width,height]=regions[skin];
  useEffect(()=>{
    const node=canvas.current!;
    const ctx=node.getContext('2d')!;
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    const sprite=new Image();
    const parts:HTMLCanvasElement[]=[];
    let night:ReturnType<typeof prepareNocturne>|undefined;
    if(skin==='nocturne'){
      sprite.onload=()=>{night=prepareNocturne(sprite)};
      sprite.src=nightUrl;
    }
    if(skin==='anime') {
      sprite.onload=()=>parts.push(
        expressionPart(sprite,154,190,32,24,-.5),
        expressionPart(sprite,272,145,51,25,-.32),
        expressionPart(sprite,214,264,36,26,-.25),
      );
      sprite.src=expressionUrl;
    }
    if(skin==='abyss') sprite.src=plumeUrl;
    let frame=0,last=-Infinity;
    const duration=skin==='nocturne'?nocturne.duration:skin==='retro'?6:skin==='abyss'?7:12;
    function draw(now:number) {
      frame=requestAnimationFrame(draw);
      const fps=skin==='nocturne'?nocturne.fps:30;
      const tick=Math.floor(now*fps/1000);
      if(last===tick) return;
      last=tick;
      const seconds=(tick%Math.round(duration*fps))/fps, p=tau*seconds/duration;
      ctx.clearRect(0,0,width,height);
      ctx.save();
      ctx.translate(-x,-y);
      if(skin==='nocturne') night?.(ctx,seconds);
      else if(skin==='retro') meter(ctx,p);
      else if(skin==='abyss') plume(ctx,p,sprite);
      else if(skin==='anime') portrait(ctx,parts,seconds);
      else ribbons(ctx,p,skin==='solaris');
      ctx.restore();
    }
    function update() {
      cancelAnimationFrame(frame);
      if(!paused && !reduced.matches && !document.hidden) frame=requestAnimationFrame(draw);
      else ctx.clearRect(0,0,width,height);
    }
    update();
    reduced.addEventListener('change',update);
    document.addEventListener('visibilitychange',update);
    return ()=>{
      cancelAnimationFrame(frame);
      reduced.removeEventListener('change',update);
      document.removeEventListener('visibilitychange',update);
    };
  },[skin,paused,x,y,width,height]);
  return <div className="theme-scene"><canvas ref={canvas} width={width} height={height}
    style={{left:x/1672*100+'%',top:y/941*100+'%',width:width/1672*100+'%'}}/></div>;
}
