import { useLayoutEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

// Measure the space left by the toolbar, not the dimensions of the screen.
export function usePages(total: number, key: string, mode: 'tracks'|'grid'|'albums'|'queue', revealIndex=-1) {
  const area = useRef<HTMLDivElement>(null);
  const [capacity, setCapacity] = useState(1);
  const [number, setNumber] = useState(0);
  useLayoutEffect(() => {setNumber(0)}, [key]);
  // Recompute the page after the gallery has been measured at its new size.
  useLayoutEffect(()=>{
    if(revealIndex>=0)setNumber(Math.floor(revealIndex/capacity));
  },[key,revealIndex,capacity]);
  useLayoutEffect(() => {
    const node = area.current;
    if (!node) return;
    const observer = new ResizeObserver(([{contentRect:{width,height}}]) => {
      if (!width || !height) return;
      if (mode==='albums') {
        // Share exact measurements with CSS, including the last incomplete page.
        const columns = Math.max(1,Math.floor((width+14)/(width<530 ? 142 : 182)));
        const tile = (width+14)/columns-14;
        const ideal = Math.min(210,Math.floor(tile)-12);
        const rows = (h:number)=>Math.max(1,Math.floor(h/(ideal+68)));
        const available = rows(height)*columns>=total ? height : height-32;
        const count = rows(available);
        node.style.setProperty('--columns',String(columns));
        node.style.setProperty('--cover-size',Math.max(24,Math.min(ideal,Math.floor(available/count)-68))+'px');
        setCapacity(columns*count);
        return;
      }
      const columns = mode==='grid' ? Math.max(1,Math.floor((width+12)/180)) : 1;
      const row = mode==='grid' ? 170 : mode==='queue' ? 48 : 51;
      const space = height - (mode==='tracks' ? 32 : 0);
      const count = (h:number) => Math.max(1,Math.floor(h/row))*columns;
      setCapacity(count(space) >= total ? count(space) : count(space-32));
    });
    observer.observe(node);
    return ()=>observer.disconnect();
  }, [mode,total,key]);
  const pages = Math.max(1,Math.ceil(total/capacity));
  const index = Math.min(pages-1,number);
  const start = index*capacity;
  const pager = pages>1 && <div className="pager">
    <button aria-label="Página anterior" disabled={!index} onClick={()=>setNumber(index-1)}><ChevronLeft size={16}/></button>
    <span>{index+1} / {pages}</span>
    <button aria-label="Página siguiente" disabled={index+1===pages} onClick={()=>setNumber(index+1)}><ChevronRight size={16}/></button>
  </div>;
  return {area, start, end:start+capacity, pager};
}
