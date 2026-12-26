'use strict';
// 只有进入联网对局才加载 PeerJS 和建立数据通道。不访问相机、麦克风或联系人。
const lan=(()=>{
  let peer,conn,code='',closed=true,host=false,confirmed=false,retry=0,watch=0,session='',other='',stamp=0,peerLib;
  const connected=()=>!!(confirmed&&conn?.open);
  const send=m=>{if(connected())try{conn.send(m);return true}catch{}return false};
  function end(){
    closed=true;stamp++;confirmed=false;clearTimeout(retry);clearTimeout(watch);
    const c=conn,p=peer;peer=conn=null;
    try{c?.close();p?.destroy()}catch{}
  }
  function schedule(){
    if(closed||host)return;
    clearTimeout(retry);retry=setTimeout(()=>{if(!closed&&!connected())connect()},2100);
  }
  function fail(message){
    clearTimeout(watch);
    if(closed)return;
    confirmed=false;netStatus(message);
    if(!host)schedule();
  }
  function listen(c,source){
    if(host&&conn?.open&&confirmed){c.on('open',()=>{c.send({type:'full'});setTimeout(()=>c.close(),260)});return}
    conn=c;confirmed=false;
    const current=()=>!closed&&source===peer&&c===conn;
    c.on('open',()=>{
      if(!current()){c.close();return}
      if(!host)c.send({type:'hello',session,version:4});
    });
    c.on('data',m=>{
      if(!current()||!m||typeof m!=='object')return;
      if(m.type==='full'){end();netStatus('这个房间已经有两位玩家');return}
      if(host&&m.type==='hello'){
        if(m.version!==4||typeof m.session!=='string'||(other&&other!==m.session)){
          c.send({type:'full'});return;
        }
        other=m.session;confirmed=true;clearTimeout(watch);netReady(true);return;
      }
      if(!host&&m.type==='sync'){
        clearTimeout(retry);clearTimeout(watch);confirmed=true;netReady(false,m);return;
      }
      if(confirmed)netMessage(m);
    });
    c.on('close',()=>{if(current())fail(host?'等待好友重新连接…':'正在重连房间…')});
    c.on('error',()=>{if(current())fail('连接中断，正在重连…')});
  }
  function connect(){
    if(!peer?.open||closed)return;
    if(conn){const old=conn;conn=null;old.close()}
    const c=peer.connect('nightbreak-v4-'+code,{reliable:true,serialization:'json'});
    if(c){listen(c,peer);clearTimeout(watch);watch=setTimeout(()=>{if(!connected())fail('连接较慢，正在重试…')},14000)}
  }
  async function begin(asHost,id){
    end();host=asHost;closed=false;other='';code=id;const ticket=stamp;
    try{
      const key='nightbreak-room-'+code;
      session=sessionStorage.getItem(key)||Array.from(crypto.getRandomValues(new Uint32Array(3))).join('.');
      if(!host)sessionStorage.setItem(key,session);
    }catch{session=String(Math.random())}
    watch=setTimeout(()=>{if(!connected())netStatus('暂时连不上房间服务，请返回重试')},15000);
    if(!window.Peer){
      peerLib??=new Promise((ok,no)=>{const s=document.createElement('script');s.src='vendor/peerjs.js';s.onload=ok;s.onerror=no;document.head.appendChild(s)});
      try{await peerLib}catch{peerLib=null;fail('组件加载失败，请检查网络');return}
    }
    if(closed||stamp!==ticket)return;
    let p;
    try{p=host?new Peer('nightbreak-v4-'+code):new Peer()}catch{fail('浏览器不支持实时对局');return}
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
      setTimeout(()=>{if(!closed&&p===peer&&p.disconnected&&!p.destroyed)try{p.reconnect()}catch{}},1800);
    });
    p.on('error',e=>{
      if(closed||p!==peer||connected())return;
      if(e.type==='unavailable-id'&&host){begin(true,makeCode());return}
      fail(e.type==='peer-unavailable'?'没找到房间，请核对房号或等待房主上线':'暂时无法连接，请检查网络或换个网络重试');
    });
  }
  const makeCode=()=>String(100000+crypto.getRandomValues(new Uint32Array(1))[0]%900000);
  return {end,begin,makeCode,connected,send,get host(){return host},get code(){return code}};
})();
