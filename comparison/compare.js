'use strict';
const get=id=>document.getElementById(id);
const info={
  cut:['BV18FRHYREmG',489,'08:09','独牙传奇 · 张堃鹏 vs 楚秉杰。白球一库，4 号球两库。旧版漏算了其中两次碰库，新版三次都出现了。','中式九球录像。出杆后约 0.30 秒，白球实测约 1.05 m/s，新版约 1.06 m/s。高杆量由前段轨迹反推。',4],
  rail:['BV1CmSwzQEqh',176,'02:56','中式八球 · 郑宇伯 vs 薛珍麒。白球薄碰 6 号，约 2.31 秒后碰长库。旧版用时 3.03 秒，新版用时 2.30 秒。','录像有中杆示意，球桌品牌未确认。出杆后约 2.55 秒，白球实测约 0.22 m/s，新版约 0.22 m/s。',0],
  jaw:['BV1ixQgY4Efu',14,'00:14','独牙传奇 · 薛珍麒的 7 号球先后碰两侧库嘴，沿长库弹出。离袋段录像平均速度约 0.79 m/s，新版约 0.74 m/s。','中式九球录像。00:42 的俯拍用于摆球，正面镜头用于计时。此处放大角袋区域，录像采样结束时球仍在运动。',7],
  lag:['BV18FRHYREmG',21,'00:21','独牙传奇 · 开场比球。回程中上方白球碰短库，下方白球提前停住。','从录像 00:22.20 的滚动状态开始续算。两颗白球各走一条线路，无法用普通练习的一杆同时击出。',0]
};
const tube='http://www.w3.org/2000/svg',board=get('court'),scrub=get('scrub');
function add(type,attrs){
  const el=document.createElementNS(tube,type);
  for(const k in attrs)el.setAttribute(k,attrs[k]);
  board.appendChild(el);return el;
}
let key,sim,tracks,past,points,series,playing=false,clock,raf;
const path=(pts,color,width,dash='none')=>add('polyline',{points:pts.map(p=>p.join(',')).join(' '),fill:'none',stroke:color,'stroke-width':width,'stroke-dasharray':dash,'stroke-linecap':'round','stroke-linejoin':'round'});
const circle=(x,y,r,fill,stroke='none',width=0)=>add('circle',{cx:x,cy:y,r,fill,stroke,'stroke-width':width});
const cm=x=>(x/10).toFixed(1)+' cm';
function draw(){
  const i=+scrub.value,t=points[i][0];
  for(const {marker,xy} of series){
    marker.setAttribute('cx',xy[i][0]);marker.setAttribute('cy',xy[i][1]);
  }
  get('time').textContent=(t/1000).toFixed(2)+' 秒';
  const diff=({xy})=>hypot(points[i][1]-xy[i][0],points[i][2]-xy[i][1]);
  get('readout').textContent='此刻球心偏差　旧版 '+cm(diff(series[0]))+'　新版 '+cm(diff(series[1]));
}
function stop(){cancelAnimationFrame(raf);playing=false;get('toggle').textContent='播放'}
function advance(t){
  const ms=t-clock;
  while(+scrub.value<points.length-1&&points[+scrub.value+1][0]<=ms)scrub.stepUp();
  draw();
  if(+scrub.value===points.length-1)stop();else raf=requestAnimationFrame(advance);
}
get('toggle').onclick=()=>{
  if(playing){stop();return}
  if(+scrub.value===points.length-1)scrub.value=0;
  playing=true;clock=performance.now()-points[+scrub.value][0];get('toggle').textContent='暂停';
  raf=requestAnimationFrame(advance);
};
scrub.oninput=()=>{stop();draw()};
function select(id){
  stop();
  const name=get('ball'+id).textContent;
  for(const b of get('balls').children)b.setAttribute('aria-pressed',b.id==='ball'+id);
  points=observations[key][id];
  scrub.max=points.length-1;scrub.value=scrub.max;
  board.replaceChildren();
  const close=key==='jaw',u=close?.72:1;
  const frame=close?(id===7?[-1370,-70,1320,800]:[-1370,-730,1350,1460]):[-1370,-730,2740,1460];
  board.setAttribute('viewBox',frame.join(' '));
  board.style.maxWidth=49*frame[2]/frame[3]+'vh';
  add('rect',{x:-1358,y:-723,width:2716,height:1446,rx:85,fill:'#402f22',stroke:'#856f49','stroke-width':10});
  add('rect',{x:-1292,y:-657,width:2584,height:1314,rx:45,fill:'#175644'});
  for(const edge of cushions)path(edge.map(([x,z])=>[x*1000,z*1000]),'#47977c',10);
  for(const [x,z] of holes)circle(x*1000,z*1000,45,'#071513','#bd9d70',5);
  for(let j=-3;j<=3;j++)if(j)for(const s of [-1,1])circle(j*317.5,s*686,5,'#f7dba6');
  for(const [n,b] of sim.frames[0].entries())if(b.drop<0&&n!==id)circle(b.x*1000,b.z*1000,R*1000,'#ffffff16','#ffffff4d',3);
  const real=points.map(([,x,z])=>[x,z]);
  path(past[id],'#fc9e89',8*u,18*u+' '+15*u);
  const full=sim.frames.filter((_,i)=>i<=points.at(-1)[0]*sim.fps/1000).map(f=>[f[id].x*1000,f[id].z*1000]);
  path(full,'#69efd0',9*u);
  for(const [x,z] of real)circle(x,z,8*u,'#fcf7e9','#163730',2*u);
  series=[
    {xy:past[id],marker:circle(0,0,41*u,'none','#fc9e89',8*u)},
    {xy:tracks[id],marker:circle(0,0,28*u,'#69efd0','#104938',5*u)},
    {xy:real,marker:circle(0,0,15*u,'#fffef1','#111e1a',4*u)}
  ];
  const before=difference(points,past[id]),after=difference(points,tracks[id]);
  get('selected').textContent=name+' · '+points.length+' 个采样点';
  get('results').innerHTML=[['平均位置偏差','mean'],[close?'末帧位置偏差':'停位偏差','last']]
    .map(([label,k])=>'<tr><td>'+label+'</td><td>'+cm(before[k])+'</td><td>'+cm(after[k])+'</td></tr>').join('');
  draw();
}
function change(k){
  key=k;
  const [bid,t,stamp,title,limit,initial]=info[k];
  for(const b of document.querySelectorAll('nav button'))b.setAttribute('aria-pressed',b.dataset.k===k);
  get('description').textContent=title;get('limit').textContent=limit;
  get('source').href='https://www.bilibili.com/video/'+bid+'/?t='+t;get('source').textContent='查看原片 '+stamp+' ↗';
  get('open').textContent=k==='lag'?'进入球房 ↗':'上桌试打 ↗';
  get('open').href='../?v=4'+(k==='lag'?'':'#'+k);
  sim=runSample(k);tracks=measureRun(k,sim);past=baseline[k];
  get('balls').replaceChildren();
  for(const id of Object.keys(observations[k])){
    const b=document.createElement('button');b.id='ball'+id;
    b.textContent=k==='lag'?(+id?'下方白球':'上方白球'):+id?id+' 号球':'白球';
    b.onclick=()=>select(+id);get('balls').appendChild(b);
  }
  select(initial);
}
for(const b of document.querySelectorAll('nav button'))b.onclick=()=>{location.hash=b.dataset.k};
function route(){const k=location.hash.slice(1);change(Object.hasOwn(info,k)?k:'cut')}
window.addEventListener('hashchange',route);route();
