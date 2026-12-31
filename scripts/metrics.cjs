const fs=require('node:fs');
const {execFileSync}=require('node:child_process');
const hz=Number(execFileSync('getconf',['CLK_TCK']));
function read(path){
  try{return fs.readFileSync(path,'utf8').trim()}catch{return null}
}
function sensors(){
  const result={
    powerProfile:read('/sys/firmware/acpi/platform_profile'),
    governor:read('/sys/devices/system/cpu/cpu0/cpufreq/scaling_governor'),
    energyPreference:read('/sys/devices/system/cpu/cpu0/cpufreq/energy_performance_preference')
  };
  for(const card of fs.readdirSync('/sys/class/drm').filter(c=>/^card\d+$/.test(c))){
    const path='/sys/class/drm/'+card+'/device/';
    if(read(path+'power/runtime_status')!=='active')continue;
    for(const key of ['gpu_busy_percent','mem_info_vram_used'])result[card+'_'+key]=read(path+key);
  }
  for(const hw of fs.readdirSync('/sys/class/hwmon')){
    const path='/sys/class/hwmon/'+hw+'/';
    const name=read(path+'name');
    if(!['k10temp','coretemp','amdgpu'].includes(name))continue;
    if(read(path+'device/power/runtime_status')==='suspended')continue;
    result[hw+'_'+name+'_mC']=read(path+'temp1_input');
    result[hw+'_'+name+'_uW']=read(path+'power1_average');
  }
  return result;
}
function snapshot(app){
  const processes={};
  function add(pid,type){
    const stat=read('/proc/'+pid+'/stat');
    if(!stat)return;
    const fields=stat.slice(stat.lastIndexOf(')')+2).split(' ');
    const name=stat.slice(stat.indexOf('(')+1,stat.lastIndexOf(')'));
    if(!type&&!['player','player-gl','ffmpeg'].includes(name))return;
    processes[pid]={type:type||name,start:fields[19],ticks:+fields[11]+ +fields[12],
      rssKiB:Number(read('/proc/'+pid+'/status')?.match(/VmRSS:\s+(\d+)/)?.[1])||null};
  }
  for(const p of app.getAppMetrics())add(p.pid,p.type);
  for(const pid of read('/proc/self/task/'+process.pid+'/children')?.split(' ')||[]){
    if(pid&&!processes[pid])add(pid);
  }
  return {at:performance.now(),processes,sensors:sensors()};
}
function usage(a,b){
  const seconds=(b.at-a.at)/1000;
  const rows=Object.entries(b.processes).map(([pid,p])=>{
    const prev=a.processes[pid];
    const cpu=prev?.start===p.start?(p.ticks-prev.ticks)/hz/seconds:null;
    return {type:p.type,cpu,rssKiB:p.rssKiB};
  });
  const incomplete=Object.keys(a.processes).some(pid=>!b.processes[pid])||rows.some(p=>p.cpu===null);
  return {seconds,rows,cpu:incomplete?null:rows.reduce((sum,p)=>sum+p.cpu,0),sensors:b.sensors};
}
module.exports={snapshot,usage};
