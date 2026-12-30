const fs = require('node:fs');
const {join,isAbsolute} = require('node:path');

function language(code) {
  try { return new Intl.Locale(code).language; } catch { return ''; }
}

function select(tracks,type,saved,preferred) {
  if (type==='sub' && saved===null) return 0;
  const available = tracks.filter(track=>track.type===type);
  if (saved) {
    const matches = available.filter(t=>t.lang===saved.lang || (language(t.lang) && language(t.lang)===language(saved.lang)));
    const best = matches.find(t=>t.id===saved.id && t.title===saved.title)
      ?? matches.find(t=>saved.title && t.title===saved.title)
      ?? matches.find(t=>t.id===saved.id) ?? matches[0];
    if (best) return best.id;
  }
  if (type==='sub' && preferred==='no') return 0;
  const lang = language(preferred);
  if (lang) return available.find(t=>language(t.lang)===lang)?.id;
}

const local = path=>typeof path==='string' && isAbsolute(path);
const limit = 100;
class History {
  constructor(profile,publish) {
    this.file = join(profile,'history.json');
    this.publish = publish;
    this.entries = [];
    this.revision = 0;
    try {
      const rows = JSON.parse(fs.readFileSync(this.file,'utf8'));
      this.entries = rows.filter(row=>local(row?.path) && ['video','audio'].includes(row.kind)
        && Number.isFinite(row.position) && Array.isArray(row.queue) && row.queue.every(local)).slice(0,limit);
    } catch { /* First launch or unreadable profile. */ }
  }
  async notify() {
    const revision = ++this.revision;
    const rows = await Promise.all(this.entries.map(async ({audio,sub,...row})=>{
      const file = await fs.promises.stat(row.queue[0] ?? row.path).catch(()=>null);
      return {...row,missing:!file?.isFile()};
    }));
    if (revision===this.revision) this.publish(rows);
  }
  save() {
    // Flush before Electron tears down the player, replacing the old file atomically.
    try {
      fs.writeFileSync(this.file+'.tmp',JSON.stringify(this.entries),{mode:0o600});
      fs.renameSync(this.file+'.tmp',this.file);
    } catch (err) { console.warn('No se pudo guardar el historial',err.code); }
    this.notify();
  }
  clear() {
    this.current = undefined;
    this.entries = [];
    this.save();
  }
  remove(path,album) {
    const matches = row=>row.path===path && !!row.queue.length===album;
    if (this.current && matches(this.current)) this.current = undefined;
    this.entries = this.entries.filter(row=>!matches(row));
    this.save();
  }
  begin(item,{resume=false,queue=[]}={}) {
    this.confirmed = false;
    if (item.network || !local(item.path)) return;
    this.current = {...item,queue:item.kind==='audio'?queue:[],position:0};
    if (item.kind==='video' && resume) {
      const previous = this.entries.find(row=>row.path===item.path);
      if (previous && previous.position>0 && (!item.duration || previous.position<item.duration)) return previous;
    }
  }
  confirm(state) {
    const entry = this.current;
    if (!entry) return;
    const first = !this.confirmed;
    if (first && !state.paused && !state.position) return;
    if (first) {
      const others = this.entries.filter(row=>entry.queue.length
        ? !row.queue.length || row.album!==entry.album || row.artist!==entry.artist
        : row.queue.length || row.path!==entry.path);
      this.entries = [entry,...others.slice(0,limit-1)];
      this.confirmed = true;
    }
    if (entry.kind==='audio') {
      if (first) this.save();
      return;
    }
    const {tracks,aid,sid,position,duration,paused} = state;
    const changed = (entry.audio?.id??0)!==aid || (entry.sub?.id??0)!==sid || paused!==this.paused;
    entry.position = position;
    entry.duration = duration;
    entry.audio = tracks.find(t=>t.type==='audio' && t.id===aid);
    entry.sub = sid===0 ? null : tracks.find(t=>t.type==='sub' && t.id===sid);
    this.paused = paused;
    if (first || changed || (!paused && Date.now()-this.saved>=5000)) {
      this.saved = Date.now();
      this.save();
    }
  }
  finish(ended=false) {
    if (this.current?.kind==='video') {
      if (ended) this.remove(this.current.path,false);
      else if (this.confirmed) this.save();
    }
    this.current = undefined;
  }
}
module.exports = {History,select};
