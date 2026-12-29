import {useEffect} from 'react';
import {desktop} from './desktop';

interface Actions {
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
      if (key === 'escape') {
        if (actions.panel) actions.closePanel();
        else if (actions.fullscreen) desktop?.action('fullscreen');
        else if (actions.showQueue) actions.closeQueue();
        return;
      }
      if (command && key === 'r') event.preventDefault();
      const globalCommand = command && ['o','f','r','e','l'].includes(key);
      if (actions.panel || (!globalCommand && event.target instanceof HTMLElement &&
          (event.target.matches('input, textarea, select') || event.target.isContentEditable))) return;

      let action: (() => void) | undefined;
      if (key === 'arrowleft' || key === 'arrowright') {
        const seconds = command ? (event.altKey ? 300 : 60) : event.altKey ? 10 : event.shiftKey ? 3 : 5;
        action = () => actions.seek(actions.position + (key === 'arrowleft' ? -seconds : seconds));
      } else if (key === 'arrowup' || key === 'arrowdown') {
        action = () => desktop?.control('volume', Math.max(0, Math.min(100, actions.volume + (key === 'arrowup' ? 5 : -5))));
      } else if (command && !event.altKey) {
        if (key === 'e') action = actions.openEqualizer;
        if (key === 'l') action = actions.toggleQueue;
        if (key === 'r') action = actions.openExport;
        if (key === 'o') action = () => desktop?.open(event.shiftKey);
        if (key === 'f') action = actions.focusSearch;
        if (key === 'q') action = () => desktop?.action('close');
      } else if (!event.altKey && !command) {
        switch (key) {
          case ' ': case 'mediaplaypause': action = actions.toggle; break;
          case 'r': action = actions.toggleShuffle; break;
          case 'l': action = actions.cycleLoop; break;
          case 'f': action = () => desktop?.action('fullscreen'); break;
          case 'm': action = () => desktop?.control('mute'); break;
          case 's': case 'mediastop': action = () => desktop?.control('stop'); break;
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
