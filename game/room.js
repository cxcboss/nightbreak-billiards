'use strict';
const $=id=>document.getElementById(id);
const view=$('table'),renderer=new T.WebGLRenderer({canvas:view,antialias:true,powerPreference:'high-performance',alpha:false});
const scene=new T.Scene(),camera=new T.PerspectiveCamera(33,1,.012,42);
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
function perforate(shape,r){
  for(const [x,z] of holes){const p=new T.Path();p.absarc(x,-z,r,0,PI*2,true);shape.holes.push(p)}
  return shape;
}
const room=mesh(new T.CylinderGeometry(5.4,5.4,4.3,96,1,true),new T.MeshBasicMaterial({map:roomMap(),side:T.BackSide}),0,.49,0);
const brass=paint(0xba894b,65,0xffdaa0),shiny=paint(0xffe2a3,80),ebony=paint(0x151310,54),rubber=paint(0x191818,16,0x181819);
const wood=material(timberShader,{across:{value:0},floorMode:{value:0}}),endWood=material(timberShader,{across:{value:1},floorMode:{value:0}});
const clothColor={value:vec(.076,.443,.343)};
const cloth=material(feltShader,{rail:{value:0},tint:clothColor}),bumper=material(feltShader,{rail:{value:1},tint:clothColor});
const floor=horizontal(new T.PlaneGeometry(30,30),material(timberShader,{across:{value:0},floorMode:{value:1}}),0,-.8,0);
const hemi=new T.HemisphereLight(0xfff9e7,0x705e51,1.27);scene.add(hemi);
const keyLight=new T.DirectionalLight(0xffebce,2.12);keyLight.position.set(-1.4,3,1.4);scene.add(keyLight);
const fill=new T.DirectionalLight(0xdaf5ff,.81);fill.position.set(1.1,1.6,-1.2);scene.add(fill);
plate(rect(1.387,.755,.09),-.249,.112,ebony,.01);
for(const [h,m,off] of [[-.127,brass,0],[-.122,wood,0],[-.052,brass,.001],[-.046,ebony,.003],[-.025,brass,.005]]){
  plate(perforate(rect(1.41+off,.775+off,.104),.069),h,m===wood?.07:m===ebony?.021:.004,m);
}
plate(perforate(rect(1.418,.783,.105),.068),-.019,.013,rubber,.002);
const silk=rect(1.416,.781,.104);perforate(silk,.065);
horizontal(new T.ShapeGeometry(silk,36),cloth,0,0,0);
for(const [x,z] of holes){
  const side=x===0;
  mesh(new T.CylinderGeometry(.068,.054,.135,56,1,true),paint(0x080706,8,0x100e0c),x,-.062,z);
  horizontal(new T.CircleGeometry(.06,48),flat(0x030403),x,-.122,z);
  horizontal(new T.RingGeometry(.064,.068,56),flat(0x181411),x,.0005,z);

  // 上沿的半圆挡皮沿袋口外侧包绕。
  const center=side?Math.sign(z)*PI/2:atan2(z>0?1:-1,x>0?1:-1);
  const span=side?1.69:2.02;
  const pocketMat=paint(0x231b19,18,0x332724);
  for(const [inner,outer,high,m] of [[.065,.086,.046,pocketMat],[.071,.074,.047,brass]]){
    const shape=new T.Shape();shape.absarc(x,-z,outer,-center-span,-center+span,false);
    shape.absarc(x,-z,inner,-center+span,-center-span,true);shape.closePath();
    plate(shape,.0008,high,m,.001);
  }
}
for(const c of cushions){
  const s=new T.Shape(c.map(([x,z])=>new T.Vector2(x,-z)));s.closePath();
  plate(s,.002,.032,bumper,.0023);
}
for(const sign of [-1,1]){
  for(const half of [-1,1]){
    const x=half*.641,z=sign*(Z+.104);
    const band=rect(.556,.041,.006);
    plate(band,.002,.043,wood,.004).position.set(x,.002,z);
    for(const off of [-.039,.035])box(1.108,.001,.0018,brass,x,.0492,z+sign*off);
    for(let j=1;j<=3;j++){
      const o=box(.011,.002,.011,shiny,half*X*j/4,.0495,z);o.rotation.y=PI/4;
    }
  }
  const band=rect(.041,.541,.005);plate(band,.002,.043,endWood,.004).position.set(sign*(X+.104),.002,0);
  for(const off of [-.039,.035])box(.0018,.001,1.078,brass,sign*(X+.104+off),.0492,0);
  for(let j=-1;j<2;j++){
    box(.011,.002,.011,shiny,sign*(X+.104),.0495,j*Z*.5).rotation.y=PI/4;
  }
  // 四角的黄铜包边和皮革，侧袋外的接缝
  for(const sz of [-1,1]){

    const s=new T.Shape();
    const path=[[1.198,.782],[1.198,.703],[1.232,.703],[1.232,.736],[1.317,.736],[1.367,.695],[1.369,.58],[1.331,.58],[1.331,.544],[1.417,.544],[1.417,.68]];
    s.moveTo(path[0][0]*sign,-sz*path[0][1]);for(const [u,v] of path.slice(1))s.lineTo(u*sign,-sz*v);
    s.quadraticCurveTo(1.417*sign,-sz*.782,1.31*sign,-sz*.782);s.closePath();
    plate(s,.0001,.043,brass,.002);
    for(const [x,z] of [[1.219,.757],[1.39,.566],[1.366,.732]])horizontal(new T.CircleGeometry(.004,12),ebony,sign*x,.046,sz*z);
  }
  box(.17,.045,.034,brass,0,.021,sign*.763);
  box(.133,.047,.03,rubber,0,.021,sign*.763);
}
// 开球线和置球点
const baulk=box(.0013,.00008,2*Z,flat(0xd5edd7,.22),-.635,.0002,0);
const badge=box(.078,.001,.026,brass,-1.374,.050,0);badge.rotation.y=PI/2;
const print=document.createElement('canvas');print.width=512;print.height=128;
const pc=print.getContext('2d');pc.fillStyle='#47361e';pc.font='bold 62px Georgia';pc.textAlign='center';pc.fillText('NIGHT BREAK',256,88);
horizontal(new T.PlaneGeometry(.075,.021),new T.MeshBasicMaterial({map:new T.CanvasTexture(print),transparent:true}),-1.374,.051,0).rotation.z=PI/2;
function chalk(x,z){
  const c=new T.Group();scene.add(c);c.position.set(x,.050,z);c.rotation.y=.2;
  const wrapper=paint(0x15312e),powder=paint(0x5994ae,3,0x0);
  box(.023,.022,.023,wrapper,0,.011,0,c);box(.0231,.004,.0231,brass,0,.009,0,c);
  box(.0226,.003,.0226,powder,0,.0225,0,c);
  horizontal(new T.CircleGeometry(.0075,32),flat(0x255975),0,.0241,0,c);
}
chalk(-.492,-.739);
const inkMap=numberAtlas(),ballGeo=new T.SphereGeometry(R,64,40);
const shade=new T.MeshBasicMaterial({map:shadowMap(),transparent:true,depthWrite:false,color:0x111719});
const pieces=Array.from({length:16},(_,i)=>{
  const m=material(sphereShader,{id:{value:i},color:{value:new T.Color(colors[i>8?i-8:i]).convertLinearToSRGB()},marks:{value:inkMap}});
  const sphere=mesh(ballGeo,m);const shadow=horizontal(new T.PlaneGeometry(.155,.155),shade,0,.00041,0);
  shadow.renderOrder=1;
  return {sphere,shadow};
});
const rod=new T.Group();scene.add(rod);
function shaft(len,r1,r2,x,m){
  const a=mesh(new T.CylinderGeometry(r1,r2,len,32),m,x+len/2,0,0,rod);
  a.rotation.z=PI/2;return a;
}
const maple=paint(0xe4bd83,34),ferrule=paint(0xfff5d7),lacquer=paint(0x451c0e,72),wrapMat=paint(0x171513,14);
shaft(.004,.0054,.0059,0,paint(0x306785));shaft(.015,.0059,.006,.004,ferrule);
shaft(.754,.006,.0106,.019,maple);shaft(.325,.0106,.014,.773,lacquer);shaft(.316,.014,.0154,1.098,wrapMat);shaft(.066,.0154,.0158,1.414,ebony);
for(const t of [.771,.782,.802,.899,1.061,1.084,1.42,1.467])shaft(.004,.011+(t-.77)*.007,.011+(t-.77)*.007,t,brass);
const rodShadow=horizontal(new T.PlaneGeometry(1.4,.019),flat(0x041812,.24),0,.00045,0);
function cuePose(w,angle,top,side,back,tilt=0){
  const dx=cos(angle),dz=sin(angle),q=R*side*.47;
  const reach=min(dx>0?(w.x+X)/dx:dx<0?(w.x-X)/dx:10,dz>0?(w.z+Z)/dz:dz<0?(w.z-Z)/dz:10);
  const h=R*top*.47;
  let lift=max(tilt*PI/180,clamp((.058-R-h)/max(.08,reach),.041,.52));
  for(const b of g.balls){
    if(!b.id||b.drop>=0)continue;
    const gap=(w.x-b.x)*dx+(w.z-b.z)*dz;
    const lateral=(w.z-b.z)*dx-(w.x-b.x)*dz+q;
    if(gap>0&&gap<1.47&&abs(lateral)<R+.009){
      const height=sqrt((R+.009)**2-lateral*lateral)-h;
      lift=max(lift,atan2(height,gap));
    }
  }
  const lenTip=sqrt(R*R-q*q-h*h)+back;
  const y=R+h*cos(lift)+lenTip*sin(lift),offset=lenTip*cos(lift)-h*sin(lift);
  rod.position.set(w.x-dx*offset-dz*q,y,w.z-dz*offset+dx*q);
  rod.quaternion.setFromUnitVectors(vec(1,0,0),vec(-dx*cos(lift),sin(lift),-dz*cos(lift)));
  const len=max(.001,min(1.42,reach-offset));
  rodShadow.scale.x=len*cos(lift)/1.4;rodShadow.position.set(rod.position.x-dx*len/2,.0005,rod.position.z-dz*len/2);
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
    if(g.shots>0)segment(outLine,b.x,b.z,b.x+nx*length,b.z+nz*length);
    if(hypot(tx,tz)>.09)segment(deflect,x,z,x+tx*.25,z+tz*.25);
  }
  if(locked>0&&a[locked].drop===-1){targetRing.visible=true;targetRing.position.set(a[locked].x,.001,a[locked].z)}
}
function orient(id,normal,angle){
  const o=pieces[id].sphere;o.quaternion.setFromUnitVectors(vec(0,0,1),normal.clone().normalize());o.rotateZ(angle);
}
function showBalls(balls,reset=false){
  for(const b of balls){
    const {sphere,shadow}=pieces[b.id];
    sphere.visible=shadow.visible=b.drop<0;
    sphere.position.set(b.x,R,b.z);shadow.position.set(b.x,.00046,b.z);
    if(reset){
      const k=b.id*599.73;
      orient(b.id,vec(.48*sin(k),.9,.44+.28*cos(k)),sin(k*3)*1.5);
    }
  }
}
const rotDelta=new T.Quaternion(),axis=new T.Vector3();
function moveBalls(sim,time){
  const fs=sim.frames,q=clamp(time*FPS,0,fs.length-1),i=Math.floor(q),f=q-i;
  const a=fs[i],b=fs[min(i+1,fs.length-1)];
  sim.prev??=fs[0].map(b=>({...b}));
  for(let id=0;id<a.length;id++){
    const v=a[id],u=b[id],last=sim.prev[id],{sphere,shadow}=pieces[id];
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
    sphere.position.set(x,y,z);shadow.position.set(x,.00046,z);
  }
}
const hero=[
  [8,.02,.022,-.14],[3,.045,-.035,.32],[9,.09,.049,.24],[5,.122,-.058,-.2],
  [10,.174,-.011,-.31],[2,.10,.117,.86],[14,.226,.078,.13],[4,.29,-.122,-.55],
  [6,.23,-.18,.15],[1,.116,-.153,.22],[15,.22,.19,1.14],[0,-.041,-.094,1.17],
  [7,.374,.052,.55],[11,.414,-.211,.49],[13,.40,.244,-.84],[12,.30,.32,.06]
];
function lobbyPose(){
  lines.visible=rod.visible=rodShadow.visible=false;room.visible=true;baulk.visible=false;
  const narrow=aspect<.95;
  const pos=narrow?vec(-.237,.109,.095):vec(-.199,.094,.113);
  const target=narrow?vec(.034,.019,.013):vec(.042,.038,-.041);
  camera.position.copy(pos);camera.fov=narrow?40:32;camera.updateProjectionMatrix();camera.lookAt(target);
  for(const [id,x,z,r] of hero){
    const {sphere,shadow}=pieces[id];sphere.visible=shadow.visible=true;
    sphere.position.set(x,R,z);shadow.position.set(x,.00046,z);
    orient(id,vec(pos.x-x,pos.y-R,pos.z-z),0);
    const localUp=vec(0,1,0).applyQuaternion(sphere.quaternion.clone().invert());
    sphere.rotateZ(atan2(-localUp.x,localUp.y)+r);
    if(id===0)sphere.rotateY(.46);
  }
}
let aspect=1,portrait=false,renderDirty=true;
let zoomLevel=1,zoomX=0,zoomY=0;
function unzoom(){zoomLevel=1;zoomX=zoomY=0;camera.clearViewOffset();renderDirty=true}
function zoomView(scale,x,y,panX=0,panY=0){
  const w=view.clientWidth,h=view.clientHeight;
  const newZoom=clamp(scale,1,3.6);
  zoomX=clamp(zoomX+x/zoomLevel-(x+panX)/newZoom,0,w-w/newZoom);
  zoomY=clamp(zoomY+y/zoomLevel-(y+panY)/newZoom,0,h-h/newZoom);
  zoomLevel=newZoom;renderDirty=true;
}

function sizeView(){
  unzoom();
  const w=view.clientWidth,h=view.clientHeight;
  renderer.setPixelRatio(min(window.devicePixelRatio||1,2.25,sqrt(4200000/(w*h))));
  renderer.setSize(w,h,false);aspect=w/h;portrait=w<h*.94;
  camera.aspect=aspect;camera.updateProjectionMatrix();renderDirty=true;
}
function highPose(flatness=0){
  // 按八个台边端点计算透视投影边界；竖屏沿长边摆台。
  const upright=portrait,ang=(flatness?89.98:(upright?70:61))*PI/180;
  const fitW=upright?.798:1.434,fitH=upright?1.475:.845,dist=flatness?7.3:upright?4.55:3.85;
  const scale=max(fitH*sin(ang),fitW/aspect)/(dist-fitH*cos(ang));
  const fov=2*Math.atan(scale*1.015)*180/PI;
  const offset=fitH*fitH*cos(ang)/dist*.74;
  const pos=upright?vec(-dist*cos(ang)-offset,dist*sin(ang),0):vec(0,dist*sin(ang),dist*cos(ang)+offset);
  return {pos,at:upright?vec(-offset,0,0):vec(0,0,offset),fov};
}
function lowPose(w,a){
  const l=portrait?.41:.34;
  return {pos:vec(w.x-cos(a)*l,.126,w.z-sin(a)*l),at:vec(w.x+cos(a)*.30,.027,w.z+sin(a)*.30),fov:portrait?39:28};
}
function setCamera(w,a,mode,t=1){
  const high=highPose(mode===2),low=lowPose(w,a),k=mode===1?t:0;
  // 抬杆时将眼位移到杆身侧上方，避免视线从球杆内部穿过。
  if(k&&shot.tilt>5){
    const shift=min(1,(shot.tilt-5)/23);
    low.pos.x+=sin(a)*.154*shift;low.pos.z-=cos(a)*.154*shift;
    low.pos.y+=shift*.087;low.at.lerp(vec(w.x,.038,w.z),.49*shift);
  }
  const smooth=k*k*(3-2*k);
  room.visible=k>.72;baulk.visible=true;
  camera.position.lerpVectors(high.pos,low.pos,smooth);camera.fov=high.fov+(low.fov-high.fov)*smooth;
  if(zoomLevel>1){
    const w=view.clientWidth,h=view.clientHeight;
    camera.setViewOffset(w,h,zoomX,zoomY,w/zoomLevel,h/zoomLevel);
  }
  camera.updateProjectionMatrix();camera.lookAt(high.at.lerp(low.at,smooth));camera.updateMatrixWorld();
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
