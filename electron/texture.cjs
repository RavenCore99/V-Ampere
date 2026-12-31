const fs=require('node:fs');
const {sharedTexture}=require('electron');
const bridge=require('../node_modules/.v-ampere/descriptor.node');

function transport(web,node){
  if(!/^\/dev\/dri\/renderD\d+$/.test(node)||!sharedTexture?.importSharedTexture)return;
  const [socket,peer]=bridge.pair();
  let timer,closed=false;
  return {
    node,peer,
    close(){
      clearTimeout(timer);
      closed=true;
      fs.closeSync(socket);
    },
    async send(width,height,header,rgba,generation,ack,fail){
      let imported,fd=-1;
      const error=e=>{
        if(closed)return;
        console.warn('Texture transport:',e.message);
        fail();
      };
      try{
        const stride=header.readUInt32LE(8),offset=header.readUInt32LE(12);
        const modifier=header.readBigUInt64LE(16).toString();
        const pixelFormat=header.readUInt32LE(24)?'rgba':'bgra';
        if(stride<width*4 || stride>65536)throw Error('Invalid pitch');
        fd=bridge.receive(socket);
        if(fd<0)throw Error('Missing DMA-BUF');
        const nativePixmap={modifier,supportsZeroCopyWebGpuImport:false,
          planes:[{stride,offset,size:height*stride,fd}]};
        timer=setTimeout(()=>error(Error('GPU release timeout')),2000);
        imported=sharedTexture.importSharedTexture({
          textureInfo:{codedSize:{width,height},pixelFormat,handle:{nativePixmap}},
          allReferencesReleased(){
            clearTimeout(timer);
            if(!closed)ack();
          }
        });
        await sharedTexture.sendSharedTexture({frame:web.mainFrame,importedSharedTexture:imported},
          {width,height,generation,rgba,benchmark:process.env.AMP_BENCH==='1'});
      }catch(e){error(e)}
      finally{
        imported?.release();
        if(fd>=0)fs.closeSync(fd);
      }
    }
  };
}
module.exports={transport};
