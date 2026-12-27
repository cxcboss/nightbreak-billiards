'use strict';
// 尺寸用米，时间用秒，质量用千克。中式比赛台标称尺寸、球径和近似材料参数分别列出。
const TABLE=Object.freeze({
  length:2.54,width:1.27,outerLength:2.83,outerWidth:1.56,height:.840,slate:.045,railHeight:.042,
  string:.635,leather:.003,cueLength:1.48,nose:.034,railSlope:.015,
  corner:.084,middle:.087,ballDiameter:.05715,ballMass:.168,
  cueMass:.54,tipRestitution:.73,ballRestitution:.956,railRestitution:.86,
  jawRestitution:.73,cornerJawRestitution:.82,linerRestitution:.36,lipRestitution:.22
});
const X=TABLE.length/2,Z=TABLE.width/2,D=TABLE.ballDiameter,R=D/2,Hz=720,FPS=120,PI=Math.PI,dt=1/Hz;
const {hypot,cos,sin,atan2,abs,sqrt,min,max}=Math;
const clamp=(v,a,b)=>max(a,min(b,v)),wrap=a=>atan2(sin(a),cos(a));
const holes=[],cushions=[],edges=[];
const pocketRadius=j=>(j%3===1?TABLE.middle:TABLE.corner)/2;
const cornerBack=.026,sideBack=.038,linerSetback=.004;
for(const s of [-1,1])for(const u of [-1,0,1])holes.push([u*(X+cornerBack),s*(Z+(u?cornerBack:sideBack))]);
// 圆弧库嘴的最窄间距为角袋 84、中袋 87 毫米，外延和圆角为近似轮廓。
// 每段库边的前缘坐标也用于造型，落袋需要先通过这组实体库嘴。
const bevel=.016,diagonal=(TABLE.corner+2*bevel)/Math.SQRT2-bevel;
function jaw(type){
  const side=type==='middle',c=side?TABLE.middle/2+bevel:diagonal;
  const p=[];
  for(let i=0;i<=6;i++){
    const a=i*PI/(side?12:24);
    p.push([c-bevel*sin(a),bevel*(1-cos(a))]);
  }
  const tip=p.at(-1);
  p.push([side?tip[0]:tip[0]-(.054-tip[1]),.054]);
  return p;
}
function addRail(first,last){
  const front=[...first.slice().reverse(),...last];
  for(let i=1;i<front.length;i++){
    const [x,z]=front[i-1],[endX,endZ]=front[i],dx=endX-x,dz=endZ-z;
    edges.push({x,z,dx,dz,l:dx*dx+dz*dz,jaw:i!==first.length,
      minX:min(x,endX)-R-.021,maxX:max(x,endX)+R+.021,minZ:min(z,endZ)-R-.021,maxZ:max(z,endZ)+R+.021});
  }
  cushions.push(front);
}
for(const u of [-1,1]){
  for(const v of [-1,1])addRail(
    jaw('middle').map(([a,h])=>[u*a,v*(Z+h)]),
    jaw('corner').map(([a,h])=>[u*(X-a),v*(Z+h)]));
  const end=v=>jaw('corner').map(([a,h])=>[u*(X+h),v*(Z-a)]);
  addRail(end(-1),end(1));
}
function ball(id,x,z){
  return {id,x,z,y:0,vy:0,vx:0,vz:0,sx:0,sy:0,sz:0,rx:0,ry:0,rz:0,drop:-1,at:-1};
}
function rack(seed=7){
  // 8 固定在中心，两底角异色。球之间留极小间隙，避免开球时多体穿透。
  const bag=[2,3,4,5,6,9,10,11,12,13,14];
  for(let i=bag.length-1;i>0;i--){
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    const j=seed%(i+1);[bag[i],bag[j]]=[bag[j],bag[i]];
  }
  const a=[ball(0,-.693,.018)];
  for(let row=0,n=0;row<5;row++)for(let j=0;j<=row;j++,n++){
    const id=({0:1,4:8,10:7,14:15})[n]||bag.pop(), spacing=D+.000057;
    a[id]=ball(id,X-TABLE.string+spacing*row*.866026,(j-row*.5)*spacing);
  }
  return a;
}
// 杆头质量与皮头恢复系数共同决定平击球速。大力区留出开球的加速行程。
const cueSpeed=p=>(.13+.0285*p+.00029*p*p+.0000565*max(0,p-62)**3)/1.32;
const velocity=p=>cueSpeed(p)*(1+TABLE.tipRestitution)/(1+TABLE.ballMass/TABLE.cueMass);
// 横向击点引起初始偏转，抬杆使绕竖轴的旋转分解出横向滚动分量。
// 角度指杆尾相对台面的抬高量。接触点限制在杆头能稳定抓住球的范围。
function strike(shot){
  const {angle,power,top=0,side=0,tilt=0,error=0}=shot;
  const theta=tilt*PI/180,overlap=min(1,hypot(top,side));
  const v=velocity(power)/(1+.17*overlap*overlap);
  const a=angle+error,dir=a-side*(.024+.009*overlap*overlap);
  const u=v*cos(theta),s=1.22*v,curve=side*sin(theta);
  return {vx:cos(dir)*u,vz:sin(dir)*u,vy:max(0,v*sin(theta)-.39)*.47,
    sx:s*(cos(a)*top-sin(a)*curve),sz:s*(sin(a)*top+cos(a)*curve),sy:s*side*cos(theta)};
}
// 有效抬杆量也用于绘制球杆，避免库边或背后有球时画面和实际冲量不一致。
function cueLift(a,shot){
  const w=a[0],dx=cos(shot.angle),dz=sin(shot.angle);
  const h=R*(shot.top||0)*.47,q=R*(shot.side||0)*.47;
  const x=w.x-dz*q,z=w.z+dx*q;
  const reach=min(dx>0?(x+X)/dx:dx<0?(x-X)/dx:10,dz>0?(z+Z)/dz:dz<0?(z-Z)/dz:10);
  // 到杆轴的垂直距离必须能容下杆身半径。球杆越靠近握把越粗。
  const shaftRadius=d=>.006+.010*clamp(d/TABLE.cueLength,0,1);
  const clear=(d,y)=>atan2(y-R,d)+Math.asin(clamp((shaftRadius(d)-h)/hypot(d,y-R),-1,1));
  let lift=max((shot.tilt||0)*PI/180,.035,clear(reach,TABLE.nose),clear(reach+TABLE.railSlope,TABLE.railHeight));
  for(const b of a){
    if(!b.id||b.drop>=0)continue;
    const gap=(w.x-b.x)*dx+(w.z-b.z)*dz;
    const lateral=(z-b.z)*dx-(x-b.x)*dz,clearance=R+shaftRadius(gap);
    if(gap>0&&gap<TABLE.cueLength&&abs(lateral)<clearance){
      const height=sqrt(clearance**2-lateral*lateral)-h;
      lift=max(lift,Math.asin(clamp(height/gap,-1,1)));
    }
  }
  lift=min(lift,PI*70/180);
  return {lift,reach};
}
// 比球回程两条轨迹的滚动减速度约 0.075 m/s²。滑动阶段另算，见实测记录。
const rollDecel=speed=>.0737+min(.011,.004*speed);
// 求 ||p+v*t||=radius 的第一个根。在运动方向相背时不产生冲量。
function approach(pv,vv,gap){
  if(pv>=-1e-11)return Infinity;
  if(gap<=0)return 0;
  const disc=pv*pv-vv*gap;
  return disc>0?gap/(-pv+sqrt(disc)):Infinity;
}
function collide(a,b){
  const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,len=sqrt(dx*dx+dy*dy+dz*dz);
  if(len<1e-10)return 0;
  const x=dx/len,y=dy/len,z=dz/len;
  const vx=a.vx-b.vx,vy=a.vy-b.vy,vz=a.vz-b.vz;
  const closing=vx*x+vy*y+vz*z;
  if(closing<=0)return 0;
  // 两球接触面速度含各自自旋，切向冲量受库仑摩擦上限约束。
  const wx=a.sz+b.sz,wy=a.sy+b.sy,wz=-a.sx-b.sx;
  const tx=vx-closing*x+wy*z-wz*y,ty=vy-closing*y+wz*x-wx*z,tz=vz-closing*z+wx*y-wy*x;
  const slip=sqrt(tx*tx+ty*ty+tz*tz);
  const normal=closing*(1+TABLE.ballRestitution)/2,mu=.03+.028*Math.exp(-slip*2.7);
  const f=min(1/7,mu*normal/max(1e-12,slip));
  const ix=x*normal+tx*f,iy=y*normal+ty*f,iz=z*normal+tz*f;
  a.vx-=ix;a.vy-=iy;a.vz-=iz;b.vx+=ix;b.vy+=iy;b.vz+=iz;
  const sx=2.5*f*(x*ty-y*tx),sy=2.5*f*(x*tz-z*tx),sz=2.5*f*(z*ty-y*tz);
  a.sx+=sx;a.sy+=sy;a.sz+=sz;b.sx+=sx;b.sy+=sy;b.sz+=sz;
  if(a.y>=0&&a.y<=1e-8&&a.vy<0)a.vy=0;
  if(b.y>=0&&b.y<=1e-8&&b.vy<0)b.vy=0;
  return closing;
}
function rebound(b,nx,nz,jaw){
  const u=b.vx*nx+b.vz*nz;
  if(u>=0)return 0;
  const tangent=-nz*b.vx+nx*b.vz+b.sy;
  // 直库接触时的摩擦上限按法向总冲量估算。侧旋会改变接触点的滑速和滑动方向。
  // 持续擦滑时平滑降至旧的动摩擦上限。库嘴保留独立响应，不按进袋结果改变冲量。
  const gripRatio=jaw?0:clamp((4-abs(tangent/u))*.5,0,1);
  const limit=-.19*u*(1+TABLE.railRestitution*gripRatio);
  const jt=clamp(-tangent/3.5,-limit,limit);
  // 7 号双碰样本只覆盖角袋。中袋库嘴和两类袋口的后衬不共用这项拟合。
  const jawRestitution=abs(b.x)>X/2?TABLE.cornerJawRestitution:TABLE.jawRestitution;
  const bounce=1+(jaw?jawRestitution-min(.096,-u*.021):TABLE.railRestitution-min(.14,-u*.031));
  b.vx-=nx*u*bounce+nz*jt;b.vz+=-nz*u*bounce+nx*jt;b.sy+=2.5*jt;
  const ns=b.sx*nx+b.sz*nz;
  // 慢速滚入直库时，库鼻摩擦消去大部分法向前旋。保留过多会在回程变成强烈的逆旋。
  // 仅修正滚入分量，保留低杆、侧旋和擦库时的自旋差，避免凭空增加转动能量。
  const rolling=ns*u>0?Math.sign(ns)*min(abs(ns),-u):0;
  // 斜入时沿库的摩擦也会消耗接触面的摩擦余量。这是等效拟合，并非厂商胶边数据。
  const grip=max(0,1-(jt/(.22*u))**2);
  const lost=.49*ns+(jaw?0:.62*grip*rolling*clamp((1+u)/.56,0,1));
  b.sx-=nx*lost;b.sz-=nz*lost;
  return -u;
}
function friction(b){
  const ux=b.vx-b.sx,uz=b.vz-b.sz,slip=sqrt(ux*ux+uz*uz);
  if(slip>.000001){
    // I=2/5 mr²。在接触点达到无滑动时停止施加滑动冲量。
    const f=min(1/3.5,1.962*dt/slip);
    b.vx-=f*ux;b.vz-=f*uz;b.sx+=2.5*f*ux;b.sz+=2.5*f*uz;
  }else{
    const speed=sqrt(b.vx*b.vx+b.vz*b.vz);
    const k=speed>0?max(0,1-rollDecel(speed)*dt/speed):0;
    b.sx=b.vx*=k;b.sz=b.vz*=k;
  }
  b.sy=Math.sign(b.sy)*max(0,abs(b.sy)-dt*min(.41,.17+.07*abs(b.sy)));
}
// 密集球堆会同时接触几个邻球，改用短时弹性接触而非连续的二球碰撞。
function isTightPack(live,a,b){
  if(live.length<4||a.y||b.y)return false;
  const target=a.id?a:b;
  let count=0;
  for(const c of live){
    if(c.drop>=0)continue;
    if(abs(c.x)>X-.06||abs(c.z)>Z-.06)return false;
    if(c!==a&&c!==b&&hypot(c.x-target.x,c.z-target.z)<D+.00055)count++;
  }
  return count>=2;
}
function pressPack(live,duration,start,event){
  const count=Math.ceil(duration/.000005),h=duration/count;
  const impulses=live.map(()=>[0,0]),events=new Map();
  for(let k=0;k<count;k++){
    for(const b of live){b.x+=b.vx*h;b.z+=b.vz*h;b.rx+=b.sz*h/R;b.ry+=b.sy*h/R;b.rz-=b.sx*h/R}
    for(let i=0;i<live.length;i++)for(let j=i+1;j<live.length;j++){
      const a=live[i],b=live[j],x=b.x-a.x,z=b.z-a.z,l2=x*x+z*z;
      if(l2>=D*D||!l2)continue;
      const l=sqrt(l2),depth=D-l,v=((a.vx-b.vx)*x+(a.vz-b.vz)*z)/l;
      // 赫兹接触力正比于形变的 3/2 次方。各个接触点在同一个时刻累加冲量。
      const f=4.4e9*depth*sqrt(depth)*h*max(0,1+.023*v),fx=f*x/l,fz=f*z/l;
      impulses[i][0]-=fx;impulses[i][1]-=fz;impulses[j][0]+=fx;impulses[j][1]+=fz;
      const key=i*16+j;if(!events.has(key))events.set(key,{time:start+k*h,b,s:0});
      events.get(key).s+=f;
    }
    for(let i=0;i<live.length;i++){
      const b=live[i],v=impulses[i];b.vx+=v[0];b.vz+=v[1];v[0]=v[1]=0;
    }
  }
  for(const {s,b,time} of events.values())if(s>.04)event(time,'ball',b,s);
}
// 固定表面上的切向冲量。接触点为球心减 R*n，自旋分量存储为角速度乘以 R。
function surfaceGrip(b,nx,ny,nz,impulse,mu){
  const vx=b.vx-b.sy*nz-b.sx*ny,vy=b.vy+b.sx*nx+b.sz*nz,vz=b.vz-b.sz*ny+b.sy*nx;
  const vn=vx*nx+vy*ny+vz*nz;
  const tx=vx-nx*vn,ty=vy-ny*vn,tz=vz-nz*vn;
  const f=min(1/3.5,mu*impulse/max(1e-12,hypot(tx,ty,tz)));
  b.vx-=f*tx;b.vy-=f*ty;b.vz-=f*tz;
  b.sz+=2.5*f*(ny*tz-nz*ty);b.sy+=2.5*f*(nz*tx-nx*tz);b.sx-=2.5*f*(nx*ty-ny*tx);
}
// 袋口局部的纵剖面。y 是球底离台高度，过石板边缘后允许 y 为负。
// 前半圆是石板唇边，后半圆是带有向下倾角的衬垫。两者的接触法向不同。
const cupIndex=b=>(b.z>=0?3:0)+(b.x<-.6?0:b.x>.6?2:1);
function cupMotion(b,j,period,t,event,remove){
  if(period<=0)return;
  const [x,z]=holes[j],radius=pocketRadius(j);
  const ox=Math.sign(x)*Math.SQRT1_2,oz=Math.sign(z)*(x?Math.SQRT1_2:1);
  const steps=Math.ceil(period/.00010),h=period/steps;
  for(let i=0;i<steps;i++){
    b.x+=h*b.vx;b.z+=h*b.vz;
    const clock=t-period+h*(i+1);
    let dx=b.x-x,dz=b.z-z,d=hypot(dx,dz);
    const ux=dx/max(d,1e-10),uz=dz/max(d,1e-10);
    if(d<radius||b.y>0||b.vy){
      b.y+=h*(b.vy-4.905*h);b.vy-=9.81*h;
    }
    // 球心尚在石板上方时，撞击后衬才有机会回台。衬垫越深法向越向下。
    if(dx*ox+dz*oz>0&&b.y<TABLE.railHeight&&b.y>-R&&d>radius+linerSetback-R){
      const tilt=.12+.2*clamp(-b.y/R,0,1),k=cos(tilt),down=sin(tilt);
      const penetration=d-(radius+linerSetback-R);
      b.x-=ux*penetration;b.z-=uz*penetration;d-=penetration;
      const approach=(b.vx*ux+b.vz*uz)*k+b.vy*down;
      if(approach>0){
        const impulse=(1+TABLE.linerRestitution)*approach;
        b.vx-=impulse*ux*k;b.vz-=impulse*uz*k;b.vy-=impulse*down;
        surfaceGrip(b,-ux*k,-down,-uz*k,impulse,.16);
        if(approach>.06)event(clock,'liner',b,approach);
      }
    }
    if(b.y<0){
      const vertical=R+b.y,lip=max(0,radius-d),l=sqrt(lip*lip+vertical*vertical);
      if(vertical<=0){remove(b,j,clock);return}
      // 滚到袋唇后，重力在球形接触面上的切向分量使慢球继续下坠。
      if(l<R&&l>1e-10){
        const nx=-ux*lip/l,ny=vertical/l,nz=-uz*lip/l;
        b.x+=nx*(R-l);b.z+=nz*(R-l);b.y+=ny*(R-l);
        const vn=b.vx*nx+b.vy*ny+b.vz*nz;
        if(vn<0){
          const impulse=-vn*(vn<-.18?1+TABLE.lipRestitution:1);
          b.vx+=impulse*nx;b.vz+=impulse*nz;b.vy+=impulse*ny;
          surfaceGrip(b,nx,ny,nz,impulse,.20);
          if(vn<-.24)event(clock,'lip',b,-vn);
        }
        if(lip===0&&abs(b.vy)<.05){b.y=0;b.vy=0}
      }
    }
  }
}
// 球越过库嘴后还能落在小邦顶部。只有滚出外沿或停在邦上才算出台。
function landOnRail(b,t,event,remove){
  if(b.y>TABLE.railHeight||b.vy>=0||abs(b.x)<X&&abs(b.z)<Z)return;
  const j=cupIndex(b),[x,z]=holes[j];
  if(hypot(b.x-x,b.z-z)<pocketRadius(j)+linerSetback)return;
  b.y=TABLE.railHeight;
  const impact=-b.vy;
  if(impact<.12){remove(b,6,t);return}
  b.vy=.46*impact;
  surfaceGrip(b,0,1,0,1.46*impact,.18);
  if(impact>.25)event(t,'land',b,impact);
}
function simulate(start,shot,record=true){
  const fps=record==='detail'?Hz:FPS;
  const balls=start.map(b=>({...b})),w=balls[0];
  // 相同台面先按空间位置排序。球号仅用于记分，不能决定碰撞次序。
  const live=balls.filter(b=>b.drop<0).sort((a,b)=>a.x-b.x||a.z-b.z);
  const hits=new Set(),frames=[],events=[],pots=[],off=[];
  let pulseUntil=-1,first=-1,railAfter=false,steps=0,crossed=false,apex=0;
  // 实测片段可以从已知运动状态续算，避免为看不到的出杆虚构杆速和击点。
  const elevation=shot?cueLift(balls,shot).lift*180/PI:0;
  if(shot)Object.assign(w,strike({...shot,tilt:elevation}));
  // 静止球在相邻采样帧共用只读姿态。逐帧渲染的增量另存，求解用球也独立。
  function save(){
    const last=frames[frames.length-1],frame=new Array(balls.length);
    for(let i=0;i<balls.length;i++){
      const {x,z,y,rx,ry,rz,drop,at}=balls[i],prev=last?.[i];
      frame[i]=prev&&x===prev.x&&z===prev.z&&y===prev.y&&rx===prev.rx&&ry===prev.ry&&rz===prev.rz&&drop===prev.drop&&at===prev.at
        ?prev:{x,z,y,rx,ry,rz,drop,at};
    }
    frames.push(frame);
  }
  const nextMoving=new Uint8Array(live.length+1);
  nextMoving[live.length]=live.length;
  const event=(t,k,b,v)=>{if(record)events.push({t,k,id:b.id,x:b.x,z:b.z,v})};
  function remove(b,j,t){
    b.drop=j;b.at=t;if(j!==6)b.y=-R;
    if(j===6)off.push(b.id);else{pots.push(b.id);event(t,'drop',b,hypot(b.vx,b.vz))}
    b.vx=b.vz=b.vy=b.sx=b.sy=b.sz=0;
  }
  if(record)save();
  for(let step=1;step<=Hz*20;step++){
    steps=step;
    let remaining=dt,iterations=0;
    // 每步内继续处理剩余时间，可在同一步内依次发生球堆多次传力、碰库和落袋。
    while(remaining>1e-11){
      const clock=step*dt-remaining;
      if(clock<pulseUntil-1e-10){
        const h=min(remaining,pulseUntil-clock);
        pressPack(live,h,clock,event);
        remaining-=h;continue;
      }
      let time=remaining,one=null,two=null,nx=0,nz=0,jaw=false;
      // 每次碰撞之后重新标记活动球，静止球直接跳过静止邻居。保留原有的接触顺序。
      for(let i=live.length-1;i>=0;i--){
        const b=live[i];
        nextMoving[i]=b.drop<0&&(b.vx||b.vz||b.vy||b.y)?i:nextMoving[i+1];
      }
      for(let i=0;i<live.length;i++){
        const a=live[i];if(a.drop>=0)continue;
        const active=nextMoving[i]===i;
        for(let j=active?i+1:nextMoving[i+1];j<live.length;j=active?j+1:nextMoving[j+1]){
          const b=live[j];if(b.drop>=0)continue;
          const dx=b.x-a.x,dz=b.z-a.z;
          if(abs(dx)>D+.024||abs(dz)>D+.024)continue;
          const dy=b.y-a.y,ux=b.vx-a.vx,uy=b.vy-a.vy,uz=b.vz-a.vz;
          const pv=dx*ux+dy*uy+dz*uz;
          if(pv>=-1e-11)continue;
          const t=approach(pv,ux*ux+uy*uy+uz*uz,dx*dx+dy*dy+dz*dz-D*D);
          if(t<time){time=t;one=a;two=b}
        }
        if(!active||a.y>TABLE.railHeight||(abs(a.x)+abs(a.vx)*time<X-R&&abs(a.z)+abs(a.vz)*time<Z-R))continue;
        const vv=a.vx*a.vx+a.vz*a.vz;
        for(const e of edges){
          if(a.x<e.minX||a.z<e.minZ||a.x>e.maxX||a.z>e.maxZ)continue;
          const px=a.x-e.x,pz=a.z-e.z;
          const k=(px*e.dx+pz*e.dz)/e.l;
          const ox=px-e.dx*k,oz=pz-e.dz*k;
          const vn=ox*a.vx+oz*a.vz;
          if(vn<0){
            const l=sqrt(ox*ox+oz*oz);
            const t=max(0,(R-l)*l/vn);
            const where=k+t*(a.vx*e.dx+a.vz*e.dz)/e.l;
            if(t<time&&where>=0&&where<=1){
              time=t;one=a;two=null;jaw=e.jaw;nx=ox/l;nz=oz/l;
            }
          }
          // 袋角的圆形末端单独求交，允许擦角和弹袋。
          const ex=k<.5?px:px-e.dx,ez=k<.5?pz:pz-e.dz;
          if(abs(ex)>R+.024||abs(ez)>R+.024)continue;
          const t=approach(ex*a.vx+ez*a.vz,vv,ex*ex+ez*ez-R*R);
          if(t<time){
            const ax=ex+t*a.vx,az=ez+t*a.vz,l=hypot(ax,az);
            if(l>0){time=t;one=a;two=null;jaw=e.jaw;nx=ax/l;nz=az/l}
          }
        }
      }
      // 仅防止异常输入使同一瞬间无限重入。
      if(++iterations>96){one=null;time=remaining}
      const t=step*dt-remaining+time;
      for(const b of live){
        if(b.drop>=0)continue;
        if(!(b.vx||b.vz||b.vy||b.y||b.sx||b.sy||b.sz))continue;
        b.rx+=b.sz*time/R;b.ry+=b.sy*time/R;b.rz-=b.sx*time/R;
        const above=b.y>=TABLE.railHeight;
        if(abs(b.z)>Z-.052){
          const j=cupIndex(b),p=holes[j];
          if((b.x-p[0])**2+(b.z-p[1])**2<.069**2){
            cupMotion(b,j,time,t,event,remove);
            if(above&&b.drop<0)landOnRail(b,t,event,remove);
            continue;
          }
        }
        b.x+=b.vx*time;b.z+=b.vz*time;
        if(!b.id&&b.x>TABLE.string-X&&first<0)crossed=true;
        if(b.y>0||b.vy>0){
          b.y+=time*(b.vy-4.905*time);b.vy-=9.81*time;
          if(above)landOnRail(b,t,event,remove);
          if(!b.id)apex=max(apex,b.y);
          if(b.y<=0){
            const impact=abs(b.vy);b.y=0;b.vy=impact>.48?.5*impact:0;
            const ux=b.vx-b.sx,uz=b.vz-b.sz;
            const k=min(1/3.5,.145*impact/max(.00001,hypot(ux,uz)));
            b.vx-=k*ux;b.vz-=k*uz;b.sx+=2.5*k*ux;b.sz+=2.5*k*uz;
            if(impact>.37)event(t,'land',b,impact);
          }
        }
      }
      remaining-=time;
      if(!one)break;
      if(one.drop>=0||two&&two.drop>=0)continue;
      if(two){
        if(first<0&&(!one.id||!two.id)&&isTightPack(live,one,two)){
          first=one.id||two.id;pulseUntil=t+.002;continue;
        }
        const speed=collide(one,two);
        if(speed>0&&first<0&&(!one.id||!two.id))first=one.id||two.id;
        if(speed>.015)event(t,'ball',one,speed);
      }else{
        const u=rebound(one,nx,nz,jaw);
        if(u>0&&first>=0){railAfter=true;if(one.id)hits.add(one.id)}
        if(u>.015)event(t,jaw?'jaw':'rail',one,u);
      }
    }
    let moving=false;
    for(const b of live){
      if(b.drop>=0)continue;
      if(abs(b.x)>TABLE.outerLength/2||abs(b.z)>TABLE.outerWidth/2){remove(b,6,step*dt);continue}
      if(!b.y&&!b.vy&&(b.vx||b.vz||b.sx||b.sz||b.sy))friction(b);
      if(abs(b.vx)+abs(b.vz)+abs(b.sx)+abs(b.sz)+abs(b.vy)+abs(b.y)>.00001)moving=true;
    }
    if(record&&step%(Hz/fps)===0)save();
    if(!moving)break;
  }
  if(record)save();
  for(const b of live)b.vx=b.vz=b.y=b.vy=b.sx=b.sz=b.sy=0;
  return {fps,frames,events,first,pots,crossed,apex,off,rails:hits.size,railAfter,duration:max(steps/Hz,...pots.map(id=>balls[id].at+.235))+.1,balls,shot,elevation};
}
// 沿母球中心线找第一接触点，瞄准辅助与 AI 均以球的实际半径计算。
function trace(a,angle,origin=a[0]){
  const dx=cos(angle),dz=sin(angle),x=origin.x,z=origin.z;
  let t=min(dx>0?(X-R-x)/dx:dx<0?(-X+R-x)/dx:10,dz>0?(Z-R-z)/dz:dz<0?(-Z+R-z)/dz:10),id=-1;
  for(let i=1;i<a.length;i++){
    const b=a[i];if(b.drop>=0)continue;
    const u=b.x-x,v=b.z-z,s=u*dx+v*dz,perp=u*dz-v*dx;
    if(s>0&&perp*perp<D*D){
      const d=max(0,s-sqrt(D*D-perp*perp));if(d<t){t=d;id=i}
    }
  }
  const cx=x+dx*t,cz=z+dz*t;
  return {id,x:cx,z:cz,d:t,nx:id>0?(a[id].x-cx)/D:0,nz:id>0?(a[id].z-cz)/D:0};
}
