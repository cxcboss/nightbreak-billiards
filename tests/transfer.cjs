// 跨场次测试与网页图表共享坐标、初始条件和物理引擎。各条轨迹先求均值，再给相同权重。
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const code=['../game/physics','../game/drills','observations','series','replay','baseline','v4']
  .map(f=>fs.readFileSync(path.resolve(__dirname,f+'.js'),'utf8')).join('\n');
const {runSample,measureRun,calibration5,validation5,baseline,difference,matchDrills,ball,rebound,simulate,D}=
  new Function(code+';return {runSample,measureRun,calibration5,validation5,baseline,difference,matchDrills,ball,rebound,simulate,D}')();
const runs=Object.fromEntries([...Object.keys(calibration5),...Object.keys(validation5)].map(key=>[key,runSample(key)]));
for(const [title,group] of [['调参',calibration5],['跨比赛验证',validation5]]){
  test(title+'的坐标与旧版逐帧对齐，逐条报告偏差，限制组内和单条退化',()=>{
    const rows=[];let sumOld=0,sumNew=0;
    for(const [key,series] of Object.entries(group)){
      const current=measureRun(key,runs[key]);
      for(const [id,points] of Object.entries(series)){
        assert.equal(baseline[key][id].length,points.length);
        assert(points.every(([ms],i)=>!i||ms>points[i-1][0]));
        const before=difference(points,baseline[key][id]),after=difference(points,current[id]);
        sumOld+=before.mean;sumNew+=after.mean;
        rows.push([key,id,points.length,...[before.mean,after.mean,before.last,after.last].map(x=>x.toFixed(1))].join(' '));
        assert(after.mean<=before.mean+5,key+' / '+id+' 平均偏差相较 V4 增加超过 5 mm');
      }
    }
    console.log(title+' 样本 球号 点数 V4均差 V5均差 V4末差 V5末差 (mm)\n'+rows.join('\n'));
    assert(sumNew<sumOld);
  });
}
test('高低杆、左右塞和大力角袋从同一出杆输入求解，检查首碰、入袋与白球库序',()=>{
  const shots={high:[13,'zx'],low:[14,'z'],left:[7,'xz'],right:[10,'x'],bank:[9,'xz'],frozen:[5,'x'],rattle:[14,'']};
  for(const [key,[id,rails]] of Object.entries(shots)){
    const r=runs[key],v=r.frames[0].filter(b=>b.drop<0);
    for(const [i,a] of v.entries())for(const b of v.slice(0,i))assert(Math.hypot(a.x-b.x,a.z-b.z)>=D,key+' 球位重叠');
    assert.equal(r.first,id,key);assert.equal(r.pots.includes(id),key!=='rattle',key);
    const railHits=r.events.filter(e=>!e.id&&e.k==='rail').map(e=>Math.abs(e.x)>1.24?'x':'z');
    assert.equal(railHits.join(''),rails,key);
  }
  const low=runs.low,at=t=>low.frames[Math.round(t*low.fps)][0].z;
  assert(at(.16)>at(.05)&&at(.45)<at(.2)&&at(2)<at(0)&&at(2.6)>at(2.14));
  const jaw=runs.rattle.events.find(e=>e.id===14&&e.k==='jaw');
  assert(Math.abs(jaw.t-1.01)<.06);
  // 保留原始估计与单独的输入灵敏度试验，不能事后更改原始成绩。
  const d=matchDrills.find(d=>d.key==='rattle');
  const changed=simulate(runs.rattle.frames[0].map((p,id)=>({...ball(id,p.x,p.z),drop:p.drop})),{...d,angle:d.angle+.12*Math.PI/180});
  assert(changed.events.filter(e=>e.id===14&&e.k==='jaw').length>=2);
});
test('独牙台其他场次的直库次数与碰库先后顺序',()=>{
  for(const [key,times] of Object.entries({linhai:[.36,1.12],returning:[3.55],breakout:[1.39,2.01],pair:[3.93,5.68],slow:[]})){
    const hits=runs[key].events.filter(e=>e.k==='rail');
    assert.equal(hits.length,times.length);
    // 比球在末端缓慢接触，另用球心偏差评估，时间对初速误差格外敏感。
    hits.forEach((e,i)=>assert(Math.abs(e.t-times[i])<(key==='pair'?.65:key==='returning'?.32:.1)));
  }
});
test('直库和库嘴覆盖两侧旋转、擦库和大力，能量不增加，镜像方向一致',()=>{
  const energy=b=>b.vx**2+b.vz**2+.4*(b.sx**2+b.sz**2+b.sy**2);
  for(const jaw of [true,false])for(const u of [.01,.08,.3,.8,2,6])for(const v of [-3,-.3,0,.45,2.6])
    for(const spin of [-4,-.9,0,.9,4])for(const top of [-1,0,1]){
      const a={...ball(0,1.24,.1),vx:u,vz:v,sx:u*top,sz:v*top,sy:spin};
      const b={...a,vz:-v,sz:-v*top,sy:-spin},before=energy(a);
      rebound(a,-1,0,jaw);rebound(b,-1,0,jaw);
      assert(a.vx<0&&Math.abs(a.vx-b.vx)<1e-10&&Math.abs(a.vz+b.vz)<1e-10&&Math.abs(a.sy+b.sy)<1e-10);
      assert(energy(a)<=before+1e-10);
    }
});
