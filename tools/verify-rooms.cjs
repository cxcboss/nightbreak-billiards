// 仅创建自己的测试桌，不进入已有房间。默认连接本地静态页和 Wrangler。
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const url=process.argv[2]||'http://127.0.0.1:8080/?v=6';
async function verify(){
  const browser=await chromium.launch({channel:'chrome'}),pages=[],errors=[];
  async function enter(mobile,hash='#online'){
    const p=await browser.newPage({isMobile:mobile,hasTouch:mobile,deviceScaleFactor:mobile?2:1,
      viewport:mobile?{width:393,height:852}:{width:1440,height:875}});
    p.setDefaultTimeout(25000);pages.push(p);
    p.on('pageerror',e=>errors.push(e.message));
    await p.goto(url+hash,{waitUntil:'domcontentloaded'});
    return p;
  }
  const ready=(p,s)=>p.waitForFunction(seat=>typeof mode!=='undefined'&&mode==='online'&&lan.connected()&&lan.seat===seat,s);
  async function same(n){
    const states=await Promise.all(pages.map(async p=>{
      await p.waitForFunction(i=>g&&g.shots===i&&!busy&&lan.connected(),n);
      return p.evaluate(()=>JSON.stringify([g,turnStamp,score,round]));
    }));
    for(const state of states)assert.equal(state,states[0]);
    console.log('四端台面一致，已完成',n,'杆');
  }
  try{
    const [h,q,v,a]=await Promise.all([enter(false),enter(true),enter(true),enter(false)]);
    await h.click('#host');assert(!await h.isChecked('#allowGuide'));
    assert.equal(await h.getAttribute('#public','aria-pressed'),'true');
    await h.fill('#roomName','球房联机测试');await h.click('#create');
    const code=await h.textContent('#roomCode'),row='[data-code="'+code+'"] ';
    await q.click(row+'[data-act=play]');await Promise.all([ready(h,0),ready(q,1)]);
    await v.click(row+'[data-act=watch]');await ready(v,-1);
    await v.keyboard.press('Space');assert(!await v.evaluate(()=>myTurn()||!!busy));
    await h.waitForFunction(()=>!lines.visible);await h.click('#shoot');
    await v.waitForFunction(()=>!!busy);
    await a.click(row+'[data-act=play]');await ready(a,-1);await a.waitForFunction(()=>lan.position===1);
    await same(1);
    await v.click('#queue');await v.waitForFunction(()=>lan.position===2);
    await a.click('#queue');await v.waitForFunction(()=>lan.position===1);
    await q.click('#shoot');await same(2);
    await q.reload();await ready(q,1);await same(2);
    await h.reload();await ready(h,0);await same(2);
    await q.click('#home');await q.click('#leave');await h.waitForSelector('#outcome');
    await ready(v,1);await h.waitForFunction(()=>round===2);assert.equal(await a.evaluate(()=>lan.seat),-1);
    await h.click('#home');await h.click('#leave');await a.waitForSelector('#closedReason');
    await q.waitForSelector(row+'[data-act=play]',{state:'detached'});
    assert.deepEqual(errors,[]);console.log('观战、排队、掉线恢复、换人、房间关闭通过');
  }finally{
    for(const p of pages)await p.evaluate(()=>lan?.end()).catch(()=>{});
    await browser.close();
  }
}
verify().catch(e=>{console.error(e);process.exitCode=1});
