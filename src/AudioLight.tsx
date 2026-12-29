import { oscilloscope } from './waveform';
import {useEffect, useRef, useState} from 'react';
import {desktop, initialPlayback} from './desktop';
import {palette,titleInk} from './colors';

export function AudioLight({path,art}:{path?:string;art?:string}) {
  const [colors,setColors] = useState(()=>palette());
  const mesh = useRef<HTMLDivElement>(null);
  useEffect(()=>{
    let active=true;
    setColors(palette());
    if (path && art) desktop?.artColors(path).then(data=>{
      if (active) setColors(palette(data));
    }).catch(()=>{ /* A cover can disappear while the library is rescanning. */ });
    return ()=>{active=false;};
  },[path,art]);

  useEffect(()=>{
    if (!path) return;
    const root=mesh.current!.parentElement!;
    const heading=root.querySelector<HTMLElement>('.theater-heading')!;
    const glow=root.querySelector<HTMLElement>('.player-light')!;
    colors.forEach((color,i)=>glow.style.setProperty('--cover-'+i,color));
    const value=parseInt(colors[0].slice(1),16);
    titleInk(heading,value>>16,value>>8&255,value&255);
  },[colors,path]);

  useEffect(()=>{
    if (!desktop) return;
    const root=mesh.current!.parentElement!;
    const glow=root.querySelector<HTMLElement>('.player-light')!;
    const speaker=root.querySelector<HTMLElement>('.speaker')!;
    const spectrum=root.querySelector<HTMLElement>('.spectrum')!;
    const scope=oscilloscope(spectrum.querySelector('canvas')!);
    const bars=Array.from(root.querySelectorAll<HTMLElement>('.spectrum i'));
    const layers=Array.from(mesh.current!.children) as HTMLElement[];
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    let ctx:AudioContext|undefined, analyser:AnalyserNode;
    const sources=new Set<AudioBufferSourceNode>();
    const signal=new Float32Array(1024), bins=new Uint8Array(512);
    let state=initialPlayback, stamp=0, frame=0, energy=0, scheduled=0;
    function reset() {
      for (const source of sources) source.stop();
      sources.clear();
      cancelAnimationFrame(frame);
      scheduled=frame=energy=0;
      scope.clear();
      speaker.style.setProperty('--energy','0');
      glow.style.removeProperty('--pulse');
      glow.style.removeProperty('--bass');
      glow.style.removeProperty('--treble');
      bars.forEach(bar=>bar.style.transform='scaleY(.04)');
    }
    // With a 24 kHz context and 1024 samples, each bin spans ~23 Hz.
    function bandPeak(first:number,last:number) {
      let peak=0;
      for(let i=first;i<=last;i++) peak=Math.max(peak,bins[i]);
      return (peak/255).toFixed(2);
    }
    function animate() {
      analyser.getFloatTimeDomainData(signal);
      analyser.getByteFrequencyData(bins);
      let sum=0;
      for (const value of signal) sum+=value*value;
      const level=Math.min(1,Math.sqrt(sum/signal.length)*8*state.volume/100);
      energy+=(level-energy)*(level>energy ? .55 : .15);
      speaker.style.setProperty('--energy',energy.toFixed(3));
      if (!reduced.matches) {
        glow.style.setProperty('--pulse',energy.toFixed(2));
        glow.style.setProperty('--bass', bandPeak(2,9));
        glow.style.setProperty('--treble', bandPeak(128,340));
        const t=state.position+(performance.now()-stamp)/1000;
        if (!spectrum.hidden && spectrum.offsetWidth) scope.paint(signal,energy,t);
        bars.forEach((bar,i)=>{
          const from=Math.floor(480**(i/bars.length)), to=Math.ceil(480**((i+1)/bars.length));
          let peak=0;
          for(let j=from;j<to;j++) peak=Math.max(peak,bins[j]);
          bar.style.transform='scaleY('+Math.max(.04,peak/255)+')';
        });
        layers.forEach((layer,i)=>{
          const pulse=energy*.25+bins[3+i*8]/1500;
          layer.style.transform='translate('+12*Math.cos(t*.38+i)+'%,'+10*Math.sin(t*.46+i)+'%) scale('+(1+pulse)+')';
        });
      }
      frame=requestAnimationFrame(animate);
    }
    const offSeek=desktop.onSeeking(reset);
    const offState=desktop.onState(next=>{
      if (state.path!==next.path || next.paused || next.muted || !next.volume ||
          Math.abs(next.position-state.position)>.55) reset();
      if (next.path !== state.path || next.paused || next.muted || !next.volume || state.paused || state.muted || !state.volume)
        spectrum.toggleAttribute('data-loading',Boolean(next.path && !next.paused && !next.muted && next.volume && !next.error));
      state=next;
      stamp=performance.now();
    });
    const offPCM=desktop.onPCM(({time,first,pcm})=>{
      if (first) reset();
      if (state.paused || state.muted || !state.volume) return;
      if (!ctx) {
        ctx=new AudioContext({sampleRate:24000});
        analyser=ctx.createAnalyser();
        analyser.fftSize=1024;
        const sink=ctx.createGain();
        sink.gain.value=0;
        analyser.connect(sink).connect(ctx.destination);
      }
      if (ctx.state==='suspended') void ctx.resume();
      const delay=time-state.position-(performance.now()-stamp)/1000;
      if (delay<=-pcm.length/24000 || delay>.65) return;
      spectrum.removeAttribute('data-loading');
      const buffer=ctx.createBuffer(1,pcm.length,24000);
      const data=buffer.getChannelData(0);
      for(let i=0;i<data.length;i++) data[i]=pcm[i]/32768;
      const source=ctx.createBufferSource();
      source.buffer=buffer;
      source.connect(analyser);
      source.onended=()=>sources.delete(source);
      sources.add(source);
      // Keep adjacent packets contiguous. Correct clock drift at discontinuities.
      const target=ctx.currentTime+delay;
      const start=Math.abs(scheduled-target)<.04 ? scheduled : target;
      scheduled=start+buffer.duration;
      source.start(Math.max(ctx.currentTime,start),Math.max(0,ctx.currentTime-start));
      if (!frame) frame=requestAnimationFrame(animate);
    });
    return ()=>{ offSeek(); offState(); offPCM(); reset(); void ctx?.close(); };
  },[]);
  return <div className="mesh" ref={mesh} aria-hidden="true" hidden={!path}>
    {colors.map((color,i)=><i key={i} data-color={color} style={{backgroundImage:'radial-gradient(ellipse closest-side,'+color+', transparent)'}} />)}
  </div>;
}
