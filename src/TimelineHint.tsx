import {useEffect,useState} from 'react';
import {desktop,time,type Playback} from './desktop';

export function TimelineHint({state,seconds,x}:{state:Playback;seconds:number;x:number}){
  const [image,setImage]=useState<string>();
  const slot=Math.floor(seconds/2)*2;
  const {path,video,network,chapters}=state;
  useEffect(()=>{
    setImage(undefined);
    if(!video||network||!path)return;
    let active=true;
    const timer=setTimeout(()=>desktop?.preview(path,slot).then(url=>{if(active)setImage(url)}),250);
    return ()=>{active=false;clearTimeout(timer)};
  },[slot,path,video,network]);
  const chapter=chapters.findLast(c=>c.time<=seconds);
  return <output className="timeline-hint" style={{left:x}}>
    {image&&<img src={image} alt=""/>}
    {time(seconds)}{chapter?.title?' · '+chapter.title:''}
  </output>;
}
