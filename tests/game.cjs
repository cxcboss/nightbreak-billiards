// node --test tests/game.cjs
const test=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const src=['physics','match'].map(f=>fs.readFileSync(path.resolve(__dirname,'../game',f+'.js'),'utf8')).join('\n');
const {rack,newGame,ball,simulate,initialAngle,trace,targets,plan,resolve,canPlace,cutAngle,D,X,Z,R,velocity}=new Function(src+';return {rack,newGame,ball,simulate,initialAngle,trace,targets,plan,resolve,canPlace,cutAngle,D,X,Z,R,velocity}')();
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
  const results=[-1,0,1].map(top=>trial([[-.39,.26],[.14,-.02]],{angle:Math.atan2(-.28,.53),power:50,top}));
  for(const r of results)assert.deepEqual(r.pots,[1]);
  const [a,b,c]=results.map(r=>r.balls[0].x);assert(a<.08&&b>.3&&c>b+.35);
});
test('同样低杆加大力度，拉回距离增加',()=>{
  const x=[46,50,54,58,61].map(power=>trial([[-.39,.26],[.14,-.02]],{angle:Math.atan2(-.28,.53),power,top:-1}).balls[0].x);
  assert(x.every((v,i)=>i===0||v<x[i-1]));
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
  for(const x of [-1.27,0,1.27])for(const z of [-.635,.635]){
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
