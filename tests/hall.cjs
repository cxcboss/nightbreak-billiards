const {test,before}=require('node:test'),assert=require('node:assert/strict');
let Hall;
before(async()=>{
  await import('../tools/build-server.mjs');
  ({Hall}=await import('../server/hall.mjs'));
});
function fixture(){
  const sockets=[],kv=new Map();
  kv.list=()=>kv.entries();kv.put=(k,v)=>kv.set(k,structuredClone(v));
  const ctx={storage:{kv,setAlarm(){}},getWebSockets:()=>sockets.filter(ws=>!ws.closed)};
  let hall=new Hall(ctx),time=Date.now();
  function make(ip='test'){
    const a=[];
    const ws={serializeAttachment(v){this.c=structuredClone(v)},deserializeAttachment(){return this.c},
      send(raw){a.push(JSON.parse(raw))},close(){this.closed=true},last:t=>a.findLast(m=>m.type===t),
      post:(type,v={})=>hall.message(ws,{type,...v},time),
      drop(){hall.detach(ws,false,time);ws.close()},get key(){return ws.last('admit').key}};
    sockets.push(ws);hall.attach(ws,ip);return ws;
  }
  const host=make(),list=make();list.post('list');
  host.post('create',{name:'测试球桌'});
  const code=host.last('admit').room.code;
  const join=(watch=false,queue=false)=>{const ws=make();ws.post('join',{code,watch,queue});return ws};
  return {host,list,make,code,join,get room(){return hall.rooms.get(code)},
    wake(){hall=new Hall(ctx)},advance(ms){time+=ms;for(const w of sockets)if(!w.closed)w.post('ping');hall.alarm(time)}};
}
test('公开默认关辅助，私密验证四位数字含前导零，列表、同步包和错误提示均不泄漏口令',()=>{
  const {host,list,make}=fixture(),r=host.last('admit').room;
  assert.equal(r.locked,false);assert.equal(r.guide,false);
  const h=make();h.post('create',{locked:true,pin:'123'});assert.equal(h.last('error').reason,'pin');
  h.post('create',{name:'\u202e臻品',locked:true,pin:'0218',guide:true});
  const info=list.last('entry').room,code=info.code;
  assert.equal(info.name,'臻品');assert.equal(info.guide,true);assert.equal(info.locked,true);
  assert(!('key' in info||'pin' in info||'salt' in info));
  for(const watch of [true,false]){
    const a=make();a.post('join',{code,watch,pin:'0182'});assert(!a.last('sync'));assert.equal(a.last('error').reason,'wrong');
    a.post('join',{code,watch,pin:'0218'});assert.equal(a.last('admit').seat,watch?-1:1);
    assert(!/["](keys?|pin|salt|view)["]:/.test(JSON.stringify(a.last('sync'))));
  }
  const b=make('second');for(let i=0;i<6;i++)b.post('join',{code,pin:'9999'});
  assert.equal(b.last('error').reason,'slow');
});
test('观战、报名和退队分离，队首按序轮换，排队及局分跨休眠保留',()=>{
  const x=fixture(),{host,join}=x;
  const spectator=join(true);assert.equal(spectator.last('sync').g,null);
  const player=join(),a=join(false,true),b=join(false,true),v=join(true);
  assert.equal(a.last('info').position,1);assert.equal(b.last('info').position,2);
  assert.equal(host.last('info').room.queued,2);assert.equal(v.last('info').position,0);
  a.post('queue',{join:false});a.post('queue',{join:true});a.post('queue',{join:true});
  assert.equal(b.last('info').position,1);assert.equal(a.last('info').position,2);
  x.wake();player.post('leave');player.close();
  assert.equal(x.room.g.winner,0);assert.equal(host.last('info').change,8000);
  x.advance(8100);assert.equal(b.last('admit').seat,1);assert.equal(a.last('info').position,1);
  assert.equal(v.last('sync').round,2);assert.deepEqual(v.last('sync').score,[1,0]);
  assert.equal(x.room.g.turn,1);b.drop();x.advance(30100);x.advance(8100);
  assert.equal(a.last('admit').seat,1);assert.equal(x.room.round,3);
});
test('拒绝观众伪造出杆、错手、重放、非法移球，服务端独立结算并支持中途观战',()=>{
  const x=fixture(),q=x.join(),v=x.join(true);
  const w=x.room.g.balls[0],shot={angle:Math.atan2(-w.z,.635-w.x),power:92,side:0,top:0,tilt:0,error:0,wx:w.x,wz:w.z};
  const m={seq:1,shot,seat:0};v.post('request',m);q.post('request',m);x.host.post('request',{seq:1,shot:{...shot,wx:1}});
  assert.equal(x.room.seq,1);x.host.post('request',m);x.host.post('request',m);
  assert.equal(x.room.seq,2);assert.equal(x.room.g.shots,1);assert.deepEqual(v.last('shot').after,x.room.g);
  const later=x.join(true);assert.deepEqual(later.last('sync').rolling.shot,shot);
  x.advance(57000);assert.equal(x.room.g.hand,1);assert.equal(x.room.g.turn,0);
});
test('超时换手、同人连续两次超时负，队首接替，原挑战者转观众',()=>{
  const x=fixture(),q=x.join(),a=x.join(false,true);
  x.advance(45001);assert.equal(x.room.g.turn,1);assert.equal(x.room.g.hand,0);
  x.advance(45001);x.advance(45001);assert.equal(x.room.g.winner,1);
  q.post('again',{seq:x.room.seq});x.advance(8001);
  assert.equal(q.last('admit').seat,-1);assert.equal(a.last('admit').seat,1);assert.equal(x.room.round,2);
});
test('房主和挑战者均可掉线重连，保留剩余出杆时间，冒认被拒，离线到期结束',()=>{
  const x=fixture(),q=x.join(),{make,host,code,list}=x;
  x.advance(15000);host.drop();const a=make();a.post('resume',{key:'fake',code});assert.equal(a.last('error').reason,'expired');
  x.advance(29000);a.post('resume',{key:host.key,code});assert.equal(a.last('sync').left,30000);assert.equal(a.last('admit').seat,0);
  q.drop();x.advance(25000);const b=make();b.post('resume',{key:q.key,code});assert.equal(b.last('admit').seat,1);
  assert.equal(b.last('sync').left,30000);
  a.drop();x.advance(30001);assert.equal(b.last('closed').winner,1);assert.equal(list.last('remove').code,code);assert(!x.room);
});
test('观众席可直接上场，双方同意才再战，观众离开不会打断比赛',()=>{
  const x=fixture(),v=x.join(true),a=x.join(true);
  a.post('queue',{join:true});assert.equal(a.last('admit').seat,1);
  v.post('leave');assert.equal(x.room.g.turn,0);assert.equal(x.host.last('info').room.views,0);
  for(let i=0;i<3;i++)x.advance(45010);
  const seq=x.room.seq;x.host.post('again',{seq});assert.equal(x.room.round,1);
  a.post('again',{seq});assert.equal(x.room.round,2);assert.equal(x.room.g.turn,1);
});
test('队列刷新保留顺位，离线队首不会阻塞接替，后来观众收到实际瞄准角度',()=>{
  const x=fixture(),q=x.join(),v=x.join(false,true),a=x.join(false,true);
  const w=x.room.g.balls[0],shot={angle:1.26,power:30,side:.2,top:.1,tilt:0,error:0,wx:w.x,wz:w.z};
  x.host.post('peek',{seq:x.room.seq,shot});
  assert.deepEqual(x.join(true).last('sync').pose,shot);
  v.drop();x.advance(11000);const back=x.make();back.post('resume',{code:x.code,key:v.key});
  assert.equal(back.last('info').position,1);back.drop();
  q.post('leave');x.advance(8100);assert.equal(a.last('admit').seat,1);assert.equal(x.room.queue.length,0);
});
test('无声中断也会触发暂停与超时判胜，过期房号从大厅清除',()=>{
  const x=fixture(),a=x.join(),v=x.join(false,true);
  v.drop();x.advance(12100);assert.equal(x.room.queue.length,0);
  a.closed=true;x.advance(19000);assert.equal(x.host.last('pause').away,1);
  x.advance(30001);assert.equal(x.room.g.winner,0);
  x.host.post('leave');assert.equal(x.list.last('remove').code,x.code);
});
