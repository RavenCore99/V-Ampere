// Project narrow strips of the decoded frame onto a small, CSS-scaled surface.
// Keep the video canvas untouched and never read pixels back from the GPU.
const cols = 96, rows = 60, segments = 64;
const perimeter = 4 * segments;

// Skip encoded cinema bars only when opposite edges are both near-black.
// A completely dark frame still projects black.
export function sample(width: number, height: number, rgba: Uint8Array, colors = new Float32Array(perimeter * 3)) {
  function border(vertical:boolean) {
    const size = vertical ? width : height;
    const step = Math.max(1,Math.floor(size/180));
    for (let depth=0; depth<size*.24; depth+=step) {
      // Ignore an isolated logo or compression speck in an otherwise black bar.
      let lit = 0;
      for (let j=1; j<16; j++) {
        const x=vertical ? depth : Math.floor(width*j/16);
        const y=vertical ? Math.floor(height*j/16) : depth;
        const a=4*(y*width+x), b=rgba.length-4-a;
        if (Math.max(rgba[a],rgba[a+1],rgba[a+2],rgba[b],rgba[b+1],rgba[b+2])>18 && ++lit >= 2)
          return depth/size;
      }
    }
    return 0;
  }
  const left=border(true), top=border(false);
  colors.fill(0);
  for (let i = 0; i < perimeter; i++) {
    const side = Math.floor(i / segments);
    for (let j = 0; j < 8; j++) {
      const along = (i % segments + (j + .5) / 8) / segments;
      const depth = (j % 4 + .5) * .005;
      const x = left + (1-2*left)*(side === 0 ? depth : side === 1 ? 1 - depth : along);
      const y = top + (1-2*top)*(side === 2 ? depth : side === 3 ? 1 - depth : along);
      const offset = (Math.floor(y * height) * width + Math.floor(x * width)) * 4;
      for (let c = 0; c < 3; c++) colors[i * 3 + c] += rgba[offset + c] / 8;
    }
  }
  return colors;
}

// Sparse luma grid independent of frame resolution. Keep highlights and saturated
// sources intact while attenuating dim edge detail on a dark scene.
export function sceneLight(width:number,height:number,rgba:Uint8Array) {
  let sum=0;
  for(let y=0;y<9;y++)for(let x=0;x<16;x++){
    const i=4*(Math.floor((y+.5)*height/9)*width+Math.floor((x+.5)*width/16));
    sum+=.2126*rgba[i]+.7152*rgba[i+1]+.0722*rgba[i+2];
  }
  return sum/(9*16*255);
}

export function ambientLight(surface: HTMLCanvasElement, video: HTMLCanvasElement, heading:HTMLElement,
  updateInk:(element:HTMLElement,r:number,g:number,b:number)=>void, transport:HTMLCanvasElement) {
  surface.width = cols;
  surface.height = rows;
  const ctx = surface.getContext('2d')!;
  const strip = transport.getContext('2d')!;
  const light = strip.createImageData(segments, 1);
  // Keep the bottom edge spatially aligned with the controls. At each end,
  // blend in the adjacent vertical edge to carry the corner colors around.
  let startU = 0, spanU = 1;
  function paintTransport() {
    for (let i=0; i<segments; i++) {
      const x = Math.max(0,Math.min(segments-1, (startU + spanU*(i+.5)/segments)*segments-.5));
      const index = Math.floor(x);
      const distance = Math.min(index, segments-1-index);
      const weight = .7*Math.max(0,1-distance/5);
      const side = (index<segments/2 ? 1 : 2)*segments-1-distance;
      for (let c=0;c<3;c++) {
        const a = 3*(3*segments+index)+c;
        const bottom = mixed[a]+((mixed[a+3] ?? mixed[a])-mixed[a])*(x-index);
        light.data[i*4+c] = bottom + (mixed[3*side+c]-bottom)*weight;
      }
      light.data[i*4+3]=255;
    }
    strip.putImageData(light,0,0);
  }
  const image = ctx.createImageData(cols, rows);
  const indices = new Uint16Array(cols * rows);
  const neighbors = new Uint16Array(cols * rows);
  const weights = new Float32Array(cols * rows);
  // Three buffers cover current, previous and older samples without per-frame allocations.
  const history = Array.from({length:3}, () => new Float32Array(perimeter * 3));
  let cursor = 0;
  const gain = new Float32Array(cols * rows);
  let previous: Float32Array | undefined, older: Float32Array | undefined;
  let next = 0, last = 0, luminance = 0;

  // Sample the actual video where it overlaps the title, the halo elsewhere.
  const points: {frame:number; halo:number}[]=[];
  let sampleWidth=video.width,sampleHeight=video.height;
  let latest:Uint8Array|undefined;
  const mixed = new Float32Array(perimeter * 3);
  function project() {
    for (let i = 0; i < indices.length; i++) {
      for (let c = 0; c < 3; c++) {
        const a = mixed[indices[i]+c], b = mixed[neighbors[i]+c];
        image.data[4*i+c] = (a + (b-a)*weights[i]) * gain[i];
      }
      image.data[4*i+3] = 255;
    }
    if (!previous || !latest) return;
    ctx.putImageData(image, 0, 0);
    paintTransport();
    if (!points.length) return;
    const rgb=[0,0,0];
    for (const {frame,halo} of points) {
      for (let c=0;c<3;c++) rgb[c]+=frame>=0 ? latest[frame+c] : image.data[halo+c];
    }
    updateInk(heading,rgb[0]/points.length,rgb[1]/points.length,rgb[2]/points.length);
  }

  function resize() {
    const area = surface.getBoundingClientRect(), box = video.getBoundingClientRect();
    if (!area.width || !area.height) return;
    // Use a centered virtual viewport in the library and compact player.
    const visible = box.width && box.height;
    const scale = visible ? Math.min(box.width/video.width, box.height/video.height) : 0;
    const cx = visible ? box.left + box.width/2 - area.left : area.width/2;
    const cy = visible ? box.top + box.height/2 - area.top : area.height/2;
    const w = scale ? video.width*scale/2 : area.width*.35;
    const h = scale ? video.height*scale/2 : area.height*.35;
    const bar = transport.parentElement!.getBoundingClientRect();
    // Project the same rays onto the floating bar as onto the surrounding halo.
    const extent = w*Math.max(1,(bar.top+bar.height/2-area.top-cy)/h);
    startU = .5+(bar.left-area.left-cx)/(2*extent);
    spanU = bar.width/(2*extent);
    points.length=0;
    const title=heading.querySelector('h1')!.getBoundingClientRect();
    if (title.width) {
      for (let i=0;i<24;i++) {
        const px=title.left-area.left+title.width*(i%8+.5)/8;
        const py=title.top-area.top+title.height*(Math.floor(i/8)+.5)/3;
        const u=(px-cx+w)/(2*w), v=(py-cy+h)/(2*h);
        const frame=u>=0 && u<1 && v>=0 && v<1
          ? 4*(Math.floor(v*sampleHeight)*sampleWidth+Math.floor(u*sampleWidth)) : -1;
        const halo=4*(Math.floor(py*rows/area.height)*cols+Math.floor(px*cols/area.width));
        points.push({frame,halo});
      }
    }
    for (let i = 0; i < indices.length; i++) {
      const x = ((i%cols+.5)*area.width/cols-cx)/w;
      const y = ((Math.floor(i/cols)+.5)*area.height/rows-cy)/h;
      const vertical = Math.abs(x) > Math.abs(y);
      const side = vertical ? (x < 0 ? 0 : 1) : (y < 0 ? 2 : 3);
      const radius = Math.max(Math.abs(x), Math.abs(y), .001);
      const u = ((vertical ? y : x)/radius + 1)/2;
      // Interpolate through the shared corner into the adjacent strip. The
      // vertical strips run top to bottom, horizontal ones left to right.
      const position = Math.max(0,Math.min(1,u))*segments - .5;
      const start = Math.floor(position);
      const corner = (vertical ? (y < 0 ? 2 : 3) : (x < 0 ? 0 : 1))*segments
        + (side % 2 ? segments-1 : 0);
      indices[i] = 3*(start < 0 ? corner : side*segments + start);
      neighbors[i] = 3*(start+1 >= segments ? corner : side*segments + start+1);
      weights[i] = position - start;
      // Spread, mask start and curve follow the measured Brave profile in docs/lighting.
      const falloff = Math.min(1, Math.max(0, ((radius-1)/1.748-.15)/.85));
      gain[i] = 1 - .8 * falloff ** (5/7);
    }
    project();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(surface);
  observer.observe(transport.parentElement!);
  observer.observe(video);
  observer.observe(heading.querySelector('h1')!);
  return {
    frame(rgba: Uint8Array, resized: boolean,width=video.width,height=video.height) {
      resized ||= width!==sampleWidth || height!==sampleHeight;
      sampleWidth=width;
      sampleHeight=height;
      const now = performance.now();
      if (resized) { latest = undefined; resize(); }
      const scene=sceneLight(width,height,rgba);
      const cut=Math.abs(scene-luminance)>.22;
      if (!resized && !cut && now < next) return;
      luminance=scene;
      // Preserve fractional frame time at 50/60 fps without catching up after a pause.
      const interval = 1000 / 30;
      next = cut || now - next >= interval ? now + interval : next + interval;
      latest=rgba;
      const current = sample(width, height, rgba, history[cursor]);
      cursor = (cursor+1)%history.length;
      let change=0;
      for(let i=0;i<current.length;i+=3){
        const peak=Math.max(current[i],current[i+1],current[i+2])/255;
        const intensity=1-.72*(1-scene)*(1-peak)**2;
        for(let c=i;c<i+3;c++){
          current[c]*=intensity;
          if(previous)change+=Math.abs(previous[c]-current[c]);
        }
      }
      if (cut || resized || now-last>100 || change/current.length>55) previous=older=undefined;
      last = now;
      previous ??= current;
      older ??= current;
      for (let i = 0; i < mixed.length; i++)
        mixed[i] = (5*current[i] + 3*previous[i] + older[i])/9;
      older = previous;
      previous = current;
      project();
    },
    reset() {
      previous = older = undefined;
      next = luminance = 0;
      latest=undefined;
      ctx.clearRect(0, 0, cols, rows);
      strip.clearRect(0, 0, segments, 1);
    },
    dispose() { observer.disconnect(); },
  };
}
