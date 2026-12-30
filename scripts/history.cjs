// Isolated end-to-end test of the native player's confirmed time and track reports.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {join} = require('node:path');
const {tmpdir} = require('node:os');
const {execFileSync} = require('node:child_process');
const {setTimeout:delay} = require('node:timers/promises');
const {History,select} = require('../electron/history.cjs');
const {Player} = require('../electron/player.cjs');

process.env.V_AMPERE_TEST_AUDIO = '1';
const profile = fs.mkdtempSync(join(tmpdir(),'amp-history-'));
const path = join(profile,'Prueba.mkv');
const video = {path,kind:'video',duration:1440};
let player,history,rows;
function launch() {
  history = new History(profile,data=>{rows=data;});
  player = new Player((name,data)=>{
    if (name==='frame') player.control('ack',data.generation);
  },history);
}
async function wait(condition) {
  for (let i=0;i<250;i++) {
    assert.equal(player.state.error,'');
    if (condition(player.state)) return;
    await delay(30);
  }
  throw Error('Timed out: '+condition+' '+JSON.stringify(player.state));
}
async function test() {
  const sub = join(profile,'CC.srt');
  fs.writeFileSync(sub,'1\n00:23:00,000 --> 00:23:03,000\nHola\n');
  execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=s=64x36:d=1440:r=1',
    '-f','lavfi','-i','anullsrc=r=8000:cl=mono:d=1440','-i',sub,
    '-map','0:v','-map','1:a','-map','1:a','-map','2:s','-c:v','ffv1','-c:a','flac',
    '-metadata:s:a:0','language=eng','-metadata:s:a:1','language=jpn',
    '-metadata:s:s:0','language=spa','-c:s','srt',path]);
  launch();
  player.audioLanguage='ja';
  player.subLanguage='es';
  player.play(video);
  await wait(s=>s.aid===2 && s.sid===1 && s.position>0);
  player.control('seek',1380);
  await wait(s=>Math.abs(s.position-1380)<1);
  player.control('toggle');
  await wait(s=>s.paused);
  assert(Math.abs(new History(profile,()=>{}).entries[0].position-1380)<2);
  player.close();

  launch();
  player.audioLanguage='eng';
  player.subLanguage='no';
  player.play(video,{resume:true});
  await wait(s=>s.aid===2 && s.sid===1 && Math.abs(s.position-1380)<2);
  player.control('sid',0);
  await wait(s=>s.sid===0);
  player.close();

  launch();
  const resumed = history.entries[0].position;
  player.subLanguage='spa';
  player.play(video,{resume:true});
  await wait(s=>Math.abs(s.position-resumed)<2 && s.sid===0 && history.confirmed);
  player.control('seek',1439);
  await wait(s=>s.ended);
  assert.equal(history.entries.length,0);
  player.play(video,{resume:true});
  await wait(s=>s.position>0 && s.position<2 && history.confirmed);
  player.close();
  fs.unlinkSync(path);
  await history.notify();
  assert.equal(rows[0].missing,true);
  history.remove(path,false);
  assert.equal(history.entries.length,0);

  const track = {path:join(profile,'one.flac'),kind:'audio',album:'Prueba',artist:'Artista'};
  const queue = [track.path,join(profile,'two.flac')];
  history.begin(track,{queue});
  history.confirm({position:123});
  history.finish();
  history.begin(track);
  history.confirm({position:90});
  history.finish();
  history.begin({network:true,path:'https://example.invalid'});
  history.confirm({});
  history.finish();
  launch();
  assert.deepEqual(history.entries.map(row=>row.queue),[[],queue]);
  assert(history.entries.every(row=>row.position===0));
  history.begin(track);
  history.clear();
  history.confirm({});
  history.finish();
  launch();
  assert.equal(history.entries.length,0);
  assert.equal(select([{type:'audio',id:5,lang:'ja'}],'audio',{id:2,lang:'jpn'},'eng'),5);
  console.log('PASS: 23:00 resume, audio and CC preferences, disabled CC, EOF, missing media, album order, history reset');
}
test().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>{
  player?.close();
  fs.rmSync(profile,{recursive:true,force:true});
});
