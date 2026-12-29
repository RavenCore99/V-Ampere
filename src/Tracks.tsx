import {useEffect, useRef, useState} from 'react';
import {AudioLines, ClosedCaption} from 'lucide-react';
import {desktop, type Playback} from './desktop';

const languages = new Intl.DisplayNames(['es'], {type:'language'});
export function language(code:string) {
  if (!code || code==='und') return 'Sin idioma';
  try { return languages.of(code); } catch { return code; }
}

export function TrackSettings({state}:{state:Playback}) {
  if (!state.tracks.length || state.ended || state.error) return null;
  return <fieldset className="track-settings">
    <legend>Pistas y sincronización</legend>
    {(['audio','sub'] as const).map(type=>{
      const tracks=state.tracks.filter(track=>track.type===type);
      if (!tracks.length) return null;
      const audio=type==='audio';
      const id=audio?'aid':'sid';
      const delay=audio?'audioDelay':'subDelay';
      const label=audio?'Audio':'Subtítulos';
      return <div key={type}>
        <label className="setting-row">{label}
          <select aria-label={label} value={state[id]} onChange={e=>desktop?.control(id,+e.target.value)}>
            {!audio && <option value={0}>Desactivados</option>}
            {tracks.map(t=><option key={t.id} value={t.id}>
              {t.id} · {language(t.lang)} · {t.codec.toUpperCase()}{t.forced?' · Forzados':''}{t.title?' · '+t.title:''}
            </option>)}
          </select>
        </label>
        <label className="setting-row">Desfase
          <input type="range" aria-label={'Desfase de '+label.toLowerCase()} min={-10000} max={10000} step={50}
            disabled={!state[id]} value={Math.round(state[delay]*1000)}
            onChange={e=>desktop?.control(delay,e.target.valueAsNumber/1000)}/>
          <output>{Math.round(state[delay]*1000)} ms</output>
        </label>
      </div>;
    })}
    <small>B · Audio　V · Subtítulos　J/K · Audio ±50 ms　G/H · Subtítulos ±50 ms</small>
  </fieldset>;
}

// Only announce selections confirmed by mpv. Opening a file also populates
// the track list, but that initial selection is not a user gesture.
export function TrackNotice({state}:{state:Playback}) {
  const previous=useRef(state);
  const [notice,setNotice]=useState<{audio:boolean; text:string}>();
  useEffect(()=>{
    const before=previous.current;
    previous.current=state;
    if (state.path!==before.path || !state.path || state.error || state.ended) {
      setNotice(undefined);
      return;
    }
    if (!before.stats || !before.tracks.length) return;
    const audio=before.aid!==state.aid;
    if (audio || before.sid!==state.sid) {
      const track=state.tracks.find(t=>t.type===(audio?'audio':'sub') && t.id===(audio?state.aid:state.sid));
      const label=audio?'Audio':'Subtítulos';
      const detail=track ? [label+' '+track.id,language(track.lang),track.forced?'Forzados':audio?track.codec.toUpperCase():''].filter(Boolean).join(' · ')
        : label+(audio?' desactivado':' desactivados');
      setNotice({audio,text:detail});
    } else if (before.audioDelay!==state.audioDelay || before.subDelay!==state.subDelay) {
      const sound=before.audioDelay!==state.audioDelay;
      const ms=Math.round(1000*(sound?state.audioDelay:state.subDelay));
      setNotice({audio:sound,text:(sound?'Audio':'Subtítulos')+' · '+(ms>0?'+':'')+ms+' ms'});
    }
  },[state]);
  useEffect(()=>{
    if (!notice) return;
    const timer=setTimeout(()=>setNotice(undefined),1900);
    return ()=>clearTimeout(timer);
  },[notice]);
  if (!notice) return null;
  const Icon=notice.audio?AudioLines:ClosedCaption;
  return <div key={notice.text} className="track-notice" role="status" aria-atomic="true">
    <Icon size={24} strokeWidth={1.8} aria-hidden="true"/><span>{notice.text}</span>
  </div>;
}
