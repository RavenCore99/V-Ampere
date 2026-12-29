const assert = require('node:assert/strict');
const {execFile} = require('node:child_process');
const {promisify} = require('node:util');
const fs = require('node:fs/promises');
const {tmpdir} = require('node:os');
const {basename, join} = require('node:path');
const {createExporter} = require('../electron/export.cjs');

const run = promisify(execFile);
async function command(binary, args) {
  const {stdout} = await run(binary, args, {encoding: 'utf8', timeout: 30000});
  return stdout;
}

async function probe(file) {
  return JSON.parse(await command('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', file])).streams;
}

async function main() {
  const work = await fs.mkdtemp(join(tmpdir(), 'v-ampere-export-'));
  try {
    const input = join(work, 'Lote con espacios.mp4');
    const bad = join(work, 'Entrada inválida.mp4');
    const audio = join(work, 'Audio.wav');
    await command('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=320x180:r=24',
      '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000', '-t', '4',
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', input]);
    await command('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', input, '-vn', audio]);
    await fs.writeFile(bad, 'invalid');
    const source = await fs.readFile(input);
    const request = {files: [input], destination: work, format: 'mp4',
      height: 144, videoBitrate: 700, audioBitrate: 96, hardware: false};
    let listener;
    const exporter = createExporter(update => listener?.(update));
    const execute = (override = {}, monitor) => new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        exporter.cancel();
        reject(new Error('Tiempo agotado en la prueba de exportación.'));
      }, 45000);
      listener = update => {
        if (update.status === 'running') monitor?.(update);
        else {
          clearTimeout(timer);
          listener = undefined;
          resolve(update);
        }
      };
      const result = exporter.start({...request, ...override});
      if (!result.ok) {
        clearTimeout(timer);
        reject(new Error(result.error));
        return;
      }
      assert.equal(exporter.start(request).ok, false, 'Rechazar lotes simultáneos');
    });

    assert.equal(exporter.start({...request, files: ['untrusted-relative-path']}).ok, false);
    const codecs = {
      mp4: ['h264', 'aac'],
      mkv: ['h264', 'aac'],
      webm: ['vp9', 'opus'],
      mp3: ['mp3'],
      flac: ['flac'],
      opus: ['opus'],
      wav: ['pcm_s16le'],
    };
    for (const [format, expected] of Object.entries(codecs)) {
      const batch = await execute({format, hardware: format === 'mp4'});
      assert.equal(batch.status, 'done', JSON.stringify(batch));
      assert.equal(batch.files[0].progress, 100);
      const streams = await probe(batch.files[0].output);
      assert.deepEqual(streams.map(stream => stream.codec_name), expected);
      if (expected.length === 2) assert.equal(streams[0].height, 144);
      if (format === 'mp4') {
        assert.equal(basename(batch.files[0].output), 'Lote con espacios (1).mp4');
        assert.deepEqual(await fs.readFile(input), source);
        assert.ok(batch.files[0].encoder, 'Mostrar el codificador elegido en modo automático');
        console.log(`MP4 automático · ${batch.files[0].encoder}`);
      }
    }
    const collision = await execute();
    assert.equal(basename(collision.files[0].output), 'Lote con espacios (2).mp4');

    const partial = await execute({files: [bad, audio, input, input], format: 'opus'});
    assert.equal(partial.status, 'error');
    assert.deepEqual(partial.files.map(file => file.status), ['error', 'done', 'done']);
    assert.ok(partial.files[0].error);
    for (const file of partial.files.slice(1)) assert.equal((await probe(file.output))[0].codec_name, 'opus');

    const cancelled = await execute({format: 'webm', height: 2160, files: [input, bad]}, update => {
      if (update.files[0].progress > 0) exporter.cancel();
    });
    assert.equal(cancelled.status, 'cancelled');
    assert.deepEqual(cancelled.files.map(file => file.status), ['cancelled', 'cancelled']);
    assert.equal((await fs.readdir(work)).some(name => name.startsWith('.v-ampere-')), false);
    assert.equal((await fs.readdir(work)).filter(name => name.endsWith('.webm')).length, 1);
    console.log('7 formatos · escalado · audio · colisiones · lotes con errores · cancelación activa');
  } finally {
    await fs.rm(work, {recursive: true, force: true});
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
