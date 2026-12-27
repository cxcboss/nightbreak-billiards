'use strict';
lan=(()=>{
  let ws,retry,timer,heartbeat,lastRx=0,attempt=0,alive=false,waiting=null,access=null;
  let seat=-1,room=null,position=0,away=-1,deadline=0,grace=0,change=0,again=[],joined=false,needSync=false,dropped=0;
  const rooms=new Map();
  let joinRequest=null,filter='all',connectedAt=0;
  const connected=()=>joined&&away===-1&&ws?.readyState===1;
  const send=m=>{if(ws?.readyState===1)try{ws.send(JSON.stringify(m));return true}catch{}return false};
  const text=(id,s)=>{const el=$(id);if(el&&el.textContent!==s)el.textContent=s};
  const notice=s=>{for(const id of ['status','netHint','hallStatus'])text(id,s)};
  const seconds=until=>Math.max(0,Math.ceil((until-Date.now())/1000));
  const guideLabel=r=>r.guide?'允许辅助线':'无辅助线';
  const privacy=r=>r.locked?'私密':'公开';
  function cache(){
    try{
      if(access)sessionStorage.setItem(sessionKey,JSON.stringify({...access,at:Date.now()}));
      else sessionStorage.removeItem(sessionKey);
    }catch{}
  }
  function end(notify=true){
    if(notify&&access)send({type:'leave'});
    alive=false;clearTimeout(retry);clearInterval(timer);clearInterval(heartbeat);
    const old=ws;ws=null;try{old?.close()}catch{}
    access=room=waiting=joinRequest=null;joined=needSync=false;
    dropped=grace=change=position=deadline=attempt=0;away=seat=-1;again=[];rooms.clear();cache();
    netIssue='';netPending=false;
  }
  function connect(prepared){
    if(!window.WebSocket){notice('浏览器不支持联机，请使用同屏对局');return}
    if(!alive)return;
    clearTimeout(retry);
    const old=ws;ws=null;try{old?.close()}catch{}
    let socket;
    try{socket=ws=prepared?.readyState<=1?prepared:new WebSocket(roomEndpoint)}
    catch{notice('当前网络无法连接球房，可以使用同屏对局');return}
    connectedAt=lastRx=Date.now();
    socket.onopen=()=>{
      if(ws!==socket)return;
      lastRx=Date.now();
      if(access)send({type:'resume',...access});
      else if(waiting){send(waiting);waiting=null}
      else send({type:'list'});
    };
    if(socket.readyState===1)socket.onopen();
    socket.onmessage=e=>{
      if(ws!==socket)return;
      lastRx=Date.now();attempt=0;
      const m=JSON.parse(e.data);
      if(m.type!=='pong')receive(m);
    };
    socket.onerror=()=>{if(ws===socket)socket.close()};
    socket.onclose=()=>{
      if(ws!==socket||!alive)return;
      ws=null;joined=false;
      if(access){
        dropped||=Date.now();
        if(mode==='online'){
          cancelPreview();clearTimeout(syncTimer);netIssue='正在重连，座位保留 30 秒';
          cancelInput();hud();requestPaint();
        }
      }
      if(!access&&!waiting&&$('status')&&!$('roomCode')){
        lobby();
      }
      notice('网络断开，正在重连…');
      if($('create'))$('create').disabled=false;
      retry=setTimeout(connect,Math.min(5000,450*2**Math.min(attempt++,4)));
    };
  }
  function open(intent,prepared){
    end(false);alive=true;waiting=intent;filter='all';
    if(intent?.type==='resume')access={key:intent.key,code:intent.code};
    if(intent?.type==='join')joinRequest=intent;
    if(intent)joining(intent.type==='resume'?'正在恢复球桌…':'正在进入房间…');
    else lobby();
    connect(prepared);
    timer=setInterval(tickClock,250);
    heartbeat=setInterval(()=>{
      if(ws&&Date.now()-lastRx>14000){ws.close();return}
      if(send({type:'ping'}))cache();
    },5000);
  }
  function request(m){
    if(!send(m)){
      waiting=m;
      if(!ws||ws.readyState>1)connect();
      notice('连接中，就绪后自动进入…');
    }
  }
  function back(){
    if(mode==='online')home();
    else end();
    open(null);
  }
  function plain(){if(mode==='online')home();else{end();dismiss()}}
  function lobby(){
    dialog('在线对战',
      '<div class="hallTop">'+action('host','＋ 创建房间',true)+action('pass','同屏对局')+'</div>'+
      '<div class="joinLine"><input id="code" type="text" inputmode="numeric" enterkeyhint="go" autocomplete="off" placeholder="输入房号或粘贴邀请链接" aria-label="六位房间号"><button id="go" class="action" disabled>进入</button></div>'+
      '<div class="hallTabs"><div role="group" aria-label="筛选房间"><button data-kind="all">全部</button><button data-kind="open">可参赛</button><button data-kind="playing">对战中</button></div><button id="refresh" aria-label="刷新房间列表">刷新</button></div>'+
      '<div id="tables"></div><p id="hallStatus" class="hint" role="status">正在连接球房…</p>',()=>end(),'hall');
    $('host').onclick=createForm;
    $('pass').onclick=()=>{end();openTable('pass')};
    $('refresh').onclick=()=>{notice('正在刷新…');request({type:'list'})};
    const code=$('code'),go=$('go');
    code.oninput=()=>{
      const value=code.value.normalize('NFKC');
      code.value=value.match(/#room=(\d{6})/)?.[1]||value.replace(/\D/g,'').slice(0,6);
      go.disabled=code.value.length!==6;
    };
    go.onclick=()=>join(code.value,false,false);
    code.onkeydown=e=>{if(e.key==='Enter')go.click()};
    for(const button of document.querySelectorAll('[data-kind]')){
      button.onclick=()=>{filter=button.dataset.kind;display()};
      button.setAttribute('aria-pressed',button.dataset.kind===filter);
    }
    if(ws?.readyState===1)display();
  }
  function display(){
    if(!$('tables')||$('shade').hidden)return;
    for(const b of document.querySelectorAll('[data-kind]'))b.setAttribute('aria-pressed',b.dataset.kind===filter);
    const list=[...rooms.values()].filter(r=>filter==='all'||filter===r.status)
      .sort((a,b)=>(b.status==='open')-(a.status==='open'));
    const area=$('tables'),pos=area.scrollTop;
    const active=area.contains(document.activeElement)?[document.activeElement.closest('[data-code]')?.dataset.code,document.activeElement.dataset.act]:null;
    // 按房号保留未变化的行，其他桌进人也不会打断当前触摸或键盘操作。
    const existing=new Map(Array.from(area.children,el=>[el.dataset.code,el]));
    for(const r of list){
      if(existing.get(r.code)?.summary===r)continue;
      const row=tableRow(r);
      existing.get(r.code)?.remove();existing.set(r.code,row);
    }
    let at=0;
    for(const r of list){
      const row=existing.get(r.code);
      if(area.children[at]!==row)area.insertBefore(row,area.children[at]||null);
      at++;
    }
    while(area.children.length>at)area.lastElementChild.remove();
    if(!list.length)area.innerHTML='<div class="emptyHall">'+(filter==='all'?'还没有房间，开一桌吧':'暂无符合条件的房间')+'</div>';
    if(active){
      const row=existing.get(active[0]);
      if(row?.isConnected)row.querySelector('[data-act="'+active[1]+'"]')?.focus({preventScroll:true});
    }
    area.scrollTop=pos;
    notice(rooms.size?'共 '+rooms.size+' 间 · 列表实时更新':'也可用邀请链接或二维码进入');
  }
  function tableRow(r){
    const row=document.createElement('article');row.className='tableRow';row.dataset.code=r.code;
    const label=({open:'等你开球',playing:'对战中',away:'重连中',end:'局间休息'})[r.status];
    const canPlay=r.status==='open';
    row.innerHTML='<div class="tableHead"><strong></strong><span class="privacy"></span><b></b></div>'+
      '<small></small><div class="rowActions"><span></span><button data-act="watch">观战</button><button data-act="play"></button></div>';
    row.querySelector('strong').textContent=r.name;
    row.querySelector('.privacy').textContent=privacy(r);
    row.querySelector('b').textContent=label;
    row.querySelector('small').textContent=r.code+' · '+guideLabel(r)+(r.players===2?' · 第 '+r.round+' 局 · '+r.score.join(' : '):'');
    row.querySelector('.rowActions span').textContent=r.views+' 人观战 · '+r.queued+' 排队';
    const [watch,play]=row.querySelectorAll('button');
    watch.onclick=()=>join(r.code,true,false);
    play.className=canPlay?'joinNow':'';
    play.textContent=canPlay?'参赛':'排队参赛';
    play.onclick=()=>join(r.code,false,true);
    row.summary=r;return row;
  }
  function nameRoll(){
    const pick=a=>a[Math.floor(Math.random()*a.length)];
    return pick(['云上','长风','月下','晚星','青松','南岸','清夜','望江','青山','长桥','湖畔','枫林'])+
      pick(['球房','练杆局','会友局','挑战台','八号厅','擂台'])+' '+(10+Math.floor(Math.random()*90));
  }
  const pinField='<form class="pinEntry" autocomplete="off"><input type="text" hidden readonly autocomplete="username" aria-label="房间"><input id="pin" type="password" placeholder="4 位数字" aria-label="四位房间密码" inputmode="numeric" autocomplete="new-password" maxlength="4"></form>';
  function bindPin(){
    const pin=$('pin');pin.form.elements[0].value=joinRequest?.code||$('roomName')?.placeholder||'';pin.form.onsubmit=e=>e.preventDefault();pin.oninput=()=>{pin.value=pin.value.normalize('NFKC').replace(/\D/g,'').slice(0,4);text('netHint','')};
    pin.onkeydown=e=>{if(e.key==='Enter')($('unlock')||$('create')).click()};
  }
  function createForm(){
    dialog('创建房间',
      '<label for="roomName" class="fieldTitle">房间名 <small>留空随机生成</small></label>'+
      '<div class="nameField"><input type="text" id="roomName" maxlength="18" autocomplete="off"><button id="roll">换一个</button></div>'+
      '<div class="seg visibility"><button id="public" aria-pressed="true">公开</button><button id="private" aria-pressed="false">私密</button></div>'+
      '<div class="pinLine" hidden id="pinLine"><label for="pin">设置密码</label>'+pinField+'</div>'+
      '<div class="subtle" id="explain">任何人都能参赛或观战</div>'+
      '<label class="option check"><input type="checkbox" id="allowGuide">允许本房间使用辅助线</label>'+
      '<div class="subtle">每杆 45 秒 · 断线保留 30 秒<br>房主留台，有人排队时每局轮换挑战者。</div>'+
      '<div id="netHint" role="alert"></div><div class="segEnd">'+action('cancel','返回')+action('create','开房',true)+'</div>',lobby,'createForm');
    const name=$('roomName'),pin=$('pin');name.placeholder=nameRoll();
    $('roll').onclick=()=>{name.value='';name.placeholder=nameRoll()};
    function visibility(locked){
      $('public').setAttribute('aria-pressed',!locked);$('private').setAttribute('aria-pressed',locked);
      $('pinLine').hidden=!locked;pin.value='';text('netHint','');
      text('explain',locked?'房间在大厅可见，参赛和观战都需要密码':'任何人都能参赛或观战');
      if(locked)pin.focus();
    }
    $('private').onclick=()=>visibility(true);$('public').onclick=()=>visibility(false);bindPin();
    $('cancel').onclick=lobby;name.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)$('create').click()};
    $('create').onclick=()=>{
      const locked=!$('pinLine').hidden;
      if(locked&&!/^\d{4}$/.test(pin.value)){text('netHint','请自己设置 4 位数字密码');pin.focus();return}
      $('create').disabled=true;
      const m={type:'create',locked,guide:$('allowGuide').checked,name:name.value.trim()||name.placeholder};
      if(locked)m.pin=pin.value;
      joining('正在创建房间…');request(m);
    };
  }
  function joining(msg){
    dialog('在线对战','<p id="status" class="hint" role="status"></p>'+action('cancel','返回球房列表'),back);
    text('status',msg);$('cancel').onclick=back;
  }
  function join(code,watch,queue){
    joinRequest={type:'join',code,watch,queue};
    if(rooms.get(code)?.locked){password(rooms.get(code));return}
    joining('正在进入房间…');request(joinRequest);
  }
  function password(r,hint=''){
    dialog('私密房间','<p class="hint" id="lockedRoom"></p>'+
      '<div class="pinLine"><label for="pin">房间密码</label>'+pinField+'</div><div id="netHint" role="alert"></div>'+
      '<div class="segEnd">'+action('cancel','返回')+action('unlock',joinRequest.watch?'进入观战':joinRequest.queue&&r.players===2?'排队参赛':'进入房间',true)+'</div>',back);
    text('lockedRoom',r.name+' · '+r.code);text('netHint',hint);
    bindPin();$('pin').focus();$('cancel').onclick=back;
    $('unlock').onclick=()=>{
      if(!/^\d{4}$/.test($('pin').value)){text('netHint','请输入 4 位数字密码');return}
      const m={...joinRequest,pin:$('pin').value};
      joining('正在验证密码…');request(m);
    };
  }
  function invitation(){
    const url=new URL(location.href);url.hash='room='+room.code;url.search='?v=6';
    return url.href;
  }
  async function copy(){
    const url=invitation();
    try{await navigator.clipboard.writeText(url);text('copy','链接已复制')}catch{window.prompt('邀请链接',url)}
  }
  function waitingRoom(){
    if(mode==='online')home(true);
    const host=seat===0;
    dialog(room.name,'<p id="status" class="hint" role="status"></p>'+
      '<div id="invite">'+(host?'<div id="qr"></div>':'')+'<div id="roomCode"></div>'+
      '<div class="segEnd">'+(host?action('copy','复制邀请链接',true)+(navigator.share?action('share','分享'):''):action('takeSeat','参赛',true))+'</div></div>'+
      '<p id="roomDetail" class="hint"></p>'+action('cancel',host?'关闭房间':'返回球房列表'),back,'waitingRoom');
    text('roomCode',room.code);$('cancel').onclick=back;waitingText();
    if(!host){$('takeSeat').onclick=toggleQueue;return}
    $('copy').onclick=copy;
    if($('share'))$('share').onclick=()=>navigator.share({title:'夜局台球',text:'来打中八 · '+room.code,url:invitation()}).catch(e=>{if(e.name!=='AbortError')copy()});
    const slot=$('qr'),url=invitation();
    resource('vendor/qr.js').then(()=>{
      if(!slot.isConnected)return;
      const qr=qrcode(0,'M');qr.addData(url);qr.make();slot.innerHTML=qr.createImgTag(5,15,'邀请好友扫码加入');
    }).catch(()=>{slot.textContent='可使用房号或邀请链接加入'});
  }
  function waitingText(){
    if(!$('roomCode')||!room)return;
    text('status',(seat===0?'等待挑战者加入':'观众席 · 等待开局')+' · '+room.views+' 人观战');
    text('roomDetail',privacy(room)+' · '+guideLabel(room)+(seat===0&&room.locked?' · 密码请另行告知':'')+
      (room.round>1?' · 第 '+room.round+' 局 · '+room.score.join(' : '):''));
    text('takeSeat',position?'取消排队':'参赛');
  }
  function toggleQueue(){
    if(!send({type:'queue',join:!position}))toast('重连后可操作');
  }
  function roomData(){
    if(!room)return;
    text('audience',room.views+' 观战 · '+room.queued+' 排队');
    text('watchTitle',position?'排队第 '+position+' 位':'观众席 · '+room.name);
    text('watchStats','第 '+round+' 局 · '+g.shots+' 杆 · '+guideLabel(room));
    $('audience').classList.toggle('hasQueue',room.queued>0);
    text('queue',position?'取消排队':'排队参赛');
    text('tableInfo','第 '+round+' 局 · '+g.shots+' 杆 · '+room.views+' 人观战 · '+room.queued+' 人排队');
    if(!$('shade').hidden&&$('outcome'))resultText();
  }
  function spectatorUI(){
    const watch=seat===-1;
    $('app').classList.toggle('watching',watch);
    $('controls').hidden=watch;$('stands').hidden=!watch;
    $('audience').hidden=false;$('audience').onclick=details;
    $('queue').onclick=toggleQueue;
    roomData();tickClock();
    if(!netIssue&&!busy&&!myTurn())text('advice',g.reason||'');
  }
  function details(){
    dialog(room.name,'<p class="hint" id="tableInfo"></p><p id="roomRules"></p>'+
      '<p>每杆 45 秒，开球超时换人开球，其他超时送对方自由球。连续两次超时判负。掉线保留 30 秒。</p>'+
      '<p>房主留台，按报名顺序轮换挑战者。比分统计房主和历任挑战者各自的胜局。</p>'+
      action('copy','复制邀请链接')+action('resumeGame','返回球桌',true));
    text('roomRules',room.code+' · '+privacy(room)+' · '+guideLabel(room));
    $('copy').onclick=copy;$('resumeGame').onclick=()=>dismiss();roomData();
  }
  function leaveMenu(){
    const label=seat===-1?'离开观众席？':seat===0?'关闭房间？':'退出比赛？';
    const message=seat===-1?(position?'离开将取消你的排队位置。':'不会影响正在进行的比赛。'):seat===0?'离开将结束比赛并关闭房间。':'本局将判你负，排队的玩家可以接替你。';
    dialog(label,'<p>'+message+'</p>'+action('stay','留在球桌',true)+action('leave','返回房间列表'));
  }
  function result(){
    dialog(names()[g.winner]+'获胜','<div class="center" id="outcome"></div><p class="hint" id="resultReason"></p>'+
      '<p class="hint" role="status" id="rotation"></p>'+action('again','再来一局',true)+action('lobbyBack','返回房间列表'),null);
    text('outcome','第 '+round+' 局　'+score.join('  ∶  '));text('resultReason',g.reason);
    $('again').onclick=()=>seat<0?toggleQueue():send({type:'again',seq:turnStamp});
    $('lobbyBack').onclick=back;resultText();
  }
  function resultText(){
    if(!$('outcome')||!room)return;
    let hint='';
    if(change)hint=seconds(change)+' 秒后'+(room.queued?'队首上场':'回到等候区');
    else if(again[1-seat])hint='对方邀请你再来一局';
    else if(seat===-1)hint='等待两位玩家再战';
    if(position)hint+=' · 你排第 '+position+' 位';
    if(seat===1&&change&&room.queued)hint+=' · 你将转入观众席';
    if(netIssue)hint=netIssue;
    text('rotation',hint);
    $('again').hidden=!!change&&seat>=0;
    $('again').disabled=seat>=0&&!!again[seat];
    text('again',seat===-1?position?'取消排队':'排队参赛':again[seat]?'等待对方同意':'再来一局');
  }
  function tickClock(){
    if(!alive)return;
    if(!access&&ws?.readyState===0&&Date.now()-connectedAt>8000)notice('连接较慢，可退出后重试或同屏对局');
    if(dropped&&Date.now()-dropped>50000){closed({reason:'网络连接未恢复，座位已超出保留时间'});return}
    if(mode!=='online'||!g)return;
    const clock=$('clock');
    const pause=dropped||away!==-1;
    const left=pause?seconds(dropped?dropped+30000:grace):Math.min(seconds(deadline),45);
    clock.hidden=!pause&&(!!busy||g.winner>=0||!deadline);
    clock.classList.toggle('warning',left<=10||!!pause);
    if(!clock.hidden)text('clock',left+'s');
    if(!$('shade').hidden&&$('outcome'))resultText();
  }
  function receive(m){
    if(m.type==='list'){rooms.clear();for(const r of m.rooms)rooms.set(r.code,r);display();return}
    if(m.type==='entry'){rooms.set(m.room.code,m.room);display();return}
    if(m.type==='remove'){rooms.delete(m.code);display();return}
    if(m.type==='closed'){closed(m);return}
    if(m.type==='error'){
      if(m.reason==='pin'||m.reason==='wrong'){
        if(joinRequest){password(m.room,m.reason==='wrong'?'密码不正确，请重新输入':'');return}
      }
      const reason=({gone:'这个房间已关闭或房号有误',expired:'座位已失效，请重新进入',capacity:'当前房间数已达上限',slow:'尝试次数过多，请等 '+m.wait+' 秒再试'})[m.reason]||'无法进入，请重试';
      closed({reason});return;
    }
    if(m.type==='admit'){
      const promoted=seat===-1&&m.seat===1&&mode==='online';
      seat=m.seat;room=m.room;access={code:room.code,key:m.key};cache();
      joinRequest=null;joined=false;position=0;
      if(promoted)setTimeout(()=>{if(mode==='online'&&seat===1)toast('轮到你上场了',2400)},60);
      return;
    }
    if(!access)return;
    if(m.type==='info'){
      const previous=room.queued,was=position;room=m.room;position=m.position;
      change=m.change>=0?Date.now()+m.change:0;
      if(mode==='online'){
        roomData();
        if(seat===0&&previous<room.queued)toast('有玩家报名挑战 · '+room.queued+' 人排队',3000);
        if(position&&position!==was)toast('排队第 '+position+' 位 · 可以继续观战');
        if(was&&!position&&seat===-1)toast('已取消排队');
      }else waitingText();
      return;
    }
    if(m.type==='pause'){
      away=m.away;grace=Date.now()+m.grace;
      netIssue=(away===0?'房主':'挑战者')+'断线，等待重连';
      if(mode==='online'){
        if(!$('shade').hidden&&$('spot'))dismiss();
        cancelInput();cancelPreview();hud();requestPaint();
      }else notice(netIssue);
      return;
    }
    if(m.type==='again'){again=m.again;resultText();return}
    if(!gameReady){needSync=true;return}
    if(m.type==='sync'){sync(m);return}
    if(mode!=='online')return;
    if(m.type==='peek'&&!busy&&g.turn!==seat&&m.seq===turnStamp){
      shot=m.shot;
      if(g.hand||!g.shots){g.balls[0]=ball(0,shot.wx,shot.wz);showBalls(g.balls)}
      requestPaint();controls();return;
    }
    if(m.type==='shot'){
      if(m.seq!==turnStamp+1){send({type:'refresh'});return}
      clearTimeout(syncTimer);cancelPreview();netPending=false;netIssue='';deadline=Date.now()+m.left;
      turnStamp=m.seq;
      if(busy?.predicted===m.seq){
        busy.after=m.after;busy.predicted=0;busy.holding=false;hud();requestPaint();return;
      }
      if(busy)finishMove(true);
      g=m.before;showBalls(g.balls);fire(m.shot,m.after);
    }
  }
  function sync(m){
    clearTimeout(syncTimer);cancelPreview();netPending=false;
    joined=true;dropped=0;room=m.room;again=m.again;away=m.away;grace=Date.now()+m.grace;
    deadline=Date.now()+m.left;change=m.change>=0?Date.now()+m.change:0;
    netIssue=away<0?'':(away===0?'房主':'挑战者')+'断线，等待重连';
    if(!m.g){waitingRoom();if(netIssue)notice(netIssue);return}
    const prev=mode==='online'?turnStamp:-1;
    if(mode!=='online')start('online');
    dismiss();busy=ai=null;sound.stop();
    turnStamp=m.seq;g=m.rolling?.before||m.g;round=m.round;score=m.score.slice();
    if(m.rolling&&m.g.winner>=0)score[m.g.winner]--;
    newTurn(true);
    if(m.pose){
      shot=m.pose;
      if(g.hand||!g.shots){g.balls[0]=ball(0,shot.wx,shot.wz);showBalls(g.balls)}
      controls();requestPaint();
    }
    if(m.rolling){
      const s=m.rolling.shot;
      beginMotion(s,simulate(g.balls,s),m.g,false,null,m.rolling.elapsed/1000);
    }else if(g.winner>=0)result();
    else if(prev!==-1&&prev!==m.seq&&g.reason.includes('超时'))toast(g.reason,2500);
    else if(prev===-1&&seat>=0)toast(guideLabel(room)+' · 每杆 45 秒',1800);
  }
  function closed(m){
    const msg=m.seat===0?'房主'+m.reason:m.reason;
    const title=m.winner>=0&&mode==='online'?names()[m.winner]+'获胜':'房间提示';
    end(false);
    if(mode==='online')home(true);
    dialog(title,'<p class="hint" id="closedReason"></p>'+action('backRooms','返回房间列表',true)+action('backHome','返回首页'),()=>{});
    text('closedReason',msg);$('backRooms').onclick=back;$('backHome').onclick=plain;
  }
  window.addEventListener('online',()=>{if(alive&&(!ws||ws.readyState>1))connect()});
  window.addEventListener('pagehide',()=>{if(alive){cache();ws?.close()}});
  document.addEventListener('visibilitychange',()=>{
    if(alive&&!document.hidden){
      if(!ws||ws.readyState>1)connect();
      else if(Date.now()-lastRx>14000)ws.close();
      else if(mode==='online'&&Date.now()-lastRx>5000)send({type:'refresh'});
    }
  });
  return {open,end,send,connected,result,back,leaveMenu,hud:spectatorUI,
    ready(){if(needSync){needSync=false;send({type:'refresh'})}},
    get guide(){return room?.guide===true},get seat(){return seat},get code(){return room?.code},
    get position(){return position},get info(){return room}};
})();
