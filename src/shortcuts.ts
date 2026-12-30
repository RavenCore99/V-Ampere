import {useEffect} from 'react';
import {desktop,type Playback} from './desktop';

interface Actions {
  playback: Playback;
  revealCinema(): void;
  stop(): void;
  openInfo(page:'info'|'codecs'): void;
  openSettings(): void;
  openNetwork(): void;
  saveFrame(): void;
  panel: string | null;
  fullscreen: boolean;
  showQueue: boolean;
  position: number;
  volume: number;
  closePanel(): void;
  closeQueue(): void;
  openExport(): void;
  openEqualizer(): void;
  toggleQueue(): void;
  toggleShuffle(): void;
  cycleLoop(): void;
  focusSearch(): void;
  toggle(): void;
  advance(direction: 1 | -1): void;
  seek(position: number): void;
}

export function usePlaybackShortcuts(actions: Actions) {
  useEffect(() => {
    function handle(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing) return;
      const key = event.key.toLowerCase();
      const command = event.ctrlKey || event.metaKey;
      if (actions.panel==='images') return;
      if (key === 'escape') {
        if (actions.panel) actions.closePanel();
        else if (actions.fullscreen) desktop?.action('fullscreen');
        else if (actions.showQueue) actions.closeQueue();
        return;
      }
      if (command && key === 'r') event.preventDefault();
      if (command && !event.altKey && !event.shiftKey && (key==='i' || key==='j') &&
          (!actions.panel || actions.panel==='info' || actions.panel==='codecs')) {
        event.preventDefault();
        actions.openInfo(key==='i'?'info':'codecs');
        return;
      }
      const globalCommand = command && ['o','f','r','e','l','p','n'].includes(key);
      if (actions.panel || (!globalCommand && event.target instanceof HTMLElement &&
          (event.target.matches('input, textarea, select') || event.target.isContentEditable))) return;

      let action: (() => void) | undefined;
      if (key === 'arrowleft' || key === 'arrowright') {
        const seconds = command ? (event.altKey ? 300 : 60) : event.altKey ? 10 : event.shiftKey ? 3 : 5;
        action = () => actions.seek(actions.position + (key === 'arrowleft' ? -seconds : seconds));
      } else if (key === 'arrowup' || key === 'arrowdown') {
        action = () => desktop?.control('volume', Math.max(0, Math.min(100, actions.volume + (key === 'arrowup' ? 5 : -5))));
      } else if (command && !event.altKey) {
        if (key === 'p') action = actions.openSettings;
        if (key === 'n' && !event.shiftKey) action = actions.openNetwork;
        if (key === 'e') action = actions.openEqualizer;
        if (key === 'l') action = actions.toggleQueue;
        if (key === 'r') action = actions.openExport;
        if (key === 'o') action = () => desktop?.open(event.shiftKey);
        if (key === 'f') action = actions.focusSearch;
        if (key === 'q') action = () => desktop?.action('close');
      } else if (!event.altKey && !command) {
        switch (key) {
          case 'b': case 'v': action = () => {
            const id=key==='b'?'aid':'sid';
            const ids=actions.playback.tracks.filter(t=>t.type===(id==='aid'?'audio':'sub')).map(t=>t.id);
            if (!ids.length) return;
            actions.revealCinema();
            if (id==='sid') ids.push(0);
            desktop?.control(id,ids[(ids.indexOf(actions.playback[id])+1)%ids.length]);
          }; break;
          case 'j': case 'k': case 'g': case 'h': action = () => {
            actions.revealCinema();
            const delay=key==='j'||key==='k'?'audioDelay':'subDelay';
            desktop?.control(delay,actions.playback[delay]+(key==='j'||key==='g'?-.05:.05));
          }; break;
          case 'pageup': case 'pagedown': action=()=>{
            const {chapters,position}=actions.playback;
            if(!chapters.length)return;
            const current=chapters.findLastIndex(c=>c.time<=position+.01);
            const index=Math.max(0,Math.min(chapters.length-1,current+(key==='pageup'?-1:1)));
            actions.revealCinema();
            actions.seek(chapters[index].time);
          }; break;
          case 'e': action = () => desktop?.control('frame-step'); break;
          case ' ': case 'mediaplaypause': action = actions.toggle; break;
          case 'r': action = actions.toggleShuffle; break;
          case 'l': action = actions.cycleLoop; break;
          case 'f': action = () => desktop?.action('fullscreen'); break;
          case 'm': action = () => desktop?.control('mute'); break;
          case 's': action = event.shiftKey ? actions.saveFrame : actions.stop; break;
          case 'mediastop': action = actions.stop; break;
          case 'n': case 'mediatracknext': action = () => actions.advance(1); break;
          case 'p': case 'mediatrackprevious': action = () => actions.advance(-1); break;
          case 'home': action = () => actions.seek(0); break;
        }
      }
      if (!action) return;
      event.preventDefault();
      if (!event.repeat || key.startsWith('arrow')) action();
    }
    window.addEventListener('keydown', handle);
    return () => window.removeEventListener('keydown', handle);
  }, [actions]);
}
