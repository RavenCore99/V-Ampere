import type {ExportRequest,ExportState} from './Export';
import type {Settings} from './Equalizer';

export interface MediaItem {
  path: string;
  title: string;
  artist: string;
  album: string;
  kind: 'audio' | 'video';
  duration: number;
  codec: string;
  width: number;
  height: number;
  art?: string;
}

export interface Library {
  items: MediaItem[];
  folders: string[];
  scanning: boolean;
}

export interface Playback {
  path: string;
  paused: boolean;
  position: number;
  duration: number;
  volume: number;
  muted: boolean;
  ended: boolean;
  error: string;
  pinned: boolean;
  maximized: boolean;
  fullscreen: boolean;
}

interface Frame {
  width: number;
  height: number;
  rgba: Uint8Array;
}

interface Desktop {
  pickExportFiles(): Promise<string[]>;
  pickExportFolder(): Promise<string>;
  startExport(request: ExportRequest): Promise<{ok:boolean;error?:string}>;
  cancelExport(): Promise<void>;
  onExportState(fn:(state: ExportState)=>void): ()=>void;
  onSeeking(fn:()=>void): ()=>void;
  onPCM(fn:(packet:{time:number; first:boolean; pcm:Int16Array})=>void): ()=>void;
  onEQ(fn:(ok:boolean)=>void): ()=>void;
  artColors(path:string): Promise<Uint8Array|null>;
  equalizer(settings:Settings): void;
  action(name: 'minimize' | 'maximize' | 'close' | 'pin' | 'fullscreen' | 'mini'): void;
  open(folder: boolean): void;
  drop(files: File[]): void;
  removeFolder(path: string): void;
  play(path: string): void;
  control(name: 'toggle' | 'stop' | 'seek' | 'volume' | 'mute', value?: number): void;
  ready(): void;
  onLibrary(callback: (library: Library) => void): () => void;
  onState(callback: (playback: Playback) => void): () => void;
  onFrame(callback: (frame: Frame) => void): () => void;
}

declare global {
  interface Window {
    amp?: Desktop;
  }
}

export const desktop = window.amp;

export const initialPlayback: Playback = {
  path: '', paused: true, position: 0, duration: 0, volume: 100, muted: false,
  ended: false, error: '', pinned: false, maximized: false, fullscreen: false,
};

export function time(seconds: number) {
  const total = Math.trunc(Math.max(0, seconds || 0));
  const hours = Math.trunc(total / 3600);
  const minutes = Math.trunc(total / 60) % 60;
  const rest = String(total % 60).padStart(2, '0');
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${rest}` : `${minutes}:${rest}`;
}

export function basename(path: string) {
  return path.split(/[/\\]/).pop() || path;
}
