// Trigger on a rising zero crossing so sustained notes don't jump horizontally.
export function oscilloscope(canvas:HTMLCanvasElement) {
  const ctx=canvas.getContext('2d')!;
  const {width,height}=canvas;
  const gradient=ctx.createLinearGradient(0,0,width,0);
  gradient.addColorStop(0,'#5aeaff');
  gradient.addColorStop(.48,'#fff');
  gradient.addColorStop(1,'#ff96ea');
  const clear=()=>ctx.clearRect(0,0,width,height);
  function paint(signal:Float32Array,energy:number,time:number) {
    let start=1;
    while(start<256 && !(signal[start-1]<=0 && signal[start]>0)) start++;
    clear();
    ctx.strokeStyle=gradient;
    ctx.lineJoin='round';
    for(let layer=0;layer<3;layer++) {
      ctx.lineWidth=layer===0?3:1.6;
      ctx.globalAlpha=layer===0?.97:.56;
      ctx.beginPath();
      for(let i=0;i<768;i++) {
        const u=i/767;
        const travel=Math.sin(12*u-3*time+layer*2);
        const level=Math.tanh(signal[start+i]*4)*(.75-.19*layer);
        const offset=energy*(level+.22*travel)*Math.sin(Math.PI*u);
        ctx.lineTo(width*u,height*(.5+.5*offset));
      }
      ctx.stroke();
    }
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
