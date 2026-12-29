// Project narrow strips of the decoded frame onto a small, CSS-scaled surface.
// Keep the video canvas untouched and never read pixels back from the GPU.
const cols = 96, rows = 60, segments = 64;
const perimeter = 4 * segments;

// Skip encoded cinema bars only when opposite edges are both near-black.
// A completely dark frame still projects black.
export function sample(width: number, height: number, rgba: Uint8Array) {
  function border(vertical:boolean) {
    const size = vertical ? width : height;
    const step = Math.max(1,Math.floor(size/180));
    for (let depth=0; depth<size*.24; depth+=step) {
      for (let j=1; j<16; j++) {
        const x=vertical ? depth : Math.floor(width*j/16);
        const y=vertical ? Math.floor(height*j/16) : depth;
        const a=4*(y*width+x), b=rgba.length-4-a;
        if (Math.max(rgba[a],rgba[a+1],rgba[a+2],rgba[b],rgba[b+1],rgba[b+2])>18)
          return depth/size;
      }
    }
    return 0;
  }
  const left=border(true), top=border(false);
  const colors = new Float32Array(perimeter * 3);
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

export function ambientLight(surface: HTMLCanvasElement, video: HTMLCanvasElement) {
  surface.width = cols;
  surface.height = rows;
  const ctx = surface.getContext('2d')!;
  const image = ctx.createImageData(cols, rows);
  const indices = new Uint16Array(cols * rows);
  const gain = new Float32Array(cols * rows);
  let previous: Float32Array | undefined, older: Float32Array | undefined;
  let next = 0, last = 0;

  const mixed = new Float32Array(perimeter * 3);
  function project() {
    for (let i = 0; i < indices.length; i++) {
      for (let c = 0; c < 3; c++) image.data[4*i+c] = mixed[indices[i]+c] * gain[i];
      image.data[4*i+3] = 255;
    }
    if (previous) ctx.putImageData(image, 0, 0);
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
    for (let i = 0; i < indices.length; i++) {
      const x = ((i%cols+.5)*area.width/cols-cx)/w;
      const y = ((Math.floor(i/cols)+.5)*area.height/rows-cy)/h;
      const vertical = Math.abs(x) > Math.abs(y);
      const side = vertical ? (x < 0 ? 0 : 1) : (y < 0 ? 2 : 3);
      const radius = Math.max(Math.abs(x), Math.abs(y), .001);
      const u = ((vertical ? y : x)/radius + 1)/2;
      indices[i] = 3*(side*segments + Math.min(segments-1, Math.floor(u*segments)));
      // Spread, mask start and curve follow the measured Brave profile in docs/lighting.
      const falloff = Math.min(1, Math.max(0, ((radius-1)/1.748-.15)/.85));
      gain[i] = 1 - .8 * falloff ** (5/7);
    }
    project();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(surface);
  observer.observe(video);
  return {
    frame(rgba: Uint8Array, resized: boolean) {
      const now = performance.now();
      if (resized) resize();
      if (!resized && now < next) return;
      // Preserve fractional frame time at 50/60 fps without catching up after a pause.
      const interval = 1000 / 30;
      next = now - next >= interval ? now + interval : next + interval;
      const current = sample(video.width, video.height, rgba);
      if (now - last > 100) previous = older = undefined;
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
      next = 0;
      ctx.clearRect(0, 0, cols, rows);
    },
    dispose() { observer.disconnect(); },
  };
}
