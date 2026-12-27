'use strict';
// 版本对比与自动测试共用。比球片段从回程开始，两球都已滚动。
const lagStart=[[.5138,-.2983,-.57587,.02738],[.4495,.377,-.44491,.00528]];
const runSample=key=>{
  if(typeof rollIn!=='undefined'&&Object.hasOwn(rollIn,key)){
    const balls=rollIn[key].map(([x,z,vx,vz],id)=>({...ball(id,x,z),vx,vz,sx:vx,sz:vz}));
    return simulate(balls,null);
  }
  if(key==='lag'){
    const a=lagStart.map(([x,z,vx,vz],id)=>({...ball(id,x,z),vx,vz,sx:vx,sz:vz}));
    return simulate(a,null);
  }
  const s=matchDrills.find(d=>d.key===key);
  const a=rack().map(b=>s.balls[b.id]?ball(b.id,...s.balls[b.id]):{...b,drop:0});
  return simulate(a,s);
};
function atFrame(sim,id,ms){
  return sim.frames[min(sim.frames.length-1,Math.round(sim.fps*ms/1000))][id];
}
function measureRun(key,sim){
  const result={};
  for(const [id,points] of Object.entries(observations[key])){
    result[id]=points.map(([ms])=>{
      const {x,z}=atFrame(sim,id,ms);
      return [Math.round(x*1000),Math.round(z*1000)];
    });
  }
  return result;
}
function difference(recorded,computed){
  const errors=recorded.map(([,x,z],i)=>hypot(x-computed[i][0],z-computed[i][1]));
  return {errors,last:errors.at(-1),mean:errors.reduce((a,b)=>a+b,0)/errors.length};
}
