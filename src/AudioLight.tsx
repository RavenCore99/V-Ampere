import { measureBands, driveBand, audioOrb, releaseGain } from './waveform';
import {memo, useEffect, useRef, useState} from 'react';
import {desktop, initialPlayback} from './desktop';
import {palette,titleInk} from './colors';

import './spectrum.css';

export const AudioSpectrum=memo(function AudioSpectrum({hidden}:{hidden:boolean}) {
  return <div className="spectrum" hidden={hidden}>
    <canvas width={1440} height={104} aria-hidden="true"/>
    <div className="band-levels">
      {['Graves','Medios','Agudos'].map(name=>
        <label key={name}>{name}<meter min="0" max="100" value={0}/></label>)}
    </div>
  </div>;
});

export const AudioLight=memo(function AudioLight({path,art}:{path?:string;art?:string}) {
  const [colors,setColors] = useState(()=>palette());
  const mesh = useRef<HTMLDivElement>(null);
  useEffect(()=>{
    let active=true;
    if (!path || !art) setColors(palette());
    if (path && art) desktop?.artColors(path).then(data=>{
      if (active) setColors(palette(data));
    }).catch(()=>{if(active)setColors(palette())});
    return ()=>{active=false;};
  },[path,art]);

  useEffect(()=>{
    if (!path) return;
    const root=mesh.current!.parentElement!;
    const heading=root.querySelector<HTMLElement>('.theater-heading')!;
    colors.forEach((color,i)=>root.style.setProperty('--cover-'+i,color));
    const value=parseInt(colors[0].slice(1),16);
    titleInk(heading,value>>16,value>>8&255,value&255);
  },[colors,path]);

  useEffect(()=>{
    if (!desktop) return;
    const root=mesh.current!.parentElement!;
    const glow=root.querySelector<HTMLElement>('.player-light')!;
    const speaker=root.querySelector<HTMLElement>('.speaker')!;
    const spectrum=root.querySelector<HTMLElement>('.spectrum')!;
    const scope=audioOrb(spectrum.querySelector('canvas')!);
    const meters=Array.from(spectrum.querySelectorAll('meter'));
    const layers=Array.from(mesh.current!.children) as HTMLElement[];
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    let ctx:AudioContext|undefined, analyser:AnalyserNode|undefined, sink:GainNode;
    const sources=new Set<AudioBufferSourceNode>();
    const signal=new Float32Array(1024), bins=new Uint8Array(512);
    const peaks=new Float32Array(3), levels=new Float32Array(3);
    let state=initialPlayback, stamp=0, frame=0, energy=0, scheduled=0;
    let videoLevel:number|undefined;
    let releaseStart:number|undefined, lastFrame=0, phase=0, lastMeter=0;
    let motion=1, from=1, rampStart=0, resuming=false;
    function stopMonitor() {
      for (const source of sources) source.stop();
      sources.clear();
      // A seek invalidates the analyser’s own rolling FFT and PCM windows.
      analyser?.disconnect();
      analyser=undefined;
      scheduled=0;
    }
    function reset() {
      videoLevel=undefined;
      stopMonitor();
      cancelAnimationFrame(frame);
      releaseStart=undefined;
      resuming=false;
      motion=1;
      lastFrame=frame=energy=0;
      levels.fill(0);
      lastMeter=0;
      spectrum.removeAttribute('data-release');
      spectrum.style.removeProperty('opacity');
      scope.paint(levels,0,phase);
      speaker.style.setProperty('--energy','0');
      glow.style.removeProperty('--pulse');
      glow.style.removeProperty('--bass');
      glow.style.removeProperty('--treble');
      meters.forEach(meter=>meter.value=0);
    }
    function release() {
      if (releaseStart!==undefined) return;
      if (!frame || reduced.matches || spectrum.hidden) return reset();
      stopMonitor();
      from=motion;
      resuming=false;
      releaseStart=performance.now();
      spectrum.setAttribute('data-release','');
    }
    function animate(now:number) {
      const dt=lastFrame ? Math.max(0,Math.min(.1,(now-lastFrame)/1000)) : 1/60;
      lastFrame=now;
      if (releaseStart!==undefined) motion=from*releaseGain(now-releaseStart);
      else if (resuming) {
        motion=1-(1-from)*releaseGain((now-rampStart)*2);
        if (motion>=1) resuming=false;
      }
      const gain=motion;

      // Freeze the last live samples during release. The silent monitor may
      // already have been destroyed, and repeated pause events must not restart it.
      if(videoLevel!==undefined){
        const level=Math.min(1,videoLevel*8*state.volume/100);
        energy+=(level-energy)*(1-Math.exp(-dt*(level>energy ? 48 : 10)));
        speaker.style.setProperty('--energy',energy.toFixed(3));
        frame=Math.abs(level-energy)>.0005 ? requestAnimationFrame(animate) : 0;
        return;
      }
      if (analyser) {
        analyser.getFloatTimeDomainData(signal);
        let sum=0;
        for (const value of signal) sum+=value*value;
        const level=Math.min(1,Math.sqrt(sum/signal.length)*8*state.volume/100);
        energy+=(level-energy)*(1-Math.exp(-dt*(level>energy ? 48 : 10)));
        if(spectrum.hidden){
          speaker.style.setProperty('--energy',energy.toFixed(3));
          frame=requestAnimationFrame(animate);
          return;
        }
        analyser.getByteFrequencyData(bins);
        measureBands(bins,peaks);
        for(let i=0;i<3;i++) levels[i]=driveBand(peaks[i],levels[i],dt);
      }
      // Ease the speed, amplitude and light together without delaying playback controls.
      phase+=dt*gain*(.32+.56*energy+.48*levels[1]+.26*levels[2]);
      if (!gain || now-lastMeter>=(reduced.matches ? 250 : 50)) {
        meters.forEach((meter,i)=>meter.value=Math.round(100*levels[i]*gain));
        lastMeter=now;
      }
      speaker.style.setProperty('--energy',(energy*gain).toFixed(3));
      if (!reduced.matches) {
        glow.style.setProperty('--pulse',(energy*gain).toFixed(2));
        glow.style.setProperty('--bass',(levels[0]*gain).toFixed(2));
        glow.style.setProperty('--treble',(levels[2]*gain).toFixed(2));
        if (!spectrum.hidden && spectrum.offsetWidth) {
          scope.paint(levels,gain,phase);
          spectrum.style.opacity=state.path && !state.ended ? '1' : String(gain);
        }
        if(!mesh.current?.hidden)layers.forEach((layer,i)=>{
          const pulse=gain*(energy*.25+levels[i%3]*.17);
          layer.style.transform='translate('+12*Math.cos(phase*.38+i)+'%,'+10*Math.sin(phase*.46+i)+'%) scale('+(1+pulse)+')';
        });
      }
      if (!gain && !resuming) {
        spectrum.removeAttribute('data-release');
        frame=lastFrame=0;
        return;
      }
      frame=requestAnimationFrame(animate);
    }
    const visibility=()=>{if(document.hidden)reset()};
    document.addEventListener('visibilitychange',visibility);
    const offSeek=desktop.onSeeking(()=>{
      reset();
      if (state.path && !state.paused && !state.ended && !state.muted && state.volume && !state.error)
        spectrum.setAttribute('data-loading','');
    });
    const offState=desktop.onState(next=>{
      if (next.error || next.muted || !next.volume || (next.path && (next.path!==state.path || next.aid!==state.aid))) reset();
      else if (!next.path || next.ended || next.paused) release();
      else if (Math.abs(next.position-state.position)>.55) reset();
      if (next.ended || next.error || next.path !== state.path || next.paused || next.muted || !next.volume || state.paused || state.muted || !state.volume)
        spectrum.toggleAttribute('data-loading',Boolean(releaseStart===undefined && next.path && !next.ended && !next.paused && !next.muted && next.volume && !next.error));
      state=next;
      stamp=performance.now();
    });
    const offLevel=desktop.onLevel(level=>{
      if(document.hidden || !state.video || state.paused || state.ended || state.muted || !state.volume)return;
      if(analyser)stopMonitor();
      videoLevel=level;
      if(!frame)frame=requestAnimationFrame(animate);
    });
    const offPCM=desktop.onPCM(({time,first,pcm})=>{
      videoLevel=undefined;
      if (!state.path || state.error || state.ended || state.paused || state.muted || !state.volume) return;
      if (releaseStart!==undefined) {
        // The first fresh PCM block reverses even an unfinished deceleration.
        from=motion;
        rampStart=performance.now();
        releaseStart=undefined;
        resuming=true;
        spectrum.removeAttribute('data-release');
      } else if (first) reset();
      if (!ctx) {
        ctx=new AudioContext({sampleRate:24000});
        sink=ctx.createGain();
        sink.gain.value=0;
        sink.connect(ctx.destination);
      }
      if (!analyser) {
        analyser=ctx.createAnalyser();
        analyser.fftSize=1024;
        analyser.smoothingTimeConstant=.18;
        analyser.minDecibels=-75;
        analyser.maxDecibels=-10;
        analyser.connect(sink);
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
    return ()=>{ document.removeEventListener("visibilitychange",visibility); offSeek(); offState(); offLevel(); offPCM(); reset(); void ctx?.close(); };
  },[]);
  return <div className="mesh" ref={mesh} aria-hidden="true" hidden={!path}>
    {colors.map((color,i)=><i key={i} data-color={color} style={{backgroundImage:'radial-gradient(ellipse closest-side,var(--cover-'+i+'), transparent)'}} />)}
  </div>;
});
