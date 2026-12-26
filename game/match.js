'use strict';
const family=id=>id<=0||id===8?0:id<8?1:2;
const groupName=['开放球局','全色','花色'];
const newGame=(seed,turn=0)=>({seed,turn,balls:rack(seed),groups:[0,0],hand:0,shots:0,winner:-1,run:0,reason:'',last:[]});
function targets(g,player=g.turn){
  const team=g.groups[player];
  const list=g.balls.filter(b=>b.id&&b.id!==8&&b.drop<0&&(!team||family(b.id)===team));
  return list.length?list:[g.balls[8]];
}
function canPlace(balls,id,x,z,behind=false){
  return Number.isFinite(x)&&Number.isFinite(z)&&abs(x)<=X-R&&abs(z)<=Z-R&&(!behind||x<=TABLE.string-X)
    &&!holes.some(([px,pz])=>hypot(x-px,z-pz)<.075)
    &&!balls.some(b=>b.id!==id&&b.drop<0&&hypot(b.x-x,b.z-z)<D+.00008);
}
function spot(balls,id,behind=false){
  for(let n=0;n<40;n++)for(const sign of [1,-1]){
    const x=(id?X-TABLE.string:-.715)+n*D*1.01*sign;
    if(canPlace(balls,id,x,0,behind)){balls[id]=ball(id,x,0);return}
  }
  for(let z=-.5;z<.6;z+=.075)for(let x=-1.2;x<1.2;x+=.075)if(canPlace(balls,id,x,z,behind)){balls[id]=ball(id,x,z);return}
}
function resolve(g,r){
  const p=g.turn,q=1-p,opener=g.shots===0,legal=targets(g).map(b=>b.id);
  const {first,pots,rails,railAfter}=r, scored=pots.filter(id=>id>0&&id!==8);
  const n={...g,shots:g.shots+1,balls:r.balls.map(b=>({...b})),groups:g.groups.slice(),last:pots,reason:'',hand:0,run:0};
  let foul='',keep=false;
  if(opener&&(!pots.some(id=>id>0)&&rails<4||first<1)){
    return {...newGame(g.seed+1,q),reason:'开球无效，换人重新开球'};
  }
  for(const id of r.off)if(id)spot(n.balls,id);
  if(r.off.length)foul='球飞出台面';
  else if(pots.includes(0))foul='白球落袋';
  else if(first<1)foul='未碰到目标球';
  else if(!opener&&!legal.includes(first))foul=first===8?'提前碰到黑 8':'先碰了对方的球';
  else if(g.hand===2&&g.balls[first].x<TABLE.string-X&&!r.crossed)foul='未越过开球线';
  else if(!pots.length&&!railAfter)foul='碰球后没有球碰库';
  if(pots.includes(8)||r.off.includes(8)){
    if(opener)spot(n.balls,8);
    else{
      const win=!foul&&legal[0]===8;
      n.winner=win?p:q;n.reason=win?'清台，黑 8 入袋':legal[0]!==8?'提前打进黑 8':foul+'，黑 8 同时入袋';
      return n;
    }
  }
  if(foul){
    n.hand=opener?2:1;n.turn=q;n.reason=foul;
    spot(n.balls,0,n.hand===2);return n;
  }
  if(opener){
    keep=pots.length>0;n.reason=pots.includes(8)?'开球进黑 8，已复位':keep?'开球有进球，继续击球':'开球完成，换人';
  }else if(!g.groups[p]){
    const f=family(first)||family(scored[0]);
    keep=scored.some(id=>family(id)===f);
    if(keep){n.groups[p]=f;n.groups[q]=3-f;n.reason='分组确定，继续打'+groupName[f]}
    else n.reason='换人击球';
  }else{
    keep=scored.some(id=>family(id)===g.groups[p]);
    n.reason=keep?'进球，继续击球':scored.length?'打进对方的球，换人':'换人击球';
  }
  n.turn=keep?p:q;n.run=keep?g.run+scored.length:0;
  if(n.run>1)n.reason='连进 '+n.run+' 球';
  return n;
}
function clearPath(balls,x,z,tx,tz,skip){
  const dx=tx-x,dz=tz-z,l=dx*dx+dz*dz;
  if(!l)return false;
  for(const b of balls){
    if(!b.id||b.id===skip||b.drop>=0)continue;
    const t=clamp(((b.x-x)*dx+(b.z-z)*dz)/l,0,1);
    if((x+dx*t-b.x)**2+(z+dz*t-b.z)**2<D*D*1.002)return false;
  }
  return true;
}
function pocketLine(b,j){
  const [x,z]=holes[j],mx=Math.sign(x),mz=Math.sign(z);
  // 薄切时瞄袋口内沿，避免擦上袋角。
  const dx=x-b.x-(cornerBack+.012)*mx,dz=z-b.z-(mx?cornerBack+.012:sideBack-.008)*mz,d=hypot(dx,dz);
  return {ux:dx/d,uz:dz/d,d,x:b.x+dx,z:b.z+dz};
}
function cutAngle(w,b,j){
  const {ux,uz}=pocketLine(b,j);
  return atan2(b.z-w.z-D*uz,b.x-w.x-D*ux);
}
function looks(g,allowPlace=false){
  const list=[],a=g.balls,w=a[0];
  for(const b of targets(g)){
    if(g.hand===2&&b.x<TABLE.string-X)continue;
    for(let j=0;j<6;j++){
      const {ux,uz,d,x,z}=pocketLine(b,j);
      if((j%3===1&&abs(uz)<.43)||!clearPath(a,b.x,b.z,x,z,b.id))continue;
      const cx=b.x-ux*D,cz=b.z-uz*D;
      if(abs(cx)>X-R||abs(cz)>Z-R)continue;
      let wx=w.x,wz=w.z;
      if(allowPlace&&g.hand){
        for(const dist of [.31,.19,.095,.56,.93,1.3,1.73]){
          const ax=cx-ux*dist,az=cz-uz*dist;
          if(canPlace(a,0,ax,az,g.hand===2)){wx=ax;wz=az;break}
        }
      }
      const l=hypot(cx-wx,cz-wz),angle=atan2(cz-wz,cx-wx),dot=ux*cos(angle)+uz*sin(angle);
      if(dot<.22||!clearPath(a,wx,wz,cx,cz,b.id))continue;
      list.push({angle,id:b.id,j,l,dist:d,dot,wx,wz,score:dot*2.8-l*.54-d*.98-abs(ux*uz)*-.09});
    }
  }
  return list.sort((a,b)=>b.score-a.score);
}
const toBall=(w,b)=>atan2(b.z-w.z,b.x-w.x);
function initialAngle(g){
  const a=g.balls, w=a[0];
  if(!g.shots&&a[1].drop<0)return toBall(w,a[1]);
  const easy=looks(g)[0];
  const best=easy?a[easy.id]:targets(g).sort((b,c)=>hypot(w.x-b.x,w.z-b.z)-hypot(w.x-c.x,w.z-c.z))[0];
  return toBall(w,best);
}
// AI 用几何筛走被挡住的球线，再试打不同力度。所有实际出杆共用 simulate。
function plan(g,tier){
  const rng=(n)=>n*(Math.random()+Math.random()-1);
  if(g.shots===0)return {angle:initialAngle(g)+rng(.005),power:92+rng(7),side:0,top:.05};
  const options=looks(g,true), a=g.balls, w=a[0],valid=targets(g).map(b=>b.id);
  let best=null,bestScore=-Infinity;
  const assess=(shot,score)=>{
    const clone=g.hand?[ball(0,shot.wx,shot.wz),...a.slice(1)]:a;
    const r=simulate(clone,shot,false);
    if(r.pots.includes(0)||!valid.includes(r.first)||(!r.pots.length&&!r.railAfter))score-=12;
    if(r.pots.includes(8)&&!valid.includes(8))score-=100;
    const count=r.pots.filter(i=>valid.includes(i)).length;
    score+=count*6;
    if(count&&tier>0&&!r.pots.includes(8)){
      const next=resolve(g,r);
      if(next.turn===g.turn)score+=(looks(next)[0]?.score??-1)*.55;
    }
    if(score>bestScore){bestScore=score;best=shot}
  };
  for(const c of options.slice(0,[1,3,5][tier])){
    const {angle,l,dist,dot,wx,wz}=c;
    const p=clamp(21+8*l+10*dist+23*(1/dot-1),24,69);
    const correction=clamp((cos(angle)*(a[c.id].z-wz)-sin(angle)*(a[c.id].x-wx))*.018/max(.08,l),-.004,.004);
    for(const [adjust,top] of [[0,.06],[8,-.62],[-6,.42]].slice(0,tier+1))
      assess({angle:angle+correction,top,power:p+adjust,side:0,wx,wz},c.score);
  }
  if(bestScore<0){
    const shots=[];
    for(const id of valid){
      const b=a[id],base=toBall(w,b),l=hypot(b.x-w.x,b.z-w.z);
      for(const off of [0,.52,-.52,.79,-.79]){
        const angle=base+Math.asin(clamp(D*off/l,-1,1));
        if(trace(a,angle).id===id)shots.push({angle,l,off});
      }
    }
    if(!shots.length){
      for(const id of valid){
        const {x,z}=a[id];
        for(const s of [-1,1])for(const [tx,tz] of [[2*(X-R)*s-x,z],[x,2*(Z-R)*s-z]]){
          const angle=atan2(tz-w.z,tx-w.x);if(trace(a,angle).id<0)shots.push({angle,l:2,off:0});
        }
      }
    }
    for(const {angle,l,off} of shots.sort((a,b)=>a.l-b.l).slice(0,7))
      assess({angle,power:clamp(33+l*8+rng(12),30,66),top:-.1,side:0,wx:w.x,wz:w.z},-l*.2+abs(off)*.1);
  }
  if(!best)best={angle:initialAngle(g),power:42,top:0,side:0,wx:w.x,wz:w.z};
  best.angle+=rng([.019,.0072,.0013][tier]);best.power=clamp(best.power+rng([7,4,1.5][tier]),5,100);
  return best;
}
