'use strict';
// 房主发送静止台面快照。在交给界面和物理引擎之前先检查字段及范围。
function validGame(x){
  return x&&[0,1].includes(x.turn)&&[-1,0,1].includes(x.winner)&&[0,1,2].includes(x.hand)
    &&Number.isSafeInteger(x.shots)&&x.shots>=0&&Number.isSafeInteger(x.seed)&&Number.isSafeInteger(x.run)
    &&Array.isArray(x.groups)&&x.groups.length===2&&x.groups.every(g=>[0,1,2].includes(g))
    &&typeof x.reason==='string'&&x.reason.length<80&&Array.isArray(x.balls)&&x.balls.length===16
    &&x.balls.every((b,i)=>b&&b.id===i&&['x','y','z','vx','vy','vz','sx','sy','sz','rx','ry','rz','at'].every(k=>Number.isFinite(b[k]))
      &&abs(b.x)<1.5&&abs(b.z)<.9&&b.y===0&&!(b.vx||b.vy||b.vz||b.sx||b.sy||b.sz)
      &&Number.isInteger(b.drop)&&b.drop>=-1&&b.drop<=6);
}
function netReady(host,m){
  if(!gameReady){readyNotice=[host,m];return}
  if(!host&&(!validGame(m.g)||!Number.isSafeInteger(m.seq)||!Number.isSafeInteger(m.round)||
    !Array.isArray(m.score)||m.score.length!==2||!m.score.every(Number.isSafeInteger))){
    lan.end();netStatus('房间版本不兼容，请重新建房');return;
  }
  cancelPreview();clearTimeout(syncTimer);
  netWait=false;netIssue='';netPending=false;
  if(host){
    if(mode!=='online')start('online');
    syncGame();hud();requestPaint();
  }else{
    if(mode!=='online')start('online');
    dismiss();busy=ai=null;sound.stop();g=m.g;score=m.score;round=m.round;turnStamp=m.seq;
    newTurn(true);if(g.winner>=0)endDialog();
  }
}
function syncGame(){
  if(!lan.host||!g)return;
  const state=busy?.after||g;
  const points=score.slice();if(busy&&state.winner>=0)points[state.winner]++;
  lan.send({type:'sync',g:state,score:points,round,seq:turnStamp});
}
function validShot(s){
  return s&&['angle','top','side','power','tilt','error','wx','wz'].every(k=>Number.isFinite(s[k]))&&s.power>=1&&s.power<=100&&s.tilt>=0&&s.tilt<=70&&hypot(s.top,s.side)<=1.0001&&abs(s.error)<.03&&abs(s.angle)<100&&abs(s.wx)<=X&&abs(s.wz)<=Z;
}
function netMessage(m){
  if(mode!=='online')return;
  if(m.type==='refresh'&&lan.host){syncGame();return}
  if(m.type==='leave'){lan.end();netStatus('对方已离开，点击左上角返回大厅');return}
  if(m.type==='again'&&lan.host&&g.winner>=0){again();return}
  if(m.type==='peek'&&!busy&&g.turn!==localSeat()&&m.seq===turnStamp&&validShot(m.shot)){
    shot=m.shot;
    if((g.hand||!g.shots)&&canPlace(g.balls,0,shot.wx,shot.wz,g.hand===2||!g.shots)){g.balls[0]=ball(0,shot.wx,shot.wz);showBalls(g.balls)}
    requestPaint();controls();return;
  }
  if(m.type==='request'&&lan.host){
    // 预测端可能先播完上一杆。房主在同一回合结算后再接下一杆，避免吞掉连杆。
    if(busy&&m.seq===turnStamp&&busy.after.turn===1&&busy.after.winner<0&&validShot(m.shot)){
      busy.queued=m;return;
    }
    if(m.seq!==turnStamp||g.turn!==1||busy||g.winner>=0||!validShot(m.shot)){syncGame();return}
    if(g.hand||!g.shots){
      if(!canPlace(g.balls,0,m.shot.wx,m.shot.wz,g.hand===2||!g.shots)){syncGame();return}
      g.balls[0]=ball(0,m.shot.wx,m.shot.wz);showBalls(g.balls);
    }
    fire(m.shot);return;
  }
  if(m.type==='shot'&&!lan.host&&m.seq===turnStamp+1&&validShot(m.shot)&&validGame(m.before)&&validGame(m.after)){
    clearTimeout(syncTimer);
    // 访客已按本地输入出杆。收到同序号的确认时只接管终局，不重播动作和音效。
    if(busy?.predicted===m.seq&&netPending){
      busy.after=m.after;busy.predicted=0;turnStamp=m.seq;netPending=false;netIssue='';
      hud();requestPaint();return;
    }
    if(busy)finishMove(true);
    g=m.before;showBalls(g.balls);netPending=false;turnStamp=m.seq;
    fire(m.shot,m.after);
  }
}
function packageShot(){return {...shot,wx:g.balls[0].x,wz:g.balls[0].z}}
let previewTimer=0,syncTimer=0;
function cancelPreview(){clearTimeout(previewTimer);previewTimer=0}
function previewAim(){
  previewTimer=0;
  if(mode!=='online'||!myTurn())return;
  netDelay=now();lan.send({type:'peek',seq:turnStamp,shot:packageShot()});
}
function changed(){
  requestPaint();
  if(mode!=='online'||!myTurn()||previewTimer)return;
  const wait=33-(now()-netDelay)*1000;
  if(wait<=0)previewAim();
  else previewTimer=setTimeout(previewAim,wait);
}
$('home').onclick=()=>dialog('离开球桌？','<p>当前球局将结束。</p>'+action('stay','继续对局',true)+action('leave','返回大厅'),()=>{});
$('shade').addEventListener('click',e=>{if(e.target.id==='stay')dismiss();if(e.target.id==='leave')home()});
function home(){
  planner?.terminate();planner=null;
  cancelPreview();clearTimeout(syncTimer);
  dismiss();if(mode==='online'){lan.send({type:'leave'});lan.end()}
  cancelInput();fadeLayer?.remove();mode='';g=busy=ai=lastPlay=null;history=[];netWait=netPending=false;toast('');sound.stop();
  $('app').classList.remove('ingame');$('play').hidden=true;$('lobby').hidden=false;
  sizeView();lobbyPose();requestPaint();
}
function start(m){
  drill=0;mode=m;score=[0,0];round=1;turnStamp=0;netIssue='';netPending=false;cam=0;
  $('app').classList.add('ingame');$('play').hidden=false;$('lobby').hidden=true;sizeView();
  fresh(0);
}
function fresh(p){
  unzoom();dismiss();busy=ai=null;lastPlay=null;history=[];sound.stop();g=newGame(seed(),p);newTurn(true);
}
function again(){
  if(mode==='online'&&!lan.host){lan.send({type:'again'});return}
  round++;turnStamp++;fresh((round-1)%2);if(mode==='online')syncGame();
}
function endDialog(){
  dialog(names()[g.winner]+'获胜','<p id="resultReason"></p><div class="center">'+score.join('　∶　')+'</div>'+action('again','再来一局',true)+action('lobbyBack','返回大厅'),null);
  $('resultReason').textContent=g.reason;$('again').onclick=again;$('lobbyBack').onclick=home;
}
function newTurn(reset=false){
  cancelPreview();
  cancelInput();resetLook();shot={angle:initialAngle(g),top:0,side:0,power:g.shots?44:92,tilt:0,error:0};lock=-1;ai=null;placing=!!g.hand&&myTurn();
  if((placing||!myTurn())&&cam===1)cam=0;
  showBalls(g.balls,reset);requestPaint();
  if(mode==='ai'&&g.turn===1&&g.winner<0)prepareAI();
  hud();
}
// 让 AI 的多次试算避开渲染线程。与主线程读取完全相同的求解与规则代码。
let planner=null;
function prepareAI(){
  const job=ai={s:null,angle:shot.angle,wait:1.2+Math.random()*.54},tier=settings.tier;
  function receive(s){
    if(ai!==job||job.s)return;
    job.s=s;job.start=now();
    if(g.hand&&canPlace(g.balls,0,s.wx,s.wz,g.hand===2)){g.balls[0]=ball(0,s.wx,s.wz);showBalls(g.balls)}
    requestPaint();
  }
  function fallback(){
    if(ai!==job||job.s)return;
    planner?.terminate();planner=null;receive(plan(g,tier));
  }
  try{
    if(!planner){
      const scripts=['physics','match'].map(name=>document.querySelector('[data-source="game/'+name+'.js"]').textContent);
      scripts.push('self.onmessage=({data})=>self.postMessage(plan(data.g,data.tier))');
      const url=URL.createObjectURL(new Blob([scripts.join('\n')],{type:'text/javascript'}));
      try{planner=new Worker(url)}finally{URL.revokeObjectURL(url)}
    }
    planner.onmessage=e=>receive(e.data);
    planner.onerror=e=>{e.preventDefault();fallback()};
    planner.postMessage({g,tier});
  }catch{fallback()}
}
function mini(id,done){
  return '<i class="mini '+(id>8?'stripe ':'')+(done?'gone':'')+'" style="--ball:'+colors[id>8?id-8:id]+'" data-n="'+id+'"></i>';
}
function hud(){
  if(!g)return;
  const practice=mode==='practice',mine=myTurn();
  for(let i=0;i<2;i++){
    const el=$('p'+i),group=g.groups[i],all=targets(g,i);
    const remain=group?all[0].id===8?mini(8,false):Array.from({length:7},(_,j)=>{const n=(group===1?1:9)+j;return mini(n,g.balls[n].drop>=0)}).join(''):groupName[0];
    el.classList.toggle('active',i===g.turn&&!practice);
    el.innerHTML=practice?i?'<strong>已进 '+(g.balls.filter(b=>b.drop>=0).length-(g.initialOut||0))+' 球</strong>':'<strong>自由练球</strong>':'<strong>'+names()[i]+(group?' · '+(all[0].id===8?'黑 8':groupName[group]):'')+'</strong><div>'+remain+'</div>';
  }
  $('count').textContent=practice?g.shots+' 杆':score.join(' : ');
  $('round').textContent=practice?'练习':mode==='online'?'房间 '+lan.code:'第 '+round+' 局';
  const player=names()[g.turn],opponent=!practice&&g.turn!==localSeat();
  $('play').classList.toggle('rival',opponent);
  let turn='轮到'+player+(!g.shots?'开球':placing?'摆自由球':'击球');
  if(netIssue)turn='联机提示';
  else if(busy?.replay)turn=busy.detail?'袋口慢放 · 0.1 倍速':'慢动作回放';
  else if(busy)turn=practice?'练习击球':player+'已出杆';
  else if(practice)turn=placing?'摆球中':'自由练球';
  else if(netPending)turn='同步中';
  else if(!mine)turn=player+'瞄准中';
  $('turn').textContent=turn;
  $('advice').textContent=netIssue||(busy?'':practice&&placing?'拖动任意球，完成后点「瞄准」':g.hand&&mine&&placing?(g.hand===2?'在线后拖动白球':'拖动白球，点「瞄准」'):(g.reason||(!g.shots?'滑动力度条，点出杆':'点球瞄准，拖动微调')));
  shootLabel();
  $('camera').disabled=!!busy?.detail;
  $('look').hidden=cam!==1;
  $('controls').classList.toggle('blocked',!mine);
  for(const el of $('controls').querySelectorAll('button,input'))el.disabled=!mine;
  $('actions').hidden=!!busy||!mine;
  if(practice&&drill&&g.shots===0&&!busy&&!placing)$('advice').textContent=matchDrills[drill-6]?.hint||['','同样力度，换高低杆试试','切换左右塞，看碰库后的线路','抬杆越过 9 号球，打到红 3','看白球如何绕弯','先打 96%，撤回后改用 26% 比较'][drill];
  $('pick').hidden=!(practice||g.hand||!g.shots);$('pick').textContent=placing?'瞄准':!g.shots&&!practice?'摆白球':'摆球';
  $('replay').innerHTML=icon('retry')+(lastPlay?.closeup?'慢放':'回放');
  $('drill').hidden=!practice;$('reset').hidden=!practice;$('undo').hidden=!practice||!history.length;$('replay').hidden=!practice||!lastPlay;
  controls();
}
function shootLabel(){
  $('shoot').querySelector('span').textContent=busy?'击球中':!myTurn()?'请等待':placing?'瞄准':'出杆';
}
function spinName(s=shot){
  const h=s.side<-.055?'左':s.side>.055?'右':'',v=s.top<-.055?'低杆':s.top>.055?'高杆':'';
  return h+(v||(h?'塞':'中杆'));
}
function dot(el,s,scale){el.style.left=50+s.side*scale+'%';el.style.top=50-s.top*scale+'%'}
function controls(){
  $('power').value=Math.round(shot.power);range($('power'));$('powerText').textContent=Math.round(shot.power)+'%';
  dot($('spin').querySelector('.point'),shot,34);
  const actual=Math.round(cueLift(g.balls,shot).lift*180/PI);
  $('spinText').textContent=spinName()+(actual>2?' '+actual+'°':'');
  $('spin').title=actual>max(2,shot.tilt)?'为避让库边或球，杆尾自动抬高至 '+actual+'°':'击点与抬杆';
  const labels=['全台','俯身','俯视'];
  $('camera').querySelector('span').textContent=labels[cam];
  $('camera').title='切换到'+labels[nextCamera()]+'视角';
  const shift=(shot.angle*180/PI*280)%35;
  $('ruler').style.backgroundPosition='calc(50% + '+shift+'px) center';
}
$('spin').onclick=()=>{
  if(!myTurn())return;
  const s={...shot};
  dialog('击点与抬杆','<div class="orb" id="spot"><i class="point"></i></div><div class="center" id="spinName"></div>'+
    '<div class="seg">'+['左塞','低杆','中杆','高杆','右塞'].map((a,i)=>'<button id="set'+i+'">'+a+'</button>').join('')+'</div>'+
    '<label class="option">抬杆 <b id="tiltText"></b><input type="range" id="tilt" min="0" max="70" step="1"></label>'+
    '<p class="hint">在白球上拖动红点，可组合高低杆和左右塞。</p>'+
    '<div class="segEnd">'+action('center','复位')+action('accept','确认',true)+'</div>',()=>{},'english');
  const refresh=()=>{
    dot($('spot').querySelector('.point'),s,41);
    $('spinName').textContent=spinName(s)+'  '+Math.round(hypot(s.side,s.top)*100)+'%';
    $('tiltText').textContent=s.tilt+'°';$('tilt').value=s.tilt;range($('tilt'));
  };
  function touch(e){
    const r=$('spot').getBoundingClientRect();let x=((e.clientX-r.left)/r.width-.5)/.41,z=(.5-(e.clientY-r.top)/r.height)/.41;
    if(abs(x)<.05)x=0;if(abs(z)<.05)z=0;
    const l=max(1,hypot(x,z));s.side=x/l;s.top=z/l;refresh();
  }
  $('spot').onpointerdown=e=>{e.currentTarget.setPointerCapture(e.pointerId);touch(e)};
  $('spot').onpointermove=e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))touch(e)};
  $('tilt').oninput=()=>{s.tilt=+$('tilt').value;refresh()};
  for(let i=0;i<5;i++)$('set'+i).onclick=()=>{s.top=[0,-1,0,1,0][i];s.side=[-1,0,0,0,1][i];refresh()};
  $('center').onclick=()=>{s.top=s.side=s.tilt=0;refresh()};
  $('accept').onclick=()=>{shot=s;dismiss();controls();changed()};refresh();
};
// 换机位只叠化上一帧，不让相机横穿球桌。击球后只有玩家操作才移动观察点。
let fadeLayer=null;
function fadeView(){
  fadeLayer?.remove();
  if(!g||matchMedia('(prefers-reduced-motion: reduce)').matches||!view.width||!view.height)return;
  paintView();
  const layer=document.createElement('canvas');
  layer.width=view.width;layer.height=view.height;layer.style.cssText='position:absolute;pointer-events:none;top:'+view.offsetTop+'px;left:0;width:100%;height:'+view.clientHeight+'px';
  layer.getContext('2d').drawImage(view,0,0);
  fadeLayer=layer;view.after(layer);
  const a=layer.animate([{opacity:1},{opacity:0}],{duration:215,easing:'ease-out'});
  a.onfinish=()=>{layer.remove();if(fadeLayer===layer)fadeLayer=null};
}
function nextCamera(){
  return cam===0?(myTurn()&&!placing?1:2):cam===1?2:0;
}
function cameraStep(){
  if(!g||pull||busy?.detail)return;
  cancelInput();fadeView();unzoom();cam=nextCamera();resetLook();hud();requestPaint();
}
$('camera').onclick=cameraStep;
$('pick').onclick=()=>{
  placing=!placing;
  if(placing&&cam===1){fadeView();cam=2}
  lock=-1;hud();changed();
};
function setupPractice(which){
  drill=which;fresh(0);if(!drill)return;
  const situations=[
    null,
    {balls:{0:[-.125,.12],3:[.14,-.02],8:[.48,.389],9:[.57,.17]},power:38,aim:3},
    {balls:{0:[-.22,0],3:[.41,.41],8:[.68,-.41]},power:51,side:1},
    {balls:{0:[-.75,.03],9:[-.23,.03],3:[.32,.03]},power:83,tilt:49},
    {balls:{0:[-.4,0],3:[.32,.28],9:[.13,.01]},power:39,side:.9,top:-.32,tilt:42},
    {balls:{0:[.003,-.10],3:[.003,.32],8:[.68,-.41]},power:96,aim:3},
    ...matchDrills
  ];
  const d=situations[drill];
  for(const b of g.balls){const p=d.balls[b.id];if(p)g.balls[b.id]=ball(b.id,...p);else b.drop=0}
  shot={angle:d.aim?toBall(g.balls[0],g.balls[d.aim]):d.angle||0,power:d.power,top:d.top||0,side:d.side||0,tilt:d.tilt||0,error:0};
  g.initialOut=g.balls.filter(b=>b.drop>=0).length;
  showBalls(g.balls,true);requestPaint();hud();
}
$('drill').onclick=()=>{
  const choices=['整桌开球','高低杆走位','左右塞碰库','跳球解障','弧线球','袋口回弹',...matchDrills.map(d=>d.label)];
  const report='<a class="hint comparison" href="comparison/?v=5#'+(matchDrills[drill-6]?.key||'cut')+'" target="_blank" rel="noopener">查看录像采样与游戏球路对照 ↗</a>';
  dialog('选择练习球型',choices.map((s,i)=>(i===6?'<p class="hint">比赛复现 · 根据录像估算球位和杆法</p>':i===14?'<p class="hint">其他场次验证 · 保留模拟偏差</p>':'')+action('pose'+i,s,i===drill)).join('')+report);
  choices.forEach((_,i)=>$('pose'+i).onclick=()=>setupPractice(i));
};
$('reset').onclick=()=>setupPractice(drill);
$('undo').onclick=()=>{
  if(!myTurn()||!history.length)return;
  unzoom();const a=history.pop();g=a.before;lastPlay=history.at(-1)||null;newTurn(true);shot={...a.s};controls();changed();
};
$('replay').onclick=()=>{
  if(!myTurn()||!lastPlay)return;
  const {s,before,closeup}=lastPlay;
  const after=g,keepShot=shot;g=structuredClone(before);showBalls(g.balls,true);
  const sim=simulate(g.balls,s,closeup?'detail':true);
  let detail=null;
  if(closeup){
    // 只放大实算轨迹，按每秒 720 个物理步播放，不另造弹出动画。
    detail={cam,from:max(0,closeup.t-.125),until:min(sim.duration,closeup.t+.38)};
    fadeView();cam=2;unzoom();setCamera(g.balls[0],s.angle,cam);
    const focus=onScreen(closeup),r=view.getBoundingClientRect();
    zoomView(3.6,r.width/2,r.height/2);
    zoomX=clamp(focus.x-r.left-r.width/(2*zoomLevel),0,r.width-r.width/zoomLevel);
    zoomY=clamp(focus.y-r.top-r.height/(2*zoomLevel),0,r.height-r.height/zoomLevel);
  }
  beginMotion(s,sim,after,true,detail);busy.restore=keepShot;
};
function beginMotion(s,sim,after,replay=false,detail=null){
  const pulled=back;cancelInput();toast('');shot={...s};
  const speed=detail?.1:replay?.4:1,lead=detail?0:pulled>0?.086:.14+.14*s.power/100;
  busy={after,sim,s,start:now(),speed,lead,replay,detail,pulled,player:g.turn};
  ai=null;placing=false;lock=-1;
  sound.schedule(sim,lead,speed,detail?.from,detail?.until);hud();requestPaint();
}
function fire(s,authoritative=null){
  if(busy||!g)return;
  cancelPreview();
  const predict=mode==='online'&&!lan.host&&!authoritative;
  if(predict){
    if(!lan.send({type:'request',shot:s,seq:turnStamp})){netStatus('未连接到房间');return}
    netPending=true;
  }
  s={tilt:0,side:0,top:0,error:0,...s};
  const sim=simulate(g.balls,s);
  let next;
  if(mode==='practice'){
    const before=structuredClone(g);
    const target=drill===5?3:matchDrills[drill-6]?.closeup;
    const closeup=target&&sim.events.find(e=>e.id===target&&['liner','lip','jaw','drop'].includes(e.k));
    lastPlay={before,s:{...s},closeup};history.push(lastPlay);if(history.length>40)history.shift();
    const a=sim.balls.map(b=>({...b}));
    if(a[0].drop>=0)spot(a,0);
    if(!a.some(b=>b.id&&b.drop<0))spot(a,8);
    const pots=sim.pots.filter(n=>n>0);
    const out=sim.events.find(e=>e.k==='liner'&&a[e.id].drop<0&&!sim.pots.includes(e.id));
    const rattle=sim.events.find(e=>e.k==='jaw'&&a[e.id].drop<0&&!sim.pots.includes(e.id));
    const reason=sim.off.length?'球出台，可撤回':sim.pots.includes(0)?'白球落袋，已复位':pots.length?'打进 '+pots.join('、')+' 号球':out?'撞袋后衬回台，可慢放查看':rattle?'擦库嘴弹出，可慢放查看':sim.apex>.005?'最高离台 '+(sim.apex*100).toFixed(1)+' cm':'可撤回或慢动作回放';
    next={...g,shots:g.shots+1,reason,balls:a};
  }else next=authoritative||resolve(g,sim);
  if(mode==='online'&&lan.host){turnStamp++;lan.send({type:'shot',seq:turnStamp,shot:s,before:g,after:next})}
  beginMotion(s,sim,next);
  if(predict){
    busy.predicted=turnStamp+1;
    syncTimer=setTimeout(()=>{
      if(busy?.predicted&&netPending){netIssue='等待房主确认…';lan.send({type:'refresh'});hud()}
    },3000);
  }
}
function finishMove(silent=false){
  const b=busy;
  if(!silent&&(cam===1||zoomLevel>1))fadeView();
  unzoom();g=b.after;busy=null;
  if(cam===1&&(!settings.stayLow||g.turn!==b.player||g.hand))cam=0;
  if(b.replay){if(b.detail)cam=b.detail.cam;shot=b.restore;showBalls(g.balls,true);hud();requestPaint();return}
  if(g.winner>=0){score[g.winner]++;showBalls(g.balls);hud();requestPaint();if(!silent)endDialog();return}
  newTurn();
  if(b.queued&&lan.connected()){netMessage(b.queued);return}
  if(!silent&&g.hand)toast(g.reason+'，'+names()[g.turn]+'获得'+(g.hand===2?'线后':'')+'自由球',2500);
}
function updateAI(t){
  const u=clamp((t-ai.start)/ai.wait,0,1),w=u*u*(3-2*u),s=ai.s;
  shot.angle=ai.angle+wrap(s.angle-ai.angle)*w+sin(u*PI*2)*(1-w)*.034;
  shot.side=s.side*w;shot.top=s.top*w;shot.power=44+(s.power-44)*w;
  controls();requestPaint();
  if(u>=1&&$('shade').hidden){ai=null;fire(s)}
}
let back=0,drag=null,pull=null;
function updateView(t){
  if(!g){if(renderDirty){lobbyPose();paintView()}return}
  if(ai?.s)updateAI(t);
  if(cam===1)advanceLook(t);
  if(!renderDirty&&!busy&&!ai?.s)return;
  const w=g.balls[0],a=shot.angle;
  let distance=.017+back,arm=g.winner<0&&!placing;
  if(busy){
    const {sim,lead,start,speed,pulled}=busy;
    let clock=t-start-lead;
    const elapsed=(busy.detail?.from||0)+max(clock,0)*speed;
    if(clock<0){
      const f=clamp((t-start)/lead,0,1);
      const amount=.035+shot.power*.00137;
      distance=pulled?(.017+pulled)*(1-f*f):f<.71?.017+(amount-.017)*sin(f*PI/.71/2):amount*(1-((f-.71)/.29)**2);
    }else{
      arm=!busy.detail&&clock<.25;distance=-min(.069,velocity(shot.power)*.038)*min(1,clock/.075)+.18*max(0,(clock-.09)/.16);
      moveBalls(sim,elapsed);
    }
    if(elapsed>=(busy.detail?.until??sim.duration)){
      if(!busy.predicted){finishMove();updateView(t);return}
      busy.holding=true;
    }
  }
  setCamera(w,a,cam);
  if(cam===1)lookLabel();
  rod.visible=rodShadow.visible=arm;
  if(arm)cuePose(w,a,shot.top,shot.side,distance,shot.tilt);
  if(!busy&&g.winner<0&&myTurn())guide(g,a,placing?0:settings.line,placing,lock);
  else lines.visible=false;
  paintView();
}
// 静止画面无需每帧唤醒主线程。输入、联机、窗口大小或动画发生变化才重绘。
let frameHandle=0;
function ensureFrame(){if(!frameHandle)frameHandle=requestAnimationFrame(tick)}
function requestPaint(){renderDirty=true;ensureFrame()}
function tick(){
  frameHandle=0;updateView(now());
  if(ai?.s||busy&&!busy.holding||renderDirty)ensureFrame();
}
function tune(delta){
  if(myTurn()&&delta){lock=-1;shot.angle=wrap(shot.angle+delta);if(placing){placing=false;hud()}else controls();changed()}
}
function power(value){if(myTurn()){shot.power=clamp(Math.round(value),1,100);controls();changed()}}
$('power').oninput=()=>power(+$('power').value);
$('power').onpointerdown=()=>{if(myTurn()){back=.0013*shot.power;requestPaint()}};
$('power').addEventListener('input',()=>{back=.0013*shot.power});
for(const k of ['pointerup','change','pointercancel'])$('power').addEventListener(k,()=>{back=0;requestPaint()});
$('less').onclick=()=>tune(-PI/9000);$('more').onclick=()=>tune(PI/9000);
function pickPoint(e){
  if(!myTurn()||cam===1)return;
  const w=g.balls[0],p=worldPoint(e);if(!p)return;
  if(placing){
    if(g.hand&&g.balls.some(b=>b.id&&b.drop<0&&hypot(b.x-p.x,b.z-p.z)<.063)){placing=false;hud();pickPoint(e);return}
    if(canPlace(g.balls,0,p.x,p.z,g.hand===2||(!g.shots&&mode!=='practice'))){
      g.balls[0]=ball(0,p.x,p.z);if(!drill)shot.angle=initialAngle(g);showBalls(g.balls);controls();changed();
    }else toast('这里放不下白球');
    return;
  }
  const aim=g.balls.filter(b=>b.id&&b.drop<0).map(b=>{const c=onScreen(b);return {b,d:hypot(c.x-e.clientX,c.y-e.clientY)}}).sort((a,b)=>a.d-b.d)[0];
  const limit=max(.042,view.clientWidth<540?.082:.054);
  const j=holes.findIndex(([x,z])=>hypot(p.x-x,p.z-z)<(e.pointerType==='touch'?.10:.066));
  const onBall=aim&&hypot(aim.b.x-p.x,aim.b.z-p.z)<=R;
  if(j>=0&&lock>0&&settings.quick&&!onBall){
    const b=g.balls[lock];shot.angle=cutAngle(w,b,j);
    if(trace(g.balls,shot.angle).id!==lock)toast('这条线路有遮挡或角度过薄');
  }else if(aim&&(onBall||aim.d<13||hypot(aim.b.x-p.x,aim.b.z-p.z)<limit/zoomLevel)){
    lock=aim.b.id;shot.angle=toBall(w,aim.b);
  }else if(hypot(w.x-p.x,w.z-p.z)>.029){lock=-1;shot.angle=atan2(p.z-w.z,p.x-w.x)}
  controls();changed();
}
// 观察手势独立于出杆。横向瞄准和竖向升降在起拖时锁定，整次手势只做一件事。
const lookGoal={height:97,side:0},reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');
let lookDrag=null,lookTime=0,saveLook,lowHeight=97;
function resetLook(){
  lookGoal.side=eyePose.side=0;
  lookGoal.height=eyePose.height=Number.isFinite(settings.eye)?clamp(settings.eye,stance.min,stance.max):97;
  lookTime=now();
}
function lookLabel(){
  const side=Math.round(eyePose.side),cm=Math.round((camera.position.y+stance.bed)*100);
  const text=cm+' cm · '+(side?(side<0?'左':'右')+abs(side)+'°':'正中');
  if($('lookValue').textContent!==text)$('lookValue').textContent=text;
  const action=lookGoal.height>=stance.max-1?'俯身':'站起';
  if($('stand').firstChild.nodeValue!==action)$('stand').firstChild.nodeValue=action;
}
function lookAt(height,side){
  if(cam!==1||!g||!$('shade').hidden)return;
  lookGoal.height=clamp(height,stance.min,stance.max);
  lookGoal.side=clamp(side,-stance.limit,stance.limit);
  if(settings.eye!==lookGoal.height){
    settings.eye=lookGoal.height;
    clearTimeout(saveLook);saveLook=setTimeout(persist,180);
  }
  requestPaint();
}
function advanceLook(t){
  const dt=clamp(t-lookTime,0,.05);lookTime=t;
  const k=reduceMotion.matches?1:1-Math.exp(-dt*(lookDrag?35:15));
  for(const key of ['height','side']){
    const d=lookGoal[key]-eyePose[key];
    if(!d)continue;
    eyePose[key]=abs(d)<.015?lookGoal[key]:eyePose[key]+d*k;
    requestPaint();
  }
}
function standUp(){
  const standing=lookGoal.height>=stance.max-1;
  if(!standing)lowHeight=lookGoal.height;
  lookAt(standing?lowHeight:stance.max,lookGoal.side);
}
function centerLook(){lookAt(lookGoal.height,0)}
$('stand').onclick=standUp;$('centerView').onclick=centerLook;
function startLook(e,vertical=false){
  if(lookDrag||pull||cam!==1)return;
  e.currentTarget.setPointerCapture(e.pointerId);
  lookDrag={id:e.pointerId,vertical,x:e.clientX,y:e.clientY};
}
function moveLook(e){
  if(!lookDrag||lookDrag.id!==e.pointerId)return;
  const dx=e.clientX-lookDrag.x,dy=e.clientY-lookDrag.y;
  const fine=e.shiftKey?.2:1;
  const length=clamp(view.clientHeight*.46,128,305);
  lookAt(lookGoal.height-dy*fine*(stance.max-stance.min)/length,
    lookGoal.side+(lookDrag.vertical?0:dx*fine*stance.limit/min(290,view.clientWidth*.45)));
  lookDrag.x=e.clientX;lookDrag.y=e.clientY;
}
function stopLook(e){if(lookDrag?.id===e.pointerId)lookDrag=null}
const pad=$('lookPad');
pad.onpointerdown=e=>{if(!drag)startLook(e)};
pad.onpointermove=moveLook;
pad.onlostpointercapture=pad.onpointerup=pad.onpointercancel=stopLook;
view.oncontextmenu=pad.oncontextmenu=e=>{if(cam===1)e.preventDefault()};
const contacts=new Map();let pinch=null;
function pinchStats(){
  const [a,b]=[...contacts.values()];return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:max(1,hypot(a.x-b.x,a.y-b.y))};
}
view.addEventListener('wheel',e=>{
  if(!g||drag||pull||lookDrag)return;
  if(cam===1){
    e.preventDefault();
    const unit=e.deltaMode===1?16:e.deltaMode===2?view.clientHeight:1;
    lookAt(lookGoal.height-clamp(e.deltaY*unit,-120,120)*(e.shiftKey?.012:.06),lookGoal.side);return;
  }
  if(busy)return;
  e.preventDefault();zoomView(zoomLevel*Math.exp(-e.deltaY*.0025),e.offsetX,e.offsetY);
},{passive:false});
function pointerDown(e,fine=false){
  if(lookDrag)return;
  if(cam===1&&!fine&&!drag&&(e.button===2||busy&&e.button===0)){startLook(e);return}
  if(!myTurn()||e.button>0||pull)return;
  const el=e.currentTarget;
  if(!fine&&cam!==1){
    if(contacts.size>=2||drag?.fine)return;
    const r=view.getBoundingClientRect();contacts.set(e.pointerId,{x:e.clientX-r.left,y:e.clientY-r.top});
    el.setPointerCapture(e.pointerId);
    if(contacts.size===2){pinch=pinchStats();drag=null;return}
  }
  if(drag||contacts.size&&fine)return;
  el.setPointerCapture(e.pointerId);
  const w=g.balls[0],c=onScreen(w),p=!fine&&cam!==1?worldPoint(e):null;
  let id=-1;
  if(p&&placing){
    let distance=e.pointerType==='touch'?27:18;
    for(const b of g.balls)if(b.drop<0&&(!b.id||mode==='practice')){
      const pos=onScreen(b),d=hypot(e.clientX-pos.x,e.clientY-pos.y);
      if(d<distance){distance=d;id=b.id}
    }
  }
  // 抓杆尾或瞄准线时，绕白球按原抓取角度转动。其余区域作为相对转向手势。
  const angle=p?toBall(w,p):0,radius=hypot(c.x-e.clientX,c.y-e.clientY);
  const onAxis=p&&radius>18&&abs(sin(angle-shot.angle))*radius<(e.pointerType==='touch'?32:22);
  const tail=onScreen({x:w.x-.35*cos(shot.angle),z:w.z-.35*sin(shot.angle)});
  const tx=tail.x-c.x,ty=tail.y-c.y,len=max(1,hypot(tx,ty));
  drag={x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,fine,id,pointer:e.pointerId,
    moved:false,angle,onAxis,tail:onAxis&&cos(angle-shot.angle)<0,center:radius<=18,
    tx:tx/len,ty:ty/len,offsetX:id>=0?p.x-g.balls[id].x:0,offsetZ:id>=0?p.z-g.balls[id].z:0};
}
function pointerMove(e){
  if(lookDrag){moveLook(e);return}
  if(contacts.has(e.pointerId)){
    const r=view.getBoundingClientRect();contacts.set(e.pointerId,{x:e.clientX-r.left,y:e.clientY-r.top});
    if(pinch&&contacts.size>=2){
      const p=pinchStats();zoomView(zoomLevel*p.d/pinch.d,pinch.x,pinch.y,p.x-pinch.x,p.y-pinch.y);pinch=p;return;
    }
  }
  if(!drag||e.pointerId!==drag.pointer||!myTurn())return;
  const travel=hypot(e.clientX-drag.startX,e.clientY-drag.startY);
  if(!drag.moved&&travel<(drag.fine?.1:cam===1?4:e.pointerType==='touch'?3:1))return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(cam===1&&!drag.fine&&!drag.moved&&abs(dy)>abs(dx)){
    startLook(e,true);
    lookDrag.x=drag.x;lookDrag.y=drag.y;drag=null;moveLook(e);return;
  }
  drag.x=e.clientX;drag.y=e.clientY;drag.moved=true;
  if(drag.id!==-1){
    const id=drag.id,p=worldPoint(e);
    if(!p)return;
    const behind=mode!=='practice'&&(!g.shots||g.hand===2);
    const x=clamp(p.x-drag.offsetX,-X+R,behind?TABLE.string-X:X-R),z=clamp(p.z-drag.offsetZ,-Z+R,Z-R);
    if(canPlace(g.balls,id,x,z,behind)){
      g.balls[id]=ball(id,x,z);showBalls(g.balls);if(!g.shots&&!drill)shot.angle=initialAngle(g);changed();
    }
  }else if(!placing||drag.fine){
    const fine=e.shiftKey?.13:1;
    if(drag.fine){tune(dx*PI/54000*fine);return}
    if(drag.onAxis){
      const w=g.balls[0],pos=onScreen(w),p=worldPoint(e);
      if(!p)return;
      const a=toBall(w,p),d=wrap(a-drag.angle);
      drag.angle=a;
      if(hypot(e.clientX-pos.x,e.clientY-pos.y)>16&&abs(d)<PI/2)tune(d*fine);
      return;
    }
    // 小位移低增益，长距离加快。增益由累计位移决定，避免事件频率改变手感。
    const amount=(x,y)=>{
      const s=cam===1?x:drag.tx*y-(abs(drag.ty)<.22?1:drag.ty)*x;
      const fast=cam===1?.00135:.0042,slow=cam===1?.00023:.00065;
      return fast*s-(fast-slow)*40*Math.tanh(s/40);
    };
    const x=e.clientX-drag.startX,y=e.clientY-drag.startY;
    tune((amount(x,y)-amount(x-dx,y-dy))*fine/zoomLevel);
  }
}
function pointerEnd(e){
  stopLook(e);
  contacts.delete(e.pointerId);if(contacts.size<2)pinch=null;
  if(!drag||e.pointerId!==drag.pointer)return;
  if(!drag.moved&&!drag.fine&&e.type==='pointerup'&&!drag.tail&&(!drag.center||placing))pickPoint(e);
  drag=null;
}
for(const el of [view,$('ruler')]){
  el.onpointerdown=e=>pointerDown(e,el!==view);el.onpointermove=pointerMove;el.onpointerup=el.onpointercancel=el.onlostpointercapture=pointerEnd;
}
function shoot(err=0){
  if(!myTurn()||!$('shade').hidden)return;
  if(placing){placing=false;hud();requestPaint();return}
  sound.init();shot.error=err;drag=null;fire(packageShot());
}
$('shoot').onpointerdown=e=>{
  if(!myTurn()||pull||drag||lookDrag||contacts.size)return;
  e.currentTarget.setPointerCapture(e.pointerId);
  pull={id:e.pointerId,x:e.clientX,y:e.clientY,power:shot.power,manual:false,cancel:false};
};
$('shoot').onpointermove=e=>{
  if(!pull||e.pointerId!==pull.id)return;
  const dy=pull.y-e.clientY,dx=e.clientX-pull.x;
  if(!placing&&(dy>10||pull.manual)){pull.manual=true;power(dy/max(1.2,min(2.45,innerHeight*.003)));back=shot.power*.00146;changed()}
  pull.cancel=dx<-68||dy< -40;
  $('shoot').querySelector('span').textContent=pull.cancel?'取消':pull.manual?shot.power+'%':placing?'瞄准':'出杆';
};
function release(e){
  if(!pull||e.pointerId!==pull.id)return;
  const {manual,cancel,power:p,x}=pull;pull=null;requestPaint();
  shootLabel();
  if(e.type!=='pointerup'||cancel||!$('shade').hidden){back=0;power(p);return}
  const offset=e.clientX-x;
  shoot(manual?clamp(Math.sign(offset)*max(0,abs(offset)-7)*.000088,-.007,.007)*(shot.power/100):0);
}
$('shoot').onpointerup=$('shoot').onpointercancel=$('shoot').onlostpointercapture=release;
$('shoot').onclick=e=>{if(!e.detail)shoot()};
function cancelInput(){
  contacts.clear();pinch=null;drag=lookDrag=null;back=0;requestPaint();
  if(pull){
    const prev=pull;pull=null;
    if(g){power(prev.power);shootLabel()}
  }
}
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&clickOutside){dismiss(true);return}
  if(!g||!$('shade').hidden||e.metaKey||e.ctrlKey||e.altKey||e.isComposing)return;
  if(e.key==='Escape'){cancelInput();return}
  if(pull||contacts.size||drag||lookDrag)return;
  const key=e.code;
  if(cam===1&&['KeyI','KeyK','KeyJ','KeyL','KeyC','KeyH'].includes(key)){
    e.preventDefault();
    if(key==='KeyC'){centerLook();return}
    if(key==='KeyH'){if(!e.repeat)standUp();return}
    const step=e.shiftKey?.5:3;
    lookAt(lookGoal.height+step*(key==='KeyI'?1:key==='KeyK'?-1:0),lookGoal.side+step*(key==='KeyL'?1:key==='KeyJ'?-1:0));return;
  }
  if(key==='KeyV'){e.preventDefault();if(!e.repeat)cameraStep();return}
  if(!myTurn())return;
  if(key==='Space'){e.preventDefault();if(!e.repeat)shoot();return}
  const turn={ArrowLeft:-1,ArrowRight:1,KeyA:-1,KeyD:1}[key];
  if(turn){
    e.preventDefault();
    tune(turn*PI/180*(e.shiftKey?.003:e.repeat?.038:.012));return;
  }
  if(key==='ArrowDown'||key==='ArrowUp'){
    e.preventDefault();power(shot.power+(key==='ArrowDown'?-1:1)*(e.shiftKey?5:1));return;
  }
  const axis={KeyW:'top',KeyS:'top',KeyQ:'side',KeyE:'side'}[key];
  if(axis){
    const step=e.shiftKey?.025:.125;
    shot[axis]=clamp(shot[axis]+(['KeyW','KeyE'].includes(key)?step:-step),-1,1);
    const l=max(1,hypot(shot.top,shot.side));
    shot.top/=l;shot.side/=l;
    if(abs(shot[axis])<1e-7)shot[axis]=0;
  }else if(key==='KeyR'){shot.top=shot.side=shot.tilt=0}
  else if(key==='KeyZ'||key==='KeyX')shot.tilt=clamp(shot.tilt+(key==='KeyZ'?-1:1)*(e.shiftKey?1:5),0,70);
  else return;
  e.preventDefault();controls();changed();
});
window.addEventListener('resize',()=>{cancelInput();sizeView()});
new ResizeObserver(sizeView).observe(view);
view.addEventListener('webglcontextrestored',()=>{sizeView();requestPaint()});
window.addEventListener('blur',cancelInput);
document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelInput()});
setAudio();sizeView();engineReady();tint();if(!g){lobbyPose();paintView()}
// 大厅的首帧由同一张球台预渲染。第一帧实时渲染完成后释放它。
$('poster')?.remove();
performance.mark('scene-ready');
if(location.hash==='#pocket'){
  start('practice');setupPractice(5);cam=2;hud();requestPaint();
}
const preset=matchDrills.findIndex(d=>'#'+d.key===location.hash);
if(preset>=0){
  start('practice');setupPractice(6+preset);cam=preset===0?1:2;hud();requestPaint();
}

// WebGL 和大厅已经可操作后再安装离线缓存。缺少权限、私密模式或缓存满时仍可正常联网开局。
if('serviceWorker' in navigator&&document.querySelector('[data-source="game/play.js"]')){
  window.addEventListener('load',()=>setTimeout(()=>{
    navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'}).catch(()=>{});
  },2300),{once:true});
}
