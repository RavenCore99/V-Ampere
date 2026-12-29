import {useState} from 'react';
import './feedback.css';

let level = Math.min(100,Math.max(0,Number(localStorage.getItem('amp-feedback') ?? 22) || 0));
let muted = localStorage.getItem('amp-feedback-muted') === 'true';
let context: AudioContext | undefined;
let lastTick = -Infinity;

// One short, damped impulse per gesture. Keep UI gain independent from media volume.
function tap(frequency: number, strength: number) {
  if (muted || !level || !navigator.userActivation.hasBeenActive) return;
  context ??= new AudioContext({latencyHint:'interactive'});
  if (context.state === 'suspended') void context.resume();
  const now = context.currentTime;
  const source = context.createOscillator();
  const gain = context.createGain();
  source.frequency.setValueAtTime(frequency, now);
  source.frequency.exponentialRampToValueAtTime(frequency * .55, now + .035);
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(strength * level / 100, now + .002);
  gain.gain.exponentialRampToValueAtTime(.00001, now + .045);
  source.connect(gain).connect(context.destination);
  source.start(now);
  source.stop(now + .05);
}

export function playSliderFeedback() {
  tap(1250,.07);
}

function feedback(event: Event) {
  if (!(event.target instanceof Element)) return;
  const button = event.target.closest('button:enabled, input[type=checkbox]:enabled');
  if (event.type === 'click') {
    if (button && !button.closest('.feedback-settings')) tap(940,.14);
    return;
  }
  if (performance.now() - lastTick < 85) return;
  if (event.type === 'input') {
    if (!event.target.matches('input[type=range]')) return;
    playSliderFeedback();
  } else {
    if (!button || (event instanceof MouseEvent && event.relatedTarget instanceof Node &&
        button.contains(event.relatedTarget))) return;
    tap(680,.035);
  }
  lastTick = performance.now();
}

const events = ['pointerover','click','input'];
events.forEach(name => document.addEventListener(name,feedback));
if (import.meta.hot) import.meta.hot.dispose(() => {
  events.forEach(name => document.removeEventListener(name,feedback));
  void context?.close();
});

export function FeedbackSettings() {
  const [volume,setVolume] = useState(level);
  const [silent,setSilent] = useState(muted);
  return <div className="feedback-settings">
    <label><input type="checkbox" checked={!silent} onChange={e=>{
      muted = !e.target.checked;
      setSilent(muted);
      localStorage.setItem('amp-feedback-muted',String(muted));
      tap(940,.14);
    }}/> Sonidos de interfaz</label>
    <input type="range" aria-label="Volumen de interfaz" min="0" max="100" value={volume}
      disabled={silent} onChange={e=>{
        level = e.target.valueAsNumber;
        setVolume(level);
        localStorage.setItem('amp-feedback',String(level));
      }}/>
    <output>{volume}%</output>
  </div>;
}
