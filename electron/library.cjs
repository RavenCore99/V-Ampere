const { execFile, execFileSync } = require('node:child_process');
const fs = require('node:fs');
const { join, basename, extname, isAbsolute, resolve, sep } = require('node:path');
const { promisify } = require('node:util');
const { createHash } = require('node:crypto');
const chokidar = require('chokidar');
const run = promisify(execFile);
const media = /\.(mp[234a]|m4[avb]|flac|wav|wave|aiff?|aac|alac|opus|ogg|oga|ogv|wma|ape|dsf|dff|ac3|mka|mkv|webm|mov|avi|mpg|mpeg|wmv|flv|ts|m2ts|mts|vob|3gp|m4p|av1|hevc|h264|h265|mxf|asf|divx|rmvb|wv|amr|au|caf|dts)$/i;

function defaults(home) {
  const paths = [];
  for (const [key, names] of [['MUSIC',['Music','Música']], ['VIDEOS',['Videos','Vídeos']]]) {
    try {
      const dir = execFileSync('xdg-user-dir', [key], {encoding:'utf8'}).trim();
      if (isAbsolute(dir) && resolve(dir) !== home) paths.push(dir);
    } catch { /* fall back to conventional names */ }
    paths.push(...names.map(name => join(home,name)));
  }
  return [...new Set(paths.filter(p => fs.existsSync(p)))];
}

async function probe(path, cache) {
  const options = {timeout:12000, maxBuffer:1024*1024};
  const {stdout} = await run('ffprobe', ['-v','error','-protocol_whitelist','file,pipe',
    '-show_streams','-show_format','-of','json',path], options);
  const {streams,format} = JSON.parse(stdout);
  const video = streams.find(s => s.codec_type === 'video' && !s.disposition?.attached_pic);
  const stream = video || streams.find(s => s.codec_type === 'audio');
  if (!stream) throw Error('No audio or video');
  const tags = Object.fromEntries(Object.entries(format.tags || {}).map(([k,v])=>[k.toLowerCase(),v]));
  const item = {path, container:format.format_long_name, size:Number(format.size)||0, hasAudio:streams.some(s=>s.codec_type==='audio'), kind: video ? 'video' : 'audio', title:tags.title || basename(path,extname(path)),
    disc:parseInt(tags.disc,10)||1, track:parseInt(tags.track,10)||0,
    artist:tags.artist || '', album:tags.album || '', duration:Number(format.duration) || 0,
    profile:video?.profile,pixelFormat:video?.pix_fmt,rate:video?.avg_frame_rate,
    codec:stream.codec_name || '', width:video?.width || 0, height:video?.height || 0};
  if (video || streams.some(s=>s.disposition?.attached_pic)) {
    const stat = await fs.promises.stat(path);
    const id = createHash('sha256').update(JSON.stringify([path,stat.size,stat.mtimeMs])).digest('hex');
    const thumbnail = join(cache, id+'.jpg');
    try {
      if (!fs.existsSync(thumbnail)) {
        const seek = video && item.duration > 2 ? ['-ss','1'] : [];
        const {stdout:img} = await run('ffmpeg',['-v','error','-nostdin','-protocol_whitelist','file,pipe',
          ...seek,'-i',path,'-map','0:v:0','-frames:v','1','-vf','scale=400:400:force_original_aspect_ratio=decrease',
          '-f','image2pipe','-c:v','mjpeg','pipe:1'], {...options,encoding:'buffer'});
        if (img.length) await fs.promises.writeFile(thumbnail,img);
      }
      if (fs.existsSync(thumbnail)) item.art = 'ampart://cache/'+id+'.jpg';
    } catch { /* artwork is optional */ }
  }
  return item;
}

class Library {
  constructor(app, send, error) {
    this.send = send;
    this.error = error;
    this.cache = join(app.getPath('userData'),'covers');
    fs.mkdirSync(this.cache,{recursive:true});
    this.prefs = join(app.getPath('userData'),'folders.json');
    this.items = new Map();
    this.watchers = new Map();
    this.jobs = new Map();
    this.queue = [];
    this.active = 0;
    this.scans = 0;
    let dirs;
    try { dirs = JSON.parse(fs.readFileSync(this.prefs,'utf8')); } catch {}
    for (const dir of Array.isArray(dirs) ? dirs : defaults(app.getPath('home'))) this.watch(dir);
  }
  notify(now=false) {
    if (!now && this.timer) return;
    clearTimeout(this.timer);
    const publish = () => {
      this.timer = null;
      this.send({items:[...this.items.values()], folders:[...this.watchers.keys()],
        scanning:!!(this.jobs.size || this.scans)});
    };
    if (now) publish();
    else this.timer = setTimeout(publish,180);
  }
  enqueue(path, priority=false) {
    if (!media.test(path) && !priority) return;
    if (this.jobs.has(path)) return this.jobs.get(path).promise;
    const job = {path,...Promise.withResolvers()};
    this.jobs.set(path,job);
    if (priority) this.queue.unshift(job);
    else this.queue.push(job);
    this.pump();
    this.notify();
    return job.promise;
  }
  pump() {
    while (this.active < 3 && this.queue.length) {
      const job = this.queue.shift();
      const {path} = job;
      if (this.jobs.get(path) !== job) continue;
      this.active++;
      probe(path,this.cache).then(item => {
        if (this.jobs.get(path) === job) this.items.set(path,item);
      }).catch(()=>this.items.delete(path)).finally(()=>{
        if (this.jobs.get(path) === job) this.jobs.delete(path);
        job.resolve(this.items.get(path));
        this.active--;
        this.notify();
        this.pump();
      });
    }
  }
  forget(path) {
    this.items.delete(path);
    this.jobs.get(path)?.resolve();
    this.jobs.delete(path);
    this.notify();
  }
  watch(dir) {
    if (this.watchers.has(dir)) return;
    this.scans++;
    const watcher = chokidar.watch(dir,{followSymlinks:false,
      ignored:(p,stat)=>basename(p).startsWith('.') || !!(stat?.isFile() && !media.test(p)),
      awaitWriteFinish:{stabilityThreshold:450,pollInterval:120}});
    this.watchers.set(dir,watcher);
    let scanning = true;
    const finish = () => {
      if (scanning) this.scans--;
      scanning = false;
      this.notify();
    };
    watcher.on('add',p=>this.enqueue(p)).on('change',p=>this.enqueue(p))
      .on('unlink',p=>this.forget(p)).once('ready',finish)
      .on('error',()=>{finish();this.error('No se pudo leer una carpeta de la biblioteca.');});
    watcher.finishScan = finish;
  }
  remove(dir) {
    const watcher = this.watchers.get(dir);
    if (!watcher) return;
    watcher.finishScan();
    watcher.close();
    this.watchers.delete(dir);
    for (const p of [...this.items.keys(),...this.jobs.keys()]) {
      if (p.startsWith(dir+sep) && ![...this.watchers.keys()].some(root=>p.startsWith(root+sep)))
        this.forget(p);
    }
    this.save();
  }
  save() {
    fs.writeFileSync(this.prefs, JSON.stringify([...this.watchers.keys()]));
    this.notify(true);
  }
  async add(paths) {
    const files = [];
    for (const path of paths) {
      if (typeof path !== 'string' || !isAbsolute(path)) continue;
      const stat = await fs.promises.stat(path).catch(()=>null);
      if (stat?.isDirectory()) { this.watch(path); this.save(); }
      else if (stat?.isFile()) files.push(path);
    }
    if (files.length) {
      const first = await this.enqueue(files[0],true);
      for (const path of files.slice(1)) this.enqueue(path,true);
      this.notify(true);
      if (!first) this.error('No se pudo abrir el archivo multimedia.');
      return first;
    }
  }
  close() {
    clearTimeout(this.timer);
    this.queue.length = 0;
    for (const watcher of this.watchers.values()) watcher.close();
  }
}
module.exports = { Library, probe };
