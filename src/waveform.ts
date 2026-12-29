// The monitor provides mono PCM at 24 kHz. FFT bin zero is DC.
export const bandColors=['#50f4df','#9ebeff','#ff98da'];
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

export function oscilloscope(canvas:HTMLCanvasElement) {
  const ctx=canvas.getContext('2d')!;
  const {width,height}=canvas;
  const gradient=ctx.createLinearGradient(0,0,width,0);
  bandColors.forEach((color,i)=>gradient.addColorStop(i/2,color));
  const clear=()=>ctx.clearRect(0,0,width,height);
  function paint(signal:Float32Array,bands:Float32Array,energy:number,time:number,gain:number) {
    // Trigger on a rising zero crossing to stabilize sustained notes.
    let start=1;
    while(start<256 && !(signal[start-1]<=0 && signal[start]>0)) start++;
    clear();
    ctx.lineJoin='round';
    ctx.globalCompositeOperation='lighter';
    for(let layer=0;layer<3;layer++) {
      const power=bands[layer]*gain;
      ctx.strokeStyle=bandColors[layer];
      ctx.lineWidth=1.6+power*1.8;
      ctx.globalAlpha=.24+.66*power;
      ctx.beginPath();
      for(let i=0;i<768;i++) {
        const u=i/767;
        const travel=Math.sin((11+layer*17)*u-(2+layer)*time+layer*2);
        const sample=Math.tanh(signal[start+i]*4);
        const envelope=Math.sin(Math.PI*u);
        const offset=power*(.65*travel+.33*energy*sample)*envelope;
        ctx.lineTo(width*u,height*(.5+.5*offset));
      }
      ctx.stroke();
    }
    ctx.globalCompositeOperation='source-over';
    ctx.globalAlpha=.85;
    ctx.fillStyle=gradient;
    for(let i=0;i<80;i++) {
      const x=(i/80+time*.04)%1;
      const length=i%8===0?8:3;
      ctx.fillRect(width*x,8,2,length);
      ctx.fillRect(width*x,height-8-length,2,length);
    }
  }
  return {paint,clear};
}
