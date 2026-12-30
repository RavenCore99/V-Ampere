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

export function oscilloscope(canvas:HTMLCanvasElement) {
  const ctx=canvas.getContext('2d')!;
  const {width,height}=canvas;
  function paint(signal:Float32Array,gain:number) {
    // Trigger on a rising zero crossing to stabilize sustained notes.
    let start=1;
    while(start<256 && !(signal[start-1]<=0 && signal[start]>0)) start++;
    ctx.clearRect(0,0,width,height);
    ctx.lineJoin='round';
    ctx.strokeStyle='#fff';
    ctx.lineWidth=4;
    ctx.beginPath();
    for(let i=0;i<768;i++) {
      const amplitude=Math.tanh(signal[start+i]*4)*gain;
      ctx.lineTo(i*width/767,height*(.5-.44*amplitude));
    }
    ctx.stroke();
  }
  return {paint};
}
