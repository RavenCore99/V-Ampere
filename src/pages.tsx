import { useLayoutEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

// Measure the space left by the toolbar, not the dimensions of the screen.
export function usePages(total: number, key: string, mode: 'tracks'|'grid'|'queue') {
  const area = useRef<HTMLDivElement>(null);
  const [capacity, setCapacity] = useState(1);
  const [number, setNumber] = useState(0);
  useLayoutEffect(() => {setNumber(0)}, [key]);
  useLayoutEffect(() => {
    const node = area.current;
    if (!node) return;
    const observer = new ResizeObserver(([{contentRect:{width,height}}]) => {
      if (!width || !height) return;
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
