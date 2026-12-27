'use strict';
// 单机不连接线上服务。打开大厅时同一批加载样式、联机逻辑和 WebSocket。
const roomEndpoint=['localhost','127.0.0.1'].includes(location.hostname)
  ?'ws://127.0.0.1:8787/v6':'wss://nightbreak-rooms-v6.1967994768.workers.dev/v6';
let lan=null;
const sessionKey='nightbreak-seat-v6',parts=new Map();
function resource(file){
  if(parts.has(file))return parts.get(file);
  const css=file.endsWith('.css'),el=document.createElement(css?'link':'script');
  if(css)el.rel='stylesheet';
  el[css?'href':'src']=file+'?v=6';
  const job=new Promise((ok,no)=>{
    el.onload=ok;el.onerror=()=>{parts.delete(file);el.remove();no(Error(file))};
    document.head.append(el);
  });
  parts.set(file,job);return job;
}
function recoverRoom(){
  try{
    const saved=JSON.parse(sessionStorage.getItem(sessionKey));
    if(saved&&Date.now()-saved.at<60000&&performance.getEntriesByType('navigation')[0]?.type==='reload'){
      friendMenu({type:'resume',key:saved.key,code:saved.code});
    }
  }catch{}
}
async function friendMenu(intent=null){
  let cancelled=false,socket;
  try{socket=new WebSocket(roomEndpoint)}catch{}
  dialog('在线对战','<p id="opening" class="hint">正在打开球房…</p>'+action('pass','同屏轮流打'),()=>{cancelled=true;socket?.close()});
  $('pass').onclick=()=>{dismiss(true);openTable('pass')};
  try{
    await Promise.all([resource('game/rooms.css'),resource('game/rooms.js')]);
    if(!cancelled)lan.open(intent,socket);
  }catch{
    socket?.close();if(cancelled)return;
    $('opening').textContent='联机组件加载失败，请检查网络。';
    $('pass').insertAdjacentHTML('beforebegin',action('retryLoad','重新加载',true));
    $('retryLoad').onclick=()=>friendMenu(intent);
  }
}
