import { bandColors, bandForBin, measureBands, oscilloscope, releaseGain } from './waveform';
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
    const peaks=new Float32Array(3), levels=new Float32Array(3);
    const heights=new Float32Array(bars.length);
    const ranges=bars.map((bar,i)=>{
      const first=Math.floor(512**(i/bars.length));
      bar.style.setProperty('--band-color',bandColors[bandForBin(first)]);
      return [first,Math.ceil(512**((i+1)/bars.length))];
    });
    let state=initialPlayback, stamp=0, frame=0, energy=0, scheduled=0;
    let releaseStart:number|undefined, lastFrame=0, phase=0;
    function stopMonitor() {
      for (const source of sources) source.stop();
      sources.clear();
      scheduled=0;
    }
    function reset() {
      stopMonitor();
      cancelAnimationFrame(frame);
      releaseStart=undefined;
      lastFrame=frame=energy=0;
      levels.fill(0);
      heights.fill(0);
      spectrum.removeAttribute('data-release');
      spectrum.style.removeProperty('opacity');
      scope.clear();
      speaker.style.setProperty('--energy','0');
      glow.style.removeProperty('--pulse');
      glow.style.removeProperty('--bass');
      glow.style.removeProperty('--treble');
      bars.forEach(bar=>bar.style.transform='scaleY(.04)');
    }
    function release() {
      if (releaseStart!==undefined) return;
      if (!frame || reduced.matches || spectrum.hidden) return reset();
      stopMonitor();
      releaseStart=performance.now();
      spectrum.setAttribute('data-release','');
    }
    function animate(now:number) {
      const dt=lastFrame ? Math.max(0,Math.min(.1,(now-lastFrame)/1000)) : 1/60;
      lastFrame=now;
      const gain=releaseStart===undefined ? 1 : releaseGain(now-releaseStart);
      phase+=dt*gain;
      // Freeze the last live samples during release. The silent monitor may
      // already have been destroyed, and repeated pause events must not restart it.
      if (releaseStart===undefined) {
        analyser.getFloatTimeDomainData(signal);
        analyser.getByteFrequencyData(bins);
        let sum=0;
        for (const value of signal) sum+=value*value;
        const level=Math.min(1,Math.sqrt(sum/signal.length)*8*state.volume/100);
        energy+=(level-energy)*(1-Math.exp(-dt*(level>energy ? 48 : 10)));
        measureBands(bins,peaks);
        for(let i=0;i<3;i++) levels[i]+=(peaks[i]-levels[i])*(1-Math.exp(-dt*(peaks[i]>levels[i]?36:9)));
        ranges.forEach(([from,to],i)=>{
          let peak=0;
          for(let j=from;j<to;j++) peak=Math.max(peak,bins[j]/255);
          heights[i]+=(peak-heights[i])*(1-Math.exp(-dt*(peak>heights[i]?50:12)));
        });
      }
      speaker.style.setProperty('--energy',(energy*gain).toFixed(3));
      if (!reduced.matches) {
        glow.style.setProperty('--pulse',(energy*gain).toFixed(2));
        glow.style.setProperty('--bass',(levels[0]*gain).toFixed(2));
        glow.style.setProperty('--treble',(levels[2]*gain).toFixed(2));
        if (!spectrum.hidden && spectrum.offsetWidth) {
          scope.paint(signal,levels,energy,phase,gain);
          spectrum.style.opacity=state.path && !state.ended ? '1' : String(gain);
          bars.forEach((bar,i)=>bar.style.transform='scaleY('+Math.max(.04,heights[i]*gain)+')');
        }
        layers.forEach((layer,i)=>{
          const pulse=gain*(energy*.25+levels[i%3]*.17);
          layer.style.transform='translate('+12*Math.cos(phase*.38+i)+'%,'+10*Math.sin(phase*.46+i)+'%) scale('+(1+pulse)+')';
        });
      }
      if (!gain) {
        spectrum.removeAttribute('data-release');
        frame=lastFrame=0;
        return;
      }
      frame=requestAnimationFrame(animate);
    }
    const offSeek=desktop.onSeeking(()=>{
      reset();
      if (state.path && !state.paused && !state.ended && !state.muted && state.volume && !state.error)
        spectrum.setAttribute('data-loading','');
    });
    const offState=desktop.onState(next=>{
      if (next.error || next.muted || !next.volume) reset();
      else if (!next.path || next.ended || next.paused) release();
      else if (state.path!==next.path || Math.abs(next.position-state.position)>.55) reset();
      if (next.ended || next.error || next.path !== state.path || next.paused || next.muted || !next.volume || state.paused || state.muted || !state.volume)
        spectrum.toggleAttribute('data-loading',Boolean(next.path && !next.ended && !next.paused && !next.muted && next.volume && !next.error));
      state=next;
      stamp=performance.now();
    });
    const offPCM=desktop.onPCM(({time,first,pcm})=>{
      if (!state.path || state.ended || state.paused || state.muted || !state.volume) return;
      if (first || releaseStart!==undefined) reset();
      if (!ctx) {
        ctx=new AudioContext({sampleRate:24000});
        analyser=ctx.createAnalyser();
        analyser.fftSize=1024;
        analyser.smoothingTimeConstant=.35;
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
