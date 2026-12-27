'use strict';
const $=id=>document.getElementById(id);
let gameReady=false,waitingFor='',readyNotice=null;
function openTable(kind){
  if(gameReady){start(kind);return}
  waitingFor=kind;
  dialog('正在布置球桌','<p class="hint">已选择'+({ai:'人机对局',practice:'自由练球',pass:'同屏对局'})[kind]+'，就绪后自动入场。</p>'+action('cancelWait','返回'),()=>{waitingFor=''});
  $('cancelWait').onclick=()=>dismiss(true);
}
function engineReady(){
  gameReady=true;bindMenuButtons($('play'));lan.greet();
  if(unlockedAudio)sound.init();
  if(waitingFor){const kind=waitingFor;waitingFor='';start(kind)}
  if(readyNotice&&netWait&&lan.connected())netReady(...readyNotice);
  readyNotice=null;
}
const icon=id=>'<svg><use href="#s-'+id+'"/></svg>';
const settings={volume:82,muted:false,tier:0,line:2,cloth:0,quick:true,stayLow:false,eye:97};
try{const saved=JSON.parse(localStorage.getItem('nightbreak-v1'));if(saved)Object.assign(settings,saved)}catch{}
function persist(){try{localStorage.setItem('nightbreak-v1',JSON.stringify(settings))}catch{}}
let mode='',g=null,shot={},busy=null,ai=null,placing=false,lock=-1,cam=0,score=[0,0],round=1,history=[],lastPlay=null;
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
  if(typeof sound!=='undefined')sound.set(settings.muted?0:settings.volume/100);
  document.querySelectorAll('[data-sound]').forEach(el=>{el.innerHTML=icon(settings.muted||!settings.volume?'mute':'vol');el.title=settings.muted?'开启音效':'关闭音效'});
  persist();
}
document.addEventListener('pointerdown',()=>{if(typeof sound!=='undefined')sound.init();else warmAudio()},{capture:true});
function bindMenuButtons(root){
  root.querySelectorAll('[data-sound]').forEach(el=>el.onclick=()=>{
    settings.muted=!settings.muted;if(!settings.volume){settings.volume=82;settings.muted=false}setAudio();
  });
  root.querySelectorAll('[data-settings]').forEach(el=>el.onclick=options);
  root.querySelectorAll('[data-help]').forEach(el=>el.onclick=help);
}
function range(el){el.style.setProperty('--percent',100*(+el.value- +el.min)/(+el.max- +el.min)+'%')}
function tint(){
  if(!gameReady)return;
  clothColor.value.set(...[[.066,.462,.35],[.052,.393,.556],[.432,.125,.163]][settings.cloth]);requestPaint();
}
function options(){
  dialog('球房设置',
    '<div class="option">击球音量<input aria-label="击球音量" type="range" id="volume" min="0" max="100" value="'+(settings.muted?0:settings.volume)+'"></div>'+
    '<label class="option">台呢颜色<select id="cloth"><option>松石绿</option><option>赛事蓝</option><option>酒红</option></select></label>'+
    '<label class="option">瞄准辅助<select id="line"><option>关闭</option><option>短线</option><option>标准</option><option>延长线</option></select></label>'+
    '<label class="option">点球再点袋口辅助瞄准<input type="checkbox" id="quick"></label>'+
    '<label class="option">连杆时保持俯身视角<input type="checkbox" id="stayLow"></label>'+
    action('guideHelp','操作与规则')+(document.fullscreenEnabled?action('fullscreen',document.fullscreenElement?'退出全屏':'进入全屏'):'')+action('done','完成',true));
  for(const k of ['cloth','line']){
    $(k).selectedIndex=settings[k];$(k).onchange=()=>{settings[k]=$(k).selectedIndex;persist();tint()};
  }
  for(const k of ['quick','stayLow']){
    $(k).checked=settings[k];$(k).onchange=()=>{settings[k]=$(k).checked;persist()};
  }
  const v=$('volume');range(v);v.oninput=()=>{range(v);settings.volume=+v.value;settings.muted=!settings.volume;setAudio()};
  $('guideHelp').onclick=help;$('done').onclick=()=>dismiss();
  if($('fullscreen'))$('fullscreen').onclick=()=>{(document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()).catch(()=>toast('当前浏览器不支持全屏'));dismiss()};
}
function help(){
  dialog('操作与规则',
    '<p><b>瞄准</b>点目标球，再点袋口可对准进球线。全台和俯视可拖杆尾或球前的瞄准线，拖空白处转向。微调尺可精确修正。双指或滚轮放大，球停后恢复。瞄准线不补偿加塞和抬杆。</p>'+
    '<p><b>俯身观察</b>按 V 或点视角切换。竖拖球台调眼高，横拖瞄准。拖左下观察区或按住鼠标右键可上下、左右看，球杆不动。滚轮或 I / K 升降，J / L 侧看，Shift 精调，C 回正，H 站起或俯身。球滚动时仍可观察。</p>'+
    '<p><b>出杆</b>滑动力度条，点出杆。也可以从出杆键向上拖，松手击球，左滑取消。拖动出杆时横向偏移会略微带偏杆头。</p>'+
    '<p><b>击点</b>点左下角白球，上推跟进，下拉回旋，左右加塞。抬高杆尾可打弧线或跳球。电脑按 A / D 微调，按住 Shift 拖动可精调。W / S 高低杆，Q / E 左右塞，Z / X 调抬杆，R 复位击点。↑ ↓ 调力度，空格出杆，V 切视角。</p>'+
    '<p><b>比赛台尺寸</b>内沿 2540 × 1270 毫米，球径 57.15 毫米。角袋 84 毫米，中袋 87 毫米。正俯视无远近缩放。袋沿、库嘴和后衬都能改变球路。</p>'+
    '<p><b>中式八球 · 球房规则</b>开球进球或至少四颗目标球碰库才有效，否则换人重开。开球不分色，黑 8 复位。随后合法打进与首碰同组的球确定花色。</p>'+
    '<p><b>换手</b>进己方球可连打。白球落袋、球出台、首碰错误或碰球后无进球且无球碰库，判对方自由球。开球犯规限线后。</p>'+
    '<p><b>胜负</b>清完己方球，下一杆合法打进黑 8 即胜，不用指袋。提前进黑 8 或进黑 8 同时犯规即负。</p>'+action('gotIt','知道了',true));
  $('gotIt').onclick=()=>dismiss();
}
$('computer').onclick=()=>{
  const descriptions=['适合第一局，偶尔打偏','兼顾准度与走位','多杆试算，争取清台'];
  dialog('人机对局',['入门','进阶','高手'].map((s,i)=>'<button class="rowbutton" id="tier'+i+'"><strong>'+s+'</strong><small>'+descriptions[i]+'</small></button>').join('')+action('start','开始对局',true));
  function choose(i){settings.tier=i;for(let j=0;j<3;j++)$('tier'+j).classList.toggle('selected',j===i);persist()}
  choose(settings.tier);
  for(let i=0;i<3;i++)$('tier'+i).onclick=()=>choose(i);
  $('start').onclick=()=>openTable('ai');
};
let unlockedAudio;
function warmAudio(){
  const AC=window.AudioContext||window.webkitAudioContext;
  if(AC&&!unlockedAudio)try{unlockedAudio=new AC({latencyHint:'interactive'});unlockedAudio.resume().catch(()=>{})}catch{}
}
function activateLobby(){
  bindMenuButtons($('lobby'));
  $('friends').onclick=friendMenu;
  $('practice').onclick=()=>openTable('practice');
  setAudio();
  const invitation=location.hash.match(/^#room=(\d{6})$/);
  if(invitation){
    window.history.replaceState(null,'',location.pathname+location.search);
    enterRoom(false,invitation[1]);
  }
  performance.mark('menu-ready');
}
function friendMenu(){
  lan.prepare();
  dialog('好友对局',action('host','创建房间，邀请好友',true)+
    '<div class="joinLine"><input id="code" type="text" inputmode="numeric" enterkeyhint="go" autocomplete="off" placeholder="六位房间号" aria-label="六位房间号"><button id="go" class="action" disabled>加入</button></div>'+
    '<p class="hint">也可以直接打开好友发来的链接，或扫描房间二维码。</p>'+action('pass','同屏轮流打'));
  $('pass').onclick=()=>openTable('pass');
  $('host').onclick=()=>enterRoom(true,lan.makeCode());
  const code=$('code'),go=$('go');
  code.oninput=()=>{
    const match=code.value.normalize('NFKC').match(/#room=(\d{6})/);
    code.value=match?match[1]:code.value.normalize('NFKC').replace(/\D/g,'').slice(0,6);
    go.disabled=code.value.length!==6;
  };
  go.onclick=()=>{if(/^\d{6}$/.test(code.value))enterRoom(false,code.value)};
  code.onkeydown=e=>{if(e.key==='Enter')go.click()};
}
function enterRoom(host,code){
  netWait=true;netIssue='';readyNotice=null;
  dialog(host?'邀请好友':'加入房间 '+code,'<p class="hint" id="status" role="status">正在连接房间服务…</p><div id="invite"></div>'+
    '<button class="action" id="retryRoom" hidden>重新连接</button>'+action('cancel','返回'),()=>{netWait=false;readyNotice=null;lan.end()});
  $('cancel').onclick=()=>{dismiss(true);friendMenu()};
  $('retryRoom').onclick=()=>enterRoom(host,lan.code||code);
  lan.begin(host,code);
}
function roomOpened(code){
  if(!netWait||!$('invite'))return;
  const url=new URL(location.href);url.hash='room='+code;url.search='?v=5.1';
  $('status').textContent='等待好友加入 · 扫码或输入房间号';
  $('retryRoom').hidden=true;
  $('invite').innerHTML='<div id="qr"></div><div id="roomCode">'+code+'</div><div class="segEnd">'+action('copy','复制邀请链接',true)+(navigator.share?action('share','分享'):'')+'</div>';
  const copy=async()=>{try{await navigator.clipboard.writeText(url.href);if($('copy'))$('copy').textContent='链接已复制'}catch{window.prompt('邀请链接',url.href)}};
  $('copy').onclick=copy;
  if($('share'))$('share').onclick=()=>navigator.share({title:'夜局台球',text:'一起来打中八，房间号 '+code,url:url.href}).catch(e=>{if(e.name!=='AbortError')copy()});
  const slot=$('qr');
  lan.qr().then(()=>{
    if(!slot.isConnected)return;
    const qr=qrcode(0,'M');qr.addData(url.href);qr.make();slot.innerHTML=qr.createImgTag(5,15,'邀请好友扫码加入');
  }).catch(()=>{slot.textContent='二维码加载失败，可用房间号或邀请链接加入'});
}
function netStatus(msg,retry=false){
  if(netWait&&$('status')){
    $('status').textContent=msg;$('retryRoom').hidden=!retry;
  }
  if(mode==='online'){
    netIssue=msg;
    if(!lan.connected()){netPending=false;cancelPreview()}
    hud();
  }
}
