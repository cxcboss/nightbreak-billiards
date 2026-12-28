'use strict';
const view=$('table'),renderer=new T.WebGLRenderer({canvas:view,antialias:true,powerPreference:'high-performance',alpha:false});
const scene=new T.Scene(),perspective=new T.PerspectiveCamera(33,1,.012,42);
scene.background=new T.Color(0x05090a);
const overhead=new T.OrthographicCamera(-1,1,1,-1,.01,20);
let camera=perspective;
const vec=(x,y,z)=>new T.Vector3(x,y,z);
const paint=(color,shininess=32,specular=0x383736)=>new T.MeshPhongMaterial({color,shininess,specular,side:T.DoubleSide});
const flat=(color,alpha=1)=>new T.MeshBasicMaterial({color,transparent:alpha<1,opacity:alpha,depthWrite:alpha===1,side:T.DoubleSide});
function mesh(geometry,mat,x=0,y=0,z=0,parent=scene){
  const o=new T.Mesh(geometry,mat);o.position.set(x,y,z);parent.add(o);return o;
}
function box(w,h,d,mat,x,y,z,parent){return mesh(new T.BoxGeometry(w,h,d),mat,x,y,z,parent)}
function horizontal(geo,mat,x,y,z,parent){
  const o=mesh(geo,mat,x,y,z,parent);o.rotation.x=-PI/2;return o;
}
function plate(shape,y,h,mat,bevel=.002){
  const g=new T.ExtrudeGeometry(shape,{depth:h,bevelEnabled:!!bevel,bevelThickness:bevel,bevelSize:bevel,bevelSegments:3,curveSegments:12});
  return horizontal(g,mat,0,y,0);
}
function rect(w,h,r){
  const s=new T.Shape();s.moveTo(-w+r,-h);s.lineTo(w-r,-h);s.quadraticCurveTo(w,-h,w,-h+r);s.lineTo(w,h-r);
  s.quadraticCurveTo(w,h,w-r,h);s.lineTo(-w+r,h);s.quadraticCurveTo(-w,h,-w,h-r);s.lineTo(-w,-h+r);s.quadraticCurveTo(-w,-h,-w+r,-h);
  return s;
}
function perforate(shape,extra=0){
  holes.forEach(([x,z],j)=>{
    const p=new T.Path();p.absarc(x,-z,pocketRadius(j)+extra,0,PI*2,true);shape.holes.push(p);
  });
  return shape;
}
const room=mesh(new T.CylinderGeometry(5.4,5.4,4.3,96,1,true),new T.MeshBasicMaterial({map:roomMap(),side:T.BackSide}),0,.49,0);
const brass=paint(0xba894b,65,0xffdaa0),shiny=paint(0xffe2a3,80),ebony=paint(0x151310,54),rubber=paint(0x191818,16,0x181819);
const wood=material(timberShader,{across:{value:0},floorMode:{value:0}}),endWood=material(timberShader,{across:{value:1},floorMode:{value:0}});
const clothColor={value:vec(.076,.443,.343)};
const cloth=material(feltShader,{rail:{value:0},tint:clothColor}),bumper=material(feltShader,{rail:{value:1},tint:clothColor});
const floor=horizontal(new T.PlaneGeometry(30,30),material(timberShader,{across:{value:0},floorMode:{value:1}}),0,TABLE.railHeight-TABLE.height,0);
const hemi=new T.HemisphereLight(0xfff9e7,0x705e51,1.27);scene.add(hemi);
const keyLight=new T.DirectionalLight(0xffebce,2.12);keyLight.position.set(-1.4,3,1.4);scene.add(keyLight);
const fill=new T.DirectionalLight(0xdaf5ff,.81);fill.position.set(1.1,1.6,-1.2);scene.add(fill);
const outerX=TABLE.outerLength/2,outerZ=TABLE.outerWidth/2,H=TABLE.railHeight;
plate(rect(outerX-.028,outerZ-.028,.09),-.249,.112,ebony,.01);
for(const [h,m,off] of [[-.127,brass,0],[-.122,wood,0],[-.052,brass,.001],[-.046,ebony,.003],[-.025,brass,.005]]){
  plate(perforate(rect(outerX-.01+off,outerZ-.01+off,.104),.004),h,m===wood?.07:m===ebony?.021:.004,m);
}
plate(perforate(rect(outerX-.002,outerZ-.002,.105),.002),-TABLE.slate,TABLE.slate-.0025,rubber,.002);
horizontal(new T.ShapeGeometry(perforate(rect(outerX-.002,outerZ-.002,.104)),40),cloth,0,0,0);
const leather=paint(0x251d1c,16,0x2f2523),lining=paint(0x090707,8,0x100e0c);
holes.forEach(([x,z],j)=>{
  const r=pocketRadius(j),inside=r+linerSetback;
  mesh(new T.CylinderGeometry(r,r*.87,.138,56,1,true),lining,x,-.069,z);
  horizontal(new T.CircleGeometry(r,48),flat(0x030403),x,-.118,z);
  horizontal(new T.RingGeometry(r,r+.0014,56),flat(0x182420),x,.00032,z);
  // 开口在库嘴之间。后衬内壁、皮革和外箍不伸进落球通道。
  const center=x?atan2(Math.sign(z),Math.sign(x)):Math.sign(z)*PI/2;
  const span=PI/2+.035;
  for(const [inner,outer,high,m] of [[inside,inside+TABLE.leather,H,leather],
    [inside+TABLE.leather,inside+.022,H-.0006,rubber],[inside+.015,inside+.017,H,brass]]){
    const shape=new T.Shape();shape.absarc(x,-z,outer,-center-span,-center+span,false);
    shape.absarc(x,-z,inner,-center+span,-center-span,true);shape.closePath();
    plate(shape,0,high,m,0);
  }
});
for(const c of cushions){
  const s=new T.Shape(c.map(([x,z])=>new T.Vector2(x,-z)));s.closePath();
  // 胶边内沿约在球心上方，向小邦顶部退让。避免把整面 42 毫米高的直墙挡在母球前。
  const nose=TABLE.nose;
  plate(s,.0001,nose-.0001,bumper,0);
  const cap=plate(s,nose,H-nose,bumper,0),p=cap.geometry.attributes.position;
  const m=c.length/2,long=abs(c[m-1][0]-c[m][0])>.5;
  const dir=Math.sign(c[m-1][long?1:0]);
  for(let i=0;i<p.count;i++){
    if(p.getZ(i)<.0001)continue;
    const offset=long?abs(p.getY(i))-Z:abs(p.getX(i))-X;
    const inset=TABLE.railSlope*clamp(1-offset/.054,0,1);
    if(long)p.setY(i,p.getY(i)-dir*inset);else p.setX(i,p.getX(i)+dir*inset);
  }
  cap.geometry.computeVertexNormals();
}
for(const sign of [-1,1]){
  const z=sign*(Z+.0995);
  for(const half of [-1,1]){
    const x=half*.64;
    plate(rect(.568,.0415,.006),.003,H-.006,wood,.003).position.set(x,.003,z);
    for(const off of [-.036,.035])box(1.126,.0005,.0018,brass,x,H+.0002,z+sign*off);
    for(let j=1;j<=3;j++)box(.011,.0005,.011,shiny,half*X*j/4,H+.0003,z).rotation.y=PI/4;
  }
  const x=sign*(X+.0995);
  plate(rect(.0415,.55,.005),.003,H-.006,endWood,.003).position.set(x,.003,0);
  for(const off of [-.036,.035])box(.0018,.0005,1.091,brass,x+sign*off,H+.0002,0);
  for(let j=-1;j<2;j++)box(.011,.0005,.011,shiny,x,H+.0003,j*Z*.5).rotation.y=PI/4;
  for(const sz of [-1,1]){
    const s=new T.Shape();
    const path=[[1.21,.778],[1.21,.691],[1.241,.691],[1.266,.722],[1.324,.722],[1.361,.686],[1.361,.622],[1.326,.588],[1.326,.552],[1.413,.552],[1.413,.676]];
    s.moveTo(path[0][0]*sign,-sz*path[0][1]);for(const [u,v] of path.slice(1))s.lineTo(u*sign,-sz*v);
    s.quadraticCurveTo(1.413*sign,-sz*.778,1.31*sign,-sz*.778);s.closePath();
    plate(s,.002,H-.004,brass,.002);
    for(const [a,b] of [[1.228,.747],[1.39,.57],[1.366,.732]])horizontal(new T.CircleGeometry(.0033,12),ebony,sign*a,H+.0006,sz*b);
  }
  box(.14,H,.043,brass,0,H/2,sign*(outerZ-.022));
  box(.113,H+.0002,.038,rubber,0,H/2,sign*(outerZ-.022));
}
// 球台固定部件共用世界空间材质。烘焙刚体变换后合并同材质几何，保留所有三角形与法线。
function batchTable(){
  const groups=new Map();
  for(const part of scene.children){
    if(!part.isMesh||part.material.transparent||part===room||part===floor)continue;
    if(!groups.has(part.material))groups.set(part.material,[]);
    groups.get(part.material).push(part);
  }
  for(const [mat,parts] of groups){
    if(parts.length<2)continue;
    const merged=new T.BufferGeometry();
    const geos=parts.map(p=>{
      p.updateMatrix();scene.remove(p);
      return (p.geometry.index?p.geometry.toNonIndexed():p.geometry).applyMatrix4(p.matrix);
    });
    for(const name of ['position','normal','uv']){
      const size=geos[0].attributes[name].itemSize;
      const values=new Float32Array(geos.reduce((sum,g)=>sum+g.attributes[name].array.length,0));
      let offset=0;
      for(const g of geos){const src=g.attributes[name].array;values.set(src,offset);offset+=src.length}
      merged.setAttribute(name,new geos[0].attributes[name].constructor(values,size));
    }
    mesh(merged,mat);
  }
}
batchTable();
// 开球线和置球点
const baulk=box(.0013,.00008,2*Z,flat(0xd5edd7,.22),TABLE.string-X,.0002,0);
const badge=box(.078,.001,.026,brass,-1.374,H+.0007,0);badge.rotation.y=PI/2;
const print=document.createElement('canvas');print.width=512;print.height=128;
const pc=print.getContext('2d');pc.fillStyle='#47361e';pc.font='bold 94px "Songti SC","Noto Serif CJK SC",serif';pc.textAlign='center';pc.textBaseline='middle';pc.fillText('七圣台球',256,64);
horizontal(new T.PlaneGeometry(.075,.021),new T.MeshBasicMaterial({map:new T.CanvasTexture(print),transparent:true}),-1.374,H+.0014,0).rotation.z=PI/2;
function chalk(x,z){
  const c=new T.Group();scene.add(c);c.position.set(x,H,z);c.rotation.y=.2;
  const wrapper=paint(0x15312e),powder=paint(0x5994ae,3,0x0);
  box(.023,.022,.023,wrapper,0,.011,0,c);box(.0231,.004,.0231,brass,0,.009,0,c);
  box(.0226,.003,.0226,powder,0,.0225,0,c);
  horizontal(new T.CircleGeometry(.0075,32),flat(0x255975),0,.0241,0,c);
}
chalk(-.492,-.739);
const inkMap=numberAtlas(),ballGeo=new T.SphereGeometry(R,64,40);
const shadowGeo=new T.PlaneGeometry(.147,.147);
const shade=new T.MeshBasicMaterial({map:shadowMap(),transparent:true,depthWrite:false,color:0x111719});
const pieces=Array.from({length:16},(_,i)=>{
  const m=material(sphereShader,{id:{value:i},visibility:{value:1},color:{value:new T.Color(colors[i>8?i-8:i]).convertLinearToSRGB()},marks:{value:inkMap}});
  m.side=T.FrontSide;
  const sphere=mesh(ballGeo,m);const shadow=horizontal(shadowGeo,shade.clone(),0,.00041,0);
  shadow.renderOrder=1;
  return {sphere,shadow};
});
const rod=new T.Group();scene.add(rod);
function shaft(len,r1,r2,x,m){
  const a=mesh(new T.CylinderGeometry(r1,r2,len,32),m.clone(),x+len/2,0,0,rod);
  a.rotation.z=PI/2;return a;
}
const maple=paint(0xe4bd83,34),ferrule=paint(0xfff5d7),lacquer=paint(0x451c0e,72),wrapMat=paint(0x171513,14);
shaft(.004,.0054,.0059,0,paint(0x306785));shaft(.015,.0059,.006,.004,ferrule);
shaft(.754,.006,.0106,.019,maple);shaft(.325,.0106,.014,.773,lacquer);shaft(.316,.014,.0154,1.098,wrapMat);shaft(TABLE.cueLength-1.414,.0154,.0158,1.414,ebony);
for(const t of [.771,.782,.802,.899,1.061,1.084,1.42,1.467])shaft(.004,.011+(t-.77)*.007,.011+(t-.77)*.007,t,brass);
const rodShadow=horizontal(new T.PlaneGeometry(1.4,.019),flat(0x041812,.11),0,.00045,0);
function cuePose(w,angle,top,side,back,tilt=0){
  const dx=cos(angle),dz=sin(angle),q=R*side*.47;
  const h=R*top*.47,{lift,reach}=cueLift(g.balls,{angle,top,side,tilt});
  const contact=sqrt(R*R-q*q-h*h);
  const lenTip=max(contact+back,(.006-R-h*cos(lift))/sin(lift));
  const y=R+h*cos(lift)+lenTip*sin(lift),offset=lenTip*cos(lift)-h*sin(lift);
  rod.position.set(w.x-dx*offset-dz*q,y,w.z-dz*offset+dx*q);
  rod.quaternion.setFromUnitVectors(vec(1,0,0),vec(-dx*cos(lift),sin(lift),-dz*cos(lift)));
  // 投影到白球中心附近时，只让球杆变淡，仍保留真实障碍球的位置。
  const axis=vec(-dx*cos(lift),sin(lift),-dz*cos(lift));
  const eye=camera.isOrthographicCamera?vec(0,1,0):camera.position.clone().sub(vec(w.x,R,w.z)).normalize();
  const rel=rod.position.clone().sub(vec(w.x,R,w.z));
  const projected=axis.addScaledVector(eye,-eye.dot(axis));
  rel.addScaledVector(eye,-eye.dot(rel));
  const k=clamp(-projected.dot(rel)/max(1e-9,projected.lengthSq()),0,TABLE.cueLength);
  const separation=rel.addScaledVector(projected,k).length();
  const alpha=.14+.86*clamp((separation-.005)/.004,0,1);
  for(const o of rod.children){
    o.material.opacity=alpha;
    o.material.transparent=alpha<1;o.material.depthWrite=alpha===1;
  }
  const len=max(.001,min(TABLE.cueLength*cos(lift),reach-offset));
  rodShadow.material.opacity=.11*cos(lift)**4;
  rodShadow.scale.x=len/1.4;rodShadow.position.set(rod.position.x-dx*len/2,.0005,rod.position.z-dz*len/2);
  rodShadow.rotation.z=-angle;
}
const lines=new T.Group();scene.add(lines);
const trail=(color,alpha)=>box(1,.0004,.0025,flat(color,alpha),0,0,0,lines);
const aimLine=trail(0xfff9dc,.71),outLine=trail(0xfad694,.83),deflect=trail(0xfff9ed,.51);
const ring=(size,color,alpha)=>horizontal(new T.RingGeometry(size-.0023,size,80),flat(color,alpha),0,.001,0,lines);
const ghost=ring(R,0xfffae2,.94),freeRing=ring(.051,0xffce78,.9),targetRing=ring(.038,0xffe7a2,.79);
function segment(line,x,z,tx,tz){
  line.visible=true;line.position.set((x+tx)/2,.00092,(z+tz)/2);
  line.scale.x=hypot(x-tx,z-tz);line.rotation.y=-atan2(tz-z,tx-x);
}
function guide(g,angle,level,place,locked){
  const a=g.balls,w=a[0],hit=trace(a,angle),b=a[hit.id];
  lines.visible=true;for(const l of lines.children)l.visible=false;
  if(place){freeRing.visible=true;freeRing.position.set(w.x,.002,w.z)}
  if(!level)return;
  const u=cos(angle),v=sin(angle),len=level===1?min(.27,hit.d):hit.d;
  segment(aimLine,w.x,w.z,w.x+u*len,w.z+v*len);
  if(level>1&&b){
    const {x,z,nx,nz}=hit, legal=!g.shots||targets(g).includes(b);
    ghost.visible=true;ghost.position.set(x,.001,z);ghost.material.color.set(legal?0xfffade:0xff7054);
    const dot=u*nx+v*nz,tx=u-dot*nx,tz=v-dot*nz;
    const length=level===3?min(3,nx>0?(X-b.x)/nx:nx<0?(-X-b.x)/nx:5,nz>0?(Z-b.z)/nz:nz<0?(-Z-b.z)/nz:5):.28;
    if(g.shots>0||g.initialOut)segment(outLine,b.x,b.z,b.x+nx*length,b.z+nz*length);
    if(hypot(tx,tz)>.09)segment(deflect,x,z,x+tx*.25,z+tz*.25);
  }
  if(locked>0&&a[locked].drop===-1){targetRing.visible=true;targetRing.position.set(a[locked].x,.001,a[locked].z)}
}
function orient(id,normal,angle){
  const o=pieces[id].sphere;o.quaternion.setFromUnitVectors(vec(0,0,1),normal.clone().normalize());o.rotateZ(angle);
}
function shadeBall(shadow,x,z,height=0){
  const lift=max(0,height/R),[px,pz]=holes[cupIndex({x,z})];
  shadow.material.opacity=clamp((hypot(px-x,pz-z)-.033)/.035,0,1)/(1+lift*1.9);
  shadow.scale.setScalar(1+min(.75,.25*lift));
  shadow.position.set(x,.00046,z);
}
function showBalls(balls,reset=false){
  for(const b of balls){
    const {sphere,shadow}=pieces[b.id];
    sphere.visible=shadow.visible=b.drop<0;
    sphere.position.set(b.x,R,b.z);shadeBall(shadow,b.x,b.z);
    if(reset){
      const k=b.id*599.73;
      orient(b.id,vec(.48*sin(k),.9,.44+.28*cos(k)),sin(k*3)*1.5);
    }
  }
}
const rotDelta=new T.Quaternion(),axis=new T.Vector3();
function moveBalls(sim,time){
  const fs=sim.frames,q=clamp(time*sim.fps,0,fs.length-1),i=Math.floor(q),f=q-i;
  const a=fs[i],b=fs[min(i+1,fs.length-1)];
  sim.prev??=fs[0].map(b=>({...b}));
  for(let id=0;id<a.length;id++){
    const v=a[id],u=b[id],last=sim.prev[id],{sphere,shadow}=pieces[id];
    if(v===u&&last.pose===v&&v.drop<0)continue;
    last.pose=v===u?v:null;
    let x=v.x+(u.x-v.x)*f,z=v.z+(u.z-v.z)*f,y=R+(v.y||0)+((u.y||0)-(v.y||0))*f;
    const rx=v.rx+(u.rx-v.rx)*f,ry=v.ry+(u.ry-v.ry)*f,rz=v.rz+(u.rz-v.rz)*f;
    if(v.drop>=0){
      if(v.drop===6){sphere.visible=shadow.visible=false;continue}
      const h=clamp((time-v.at)/.19,0,1),[px,pz]=holes[v.drop];
      if(h>=1||fs[0][id].drop>=0){sphere.visible=shadow.visible=false;continue}
      x+=(px-x)*min(1,h*1.8);z+=(pz-z)*min(1,h*1.8);y-=.143*h*h;shadow.visible=false;
    }
    axis.set(rx-last.rx,ry-last.ry,rz-last.rz);
    const d=axis.length();
    if(d>1e-8)sphere.quaternion.premultiply(rotDelta.setFromAxisAngle(axis.normalize(),d));
    last.rx=rx;last.ry=ry;last.rz=rz;
    sphere.position.set(x,y,z);shadeBall(shadow,x,z,y-R);
  }
}
const hero=[
  [8,.02,.022,-.14],[3,.045,-.035,.32],[9,.09,.049,.24],[5,.122,-.058,-.2],
  [10,.174,-.011,-.31],[2,.10,.117,.86],[14,.226,.078,.13],[4,.29,-.122,-.55],
  [6,.23,-.18,.15],[1,.116,-.153,.22],[15,.22,.19,1.14],[0,-.041,-.094,1.17],
  [7,.374,.052,.55],[11,.414,-.211,.49],[13,.40,.244,-.84],[12,.30,.32,.06]
];
function lobbyPose(){
  camera=perspective;
  clearSight();
  lines.visible=rod.visible=rodShadow.visible=false;room.visible=true;baulk.visible=false;
  const narrow=aspect<.95;
  const pos=narrow?vec(-.237,.109,.095):vec(-.199,.094,.113);
  const target=narrow?vec(.034,.019,.013):vec(.042,.038,-.041);
  camera.position.copy(pos);camera.fov=narrow?40:32;camera.updateProjectionMatrix();camera.lookAt(target);
  for(const [id,x,z,r] of hero){
    const {sphere,shadow}=pieces[id];sphere.visible=shadow.visible=true;
    sphere.position.set(x,R,z);shadeBall(shadow,x,z);
    orient(id,vec(pos.x-x,pos.y-R,pos.z-z),0);
    const localUp=vec(0,1,0).applyQuaternion(sphere.quaternion.clone().invert());
    sphere.rotateZ(atan2(-localUp.x,localUp.y)+r);
    if(id===0)sphere.rotateY(.46);
  }
}
let aspect=1,portrait=false,renderDirty=true;
let zoomLevel=1,zoomX=0,zoomY=0;
function unzoom(){zoomLevel=1;zoomX=zoomY=0;perspective.clearViewOffset();overhead.clearViewOffset();requestPaint()}
function zoomView(scale,x,y,panX=0,panY=0){
  const w=view.clientWidth,h=view.clientHeight;
  const newZoom=clamp(scale,1,3.6);
  zoomX=clamp(zoomX+x/zoomLevel-(x+panX)/newZoom,0,w-w/newZoom);
  zoomY=clamp(zoomY+y/zoomLevel-(y+panY)/newZoom,0,h-h/newZoom);
  zoomLevel=newZoom;requestPaint();
}

function sizeView(){
  unzoom();
  const w=view.clientWidth,h=view.clientHeight;
  renderer.setPixelRatio(min(window.devicePixelRatio||1,2.25,sqrt(4200000/(w*h))));
  renderer.setSize(w,h,false);aspect=w/h;portrait=w<h*.94;
  perspective.aspect=aspect;perspective.updateProjectionMatrix();requestPaint();
}
function fullFrame(){
  const h=view.clientHeight,w=view.clientWidth;
  const margin=h<380?26:h<530?32:portrait?39:46;
  const available=max(.72,1-2*margin/h);
  return {halfH:(portrait?outerX:outerZ)/available,halfW:(portrait?outerZ:outerX)/aspect};
}
function highPose(){
  // 降低远近缩放差，同时保留全台视角的纵深和可见的库边。
  const ang=(portrait?76:71)*PI/180,dist=portrait?7.1:6.05;
  const {halfH,halfW}=fullFrame(),s=max(halfH*sin(ang),halfW)/(dist-halfH*cos(ang));
  const offset=halfH*halfH*cos(ang)/dist*.79;
  const pos=portrait?vec(-dist*cos(ang)-offset,dist*sin(ang),0):vec(0,dist*sin(ang),dist*cos(ang)+offset);
  return {pos,at:portrait?vec(-offset,0,0):vec(0,0,offset),fov:2*Math.atan(s*1.014)*180/PI};
}
const stance={min:91,max:165,limit:65,bed:TABLE.height-TABLE.railHeight};
const eyePose={height:97,side:0};
function lowPose(w,a){
  // 观察点绕杆线上一点移动，杆线不随观察点转动。以真实台面高度换算眼睛离地高度。
  const h=(eyePose.height-stance.min)/(stance.max-stance.min);
  const yaw=eyePose.side*PI/180,pan=abs(sin(yaw)),heading=a-yaw;
  const reach=min((X-Math.sign(cos(a))*w.x)/max(.0001,abs(cos(a))),(Z-Math.sign(sin(a))*w.z)/max(.0001,abs(sin(a))));
  const pivot=clamp(.44*reach,.25,.96);
  const baseFov=(portrait?40+17*h:28+17*h)+(portrait?24:12)*pan*pan;
  const across=pivot*pan/(.8*aspect);
  const tan=max(Math.tan(baseFov*PI/360),across/1.93);
  const fov=360*Math.atan(tan)/PI;
  const back=(portrait?.56:.51)+.53*h;
  // 窄屏侧看时适当退后，保留白球与前方球路。正瞄时眼、杆、球在同一竖直平面内。
  const depth=min(1.93,hypot(back,across/tan));
  const x=cos(heading),z=sin(heading),arm=depth+pivot*cos(yaw);
  const dx=pivot*cos(a)-arm*x,dz=pivot*sin(a)-arm*z;
  // 根据实际观察方向越过身后的库鼻。抬杆本身不再推高镜头。
  const k=min(dx?((dx>0?X:-X)-w.x)/dx:Infinity,dz?((dz>0?Z:-Z)-w.z)/dz:Infinity);
  const dist=hypot(dx,dz),edge=max(0,k)*dist;
  const rise=(TABLE.railHeight+.002-R)/max(.042,edge+TABLE.railSlope);
  // 库顶的巧粉也有实体高度。只在视线接近它时补偿。
  const chalkGap=abs((-.492-w.x)*dz-(-.739-w.z)*dx)/dist;
  const aboveChalk=(-.739-w.z)*dz>0?(.070-R)/(.087+edge)*clamp((.067-chalkGap)/.04,0,1):0;
  const y=min(stance.max/100-stance.bed,max(eyePose.height/100-stance.bed,R+max(rise,aboveChalk)*dist));
  const pitch=atan2(y-R,depth)-Math.atan((.36-.29*pan*pan)*tan);
  const pos=vec(w.x+dx,y,w.z+dz);
  return {pos,at:pos.clone().add(vec(x*cos(pitch),-sin(pitch),z*cos(pitch))),fov};
}
function clearSight(w){
  // 只淡化眼睛和母球之间挡住球心的前景球，真实球位与碰撞保持不变。
  const axis=w&&camera.position.clone().sub(vec(w.x,R,w.z)),length=axis&&axis.length();
  if(axis)axis.normalize();
  for(let id=1;id<pieces.length;id++){
    const {sphere}=pieces[id],mat=sphere.material;
    let opacity=1;
    if(w&&sphere.visible){
      const offset=sphere.position.clone().sub(vec(w.x,R,w.z)),along=offset.dot(axis);
      if(along>0&&along<length){
        const separation=offset.addScaledVector(axis,-along).length();
        opacity=.19+.81*clamp((separation-R)/.014,0,1);
      }
    }
    mat.uniforms.visibility.value=mat.opacity=opacity;
    mat.transparent=opacity<1;mat.depthWrite=opacity===1;
  }
}
function setCamera(w,a,mode){
  room.visible=mode===1;baulk.visible=true;
  if(mode===2){
    camera=overhead;
    const {halfH,halfW}=fullFrame(),s=max(halfH,halfW)*1.022;
    camera.left=-s*aspect;camera.right=s*aspect;camera.top=s;camera.bottom=-s;
    camera.position.set(0,4,0);camera.up.set(portrait?1:0,0,portrait?0:-1);camera.lookAt(0,0,0);
  }else{
    camera=perspective;
    const {pos,at,fov}=mode===1?lowPose(w,a):highPose();
    camera.position.copy(pos);camera.fov=fov;camera.lookAt(at);
  }
  if(zoomLevel>1){
    const w=view.clientWidth,h=view.clientHeight;
    camera.setViewOffset(w,h,zoomX,zoomY,w/zoomLevel,h/zoomLevel);
  }else if(camera.view?.enabled)camera.clearViewOffset();
  camera.updateProjectionMatrix();camera.updateMatrixWorld();
  clearSight(mode===1&&(!busy||now()-busy.start<busy.lead)?w:null);
}
const ray=new T.Raycaster(),tablePlane=new T.Plane(vec(0,1,0),-R);
function worldPoint(e){
  const r=view.getBoundingClientRect();
  ray.setFromCamera(new T.Vector2(2*(e.clientX-r.left)/r.width-1,1-2*(e.clientY-r.top)/r.height),camera);
  return ray.ray.intersectPlane(tablePlane,vec(0,0,0));
}
function onScreen(b){
  const p=vec(b.x,R,b.z).project(camera),r=view.getBoundingClientRect();
  return {x:r.left+(p.x+1)*r.width/2,y:r.top+(1-p.y)*r.height/2};
}
function paintView(){renderer.render(scene,camera);renderDirty=false}
