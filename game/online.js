'use strict';
// 只有进入联网对局才加载 PeerJS 和建立数据通道。不访问相机、麦克风或联系人。
const lan=(()=>{
  let peer,conn,code='',closed=true,host=false,confirmed=false,retry=0,watch=0,session='',other='',stamp=0,attempt=0;
  const libs=new Map();
  function load(name){
    if(libs.has(name))return libs.get(name);
    const script=document.createElement('script');script.src='vendor/'+name+'.js';
    const job=new Promise((ok,no)=>{
      script.onload=ok;script.onerror=()=>{libs.delete(name);script.remove();no(Error(name))};
      document.head.appendChild(script);
    });
    libs.set(name,job);return job;
  }
  const qr=()=>load('qr');
  const prepare=()=>{load('peerjs').catch(()=>{});qr().catch(()=>{})};
  const connected=()=>!!(confirmed&&conn?.open);
  const send=m=>{if(connected())try{conn.send(m);return true}catch{}return false};
  function end(){
    closed=true;stamp++;confirmed=false;clearTimeout(retry);clearTimeout(watch);
    const c=conn,p=peer;peer=conn=null;
    try{c?.close();p?.destroy()}catch{}
  }
  function schedule(){
    if(closed||host)return;
    clearTimeout(retry);retry=setTimeout(()=>{if(!closed&&!connected())connect()},Math.min(5000,350*2**Math.min(4,attempt++)));
  }
  function fail(message){
    clearTimeout(watch);
    if(closed)return;
    confirmed=false;netStatus(message,true);
    if(!host)schedule();
  }
  function greet(){
    if(!host&&conn?.open&&!confirmed&&gameReady&&!closed)conn.send({type:'hello',session,version:5});
  }
  function listen(c,source){
    if(host&&conn?.open){c.on('open',()=>{c.send({type:'full'});setTimeout(()=>c.close(),260)});return}
    conn=c;confirmed=false;
    const current=()=>!closed&&source===peer&&c===conn;
    c.on('open',()=>{
      if(!current()){c.close();return}
      if(!host){netStatus('已连接，正在同步球桌…');greet()}
    });
    c.on('data',m=>{
      if(!current()||!m||typeof m!=='object')return;
      if(!host&&m.type==='full'){end();netStatus('这个房间已经有两位玩家，请核对房号');return}
      if(host&&!confirmed&&m.type==='hello'){
        if(m.version!==5||typeof m.session!=='string'||(other&&other!==m.session)){
          c.send({type:'full'});return;
        }
        other=m.session;confirmed=true;clearTimeout(watch);if(gameReady)netReady(true);else readyNotice=[true];return;
      }
      if(!host&&m.type==='sync'){
        clearTimeout(retry);clearTimeout(watch);attempt=0;confirmed=true;if(gameReady)netReady(false,m);else readyNotice=[false,m];return;
      }
      if(confirmed&&gameReady)netMessage(m);
    });
    c.on('close',()=>{if(current())fail(host?'等待好友重新连接…':'正在重连房间…')});
    c.on('error',()=>{if(current())fail('连接中断，正在重连…')});
  }
  function connect(){
    if(!peer?.open||closed)return;
    netStatus(attempt?'重新连接房间中…':'正在连接房主…');
    if(conn){const old=conn;conn=null;old.close()}
    const c=peer.connect('nightbreak-v5-'+code,{reliable:true,serialization:'json'});
    if(c){listen(c,peer);clearTimeout(watch);watch=setTimeout(()=>{if(!connected())fail('连接较慢，正在重试…')},14000)}
  }
  async function begin(asHost,id){
    end();host=asHost;closed=false;other='';code=id;attempt=0;const ticket=stamp;
    try{
      const key='nightbreak-room-'+code;
      session=sessionStorage.getItem(key)||Array.from(crypto.getRandomValues(new Uint32Array(3))).join('.');
      if(!host)sessionStorage.setItem(key,session);
    }catch{session=String(Math.random())}
    watch=setTimeout(()=>{if(!connected())netStatus('暂时连不上房间服务，请检查网络',true)},15000);
    if(!window.Peer){
      try{await load('peerjs')}catch{if(stamp===ticket)netStatus('联机组件加载失败',true);return}
    }
    if(closed||stamp!==ticket)return;
    let p;
    try{p=host?new Peer('nightbreak-v5-'+code):new Peer()}catch{fail('浏览器不支持实时对局');return}
    peer=p;
    p.on('open',()=>{
      if(closed||peer!==p)return;
      clearTimeout(watch);
      if(host)roomOpened(code);else if(!connected())connect();
    });
    p.on('connection',c=>{if(host&&!closed&&p===peer)listen(c,p);else c.close()});
    p.on('disconnected',()=>{
      if(closed||p!==peer)return;
      if(!connected())netStatus('房间服务断开，正在重连…');
      setTimeout(()=>{if(!closed&&p===peer&&p.disconnected&&!p.destroyed)try{p.reconnect()}catch{}},650);
    });
    p.on('error',e=>{
      if(closed||p!==peer||connected())return;
      if(e.type==='unavailable-id'&&host){begin(true,makeCode());return}
      fail(e.type==='peer-unavailable'?'没找到房间，请核对房号或等待房主上线':'暂时无法连接，请检查网络或换个网络重试');
    });
  }
  const makeCode=()=>String(100000+crypto.getRandomValues(new Uint32Array(1))[0]%900000);
  return {end,begin,makeCode,connected,send,prepare,greet,qr,get host(){return host},get code(){return code}};
})();
