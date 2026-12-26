'use strict';
// 米、秒，x 沿长库，z 指向观众。转速按球面线速度保存。
const X=1.27,Z=.635,R=.028575,D=R*2,Hz=720,FPS=120,PI=Math.PI,dt=1/Hz;
const {hypot,cos,sin,atan2,abs,sqrt,min,max}=Math;
const clamp=(v,a,b)=>max(a,min(b,v)),wrap=a=>atan2(sin(a),cos(a));
const holes=[[-X-.019,-Z-.019],[0,-Z-.034],[X+.019,-Z-.019],[-X-.019,Z+.019],[0,Z+.034],[X+.019,Z+.019]];
const cushions=[];
for(const sx of [-1,1]){
  for(const sz of [-1,1])cushions.push([[.066*sx,Z*sz],[(X-.092)*sx,Z*sz],[(X-.048)*sx,(Z+.057)*sz],[.055*sx,(Z+.057)*sz]]);
  cushions.push([[X*sx,-Z+.092],[X*sx,Z-.092],[(X+.057)*sx,Z-.048],[(X+.057)*sx,-Z+.048]]);
}
const edges=cushions.flatMap(c=>[0,1,3].map(i=>{
  const [x,z]=c[i],[x1,z1]=c[(i+1)%4],dx=x1-x,dz=z1-z;
  return {x,z,dx,dz,l:dx*dx+dz*dz};
}));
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
    a[id]=ball(id,.635+spacing*row*.866026,(j-row*.5)*spacing);
  }
  return a;
}
const velocity=p=>.13+.0285*p+.00029*p*p;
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
function simulate(start,shot,record=true){
  const balls=start.map(b=>({...b})),w=balls[0];
  const live=balls.filter(b=>b.drop<0),hits=new Set(),frames=[],events=[],pots=[];
  let first=-1, railAfter=false,steps=0,crossed=false;
  Object.assign(w,strike(shot));
  const off=[];let apex=0;
  const save=()=>frames.push(balls.map(({x,z,y,rx,ry,rz,drop,at})=>({x,z,y,rx,ry,rz,drop,at})));
  if(record)save();
  for(let step=1;step<=Hz*20;step++){
    const t=step*dt;let moving=false;
    for(const b of live){
      if(b.drop>=0||!(b.vx||b.vz||b.vy||b.y||b.sx||b.sz||b.sy))continue;
      moving=true;b.x+=b.vx*dt;b.z+=b.vz*dt;if(!b.id&&b.x>-.635&&first<0)crossed=true;
      b.rx+=b.sz*dt/R;b.ry+=b.sy*dt/R;b.rz-=b.sx*dt/R;
      const ux=b.vx-b.sx,uz=b.vz-b.sz,slip=sqrt(ux*ux+uz*uz);
      if(b.y>0||b.vy>0){
        b.y+=dt*(b.vy-4.905*dt);b.vy-=9.81*dt;
        if(!b.id)apex=max(apex,b.y);
        if(b.y<=0){
          const impact=abs(b.vy);b.y=0;b.vy=impact>.53?.33*impact:0;
          const k=min(1/3.5,.145*impact/max(.00001,slip));
          b.vx-=k*ux;b.vz-=k*uz;b.sx+=2.5*k*ux;b.sz+=2.5*k*uz;
          if(record&&impact>.37)events.push({t,k:'land',x:b.x,z:b.z,v:impact});
        }
      }else if(slip>.000001){
        // 台呢动摩擦作用于接触点。实心球 I=2/5 mr²，在无滑动处截断摩擦冲量。
        const k=min(1/3.5,1.96*dt/slip);
        b.vx-=k*ux;b.vz-=k*uz;b.sx+=2.5*k*ux;b.sz+=2.5*k*uz;
      }else{
        const speed=sqrt(b.vx*b.vx+b.vz*b.vz);
        const k=speed>0?max(0,1-(.177+.012*speed)*dt/speed):0;
        b.sx=b.vx*=k;b.sz=b.vz*=k;
      }
      b.sy=Math.sign(b.sy)*max(0,abs(b.sy)-dt*(.225+.18*abs(b.sy)));
      if(abs(b.sx)+abs(b.sz)+abs(b.vx)+abs(b.vz)<.001&&abs(b.sy)<.095)b.sy=0;
      if(abs(b.x)<X-R&&abs(b.z)<Z-R)continue;
      if(abs(b.x)>X+.055||abs(b.z)>Z+.055){
        b.drop=6;b.at=t;b.vx=b.vz=b.vy=b.sx=b.sy=b.sz=0;off.push(b.id);continue;
      }
      if(b.y>.036)continue;
      const j=(b.z>=0?3:0)+(b.x<-.6?0:b.x>.6?2:1);
      const [px,pz]=holes[j];
      if(b.y<.013&&hypot(b.x-px,b.z-pz)<(j%3===1?.055:.060)){
        const speed=hypot(b.vx,b.vz);
        b.drop=j;b.at=t;b.vx=b.vz=b.vy=b.sx=b.sy=b.sz=0;pots.push(b.id);
        if(record)events.push({t,k:'drop',id:b.id,x:b.x,z:b.z,v:speed});continue;
      }
      // 库边和袋角按有限线段计算，切向速度和塞量在碰库时交换。
      for(const e of edges){
        const f=clamp(((b.x-e.x)*e.dx+(b.z-e.z)*e.dz)/e.l,0,1);
        const dx=b.x-e.x-e.dx*f,dz=b.z-e.z-e.dz*f,l2=dx*dx+dz*dz;
        if(l2>=R*R||!l2)continue;
        const l=sqrt(l2),nx=dx/l,nz=dz/l,u=b.vx*nx+b.vz*nz;
        b.x+=nx*(R-l);b.z+=nz*(R-l);
        if(u<-.00001){
          const tangent=-nz*b.vx+nx*b.vz+b.sy;
          const jt=clamp(-tangent/3.5,.19*u,-.19*u),bounce=1.86-min(.1,-u*.029);
          b.vx-=nx*u*bounce+nz*jt;b.vz+=-nz*u*bounce+nx*jt;
          b.sy+=2.5*jt;
          const ns=b.sx*nx+b.sz*nz;
          b.sx-=.49*nx*ns;b.sz-=.49*nz*ns;
          if(first>=0){railAfter=true;if(b.id)hits.add(b.id)}
          if(record&&u<-.045)events.push({t,k:'rail',x:b.x,z:b.z,v:-u});
        }
      }
    }
    steps=step;if(!moving)break;
    for(let i=0;i<live.length;i++){
      const a=live[i];if(a.drop>=0)continue;
      for(let j=i+1;j<live.length;j++){
        const b=live[j];if(b.drop>=0||abs(b.x-a.x)>D||abs(b.z-a.z)>D)continue;
        const dx=b.x-a.x,dz=b.z-a.z,dy=b.y-a.y,l2=dx*dx+dz*dz+dy*dy;
        if(l2>D*D||l2<1e-15)continue;
        const l=sqrt(l2),nx=dx/l,nz=dz/l,ny=dy/l,gap=(D-l)*.5;
        a.x-=nx*gap;a.z-=nz*gap;b.x+=nx*gap;b.z+=nz*gap;
        if(dy){a.y=max(0,a.y-ny*gap);b.y=max(0,b.y+ny*gap)}
        const vx=a.vx-b.vx,vz=a.vz-b.vz,closing=vx*nx+vz*nz+(a.vy-b.vy)*ny;
        if(closing>0){
          const normal=closing*.978;
          const slip=nx*vz-vx*nz-a.sy-b.sy;
          const limit=closing*(.017+.033*Math.exp(-abs(slip)*2.7));
          const tang=clamp(slip/7,-limit,limit),ix=nx*normal-nz*tang,iz=nz*normal+nx*tang;
          a.vx-=ix;a.vz-=iz;b.vx+=ix;b.vz+=iz;
          if(ny){
            a.vy-=ny*normal;b.vy+=ny*normal;
            if(!a.y&&a.vy<0)a.vy*=-.24;if(!b.y&&b.vy<0)b.vy*=-.24;
          }
          a.sy+=2.5*tang;b.sy+=2.5*tang;
          if(first<0&&a.id===0)first=b.id;
          if(record&&closing>.045)events.push({t,k:'ball',x:b.x,z:b.z,v:closing});
        }
      }
    }
    if(record&&step%(Hz/FPS)===0)save();
    // 仅剩原地自转时无需让下一位球员等待。
    if(step%24===0&&!live.some(b=>abs(b.vx)+abs(b.vz)+abs(b.sx)+abs(b.sz)+abs(b.vy)+b.y>.001))break;
  }
  for(const b of live)b.vx=b.vz=b.y=b.vy=b.sx=b.sz=b.sy=0;
  if(record)save();
  return {frames,events,first,pots,crossed,apex,off,rails:hits.size,railAfter,duration:max(steps/Hz,...pots.map(id=>balls[id].at+.235))+.1,balls,shot};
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
