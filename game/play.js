'use strict';
const icon=id=>'<svg><use href="#s-'+id+'"/></svg>';
const settings={volume:82,muted:false,tier:0,line:2,cloth:0,quick:true};
try{const saved=JSON.parse(localStorage.getItem('nightbreak-v1'));if(saved)Object.assign(settings,saved)}catch{}
function persist(){try{localStorage.setItem('nightbreak-v1',JSON.stringify(settings))}catch{}}
let mode='',g=null,shot={},busy=null,ai=null,placing=false,lock=-1,cam=0,prevCam=0,camSwitch=0,score=[0,0],round=1,history=[],lastPlay=null;
let clickOutside=null,toastTimer,netPending=false,netIssue='',netDelay=0,netWait=false,turnStamp=0,drill=0;
const now=()=>performance.now()/1000,seed=()=>Math.floor(Math.random()*1e9);
const localSeat=()=>mode==='online'&&!lan.host?1:0;
const myTurn=()=>g&&g.winner<0&&!busy&&!ai&&!netPending&&(mode!=='online'||(lan.connected()&&g.turn===localSeat()))&&(mode!=='ai'||g.turn===0);
const names=()=>mode==='pass'?['玩家一','玩家二']:mode==='ai'?['你',['AI · 入门','AI · 进阶','AI · 高手'][settings.tier]]:mode==='online'?(lan.host?['你','好友']:['好友','你']):['练习',''];
const action=(id,text,gold=false)=>'<button class="action '+(gold?'gold':'')+'" id="'+id+'">'+text+'</button>';
function toast(text,ms=1950){
  clearTimeout(toastTimer);$('toast').hidden=!text;$('toast').textContent=text;
  if(text)toastTimer=setTimeout(()=>$('toast').hidden=true,ms);
}
function dialog(title,html,cancel=()=>{},name=''){
  toast('');clickOutside=cancel;$('body').className=name;$('title').textContent=title;$('body').innerHTML=html;
  $('close').hidden=!cancel;$('shade').hidden=false;$('dialog').scrollTop=0;
}
function dismiss(cancel=false){
  if($('shade').hidden)return;
  const fn=clickOutside;clickOutside=null;$('shade').hidden=true;
  if(cancel&&fn)fn();
}
$('shade').onclick=e=>{if(e.target===$('shade')&&clickOutside)dismiss(true)};
$('close').onclick=()=>dismiss(true);
function setAudio(){
  sound.set(settings.muted?0:settings.volume/100);
  document.querySelectorAll('[data-sound]').forEach(el=>{el.innerHTML=icon(settings.muted||!settings.volume?'mute':'vol');el.title=settings.muted?'开启音效':'关闭音效'});
  persist();
}
document.addEventListener('pointerdown',()=>sound.init(),{capture:true});
document.querySelectorAll('[data-sound]').forEach(el=>el.onclick=()=>{
  settings.muted=!settings.muted;if(!settings.volume){settings.volume=82;settings.muted=false}setAudio();
});
function range(el){el.style.setProperty('--percent',100*(+el.value- +el.min)/(+el.max- +el.min)+'%')}
function tint(){
  clothColor.value.set(...[[.066,.462,.35],[.052,.393,.556],[.432,.125,.163]][settings.cloth]);renderDirty=true;
}
function options(){
  dialog('球房设置',
    '<div class="option">击球音量<input aria-label="击球音量" type="range" id="volume" min="0" max="100" value="'+(settings.muted?0:settings.volume)+'"></div>'+
    '<label class="option">台呢颜色<select id="cloth"><option>松石绿</option><option>赛事蓝</option><option>酒红</option></select></label>'+
    '<label class="option">瞄准辅助<select id="line"><option>关闭</option><option>短线</option><option>标准</option><option>延长线</option></select></label>'+
    '<label class="option">点球再点袋口辅助瞄准<input type="checkbox" id="quick"></label>'+
    action('guideHelp','操作与规则')+(document.fullscreenEnabled?action('fullscreen',document.fullscreenElement?'退出全屏':'进入全屏'):'')+action('done','完成',true));
  for(const k of ['cloth','line']){
    $(k).selectedIndex=settings[k];$(k).onchange=()=>{settings[k]=$(k).selectedIndex;persist();tint()};
  }
  $('quick').checked=settings.quick;$('quick').onchange=()=>{settings.quick=$('quick').checked;persist()};
  const v=$('volume');range(v);v.oninput=()=>{range(v);settings.volume=+v.value;settings.muted=!settings.volume;setAudio()};
  $('guideHelp').onclick=help;$('done').onclick=()=>dismiss();
  if($('fullscreen'))$('fullscreen').onclick=()=>{(document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()).catch(()=>toast('当前浏览器不支持全屏'));dismiss()};
}
function help(){
  dialog('操作与规则',
    '<p><b>瞄准</b>点目标球，再点袋口可对准进球线。左右拖动台面转杆，微调尺修正角度。双指或滚轮可放大，出杆时自动恢复全台。瞄准线不补偿加塞和抬杆。</p>'+
    '<p><b>出杆</b>滑动力度条，点出杆。也可以从出杆键向上拖，松手击球，左滑取消。拖动出杆时横向偏移会略微带偏杆头。</p>'+
    '<p><b>击点</b>点左下角白球，上推跟进，下拉回旋，左右加塞。抬高杆尾可打弧线或跳球。电脑可用方向键微调，空格出杆，V 切视角。</p>'+
    '<p><b>中式八球 · 球房规则</b>开球进球或至少四颗目标球碰库才有效，否则换人重开。开球不分色，黑 8 复位。随后合法打进与首碰同组的球确定花色。</p>'+
    '<p><b>换手</b>进己方球可连打。白球落袋、球出台、首碰错误或碰球后无进球且无球碰库，判对方自由球。开球犯规限线后。</p>'+
    '<p><b>胜负</b>清完己方球，下一杆合法打进黑 8 即胜，不用指袋。提前进黑 8 或进黑 8 同时犯规即负。</p>'+action('gotIt','知道了',true));
  $('gotIt').onclick=()=>dismiss();
}
document.querySelectorAll('[data-settings]').forEach(el=>el.onclick=options);
document.querySelectorAll('[data-help]').forEach(el=>el.onclick=help);
$('computer').onclick=()=>{
  const descriptions=['适合第一局，偶尔打偏','兼顾准度与走位','多杆试算，争取清台'];
  dialog('人机对局',['入门','进阶','高手'].map((s,i)=>'<button class="rowbutton" id="tier'+i+'"><strong>'+s+'</strong><small>'+descriptions[i]+'</small></button>').join('')+action('start','开始对局',true));
  function choose(i){settings.tier=i;for(let j=0;j<3;j++)$('tier'+j).classList.toggle('selected',j===i);persist()}
  choose(settings.tier);
  for(let i=0;i<3;i++)$('tier'+i).onclick=()=>choose(i);
  $('start').onclick=()=>start('ai');
};
$('friends').onclick=()=>friendMenu();
function friendMenu(){
  dialog('好友对局',action('host','创建联机房间',true)+action('join','输入房间号')+action('pass','同屏轮流打')+'<p class="hint">联机时把房间号或链接发给好友，双方保持页面打开。仅联机时使用 PeerJS 建立连接。</p>');
  $('pass').onclick=()=>start('pass');
  $('host').onclick=()=>enterRoom(true,lan.makeCode());
  $('join').onclick=()=>joinMenu('');
}
function joinMenu(code){
  dialog('加入房间','<input type="text" inputmode="numeric" id="code" maxlength="6" aria-label="六位房间号" placeholder="六位房间号">'+action('go','加入对局',true));
  $('code').value=code;
  $('go').onclick=()=>{const c=$('code').value.trim();if(!/^[0-9]{6}$/.test(c)){toast('请输入六位数字');return}enterRoom(false,c)};
  $('code').onkeydown=e=>{if(e.key==='Enter')$('go').click()};if(!code)$('code').focus();
}
function enterRoom(host,code){
  netWait=true;netIssue='';
  dialog(host?'邀请好友':'正在加入','<p class="hint" id="status">正在连接房间服务…</p><div id="invite"></div>'+action('cancel','返回'),()=>{netWait=false;lan.end()});
  $('cancel').onclick=()=>{dismiss(true);friendMenu()};
  lan.begin(host,code);
}
function roomOpened(code){
  if(!netWait||!$('invite'))return;
  const url=location.href.split('#')[0].split('?')[0]+'#room='+code;
  $('status').textContent='房间已开，等待好友加入';
  $('invite').innerHTML='<div id="qr"></div><div id="roomCode">'+code+'</div>'+action('copy','复制邀请链接',true);
  const qr=qrcode(0,'M');qr.addData(url);qr.make();$('qr').innerHTML=qr.createImgTag(5,15,'邀请好友扫码加入');
  $('copy').onclick=async()=>{try{await navigator.clipboard.writeText(url);$('copy').textContent='链接已复制'}catch{window.prompt('邀请链接',url)}};
}
function netStatus(msg){
  if(netWait&&$('status'))$('status').textContent=msg;
  if(mode==='online'){netIssue=msg;netPending=false;hud()}
}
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
  if(!host&&(!validGame(m.g)||!Number.isSafeInteger(m.seq)||!Number.isSafeInteger(m.round)||
    !Array.isArray(m.score)||m.score.length!==2||!m.score.every(Number.isSafeInteger))){
    lan.end();netStatus('房间版本不兼容，请重新建房');return;
  }
  netWait=false;netIssue='';netPending=false;
  if(host){
    if(mode!=='online')start('online');
    syncGame();hud();renderDirty=true;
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
  if(m.type==='reset'&&!lan.host)return;
  if(m.type==='leave'){lan.end();netStatus('对方已离开，点击左上角返回大厅');return}
  if(m.type==='again'&&lan.host&&g.winner>=0){again();return}
  if(m.type==='peek'&&!busy&&g.turn!==localSeat()&&m.seq===turnStamp&&validShot(m.shot)){
    shot=m.shot;
    if((g.hand||!g.shots)&&canPlace(g.balls,0,shot.wx,shot.wz,g.hand===2||!g.shots)){g.balls[0]=ball(0,shot.wx,shot.wz);showBalls(g.balls)}
    renderDirty=true;controls();return;
  }
  if(m.type==='request'&&lan.host){
    if(m.seq!==turnStamp||g.turn!==1||busy||g.winner>=0||!validShot(m.shot)){syncGame();return}
    if(g.hand){
      if(!canPlace(g.balls,0,m.shot.wx,m.shot.wz,g.hand===2)){syncGame();return}
      g.balls[0]=ball(0,m.shot.wx,m.shot.wz);showBalls(g.balls);
    }
    fire(m.shot);return;
  }
  if(m.type==='shot'&&!lan.host&&m.seq===turnStamp+1&&validShot(m.shot)&&validGame(m.before)&&validGame(m.after)){
    if(busy)finishMove(true);
    g=m.before;showBalls(g.balls);netPending=false;turnStamp=m.seq;
    fire(m.shot,m.after);
  }
}
function packageShot(){return {...shot,wx:g.balls[0].x,wz:g.balls[0].z}}
function changed(){
  renderDirty=true;
  if(mode==='online'&&myTurn()&&now()-netDelay>.07){netDelay=now();lan.send({type:'peek',seq:turnStamp,shot:packageShot()})}
}
$('practice').onclick=()=>start('practice');
$('home').onclick=()=>dialog('离开球桌？','<p>当前球局将结束。</p>'+action('stay','继续对局',true)+action('leave','返回大厅'),()=>{});
$('shade').addEventListener('click',e=>{if(e.target.id==='stay')dismiss();if(e.target.id==='leave')home()});
function home(){
  dismiss();if(mode==='online'){lan.send({type:'leave'});lan.end()}
  mode='';g=busy=ai=lastPlay=null;history=[];netWait=netPending=false;toast('');sound.stop();
  $('app').classList.remove('ingame');$('play').hidden=true;$('lobby').hidden=false;
  sizeView();lobbyPose();renderDirty=true;
}
function start(m){
  drill=0;mode=m;score=[0,0];round=1;turnStamp=0;netIssue='';netPending=false;cam=prevCam=0;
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
  shot={angle:initialAngle(g),top:0,side:0,power:g.shots?44:92,tilt:0,error:0};lock=-1;placing=!!g.hand;ai=null;
  showBalls(g.balls,reset);renderDirty=true;
  if(mode==='ai'&&g.turn===1&&g.winner<0)prepareAI();
  hud();
}
function prepareAI(){
  const s=plan(g,settings.tier);
  const start=now();ai={s,start,angle:shot.angle,wait:1.2+Math.random()*.54};
  if(g.hand&&canPlace(g.balls,0,s.wx,s.wz,g.hand===2)){g.balls[0]=ball(0,s.wx,s.wz);showBalls(g.balls)}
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
  $('turn').textContent=netIssue?'联机提示':busy?(busy.replay?'慢动作回放':'击球中'):practice?(placing?'摆球中':'自由练球'):ai?'AI 瞄准中':netPending?'同步中':names()[g.turn]+(!g.shots?'开球':g.hand?'自由球':'击球');
  $('advice').textContent=netIssue||(busy?'':practice&&placing?'拖动任意球，完成后点「瞄准」':g.hand&&mine&&placing?(g.hand===2?'在线后拖动白球':'拖动白球，点「瞄准」'):(g.reason||(!g.shots?'滑动力度条，点出杆':'点球瞄准，拖动微调')));
  $('shoot').innerHTML=(placing?'瞄准':'出杆')+icon('arrow');
  $('controls').classList.toggle('blocked',!mine);
  for(const el of $('controls').querySelectorAll('button,input'))el.disabled=!mine;
  $('actions').hidden=!!busy||!mine;
  if(practice&&drill&&g.shots===0&&!busy&&!placing)$('advice').textContent=['','同样力度，换高低杆试试','切换左右塞，看碰库后的线路','抬杆越过 9 号球，打到红 3','看白球如何绕弯'][drill];
  $('pick').hidden=!(practice||g.hand||!g.shots);$('pick').textContent=placing?'瞄准':!g.shots&&!practice?'摆白球':'摆球';
  $('drill').hidden=!practice;$('reset').hidden=!practice;$('undo').hidden=!practice||!history.length;$('replay').hidden=!practice||!lastPlay;
  controls();
}
function spinName(s=shot){
  const h=s.side<-.055?'左':s.side>.055?'右':'',v=s.top<-.055?'低杆':s.top>.055?'高杆':'';
  return h+(v||(h?'塞':'中杆'));
}
function dot(el,s,scale){el.style.left=50+s.side*scale+'%';el.style.top=50-s.top*scale+'%'}
function controls(){
  $('power').value=Math.round(shot.power);range($('power'));$('powerText').textContent=Math.round(shot.power)+'%';
  dot($('spin').querySelector('.point'),shot,34);
  $('spinText').textContent=spinName()+(shot.tilt?' '+shot.tilt+'°':'');
  $('camera').querySelector('span').textContent=['俯身','俯视','全台'][cam];
  const shift=(shot.angle*5800)%35;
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
function cameraStep(){
  if(!g)return;unzoom();
  prevCam=cam;cam=(cam+1)%3;camSwitch=now();if(placing&&cam===1)placing=false;hud();renderDirty=true;
}
$('camera').onclick=cameraStep;
$('pick').onclick=()=>{placing=!placing;if(placing)cam=0;prevCam=cam;camSwitch=0;lock=-1;hud();changed()};
function setupPractice(which){
  drill=which;fresh(0);if(!drill)return;
  const situations=[
    null,
    {balls:{0:[-.39,.26],3:[.14,-.02],8:[.48,.389],9:[.57,.17]},power:50,aim:3},
    {balls:{0:[-.22,0],3:[.41,.41],8:[.68,-.41]},power:51,side:1},
    {balls:{0:[-.75,.03],9:[-.23,.03],3:[.32,.03]},power:83,tilt:49},
    {balls:{0:[-.4,0],3:[.32,.28],9:[.13,.01]},power:39,side:.9,top:-.32,tilt:42}
  ];
  const d=situations[drill];
  for(const b of g.balls){const p=d.balls[b.id];if(p)g.balls[b.id]=ball(b.id,...p);else b.drop=0}
  shot={angle:d.aim?toBall(g.balls[0],g.balls[d.aim]):0,power:d.power,top:d.top||0,side:d.side||0,tilt:d.tilt||0,error:0};
  g.initialOut=g.balls.filter(b=>b.drop>=0).length;
  showBalls(g.balls,true);renderDirty=true;hud();
}
$('drill').onclick=()=>{
  dialog('选择练习球型',['整桌开球','高低杆走位','左右塞碰库','跳球解障','弧线球'].map((s,i)=>action('pose'+i,s,i===drill)).join(''));
  for(let i=0;i<5;i++)$('pose'+i).onclick=()=>setupPractice(i);
};
$('reset').onclick=()=>setupPractice(drill);
$('undo').onclick=()=>{
  if(!myTurn()||!history.length)return;
  unzoom();const a=history.pop();g=a.before;lastPlay=history.at(-1)||null;newTurn(true);shot={...a.s};controls();changed();
};
$('replay').onclick=()=>{
  if(!myTurn()||!lastPlay)return;
  const {s,before}=lastPlay;
  const after=g,keepShot=shot;g=structuredClone(before);showBalls(g.balls,true);
  beginMotion(s,simulate(g.balls,s),after,true);busy.restore=keepShot;
};
function beginMotion(s,sim,after,replay=false){
  unzoom();shot={...s};const speed=replay?.48:1,lead=.14+.14*s.power/100;
  busy={after,sim,s,start:now(),speed,lead,replay};
  ai=null;placing=false;lock=-1;
  sound.schedule(sim,lead,speed);hud();renderDirty=true;
}
function fire(s,authoritative=null){
  if(busy||!g)return;
  if(mode==='online'&&!lan.host&&!authoritative){
    if(!lan.send({type:'request',shot:s,seq:turnStamp})){netStatus('未连接到房间');return}
    netPending=true;hud();return;
  }
  s={tilt:0,side:0,top:0,error:0,...s};
  const sim=simulate(g.balls,s);
  let next;
  if(mode==='practice'){
    const before=structuredClone(g);
    lastPlay={before,s:{...s}};history.push(lastPlay);if(history.length>40)history.shift();
    const a=sim.balls.map(b=>({...b}));
    if(a[0].drop>=0)spot(a,0);
    if(!a.some(b=>b.id&&b.drop<0))spot(a,8);
    const pots=sim.pots.filter(n=>n>0);
    const reason=sim.off.length?'球出台，可撤回':sim.pots.includes(0)?'白球落袋，已复位':pots.length?'打进 '+pots.join('、')+' 号球':sim.apex>.005?'最高离台 '+(sim.apex*100).toFixed(1)+' cm':'可撤回或慢动作回放';
    next={...g,shots:g.shots+1,reason,balls:a};
  }else next=authoritative||resolve(g,sim);
  if(mode==='online'&&lan.host){turnStamp++;lan.send({type:'shot',seq:turnStamp,shot:s,before:g,after:next})}
  beginMotion(s,sim,next);
}
function finishMove(silent=false){
  const b=busy;g=b.after;busy=null;
  if(b.replay){shot=b.restore;showBalls(g.balls,true);hud();renderDirty=true;return}
  if(g.winner>=0){score[g.winner]++;showBalls(g.balls);hud();renderDirty=true;if(!silent)endDialog();return}
  newTurn();if(!silent&&g.hand)toast(g.reason+'，'+names()[g.turn]+'获得'+(g.hand===2?'线后':'')+'自由球',2500);
}
function updateAI(t){
  const u=clamp((t-ai.start)/ai.wait,0,1),w=u*u*(3-2*u),s=ai.s;
  shot.angle=ai.angle+wrap(s.angle-ai.angle)*w+sin(u*PI*2)*(1-w)*.034;
  shot.side=s.side*w;shot.top=s.top*w;shot.power=44+(s.power-44)*w;
  controls();renderDirty=true;
  if(u>=1&&$('shade').hidden){ai=null;fire(s)}
}
let back=0,drag=null,pull=null;
function updateView(t){
  if(!g){if(renderDirty){lobbyPose();paintView()}return}
  if(ai)updateAI(t);
  if(!renderDirty&&!busy&&!ai&&t-camSwitch>.45)return;
  const w=g.balls[0],a=shot.angle;
  let close=cam===1?1:0,angleMode=cam;
  if(t-camSwitch<.4&&prevCam!==cam&&(prevCam===1||cam===1)){
    close=clamp((t-camSwitch)/.37,0,1);if(cam!==1)close=1-close;angleMode=1;
  }
  let distance=.017+back,arm=g.winner<0&&!placing;
  if(busy){
    const {sim,lead,start,speed}=busy;
    let clock=t-start-lead;
    const elapsed=max(clock,0)*speed;
    if(clock<0){
      const f=clamp((t-start)/lead,0,1);
      const amount=.035+shot.power*.00137;
      distance=f<.71?.017+(amount-.017)*sin(f*PI/.71/2):amount*(1-((f-.71)/.29)**2);
    }else{
      arm=clock<.25;distance=-.07*min(1,clock/.07)+.24*max(0,(clock-.09)/.16);
      moveBalls(sim,elapsed);
      if(cam===1)close=1-clamp((clock-.31)/.73,0,1);
    }
    if(elapsed>=sim.duration){finishMove();updateView(t);return}
  }
  setCamera(w,a,angleMode,close);
  rod.visible=rodShadow.visible=arm;
  if(arm)cuePose(w,a,shot.top,shot.side,distance,shot.tilt);
  if(!busy&&g.winner<0&&myTurn())guide(g,a,placing?0:settings.line,placing||!!g.hand,lock);
  else lines.visible=false;
  paintView();
}
function tick(){
  requestAnimationFrame(tick);updateView(now());
}
function tune(delta){
  if(myTurn()){shot.angle=wrap(shot.angle+delta);if(placing){placing=false;hud()}else controls();changed()}
}
function power(value){if(myTurn()){shot.power=clamp(Math.round(value),1,100);controls();changed()}}
$('power').oninput=()=>power(+$('power').value);
$('power').onpointerdown=()=>{if(myTurn()){back=.0013*shot.power;renderDirty=true}};
$('power').addEventListener('input',()=>{back=.0013*shot.power});
for(const k of ['pointerup','change','pointercancel'])$('power').addEventListener(k,()=>{back=0;renderDirty=true});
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
  const j=holes.findIndex(([x,z])=>hypot(p.x-x,p.z-z)<.111);
  if(j>=0&&lock>0&&settings.quick){
    const b=g.balls[lock];shot.angle=cutAngle(w,b,j);
    if(trace(g.balls,shot.angle).id!==lock)toast('这条线路有遮挡或角度过薄');
  }else if(aim&&(aim.d<17||hypot(aim.b.x-p.x,aim.b.z-p.z)<limit/zoomLevel)){
    lock=aim.b.id;shot.angle=toBall(w,aim.b);
  }else if(hypot(w.x-p.x,w.z-p.z)>.029){lock=-1;shot.angle=atan2(p.z-w.z,p.x-w.x)}
  controls();changed();
}
const contacts=new Map();let pinch=null;
function pinchStats(){
  const [a,b]=[...contacts.values()];return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:max(1,hypot(a.x-b.x,a.y-b.y))};
}
view.addEventListener('wheel',e=>{
  if(!g||busy||cam===1)return;
  e.preventDefault();zoomView(zoomLevel*Math.exp(-e.deltaY*.0025),e.offsetX,e.offsetY);
},{passive:false});
function pointerDown(e,fine=false){
  if(!fine&&cam!==1&&!busy&&g){
    const r=view.getBoundingClientRect();contacts.set(e.pointerId,{x:e.clientX-r.left,y:e.clientY-r.top});
    view.setPointerCapture(e.pointerId);
    if(contacts.size>=2){pinch=pinchStats();drag=null;return}
  }
  if(!myTurn()||e.button>0||drag)return;
  const el=e.currentTarget;el.setPointerCapture(e.pointerId);
  let id=-1;
  if(!fine&&cam!==1&&(placing||g.hand||!g.shots)){
    let distance=27;
    for(const b of g.balls)if(b.drop<0&&(!b.id||mode==='practice'&&placing)){
      const c=onScreen(b),d=hypot(e.clientX-c.x,e.clientY-c.y);
      if(d<distance){distance=d;id=b.id}
    }
  }
  drag={x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,fine,id,pointer:e.pointerId,moved:false};
}
function pointerMove(e){
  if(contacts.has(e.pointerId)){
    const r=view.getBoundingClientRect();contacts.set(e.pointerId,{x:e.clientX-r.left,y:e.clientY-r.top});
    if(pinch&&contacts.size>=2){
      const p=pinchStats();zoomView(zoomLevel*p.d/pinch.d,pinch.x,pinch.y,p.x-pinch.x,p.y-pinch.y);pinch=p;return;
    }
  }
  if(!drag||e.pointerId!==drag.pointer||!myTurn())return;
  if(!drag.moved&&hypot(e.clientX-drag.startX,e.clientY-drag.startY)<3)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  drag.x=e.clientX;drag.y=e.clientY;drag.moved=true;
  if(drag.id!==-1){
    const id=drag.id,p=worldPoint(e);
    if(!p)return;
    const behind=mode!=='practice'&&(!g.shots||g.hand===2);
    const x=clamp(p.x,-X+R,behind?-.635:X-R),z=clamp(p.z,-Z+R,Z-R);
    if(canPlace(g.balls,id,x,z,behind)){
      g.balls[id]=ball(id,x,z);showBalls(g.balls);if(!g.shots&&!drill)shot.angle=initialAngle(g);changed();
    }
  }else if(!placing||drag.fine){
    const factor=drag.fine?.000106:cam===1?.00105:clamp(.003+abs(dx)*.00028,.003,.008);
    tune(dx*factor/(drag.fine?1:zoomLevel));
  }
}
function pointerEnd(e){
  contacts.delete(e.pointerId);if(contacts.size<2)pinch=null;
  if(!drag||e.pointerId!==drag.pointer)return;
  if(!drag.moved&&!drag.fine&&e.type==='pointerup')pickPoint(e);
  drag=null;
}
for(const el of [view,$('ruler')]){
  el.onpointerdown=e=>pointerDown(e,el!==view);el.onpointermove=pointerMove;el.onpointerup=el.onpointercancel=pointerEnd;
}
function shoot(err=0){
  if(!myTurn()||!$('shade').hidden)return;
  if(placing){placing=false;hud();renderDirty=true;return}
  sound.init();shot.error=err;drag=null;back=0;fire(packageShot());
}
$('shoot').onpointerdown=e=>{
  if(!myTurn()||pull)return;
  e.currentTarget.setPointerCapture(e.pointerId);
  pull={id:e.pointerId,x:e.clientX,y:e.clientY,power:shot.power,manual:false,cancel:false};
};
$('shoot').onpointermove=e=>{
  if(!pull||e.pointerId!==pull.id)return;
  const dy=pull.y-e.clientY,dx=e.clientX-pull.x;
  if(dy>10||pull.manual){pull.manual=true;power(dy/max(1.2,min(2.45,innerHeight*.003)));back=shot.power*.00146;changed()}
  pull.cancel=dx<-68||dy< -40;
  $('shoot').textContent=pull.cancel?'取消':pull.manual?shot.power+'%':'出杆';
};
function release(e){
  if(!pull||e.pointerId!==pull.id)return;
  const {manual,cancel,power:p,x}=pull;pull=null;back=0;renderDirty=true;
  $('shoot').innerHTML=(placing?'瞄准':'出杆')+icon('arrow');
  if(e.type==='pointercancel'||cancel){power(p);return}
  const offset=e.clientX-x;
  shoot(manual?clamp(Math.sign(offset)*max(0,abs(offset)-7)*.000088,-.007,.007)*(shot.power/100):0);
}
$('shoot').onpointerup=$('shoot').onpointercancel=release;
$('shoot').onclick=e=>{if(!e.detail)shoot()};
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&clickOutside){dismiss(true);return}
  if(!g||!$('shade').hidden)return;
  if(e.code==='KeyV'&&!e.repeat){cameraStep();return}
  if(e.code==='Space'){e.preventDefault();if(!e.repeat)shoot();return}
  const dir=['ArrowLeft','ArrowRight','ArrowDown','ArrowUp'].indexOf(e.code);
  if(dir<0||!myTurn())return;
  e.preventDefault();if(dir<2)tune((dir*2-1)*(e.shiftKey?.002:PI/9000));else power(shot.power+(dir===2?-1:1));
});
window.addEventListener('resize',sizeView);
new ResizeObserver(sizeView).observe(view);
view.addEventListener('webglcontextrestored',()=>{sizeView();renderDirty=true});
window.addEventListener('blur',()=>{contacts.clear();pinch=null;drag=pull=null;back=0;renderDirty=true});
setAudio();tint();sizeView();lobbyPose();paintView();$('loading').hidden=true;tick();
if(/^#room=[0-9]{6}$/.test(location.hash)){joinMenu(location.hash.slice(6));window.history.replaceState(null,'',location.pathname+location.search)}
