// node --test tests/game.cjs
const test=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const src=['physics','match'].map(f=>fs.readFileSync(path.resolve(__dirname,'../game',f+'.js'),'utf8')).join('\n');
const {rack,newGame,ball,simulate,initialAngle,trace,targets,plan,resolve,canPlace,cutAngle,D,X,Z,R,velocity,TABLE,holes,cushions,collide,cueLift,rebound}=new Function(src+';return {rack,newGame,ball,simulate,initialAngle,trace,targets,plan,resolve,canPlace,cutAngle,D,X,Z,R,velocity,TABLE,holes,cushions,collide,cueLift,rebound}')();
function layout(positions){
  return rack(0).map(b=>positions[b.id]?ball(b.id,...positions[b.id]):{...b,drop:0});
}
function trial(positions,opts){return simulate(layout(positions),{angle:0,power:50,...opts})}
test('摆球符合黑八居中和底角异色，开局无球重叠',()=>{
  for(let i=1;i<10;i++){
    let a=rack(i);assert.equal(a.length,16);assert.equal(a[8].z,0);assert.equal(a[1].x,.635);assert.equal(a[7].x,a[15].x);
    for(const o of a)for(const b of a)if(o.id!==b.id)assert(Math.hypot(o.x-b.x,o.z-b.z)>=D);
  }
});
test('同一杆可以重复，试算与播放停位相同',()=>{
  const g=newGame(30),shot={angle:initialAngle(g),power:93,side:0,top:.1};
  const a=simulate(g.balls,shot),b=simulate(g.balls,shot,false);
  assert.equal(a.first,1);assert(a.rails>=4);assert.deepEqual(a.balls,b.balls);assert.equal(a.frames[0][0].x,g.balls[0].x);
  assert.deepEqual(a.balls,simulate(g.balls,shot).balls);
});
test('直球同角度、同力度，低杆拉回，中杆顺走，高杆跟进',()=>{
  const results=[-1,0,1].map(top=>trial([[-.125,.12],[.14,-.02]],{angle:Math.atan2(-.28,.53),power:38,top}));
  for(const r of results)assert.deepEqual(r.pots,[1]);
  const [a,b,c]=results.map(r=>r.balls[0].x);assert(a<.08&&b>.3&&c>b+.35);
});
test('同样低杆加大力度，拉回距离增加',()=>{
  const x=[46,50,54,58,61].map(power=>trial([[-.39,.26],[.14,-.02]],{angle:Math.atan2(-.28,.53),power,top:-1}).balls[0].x);
  assert(x.every((v,i)=>i===0||v<x[i-1]));
});
test('长距离跟进会造成白球跟袋，减小力度可以保留白球',()=>{
  for(const x of [.003,.024]){
    const a=[[x,-.10],[x,.32]];
    assert.deepEqual(trial(a,{angle:Math.PI/2,power:36}).pots,[1,0]);
    assert.deepEqual(trial(a,{angle:Math.PI/2,power:26}).pots,[1]);
  }
  const a=[[-.39,.26],[.14,-.02]],s={angle:Math.atan2(-.28,.53),power:50};
  for(const top of [-1,0])assert.deepEqual(trial(a,{...s,top}).pots,[1]);
  assert.deepEqual(trial(a,{...s,top:1}).pots,[1,0]);
});
test('左右塞的初始偏转和碰库后横移呈镜像',()=>{
  const a=trial([[-.22,0]],{power:51,side:-1}),b=trial([[-.22,0]],{power:51,side:1});
  assert(a.events[0].z>0&&b.events[0].z<0);assert(a.balls[0].z<-.1);assert(Math.abs(a.balls[0].z+b.balls[0].z)<1e-7);
});
test('抬杆加塞产生曲线，母球横向速度变向',()=>{
  const r=trial([[-.4,0]],{tilt:42,power:39,side:.9,top:-.32});
  let coords=r.frames.map(f=>f[0].z);assert(Math.min(...coords)<-.001&&Math.max(...coords)>.04);
});
test('抬杆越过阻挡球，落台后打到远端目标',()=>{
  const positions=[[-.75,.03],[-.23,.03],[.32,.03]];
  assert.equal(trial(positions,{power:83}).first,1);
  const jump=trial(positions,{tilt:49,power:83});assert(jump.apex>D);assert.equal(jump.first,2);assert(jump.events.some(e=>e.k==='land'));
});
test('小偏差改变薄厚与分离角，微调不会被锁定吸回',()=>{
  const s=[[0,0],[.55,0]],a=trial(s,{angle:0,power:35}),b=trial(s,{angle:.002,power:35});
  assert.equal(a.balls[1].z,0);assert(b.balls[1].z<-.01);
});
test('六个袋口都允许正向进球，不穿过库边',()=>{
  for(const x of [-X,0,X])for(const z of [-Z,Z]){
    const r=trial([[0,0]],{angle:Math.atan2(z,x),power:55});assert.deepEqual(r.pots,[0]);
  }
});
test('犯规、分色、连杆、自由球及黑八判定',()=>{
  const g=newGame(7),result=(a,first,pots,rails=5,railAfter=true)=>resolve(a,{balls:a.balls.map(b=>pots.includes(b.id)?{...b,drop:1}:b),first,pots,rails,railAfter,off:[],crossed:true});
  const open=result(g,1,[3]);assert.equal(open.turn,0);assert.deepEqual(open.groups,[0,0]);
  const h=result(open,5,[5]);assert.deepEqual(h.groups,[1,2]);assert.equal(h.turn,0);
  assert.equal(result(h,2,[],0,false).hand,1);assert.equal(result(h,13,[]).hand,1);
  const bad=result(h,1,[0]);assert.equal(bad.hand,1);assert.equal(bad.turn,1);assert.equal(bad.balls[0].drop,-1);
  assert.equal(result(g,1,[0]).hand,2);assert.equal(result(g,1,[8]).balls[8].drop,-1);
  assert.equal(result(g,-1,[],0).shots,0);assert.equal(result(g,-1,[],0).turn,1);
  assert.equal(result(h,8,[8]).winner,1);
  const end=result(h,1,[1,2,4,6,7]);assert.equal(targets(end)[0].id,8);
  assert.equal(result(end,8,[8]).winner,0);assert.equal(result(end,8,[8,0]).winner,1);
  assert.equal(result(end,8,[0]).winner,-1);assert.equal(result(end,8,[0]).hand,1);
});
test('线后自由球、球间距、落袋区摆球限制',()=>{
  const a=rack(3);assert(!canPlace(a,0,.25,0,true));assert(canPlace(a,0,-.9,0,true));assert(!canPlace(a,0,.635,0));assert(!canPlace(a,0,0,-.63));
});
test('压力测试，各档电脑都能独立打完一整局',()=>{
  const random=Math.random;let seed=101;
  Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  try{for(let tier=0;tier<=2;tier++)for(let j=0;j<3;j++){
    let g=newGame(8+tier*5+j);
    for(let i=0;i<160&&g.winner<0;i++){
      const s=plan(g,tier);if(g.hand&&canPlace(g.balls,0,s.wx,s.wz,g.hand===2))g.balls[0]=ball(0,s.wx,s.wz);
      const r=simulate(g.balls,s,false);
      for(const b of r.balls)if(b.drop<0){
        assert(Number.isFinite(b.x+b.z+b.y));assert(Math.abs(b.x)<X+.06&&Math.abs(b.z)<Z+.06);
      }
      g=resolve(g,r);
    }
    assert(g.winner>=0,'未能完赛 '+tier+' '+j);
  }}finally{Math.random=random}
});

test('中式台面、置球点、球径与六个袋口的实体最小间距',()=>{
  const mm=v=>Math.round(v*1e6)/1000;
  assert.deepEqual([2*X,2*Z,TABLE.outerLength,TABLE.outerWidth,TABLE.height,TABLE.railHeight,D].map(mm),
    [2540,1270,2830,1560,840,42,57.15]);
  assert.equal(mm(X-rack()[1].x),635);
  assert.equal(mm(TABLE.ballMass),168);
  assert.equal(X,2*Z);
  assert(Math.abs(2*X/D-44.44444444)<1e-7);
  assert.equal(holes.length,6);
  for(const [x,z] of holes){
    const nearby=cushions.map(c=>c.filter(([u,v])=>Math.hypot(u-x,v-z)<.14)).filter(c=>c.length);
    assert.equal(nearby.length,2);
    const [a,b]=nearby;
    const gap=Math.min(...a.flatMap(([u,v])=>b.map(([s,t])=>Math.hypot(s-u,t-v))));
    assert.equal(mm(gap),x===0?87:84);
  }
});
test('开球线平击满力沿长边回弹四库，随后停在中点前后 20 厘米内',()=>{
  const r=trial([[-.635,0]],{power:100});
  const hits=r.events.filter(e=>e.k==='rail');
  assert.equal(hits.length,4);assert(Math.abs(r.balls[0].x)<.20);
  for(const [i,h] of hits.entries()){
    assert(Math.abs(Math.abs(h.x)-(X-R))<1e-6);
    if(i)assert(h.v<hits[i-1].v);
  }
});
test('换球号不改变同一摆位下的传力、碰库和最终球位',()=>{
  const run=seed=>{
    const g=newGame(seed),r=simulate(g.balls,{angle:initialAngle(g),power:92},false);
    return [r.rails,r.duration,r.balls.map(b=>[b.x,b.z,b.drop]).sort((a,b)=>a[0]-b[0]||a[1]-b[1])];
  };
  const first=run(1);
  for(const seed of [2,7,23,89,100,159,254,1111,1900])assert.deepEqual(run(seed),first);
});
test('碰球时平面动量守恒，切向摩擦和库边均不增加总动能',()=>{
  const energy=b=>b.vx**2+b.vy**2+b.vz**2+.4*(b.sx**2+b.sy**2+b.sz**2);
  for(const side of [-4,-1,0,1,4])for(const top of [-2,0,2])for(const v of [.03,.7,3,8]){
    const a=Object.assign(ball(0,0,0),{vx:v,vz:v*.4,sy:side,sx:top}),b=ball(1,D,0);
    const before=energy(a);
    collide(a,b);
    assert(Math.abs(a.vx+b.vx-v)<1e-10);assert(Math.abs(a.vz+b.vz-v*.4)<1e-10);
    assert(energy(a)+energy(b)<=before+1e-9);
    const prior=energy(b);
    rebound(b,-1,0,false);assert(energy(b)<=prior+1e-10);
  }
});
test('贴库、背后贴球时，杆身能越过障碍且物理抬杆量一致',()=>{
  for(const top of [-1,0,1]){
    const s={angle:0,power:25,top};
    const near=layout([[0,0],[-D-.0001,0]]),edge=layout([[-X+R+.0001,0]]);
    const lift=cueLift(near,s).lift,h=R*top*.47,u=cueLift(edge,s).lift;
    assert((D+.0001)*Math.sin(lift)+h>=R+.006);
    assert((R+.0001)*Math.sin(u)+(R-TABLE.nose)*Math.cos(u)+h>=.006);
    assert(Math.abs(simulate(near,s,false).elevation-lift*180/Math.PI)<1e-10);
  }
});
test('相同直线同一摆位，慢球落袋，快球撞后衬、石板唇边后回台',()=>{
  for(const sign of [-1,1]){
    const at=[[.003,-.1*sign],[.003,.32*sign]],angle=sign*Math.PI/2;
    const slow=trial(at,{angle,power:26}),fast=trial(at,{angle,power:96});
    assert.deepEqual(slow.pots,[1]);assert(slow.events.some(e=>e.k==='drop'&&e.id===1));
    assert.deepEqual(fast.pots,[]);assert.deepEqual(fast.off,[]);
    const events=fast.events.filter(e=>e.id===1).map(e=>e.k);
    assert(events.includes('liner')&&events.includes('lip')&&events.includes('jaw'));
    assert(!events.includes('drop'));
    assert(fast.frames.some(f=>f[1].y<-.002&&Math.abs(f[1].z)>Z));
    assert(Math.abs(fast.balls[1].z)<Z-.1);
    assert.deepEqual(fast.balls,trial(at,{angle,power:96}).balls);
  }
});
test('擦中袋库嘴有双边碰撞，既能涮袋落下，也能弹回台内',()=>{
  const run=power=>trial([[.024,-.10],[.024,.32]],{angle:Math.PI/2,power});
  const slow=run(26),fast=run(92);
  for(const r of [slow,fast]){
    const jaws=r.events.filter(e=>e.id===1&&e.k==='jaw');
    assert(jaws.length>=2);assert(jaws[0].x*jaws[1].x<0);
  }
  assert.deepEqual(slow.pots,[1]);assert.deepEqual(fast.pots,[]);assert.deepEqual(fast.off,[]);
});
test('六袋正入、偏入与擦边扫描，不会把碰袋等同于进球',()=>{
  for(const [x,z] of holes){
    const ax=Math.sign(x),az=Math.sign(z),angle=Math.atan2(az,ax);
    let drop=0,back=0,jaw=0;
    // 双碰对入袋横向偏差非常敏感。保留所有整毫米点，额外扫过四分之一毫米点。
    for(const power of [36,96,100])for(let i=0;i<=34;i+=.25){
      const u=ax*(X-.34)-i*.001*Math.sin(angle),v=az*(Z-.34)+i*.001*Math.cos(angle);
      const r=simulate([ball(0,u,v)],{angle,power});
      assert(r.duration<20);assert.equal(r.off.length,0);
      if(!i)assert.deepEqual(r.pots,[0]);
      if(r.pots.length)drop++;
      else if(r.events.some(e=>e.k==='liner'))back++;
      else if(r.events.some(e=>e.k==='jaw'))jaw++;
    }
    assert(drop&&back&&jaw);
  }
});
test('袋口慢放保留每个物理步，镜头采样频率不影响判定',()=>{
  for(const power of [36,96]){
    const a=layout({0:[.003,-.10],3:[.003,.32],8:[.68,-.41]}),s={angle:Math.PI/2,power};
    const normal=simulate(a,s),detail=simulate(a,s,'detail');
    assert.equal(detail.fps,720);assert.equal(normal.fps,120);
    assert.deepEqual(detail.events,normal.events);assert.deepEqual(detail.balls,normal.balls);
    for(let i=0;i<normal.frames.length-1;i+=7)assert.deepEqual(detail.frames[i*6],normal.frames[i]);
  }
});
