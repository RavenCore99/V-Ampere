import {useEffect,useRef,useState} from 'react';

// Don't restart the delay on every pointer sample. Re-entering cancels a pending close.
export function useEdgePanel(enabled:boolean){
  const [open,setOpen]=useState(false);
  const timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  const pending=useRef<boolean|undefined>(undefined);

  function request(next:boolean,delay=0){
    if(delay && pending.current===next)return;
    clearTimeout(timer.current);
    pending.current=undefined;
    if(next===open)return;
    if(!delay)return setOpen(next);
    pending.current=next;
    timer.current=setTimeout(()=>{
      pending.current=undefined;
      setOpen(next);
    },delay);
  }
  useEffect(()=>{
    if(!enabled)setOpen(false);
    return ()=>{
      clearTimeout(timer.current);
      pending.current=undefined;
    };
  },[enabled]);
  return {open:enabled && open,request};
}
