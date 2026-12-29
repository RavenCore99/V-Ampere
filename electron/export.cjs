const {spawn} = require('node:child_process');
const fs = require('node:fs/promises');
const {constants} = require('node:fs');
const {basename, extname, isAbsolute, join} = require('node:path');

const formats = {
  mp4: {video: 'libx264', audio: 'aac', faststart: true},
  mkv: {video: 'libx264', audio: 'aac'},
  webm: {video: 'libvpx-vp9', audio: 'libopus'},
  mp3: {audio: 'libmp3lame'},
  flac: {audio: 'flac', lossless: true},
  opus: {audio: 'libopus'},
  wav: {audio: 'pcm_s16le', lossless: true},
};

function integer(value, min, max) {
  return Number.isInteger(value) && value >= min && value <= max;
}

function localPath(value) {
  return typeof value === 'string' && isAbsolute(value) && !value.includes('\0');
}

function valid(request) {
  return request && Object.hasOwn(formats, request.format)
    && localPath(request.destination) && Array.isArray(request.files)
    && request.files.length > 0 && request.files.every(localPath)
    && integer(request.videoBitrate, 100, 50000) && integer(request.audioBitrate, 32, 256)
    && (request.height === 0 || integer(request.height, 144, 2160) && request.height % 2 === 0)
    && typeof request.hardware === 'boolean';
}

function run(job, command, args, onOutput) {
  if (job.cancelled) return Promise.reject(new Error('Cancelado.'));
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true});
    job.child = child;
    let output = '';
    let errors = '';
    let startError;
    child.stdout.setEncoding('utf8').on('data', chunk => {
      if (onOutput) onOutput(chunk);
      else output += chunk;
    });
    child.stderr.setEncoding('utf8').on('data', chunk => {
      errors = (errors + chunk).slice(-4096);
    });
    child.on('error', error => { startError = error; });
    child.on('close', code => {
      job.child = null;
      clearTimeout(job.killTimer);
      if (job.cancelled) reject(new Error('Cancelado.'));
      else if (startError) reject(new Error(`No se pudo iniciar ${command}.`));
      else if (code !== 0) reject(new Error(errors.trim() || `${command} terminó con código ${code}.`));
      else resolve(output);
    });
  });
}

async function acceleration(job, format) {
  const encoders = await run(job, 'ffmpeg', ['-hide_banner', '-encoders']);
  const h264 = format !== 'webm';
  const candidates = [];
  if (h264) candidates.push({codec: 'h264_nvenc'});
  if (process.platform === 'linux') {
    const nodes = await fs.readdir('/dev/dri').catch(() => []);
    for (const node of nodes.filter(name => /^renderD\d+$/.test(name))) {
      const device = join('/dev/dri', node);
      if (await fs.access(device, constants.R_OK | constants.W_OK).then(() => true, () => false)) {
        candidates.push({codec: h264 ? 'h264_vaapi' : 'vp9_vaapi', device});
      }
    }
  }
  if (process.platform === 'win32') {
    if (h264) candidates.push({codec: 'h264_amf'});
    candidates.push({codec: h264 ? 'h264_qsv' : 'vp9_qsv', pixelFormat: 'nv12'});
  }
  if (process.platform === 'darwin' && h264) candidates.push({codec: 'h264_videotoolbox'});
  const available = new Set(encoders.split('\n').map(line => line.trim().split(/\s+/)[1]));
  return candidates.filter(({codec}) => available.has(codec));
}

function transcodeArgs(request, source, media, output, hardware) {
  const profile = formats[request.format];
  const args = ['-hide_banner', '-nostdin', '-loglevel', 'error', '-progress', 'pipe:1', '-nostats'];
  if (hardware?.device) args.push('-vaapi_device', hardware.device);
  args.push('-protocol_whitelist', 'file', '-i', source);

  if (profile.video && media.video) {
    const scale = request.height ? `scale=-2:${request.height}` : 'scale=trunc(iw/2)*2:trunc(ih/2)*2';
    const tail = hardware?.device ? ',format=nv12,hwupload' : '';
    args.push('-map', '0:V:0', '-c:v', hardware?.codec || profile.video, '-vf', scale + tail,
      '-b:v', `${request.videoBitrate}k`);
    if (!hardware?.device) args.push('-pix_fmt', hardware?.pixelFormat || 'yuv420p');
  }
  if (media.audio) {
    args.push('-map', '0:a:0', '-c:a', profile.audio);
    if (!profile.lossless) args.push('-b:a', `${request.audioBitrate}k`);
    if (media.audio.channels > 2 && (profile.audio === 'libmp3lame' || profile.audio === 'libopus')) args.push('-ac', '2');
  }
  if (profile.faststart) args.push('-movflags', '+faststart');
  args.push('-y', output);
  return args;
}

async function publish(job, temporary, destination, source, format) {
  const stem = basename(source, extname(source));
  for (let number = 0; !job.cancelled; number++) {
    const suffix = number ? ` (${number})` : '';
    const target = join(destination, `${stem}${suffix}.${format}`);
    try {
      try { await fs.link(temporary, target); }
      catch (error) {
        if (!['EPERM', 'ENOSYS', 'EOPNOTSUPP', 'EXDEV'].includes(error.code)) throw error;
        await fs.copyFile(temporary, target, constants.COPYFILE_EXCL);
      }
      return target;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
  }
  throw new Error('Cancelado.');
}

function createExporter(emit) {
  let active;
  async function execute(job, request) {
    let temporary;
    let candidates;
    try {
      temporary = await fs.mkdtemp(join(request.destination, '.v-ampere-'));
      if (request.hardware && formats[request.format].video) {
        candidates = await acceleration(job, request.format);
      }
      for (const entry of job.state.files) {
        if (job.cancelled) break;
        Object.assign(entry, {status: 'running'});
        notify(job);
        try {
          if (!(await fs.stat(entry.path)).isFile()) throw new Error('La ruta no es un archivo.');
          const raw = await run(job, 'ffprobe', ['-hide_banner', '-v', 'error', '-protocol_whitelist', 'file',
            '-show_entries', 'stream=codec_type,channels:stream_disposition=attached_pic:format=duration', '-of', 'json', entry.path]);
          const probe = JSON.parse(raw);
          const media = {
            video: probe.streams?.some(stream => stream.codec_type === 'video' && !stream.disposition?.attached_pic),
            audio: probe.streams?.find(stream => stream.codec_type === 'audio'),
          };
          if (!media.audio && !(media.video && formats[request.format].video)) {
            throw new Error('El archivo carece de una pista compatible con este formato.');
          }
          const output = join(temporary, `output.${request.format}`);
          const duration = Number(probe.format?.duration);
          const encode = async hardware => {
            let buffer = '';
            await run(job, 'ffmpeg', transcodeArgs(request, entry.path, media, output, hardware), chunk => {
              const lines = (buffer + chunk).split('\n');
              buffer = lines.pop();
              for (const line of lines) {
                if (!line.startsWith('out_time_us=') || !(duration > 0)) continue;
                const elapsed = Number(line.slice('out_time_us='.length)) / 1e6;
                const progress = Math.min(99, Math.floor(elapsed / duration * 100));
                if (progress > entry.progress) {
                  entry.progress = progress;
                  notify(job);
                }
              }
            });
          };
          let hardware;
          if (media.video && candidates) {
            for (const candidate of [...candidates]) {
              try {
                await encode(candidate);
                hardware = candidate;
                break;
              } catch (error) {
                if (job.cancelled) throw error;
                candidates.splice(candidates.indexOf(candidate), 1);
                entry.progress = 0;
                notify(job);
              }
            }
            entry.encoder = hardware?.codec || 'CPU (GPU no disponible)';
          }
          if (!hardware) await encode();
          entry.output = await publish(job, output, request.destination, entry.path, request.format);
          await fs.unlink(output);
          Object.assign(entry, {status: 'done', progress: 100});
        } catch (error) {
          if (!job.cancelled) Object.assign(entry, {status: 'error', error: error.message});
        }
        notify(job);
      }
    } catch (error) {
      if (!job.cancelled) job.state.error = error.message;
    } finally {
      if (temporary) {
        try { await fs.rm(temporary, {recursive: true, force: true}); }
        catch (error) { job.state.error ||= error.message; }
      }
      for (const entry of job.state.files) {
        if (entry.status === 'pending' || entry.status === 'running') {
          entry.status = job.cancelled ? 'cancelled' : 'error';
          entry.error = job.state.error;
        }
      }
      job.state.status = job.cancelled ? 'cancelled'
        : job.state.error || job.state.files.some(entry => entry.status === 'error') ? 'error' : 'done';
      active = null;
      notify(job);
    }
  }

  function notify(job) {
    emit(structuredClone(job.state));
  }

  return {
    get running() { return Boolean(active); },
    start(request) {
      if (active) return {ok: false, error: 'Ya hay una conversión en curso.'};
      if (!valid(request)) return {ok: false, error: 'Revisa el lote, la carpeta y el perfil de salida.'};
      const files = [...new Set(request.files)].map(path => ({path, status: 'pending', progress: 0}));
      const job = {state: {status: 'running', files}, cancelled: false, child: null};
      active = job;
      job.done = Promise.resolve().then(() => execute(job, request));
      notify(job);
      return {ok: true};
    },
    cancel() {
      const job = active;
      if (!job || job.cancelled) return job?.done;
      job.cancelled = true;
      const child = job.child;
      if (child) {
        child.kill();
        job.killTimer = setTimeout(() => child.kill('SIGKILL'), 2000);
        job.killTimer.unref();
      }
      return job.done;
    },
  };
}

module.exports = {createExporter};
