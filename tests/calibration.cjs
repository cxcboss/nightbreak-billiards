const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const code=['../game/physics','../game/drills','observations','replay','baseline']
  .map(f=>fs.readFileSync(path.resolve(__dirname,f+'.js'),'utf8')).join('\n');
const {runSample,measureRun,difference,observations,baseline,atFrame,ball,simulate,matchDrills,rollDecel}=
  new Function(code+';return {runSample,measureRun,difference,observations,baseline,atFrame,ball,simulate,matchDrills,rollDecel}')();
const speed=(r,id,a,b)=>{
  const p=atFrame(r,id,a),q=atFrame(r,id,b);
  return Math.hypot(q.x-p.x,q.z-p.z)/((Math.round(b*r.fps/1000)-Math.round(a*r.fps/1000))/r.fps);
};
const near=(v,t,tol)=>assert(Math.abs(v-t)<=tol,v+' vs '+t+' ± '+tol);
const runs=Object.fromEntries(Object.keys(observations).map(k=>[k,runSample(k)]));
test('旧版和新版按同一录像时刻比较球心，坐标为毫米',()=>{
  const rows=[];
  for(const [key,run] of Object.entries(runs)){
    const current=measureRun(key,run);
    for(const [id,points] of Object.entries(observations[key])){
      assert(points.every(([ms],i)=>!i||ms>points[i-1][0]));
      const before=difference(points,baseline[key][id]),after=difference(points,current[id]);
      rows.push([key,id,points.length,...[before.mean,after.mean,before.last,after.last].map(Math.round)].join(' '));
      // 7 号片段结束时球还在动，单列离袋速度与方向，不以停位验收。
      if(key!=='jaw'){
        assert(after.mean<before.mean);
        assert(after.last<55);
      }
    }
  }
  console.log('样本 球号 采样数 旧均差 新均差 旧末差 新末差 (mm)\n'+rows.join('\n'));
});
test('独牙台比球，上球回碰一次短库，下球不触库，独立走位片段复核减速度',()=>{
  const r=runs.lag;
  const rails=r.events.filter(e=>e.k==='rail');
  assert.deepEqual(rails.map(e=>e.id),[0]);near(rails[0].t,4.2,.1);
  near(rollDecel(.35),.0755,.002);
  // 02:58.30 开始的另一杆。只从碰库后已知状态释放，不使用未知的初始击点。
  const b=simulate([{...ball(0,-1.01,.0053),vx:.4224,vz:.1893,sx:.4224,sz:.1893}],null).balls[0];
  assert(Math.hypot(b.x-.294,b.z-.566)<.04);
});
test('长台切 4 号，白球一库、目标球两库，验证滑行速度与碰库时刻',()=>{
  const r=runs.cut;
  assert.equal(r.first,4);
  const rails=r.events.filter(e=>e.k==='rail');
  assert.deepEqual(rails.map(e=>e.id),[4,0,4]);
  rails.forEach((e,i)=>near(e.t,[2.82,3.51,4.05][i],.22));
  near(speed(r,0,250,350),1.052,.03);
  near(speed(r,0,3540,3640),.168,.025);
});
test('中八近球中杆，白球反弹前后速度和库点',()=>{
  const r=runs.rail,e=r.events.find(e=>e.k==='rail');
  assert.equal(r.first,6);assert.equal(e.id,0);
  near(e.x,1.018,.025);near(e.t,2.31,.06);
  near(speed(r,0,100,200),.551,.02);near(speed(r,0,2500,2600),.215,.02);
});
test('独牙台 7 号先后碰两侧库嘴，沿长库回台，复核离袋速度',()=>{
  const r=runs.jaw;
  assert.equal(r.first,7);assert(!r.pots.includes(7));
  const hits=r.events.filter(e=>e.k==='jaw'&&e.id===7);
  assert.equal(hits.length,2);
  near(hits[0].t,.49,.07);near(hits[1].t,.523,.07);
  assert(hits[0].z>.606&&hits[1].x< -1.241);
  const a=atFrame(r,7,650),b=atFrame(r,7,1690);
  near(speed(r,7,650,1690),.791,.06);
  near(Math.atan2(b.z-a.z,b.x-a.x),-.134,.08);
  // 即使球型一样，微调角度后不能沿同一条回放路径运行。
  const s=matchDrills.find(d=>d.key==='jaw');
  const altered=simulate(r.frames[0].map((p,id)=>({...ball(id,p.x,p.z),drop:p.drop})),{...s,angle:s.angle+.0007});
  assert(Math.hypot(b.x-atFrame(altered,7,1690).x,b.z-atFrame(altered,7,1690).z)>.1);
});
