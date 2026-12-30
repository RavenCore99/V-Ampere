const {execFile}=require('node:child_process');
const {promisify}=require('node:util');
const run=promisify(execFile);

// Only the active local video can be queried. Bound both decoder work and retained JPEGs.
module.exports=function previews(player){
  const cache=new Map();
  let current='',job;
  return async(path,seconds)=>{
    const state=player.state;
    if(!state.video||state.network||path!==state.path||!Number.isFinite(seconds)||seconds<0||seconds>state.duration)return;
    if(current!==path){cache.clear();current=path}
    const key=Math.floor(seconds/2)*2;
    if(cache.has(key))return cache.get(key);
    job?.abort();
    const controller=job=new AbortController();
    try{
      const {stdout}=await run('ffmpeg',['-v','error','-nostdin','-protocol_whitelist','file','-threads','1',
        '-ss',String(key),'-i',path,'-map','0:V:0','-frames:v','1','-filter_threads','1',
        '-vf','scale=160:90:force_original_aspect_ratio=decrease','-threads','1','-f','mjpeg','-'],
        {encoding:'buffer',timeout:2000,maxBuffer:65536,signal:controller.signal});
      if(!stdout.length||controller!==job||player.state.path!==path)return;
      if(cache.size>=32)cache.delete(cache.keys().next().value);
      const image='data:image/jpeg;base64,'+stdout.toString('base64');
      cache.set(key,image);
      return image;
    }catch{ /* Time and chapter remain available on unsupported media. */ }
    finally{if(job===controller)job=undefined}
  };
};
