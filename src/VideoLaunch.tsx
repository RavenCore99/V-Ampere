import {useLayoutEffect,useRef,useState,type RefObject} from 'react';
import type {MediaItem,Playback} from './desktop';

type Flight={item:MediaItem;from:DOMRect;source:HTMLButtonElement;previous:string};
const reduced='(prefers-reduced-motion: reduce)';

export function useVideoLaunch(canvas:RefObject<HTMLCanvasElement|null>,state:Playback,inTheater:boolean){
  const [flight,setFlight]=useState<Flight>();
  const [phase,setPhase]=useState<'lift'|'center'|'expanded'>('lift');
  const layer=useRef<HTMLDivElement>(null);
  const [returning,setReturning]=useState<ReturnFlight>();
  const destination=useRef<HTMLButtonElement>(null);
  const matched=flight?.item.path===state.path;

  function launch(source:HTMLButtonElement,item:MediaItem){
    setReturning(undefined);
    const image=source.querySelector('img');
    if(!image?.naturalWidth || matchMedia(reduced).matches)return;
    setPhase('lift');
    setFlight({item,from:image.getBoundingClientRect(),source,previous:state.path});
  }

  useLayoutEffect(()=>{
    if(!flight)return;
    const cancel=()=>setFlight(undefined);
    const preference=matchMedia(reduced);
    const timeout=setTimeout(cancel,3500);
    window.addEventListener('resize',cancel);
    preference.addEventListener('change',cancel);
    flight.source.dataset.lifting='true';
    return ()=>{
      delete flight.source.dataset.lifting;
      clearTimeout(timeout);
      window.removeEventListener('resize',cancel);
      preference.removeEventListener('change',cancel);
    };
  },[flight]);

  useLayoutEffect(()=>{
    if(!flight)return;
    const opening=phase==='lift' && state.path===flight.previous;
    if(!inTheater || (!opening && (state.error || state.ended || !matched)))setFlight(undefined);
  },[flight,inTheater,state.path,state.error,state.ended,matched,phase]);

  // Playback starts immediately. Keep the gallery behind the rising thumbnail.
  useLayoutEffect(()=>{
    if(!flight || !matched || phase!=='lift')return;
    const timer=setTimeout(()=>setPhase('center'),300);
    return ()=>clearTimeout(timer);
  },[flight,matched,phase]);

  const lifting=!!flight && phase==='lift';
  useLayoutEffect(()=>{
    const image=layer.current?.querySelector('img');
    const box=canvas.current?.getBoundingClientRect();
    if(!flight || !image || !box?.width || lifting || !matched)return;
    const {from,item}=flight;
    const ratio=item.width && item.height ? item.width/item.height : from.width/from.height;
    const width=Math.min(box.width,box.height*ratio),height=width/ratio;
    const cx=box.left+box.width/2,cy=box.top+box.height/2;
    const at=(x:number,y:number,w:number,h:number,r:number)=>({
      transform:'translate3d('+x+'px,'+y+'px,0)',width:w+'px',height:h+'px',borderRadius:r+'px'
    });
    // Object-fit crops the floating image as the viewport changes aspect ratio.
    const mid=Math.min(width,Math.max(width*.5,from.width*1.25));
    const motion=image.animate([
      {...at(from.left,from.top-24,from.width,from.height,12),easing:'cubic-bezier(.25,.1,.2,1)'},
      {...at(cx-mid/2,cy-mid/ratio/2,mid,mid/ratio,16),offset:.48,easing:'cubic-bezier(.35,0,.2,1)'},
      {...at(cx-mid/2,cy-mid/ratio/2,mid,mid/ratio,16),offset:.60,easing:'cubic-bezier(.32,0,.18,1)'},
      at(cx-width/2,cy-height/2,width,height,0),
    ],{duration:1050,fill:'forwards'});
    motion.onfinish=()=>setPhase('expanded');
    return ()=>motion.cancel();
  },[flight,matched,canvas,lifting]);

  useLayoutEffect(()=>{
    if(phase!=='expanded' || !flight || !matched || !state.video || !layer.current)return;
    const fade=layer.current.animate([{opacity:1},{opacity:0}],{duration:220,fill:'forwards'});
    fade.onfinish=()=>setFlight(undefined);
    return ()=>fade.cancel();
  },[phase,flight,matched,state.video]);

  function finish(item:MediaItem){
    const video=canvas.current;
    const floating=layer.current?.querySelector('img');
    const box=floating?.getBoundingClientRect() ?? video?.getBoundingClientRect();
    setFlight(undefined);
    if(!video || !box?.width || !box.height)return;
    const ratio=video.width/video.height;
    const width=Math.min(box.width,box.height*ratio),height=width/ratio;
    const start=floating ? box : new DOMRect(box.x+(box.width-width)/2,box.y+(box.height-height)/2,width,height);
    setReturning({item,start,video:state.video && !floating ? video : undefined});
  }

  useLayoutEffect(()=>{
    if(returning && (inTheater || state.path && state.path!==returning.item.path))setReturning(undefined);
  },[returning,inTheater,state.path]);

  const overlay=returning ? <VideoReturn flight={returning} target={destination} clear={setReturning}/> : flight && <div className="video-launch" data-lift={lifting || undefined} aria-hidden="true" ref={layer}>
    <img src={flight.item.art} alt="" style={{width:flight.from.width,height:flight.from.height,
      transform:'translate3d('+flight.from.left+'px,'+flight.from.top+'px,0)'}}/>
  </div>;
  return {launch,overlay,lifting,finish,destination,returnPath:returning?.item.path};
}

type ReturnFlight={item:MediaItem;start:DOMRect;video?:HTMLCanvasElement};

function VideoReturn({flight,target,clear}:{
  flight:ReturnFlight;target:RefObject<HTMLButtonElement|null>;clear:(value:undefined)=>void;
}){
  const layer=useRef<HTMLDivElement>(null);
  const {item,start,video}=flight;
  const skip=!item.art || matchMedia(reduced).matches;
  useLayoutEffect(()=>{
    if(skip){
      // Allow pagination to restore the selected item without mounting a transition.
      const id=requestAnimationFrame(()=>clear(undefined));
      return ()=>cancelAnimationFrame(id);
    }
    const root=layer.current!;
    const card=root.querySelector('.return-card')!;
    const still=root.querySelector('canvas')!;
    const preference=matchMedia(reduced);
    const cancel=()=>clear(undefined);
    if(video){
      // The native player can stop immediately. Keep its final pixels only for this transition.
      still.width=video.width;
      still.height=video.height;
      still.getContext('2d')?.drawImage(video,0,0);
    }
    let motion:Animation|undefined,button:HTMLButtonElement|null=null;
    // The first gallery layout can still have the page capacity of the hidden track list.
    let frame=requestAnimationFrame(()=>{frame=requestAnimationFrame(()=>{
      button=target.current;
      const box=button?.querySelector('.artwork')?.getBoundingClientRect();
      if(!button || !box?.width || !box.height || preference.matches || !item.art){cancel();return}
      button.dataset.lifting='true';
      const midWidth=Math.min(start.width,Math.max(box.width*1.25,start.width*.52));
      const midHeight=midWidth*start.height/start.width;
      const position=(x:number,y:number,w:number,h:number,r:number)=>({
        transform:'translate3d('+x+'px,'+y+'px,0)',width:w+'px',height:h+'px',borderRadius:r+'px'
      });
      const duration=1150;
      motion=card.animate([
        {...position(start.x,start.y,start.width,start.height,0),easing:'cubic-bezier(.3,0,.15,1)'},
        {...position(start.x+(start.width-midWidth)/2,start.y+(start.height-midHeight)/2,midWidth,midHeight,16),
          offset:.38,easing:'cubic-bezier(.45,0,.2,1)'},
        {...position(box.x,box.y-14,box.width,box.height,10),offset:.86,easing:'ease-out'},
        position(box.x,box.y,box.width,box.height,6)
      ],{duration,fill:'both'});
      root.animate([{backgroundColor:'#080b13'},{backgroundColor:'#080b13bc',offset:.4},
        {backgroundColor:'transparent',offset:.92},{backgroundColor:'transparent'}],{duration,fill:'both'});
      if(video)still.animate([{opacity:1},{opacity:1,offset:.30},{opacity:0,offset:.79},{opacity:0}],{duration,fill:'both'});
      motion.onfinish=cancel;
    })});
    window.addEventListener('resize',cancel);
    preference.addEventListener('change',cancel);
    return ()=>{
      cancelAnimationFrame(frame);
      motion?.cancel();
      if(button)delete button.dataset.lifting;
      window.removeEventListener('resize',cancel);
      preference.removeEventListener('change',cancel);
    };
  },[flight,video,item,start,target,clear,skip]);

  if(skip)return null;

  return <div className="video-launch video-return" ref={layer} aria-hidden="true">
    <div className="return-card" style={{width:start.width,height:start.height,transform:'translate3d('+start.x+'px,'+start.y+'px,0)'}}>
      <img src={item.art} alt=""/><canvas hidden={!video}/>
    </div>
  </div>;
}
