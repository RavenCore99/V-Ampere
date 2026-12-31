import type {ExportRequest,ExportState} from './Export';
import type {Settings} from './Equalizer';

export interface MediaItem {
  path: string;
  title: string;
  artist: string;
  album: string;
  disc?: number;
  track?: number;
  container?: string;
  size?: number;
  kind: 'audio' | 'video';
  duration: number;
  codec: string;
  width: number;
  height: number;
  art?: string;
}

export interface HistoryEntry extends MediaItem {
  position: number;
  missing: boolean;
  queue: string[];
}

export interface Library {
  items: MediaItem[];
  folders: string[];
  scanning: boolean;
}

export interface Playback {
  chapters: {time:number; title:string}[];
  stats?: {sampleRate:number; channels:number; audioRate:number; videoRate:number; fps:number; drops:number};
  network: boolean;
  video: boolean;
  tracks: {type:'audio'|'sub';id:number;lang:string;codec:string;forced:boolean;title:string}[];
  aid:number;
  sid:number;
  audioDelay:number;
  subDelay:number;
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
  texture?:boolean; resized?:boolean;
  width: number;
  height: number;
  rgba: Uint8Array;
}

export type PictureFolder={roots:string[];path:string;parent?:string;entries:{name:string;path?:string;id?:string}[]};
export type Photo = {name:string; bytes:Uint8Array};
export interface Diagnostics {
  mode:string;
  env?:{cpu:string;session:string;screen:{width:number;height:number};scale:number;
    devices:{id:string;driver:string;version:string}[];composition:string;adapter:string};
  route?:{rgbaMode?:'shm'|'pipe';audioMonitor?:'mpv'|'pcm';renderNode?:string;transport?:string;reason:string;software:boolean;decoder:string;source:number[];codec:string;profile:string;pixelFormat:string};
  canvas?:number[];
  stats?:Playback['stats'];
}
interface Desktop {
  performance(action?:string):Promise<Diagnostics>;
  viewport(width:number,height:number):void;
  preview(path:string,seconds:number):Promise<string|undefined>;
  pictures(path?:string,add?:boolean):Promise<PictureFolder|null>;
  picture(id:string):Promise<Photo>;
  pickImage(): void;
  onImage(callback:(photo:Photo)=>void): ()=>void;
  saveImage(name:string,format:string,data:Uint8Array): Promise<boolean>;
  pickExportFiles(): Promise<string[]>;
  pickExportFolder(): Promise<string>;
  startExport(request: ExportRequest): Promise<{ok:boolean;error?:string}>;
  cancelExport(): Promise<void>;
  onExportState(fn:(state: ExportState)=>void): ()=>void;
  onSeeking(fn:()=>void): ()=>void;
  onLevel(fn:(level:number)=>void): ()=>void;
  onPCM(fn:(packet:{time:number; first:boolean; pcm:Int16Array})=>void): ()=>void;
  onEQ(fn:(ok:boolean)=>void): ()=>void;
  artColors(path:string): Promise<Uint8Array|null>;
  equalizer(settings:Settings): void;
  action(name: 'minimize' | 'maximize' | 'close' | 'pin' | 'fullscreen' | 'mini'): void;
  open(folder: boolean): void;
  openNetwork(url: string): Promise<{ok:boolean;error?:string}>;
  saveFrame(): Promise<{ok:boolean;error?:string}>;
  drop(files: File[]): void;
  removeFolder(path: string): void;
  play(path: string, options?: {resume?: boolean; crossfade?:number; queue?: string[]}): void;
  onHistory(callback: (entries: HistoryEntry[]) => void): () => void;
  removeHistory(path: string, album: boolean): void;
  clearHistory(): void;
  languages(audio: string, sub: string): void;
  control(name: 'ack' | 'aid' | 'sid' | 'audioDelay' | 'subDelay' | 'stepAudioDelay' | 'stepSubDelay' | 'frame-step' | 'toggle' | 'stop' | 'seek' | 'volume' | 'mute', value?: number): void;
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
  network:false, video:false,
  chapters:[], tracks:[], aid:0, sid:0, audioDelay:0, subDelay:0,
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
