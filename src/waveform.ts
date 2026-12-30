// The monitor provides mono PCM at 24 kHz. FFT bin zero is DC.
export function bandForBin(bin:number) {
  const hz=bin*24000/1024;
  return hz<250 ? 0 : hz<2000 ? 1 : 2;
}

export function measureBands(bins:Uint8Array, levels:Float32Array) {
  levels.fill(0);
  for(let i=1;i<bins.length;i++) {
    const band=bandForBin(i);
    levels[band]=Math.max(levels[band],bins[i]/255);
  }
}

export const releaseMs=2400;
export function releaseGain(elapsed:number) {
  const u=Math.min(1,Math.max(0,elapsed/releaseMs));
  return (1-u)**2*(1+2*u);
}

// Expand the upper part of the logarithmic FFT scale to separate beats from sustain.
export function driveBand(peak:number,previous:number,dt:number) {
  const target=peak*peak;
  return previous+(target-previous)*(1-Math.exp(-dt*(target>previous?55:12)));
}

// The history and wave phase share one clock, including the coast after pause.
export function waveOffset(u:number,band:number,time:number,level:number) {
  const angle=(u*.65-time)*(12+band*7)+band*2.1;
  return Math.sin(Math.PI*u)**.8 * (.018+.42*level) *
    (.74*Math.sin(angle)+.26*Math.sin(angle*1.69+band));
}

const colors=['#35f9ed','#ab8aff','#ff68bb'];
export function audioOrb(canvas:HTMLCanvasElement) {
  const ctx=canvas.getContext('2d')!;
  const history=colors.map(()=>new Float32Array(66));
  let tick=0;
  function paint(levels:Float32Array,gain:number,time:number) {
    const width=canvas.clientWidth,height=canvas.clientHeight;
    const now=Math.floor(time*100);
    if(!gain)history.forEach(row=>row.fill(0));
    tick=Math.max(tick,now-66);
    while(tick<now){
      tick++;
      history.forEach((row,i)=>row[tick%66]=levels[i]);
    }
    if(!width || !height)return;
    const scale=Math.min(2,Math.max(1.5,window.devicePixelRatio));
    const w=Math.round(width*scale),h=Math.round(height*scale);
    if(canvas.width!==w || canvas.height!==h){canvas.width=w;canvas.height=h}
    ctx.setTransform(w/width,0,0,h/height,w/2,h/2);
    ctx.clearRect(-width/2,-height/2,width,height);
    const bass=levels[0]*gain,mid=levels[1]*gain,high=levels[2]*gain;
    const radius=height*(.27+.135*bass+.045*mid+.018*high);
    const reach=width/2-radius;
    ctx.save();
    ctx.lineJoin='round';
    for(const side of [-1,1]){
      ctx.save();
      ctx.scale(side,1);
      for(const [band,color] of colors.entries()){
        const line=new Path2D();
        line.moveTo(radius*.9,0);
        const row=history[band];
        for(let j=0;j<=195;j++){
          const u=j/195;
          const k=Math.floor(j/3),idx=(tick+66-k)%66;
          const level=row[idx]+(row[(idx+65)%66]-row[idx])*(j%3)/3;
          line.lineTo(radius+reach*u,height*gain*waveOffset(u,band,time,.72*level+.28*levels[band]));
        }
        const ink=ctx.createLinearGradient(radius,0,width/2,0);
        ink.addColorStop(0,'#ffffff');
        ink.addColorStop(.14,color);
        ink.addColorStop(.72,color+'cb');
        ink.addColorStop(1,color+'00');
        ctx.strokeStyle=ink;
        ctx.globalAlpha=(.035+.18*levels[band])*gain;
        ctx.lineWidth=6;
        ctx.stroke(line);
        ctx.globalAlpha=.28+.72*levels[band]*gain;
        ctx.lineWidth=1.25+1.45*levels[band]*gain;
        ctx.stroke(line);
      }
      ctx.restore();
    }
    ctx.restore();

    ctx.save();
    ctx.scale(radius,radius);
    const circle=(r:number)=>{
      ctx.beginPath();
      ctx.arc(0,0,r,0,Math.PI*2);
    };
    const haze=ctx.createRadialGradient(0,0,.7,0,0,1.52);
    haze.addColorStop(0,'#84eaffbd');
    haze.addColorStop(1,'#816bff00');
    ctx.fillStyle=haze;
    circle(1.52);
    ctx.fill();
    circle(1);
    ctx.fillStyle='#080723';
    ctx.fill();
    ctx.clip();
    ctx.globalCompositeOperation='lighter';
    for(const [i,color] of colors.entries()){
      ctx.save();
      ctx.rotate(time*(.54+i*.12)+i*2.094);
      const strength=levels[i]*gain;
      const cloud=ctx.createRadialGradient(.59,0,0,.59,0,1.05);
      cloud.addColorStop(0,color);
      cloud.addColorStop(1,color+'00');
      ctx.globalAlpha=.36+.64*strength;
      ctx.fillStyle=cloud;
      ctx.fillRect(-1,-1,2,2);
      ctx.strokeStyle=color;
      for(let j=0;j<15;j++){
        const v=j/14, bend=(.35+.65*mid)*Math.sin(time*2.4+i)+v*.8;
        ctx.beginPath();
        ctx.moveTo(-1,-.25);
        ctx.bezierCurveTo(-.4,-1.6+bend,.16,1.12-v-strength*.85,1,.1);
        ctx.lineWidth=j===0?.026:.018;
        ctx.globalAlpha=j===0?.86:.12;
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.fillStyle='#fff';
    for(let i=1;i<=54;i++){
      const angle=i*2.4+time*.16;
      const distance=Math.sqrt(i/55);
      const sparkle=(1+Math.sin(time*5+i))*.5;
      ctx.globalAlpha=.16+(.27+.56*high)*sparkle;
      const size=.028+.05*high*sparkle;
      ctx.fillRect(distance*Math.cos(angle),distance*Math.sin(angle),size,size);
    }
    ctx.restore();
    ctx.save();
    ctx.strokeStyle='#d8faffbb';
    ctx.lineWidth=1;
    circle(radius);
    ctx.stroke();
    ctx.restore();
  }
  return {paint};
}
