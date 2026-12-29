export function hex(r:number, g:number, b:number) {
  return '#' + [r,g,b].map(v=>Math.max(0,Math.min(255,Math.round(v))).toString(16).padStart(2,'0')).join('');
}

// Interpolate toward black (-1) or white (+1) without changing the hue.
export function tone(color:string,amount:number) {
  const value = parseInt(color.slice(1),16);
  const mix = (v:number) => v*(1-Math.abs(amount)) + 255*Math.max(0,amount);
  return hex(mix(value>>16),mix(value>>8&255),mix(value&255));
}

// NativeImage returns BGRA on Linux. Quantize only for clustering, then
// average the original channels so the palette retains 24-bit precision.
export function palette(pixels?:Uint8Array|null) {
  const bins = new Map<number,number[]>();
  for (let i=0; pixels && i<pixels.length; i+=4) {
    const [b,g,r] = [pixels[i],pixels[i+1],pixels[i+2]];
    const key = (r>>5)*64+(g>>5)*8+(b>>5);
    const bin = bins.get(key) ?? [0,0,0,0];
    bin[0]+=r; bin[1]+=g; bin[2]+=b; bin[3]++;
    bins.set(key,bin);
  }
  const ranked = [...bins.values()].sort((a,b)=>b[3]-a[3]).map(([r,g,b,n])=>[r/n,g/n,b/n]);
  const [r,g,b] = ranked[0] ?? [0,0,242];
  const second = ranked.find(([x,y,z])=> Math.hypot(x-r,y-g,z-b)>90);
  const base = hex(r,g,b);
  const accent = second ? hex(second[0],second[1],second[2]) : tone(base,.42);
  return [base,accent,tone(base,-.55),tone(accent,.2)];
}

// Hysteresis prevents neighboring frames around mid-gray from flipping the text.
export function titleInk(title:HTMLElement, r:number, g:number, b:number) {
  const linear = (v:number) => v<=10 ? v/3294.6 : ((v/255+.055)/1.055)**2.4;
  const y=.2126*linear(r)+.7152*linear(g)+.0722*linear(b);
  const ink=y>(title.dataset.ink==='dark' ? .17 : .205) ? 'dark' : 'light';
  if (title.dataset.ink!==ink) title.dataset.ink=ink;
}
