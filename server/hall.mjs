import {createHash} from 'node:crypto';
import {ball,canPlace,newGame,resolve,simulate,X,Z} from './engine.mjs';

const TURN=45000, RECONNECT=30000, SILENCE=18000, REMATCH=120000;
const random=n=>crypto.getRandomValues(new Uint32Array(1))[0]%n;
const digest=value=>createHash('sha256').update(value).digest('hex');
const validPin=p=>typeof p==='string'&&/^\d{4}$/.test(p);
const spectatorKey=r=>{
  const id=crypto.randomUUID();
  return id+'.'+digest(r.view+id);
};
const validView=(r,key)=>typeof key==='string'&&key.length===101&&key.slice(36)==='.'+digest(r.view+key.slice(0,36));
const cleanName=name=>typeof name==='string'?Array.from(name.normalize('NFC')
  .replace(/[\x00-\x1f\x7f-\x9f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g,'').trim()).slice(0,18).join(''):'';
const fields=['angle','top','side','power','tilt','error','wx','wz'];
function shotFor(g,s){
  if(!s||!fields.every(k=>Number.isFinite(s[k]))||Math.abs(s.angle)>100||Math.abs(s.error)>=.03||
    Math.hypot(s.top,s.side)>1.0001||s.power<1||s.power>100||s.tilt<0||s.tilt>70||
    Math.abs(s.wx)>X||Math.abs(s.wz)>Z)return null;
  if(g.hand||!g.shots){
    if(!canPlace(g.balls,0,s.wx,s.wz,g.hand===2||!g.shots))return null;
  }else if(s.wx!==g.balls[0].x||s.wz!==g.balls[0].z)return null;
  return Object.fromEntries(fields.map(k=>[k,s[k]]));
}
function send(ws,m){try{ws.send(JSON.stringify(m))}catch{}}

// 所有变更在一个 Durable Object 内顺序执行。持久层只保存未关闭的房间。
// 玩家身份由已绑定的连接确定，客户端没有设置座位、比分、倒计时或终局的接口。
export class Hall {
  constructor(ctx){
    this.ctx=ctx;
    this.db=ctx.storage.kv;
    this.rooms=new Map(this.db.list());
    this.clients=new Map(ctx.getWebSockets().map(ws=>[ws,ws.deserializeAttachment()]).filter(([,c])=>c));
    this.limit=new Map();
    this.next=0;
    for(const r of this.rooms.values())this.restore(r);
  }
  restore(r){
    for(const i of [0,1]){
      if(r.keys[i]&&!r.lost[i]&&!this.seated(r,i))this.pause(r,i,Date.now());
    }
  }
  attach(ws,ip){
    const c={ip:digest(ip).slice(0,24),code:'',seat:-1,seen:Date.now(),listing:false};
    this.clients.set(ws,c);ws.serializeAttachment(c);
  }
  save(r){this.db.put(r.code,r);this.schedule()}
  seated(r,seat){
    for(const [ws,c] of this.clients)if(c.code===r.code&&c.seat===seat)return ws;
  }
  members(r,m,except){
    for(const [ws,c] of this.clients)if(c.code===r.code&&ws!==except)send(ws,m);
  }
  info(r){
    let views=0;
    for(const c of this.clients.values())if(c.code===r.code&&c.seat===-1)views++;
    const status=r.lost.some(Boolean)?'away':!r.g?'open':r.g.winner>=0?'end':'playing';
    return {code:r.code,name:r.name,locked:!!r.pin,guide:r.guide,status,views,players:r.keys[1]?2:1,queued:r.queue.length,round:r.round,score:r.score};
  }
  list(ws){
    const rooms=Array.from(this.rooms.values(),r=>this.info(r));
    rooms.sort((a,b)=>(b.status==='open')-(a.status==='open'));
    send(ws,{type:'list',rooms});
  }
  announce(r,now=Date.now()){
    const room=this.info(r);
    const change=this.changeIn(r,now);
    for(const [ws,c] of this.clients){
      if(c.listing)send(ws,{type:'entry',room});
      if(c.code===r.code)send(ws,{type:'info',room,position:r.queue.indexOf(c.key)+1,change});
    }
  }
  changeIn(r,now){
    return r.g?.winner>=0&&(r.queue.length||!r.keys[1])?Math.max(0,r.deadline-now):-1;
  }
  snapshot(r,now){
    const rolling=r.roll&&r.roll.until>now?{shot:r.roll.shot,before:r.roll.before,elapsed:now-r.roll.at}:null;
    const cue=r.g&&!rolling&&this.clients.get(this.seated(r,r.g.turn))?.cue;
    const pose=cue?.seq===r.seq?cue.shot:null;
    const away=r.lost.findIndex(Boolean),left=away<0?r.deadline-now:r.remaining;
    return {type:'sync',room:this.info(r),g:r.g,seq:r.seq,score:r.score,round:r.round,again:r.again,
      left,rolling,pose,away,change:this.changeIn(r,now),grace:away>=0?r.lost[away]-now:0};
  }
  admit(ws,c,r,seat,now,key=seat<0?spectatorKey(r):r.keys[seat]){
    Object.assign(c,{key,code:r.code,seat,listing:false,seen:now});ws.serializeAttachment(c);
    send(ws,{type:'admit',key,seat,room:this.info(r)});
  }
  create(ws,c,m,now){
    const locked=m.locked===true;
    if(locked&&!validPin(m.pin))return send(ws,{type:'error',reason:'pin'});
    let count=0;
    for(const v of this.clients.values())if(v.ip===c.ip&&v.code&&v.seat===0)count++;
    if(count>=12||this.rooms.size>=300)return send(ws,{type:'error',reason:'capacity'});
    let code;
    do{code=String(100000+random(900000))}while(this.rooms.has(code));
    const salt=crypto.randomUUID();
    const r={code,name:cleanName(m.name)||'夜场 '+code.slice(-3)+' 号桌',salt,pin:locked?digest(salt+m.pin):'',
      guide:m.guide===true,keys:[crypto.randomUUID(),null],view:crypto.randomUUID(),queue:[],holds:{},lost:[0,0],
      g:null,seq:0,score:[0,0],round:1,again:[false,false],strikes:[0,0],deadline:0,remaining:0,roll:null};
    this.rooms.set(code,r);
    this.admit(ws,c,r,0,now);this.save(r);send(ws,this.snapshot(r,now));this.announce(r,now);
  }
  join(ws,c,r,m,now){
    if(!r)return send(ws,{type:'error',reason:'gone'});
    if(m.type==='resume'){
      const seat=m.key?r.keys.indexOf(m.key):-1;
      if(seat<0&&!validView(r,m.key))return send(ws,{type:'error',reason:'expired'});
      const old=[...this.clients].find(([,v])=>v.code===r.code&&v.key===m.key)?.[0];
      if(old){
        this.clients.delete(old);old.serializeAttachment(null);
        send(old,{type:'closed',reason:'已在另一个页面恢复连接'});old.close(1000);
      }
      this.admit(ws,c,r,seat,now,m.key);
      if(r.holds[m.key]){delete r.holds[m.key];this.save(r)}
      if(seat>=0&&r.lost[seat]){
        r.lost[seat]=0;
        if(!r.g&&r.queue.length){this.rotate(r,now);return}
        if(!r.lost.some(Boolean)&&r.g&&r.g.winner<0)r.deadline=Math.max(now,r.roll?.until||0)+r.remaining;
        this.save(r);this.members(r,this.snapshot(r,now));
      }else send(ws,this.snapshot(r,now));
      this.announce(r,now);return;
    }
    if(r.pin){
      if(!validPin(m.pin))return send(ws,{type:'error',reason:'pin',room:this.info(r)});
      const id=c.ip+'-'+r.code,tries=this.limit.get(id);
      if(tries?.until>now&&tries.n>=5)return send(ws,{type:'error',reason:'slow',wait:Math.ceil((tries.until-now)/1000)});
      if(digest(r.salt+m.pin)!==r.pin){
        this.limit.set(id,tries?.until>now?{...tries,n:tries.n+1}:{n:1,until:now+30000});
        return send(ws,{type:'error',reason:'wrong',room:this.info(r)});
      }
    }
    // 接受待开局的观众。最后一个空位被抢先占用时，自动改为观战。
    if(m.watch||r.g||r.lost[0]){
      this.admit(ws,c,r,-1,now);
      if(m.queue===true&&!m.watch)this.enqueue(r,c,true,now);
      send(ws,this.snapshot(r,now));
    }else{
      r.keys[1]=spectatorKey(r);
      this.admit(ws,c,r,1,now);this.start(r,now);
    }
    this.announce(r,now);
  }
  // 队列只保存服务器签发的身份。出队同时完成身份、权限和台面的切换。
  enqueue(r,c,join,now){
    const index=r.queue.indexOf(c.key);
    if(join===(index>=0))return;
    delete r.holds[c.key];
    if(join)r.queue.push(c.key);else r.queue.splice(index,1);
    if(r.g?.winner>=0){
      if(r.queue.length===1&&join&&r.keys[1])r.deadline=Math.max(now,r.roll?.until||0)+8000;
      if(!r.queue.length&&r.keys[1])r.deadline=now+REMATCH;
    }
    this.save(r);
    if(!r.g&&r.queue.length&&!r.lost[0])this.rotate(r,now);
  }
  rotate(r,now){
    const complete=!!r.g;
    if(complete)r.round++;
    r.g=null;r.deadline=0;r.roll=null;r.lost[1]=0;r.keys[1]=null;r.again=[false,false];
    let entry;
    while(r.queue.length&&!entry){
      const key=r.queue.shift();delete r.holds[key];
      entry=[...this.clients].find(([,c])=>c.code===r.code&&c.key===key);
    }
    const old=this.seated(r,1);
    if(old)this.admit(old,this.clients.get(old),r,-1,now,this.clients.get(old).key);
    if(entry){
      const [ws,c]=entry;r.keys[1]=c.key;
      this.admit(ws,c,r,1,now);this.start(r,now);
    }else{this.save(r);this.members(r,this.snapshot(r,now))}
    this.announce(r,now);
  }
  challengerLeft(r,now,reason){
    r.keys[1]=null;r.lost[1]=0;
    const g=r.g;
    if(g.winner<0){
      g.winner=0;g.reason='挑战者'+reason;r.score[0]++;r.roll=null;r.seq++;
    }
    r.deadline=Math.max(now,r.roll?.until||0)+8000;
    this.save(r);this.members(r,this.snapshot(r,now));this.announce(r,now);
  }
  start(r,now){
    r.g=newGame(random(1e9),(r.round-1)%2);
    r.again=[false,false];r.strikes=[0,0];r.roll=null;r.seq++;r.deadline=now+TURN;
    this.save(r);this.members(r,this.snapshot(r,now));
  }
  input(ws,c,r,m,now){
    if(m.type==='refresh'){send(ws,this.snapshot(r,now));return}
    if(c.seat<0){
      if(m.type==='queue'){this.enqueue(r,c,m.join===true,now);this.announce(r,now)}
      return;
    }
    if(!r.g||r.lost.some(Boolean))return;
    if(m.type==='again'&&r.g.winner>=0&&!r.queue.length&&r.keys[1]&&m.seq===r.seq&&now>=(r.roll?.until||0)-350){
      if(r.again[c.seat])return;
      r.again[c.seat]=true;
      if(r.again.every(Boolean)){r.round++;this.start(r,now);this.announce(r)}
      else {this.save(r);this.members(r,{type:'again',again:r.again})}
      return;
    }
    if(m.type!=='peek'&&m.type!=='request')return;
    const g=r.g;
    const s=g.turn===c.seat&&g.winner<0&&m.seq===r.seq&&now>=(r.roll?.until||0)-350&&shotFor(g,m.shot);
    if(!s){if(m.type==='request')send(ws,this.snapshot(r,now));return}
    if(m.type==='peek'){
      if(now-(c.preview||0)<22)return;
      c.preview=now;c.cue={seq:r.seq,shot:s};
      this.members(r,{type:'peek',shot:s,seq:r.seq},ws);return;
    }
    if(g.hand||!g.shots)g.balls[0]=ball(0,s.wx,s.wz);
    const sim=simulate(g.balls,s,false);
    r.g=resolve(g,sim);r.strikes[c.seat]=0;r.seq++;
    r.roll={before:g,shot:s,at:now,until:now+Math.ceil((sim.duration+.28)*1000)};
    const win=r.g.winner;
    if(win>=0)r.score[win]++;
    r.deadline=r.roll.until+(win>=0?(r.queue.length?8000:REMATCH):TURN);
    this.save(r);
    this.members(r,{type:'shot',seq:r.seq,shot:s,before:g,after:r.g,score:r.score,left:r.deadline-now});
    if(win>=0)this.announce(r,now);
  }
  message(ws,m,now=Date.now()){
    const c=this.clients.get(ws);
    if(!c||!m||typeof m.type!=='string')return;
    if(!c.window||c.window<=now){c.window=now+1000;c.n=0}
    if(++c.n>65)return;
    if(m.type==='list'||m.type==='refresh'){
      if(c.last===m.type&&now-c.lastAt<150)return;
      c.last=m.type;c.lastAt=now;
    }
    if(m.type==='ping'){c.seen=now;ws.serializeAttachment(c);send(ws,{type:'pong'});return}
    const r=this.rooms.get(c.code||m.code);
    if(r&&this.expire(r,now)&&c.code)return;
    if(c.code){
      if(!this.rooms.has(c.code))return;
      if(m.type==='leave'){this.detach(ws,true,now);return}
      this.input(ws,c,r,m,now);return;
    }
    if(m.type==='list'){
      c.listing=true;ws.serializeAttachment(c);this.list(ws);
    }else if(m.type==='create')this.create(ws,c,m,now);
    else if(m.type==='join'||m.type==='resume')this.join(ws,c,this.rooms.get(m.code),m,now);
  }
  pause(r,seat,now){
    if(!r.lost.some(Boolean))r.remaining=Math.max(0,r.deadline-Math.max(now,r.roll?.until||0));
    r.lost[seat]=now+RECONNECT;
    this.save(r);this.announce(r,now);
    this.members(r,{type:'pause',away:seat,grace:RECONNECT});
  }
  detach(ws,leave=false,now=Date.now()){
    const c=this.clients.get(ws);if(!c)return;
    this.clients.delete(ws);
    const r=this.rooms.get(c.code);if(!r)return;
    if(c.seat<0){
      // 刷新或短暂断网时暂留排队顺位。开局前仍未连回则顺延给在线的下一位。
      if(!leave&&r.queue.includes(c.key)){r.holds[c.key]=now+12000;this.save(r)}
      else this.enqueue(r,c,false,now);
      this.announce(r,now);
    }
    else if(leave&&c.seat===1)this.challengerLeft(r,now,'主动离开');
    else if(leave)this.close(r,c.seat,'主动离开');
    else if(!this.expire(r,now))this.pause(r,c.seat,now);
  }
  close(r,seat,reason){
    this.rooms.delete(r.code);this.db.delete(r.code);
    const winner=r.g?.winner>=0?r.g.winner:seat>=0&&r.g?1-seat:-1;
    for(const [ws,c] of this.clients){
      if(c.code===r.code){
        send(ws,{type:'closed',seat,winner,reason});
        this.clients.delete(ws);try{ws.close(1000)}catch{}
      }else if(c.listing)send(ws,{type:'remove',code:r.code});
    }
    this.schedule();
  }
  expire(r,now){
    for(const [key,until] of Object.entries(r.holds))if(now>=until){
      this.enqueue(r,{key},false,now);this.announce(r,now);
    }
    const i=r.lost.findIndex(t=>t&&now>=t);
    if(i===1&&!r.lost[0]){this.challengerLeft(r,now,'断线超过 30 秒');return true}
    if(i>=0){this.close(r,i,'断线超过 30 秒');return true}
    if(!r.g||r.lost.some(Boolean)||now<r.deadline)return false;
    if(r.g.winner>=0&&(!r.keys[1]||r.queue.length)){this.rotate(r,now);return true}
    if(r.g.winner>=0){this.close(r,-1,'再战等待结束');return true}
    const g=r.g,p=g.turn;
    r.roll=null;r.seq++;g.last=[];g.run=0;
    if(++r.strikes[p]>=2){
      g.winner=1-p;g.reason='同一位玩家连续两次超时';r.score[1-p]++;r.deadline=now+(r.queue.length?8000:REMATCH);
      this.announce(r,now);
    }else{
      g.turn=1-p;g.hand=g.shots?1:0;
      g.reason=g.shots?'击球超时，换手自由球':'开球超时，换人开球';
      r.deadline=now+TURN;
    }
    this.save(r);this.members(r,this.snapshot(r,now));return false;
  }
  schedule(){
    let at=Infinity;
    for(const r of this.rooms.values()){
      if(r.lost.some(Boolean)){for(const t of r.lost)if(t)at=Math.min(at,t)}
      else if(r.deadline)at=Math.min(at,r.deadline);
      for(const hold of Object.values(r.holds))at=Math.min(at,hold);
    }
    for(const c of this.clients.values())if(c.code)at=Math.min(at,c.seen+SILENCE);
    if(!Number.isFinite(at))return;
    if(!this.next||at<this.next){this.next=at;this.ctx.storage.setAlarm(at)}
  }
  alarm(now=Date.now()){
    this.next=0;
    for(const [id,v] of this.limit)if(v.until<=now)this.limit.delete(id);
    for(const [ws,c] of this.clients)if(c.code&&now-c.seen>=SILENCE){
      this.detach(ws,false,now);try{ws.close(4000,'heartbeat')}catch{}
    }
    for(const r of this.rooms.values())this.expire(r,now);
    this.schedule();
  }
}
