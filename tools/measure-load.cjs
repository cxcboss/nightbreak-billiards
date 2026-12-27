// 仅用于本项目。示例见 comparison/performance.md。每轮冷启动均退出浏览器后重新启动。
const {chromium}=require('playwright-core');
const launch=()=>chromium.launch({channel:'chrome'});
const settings=phone=>({
  viewport:phone?{width:393,height:852}:{width:1440,height:875},
  isMobile:phone,hasTouch:phone,deviceScaleFactor:phone?2:1
});
function instrument(){
  const m=window.perfSample={};
  const stamp=k=>{m[k]??=Math.round(performance.now())};
  let starting=false;
  function poll(){
    const get=id=>document.getElementById(id);
    if(get('computer')?.onclick&&(!get('loading')||get('loading').hidden)&&!m.menu){
      get('computer').click();
      if(get('start'))stamp('menu');
    }
    if(!m.full&&typeof renderer==='object'&&renderer.info.render.calls>0)stamp('full');
    if(m.full&&m.menu&&!starting){
      starting=true;get('start').click();
    }
    if(get('play')&&!get('play').hidden&&get('shoot').onpointerdown&&typeof g==='object'&&g&&!m.table){
      stamp('table');
      requestAnimationFrame(()=>requestAnimationFrame(()=>{
        stamp('frame');get('shoot').click();
        if(typeof busy==='object'&&busy?.sim)stamp('shot');
      }));
    }
    if(!m.shot)requestAnimationFrame(poll);
  }
  requestAnimationFrame(poll);
}
async function visit(ctx,url,cold,phone){
  const p=await ctx.newPage();
  p.on('pageerror',err=>console.error(err.message));
  if(cold){
    const c=await ctx.newCDPSession(p);
    await c.send('Network.enable');
    await c.send('Network.setCacheDisabled',{cacheDisabled:true});
    if(phone)await c.send('Network.emulateNetworkConditions',{
      offline:false,latency:150,downloadThroughput:200000,uploadThroughput:100000
    });
  }
  await p.addInitScript(instrument);
  await p.goto(url,{waitUntil:'commit',timeout:40000});
  await p.waitForFunction(()=>window.perfSample?.shot,null,{timeout:40000});
  const sample=await p.evaluate(()=>{
    const n=performance.getEntriesByType('navigation')[0];
    return {...perfSample,ttfb:Math.round(n.responseStart),worker:n.workerStart>0,body:n.encodedBodySize};
  });
  console.log(JSON.stringify({url,phone,cold,...sample}));await p.close();
}
async function measure(url,phone,offline,n){
  const browser=await launch();
  try{
    const ctx=await browser.newContext(settings(phone));
    if(offline){
      const p=await ctx.newPage();await p.goto(url);
      await p.waitForFunction(()=>navigator.serviceWorker.controller!==null,null,{timeout:40000});
      await p.close();await ctx.setOffline(true);
    }
    for(let i=0;i<n;i++)await visit(ctx,url,!offline,phone);
  }finally{await browser.close()}
}
(async()=>{
  const runs=Number(process.env.N||3),offline=process.env.OFFLINE==='1',urls=process.argv.slice(2);
  if(!urls.length)throw Error('请传入一个或多个试玩页 URL');
  for(let i=0;i<(offline?1:runs);i++)for(const url of urls){
    for(const phone of process.env.PHONE==='1'?[true]:[false,true])await measure(url,phone,offline,offline?runs:1);
  }
})().catch(e=>{console.error(e);process.exitCode=1});
