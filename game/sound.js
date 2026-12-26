'use strict';
// 所有发声均由实际碰撞事件驱动。把开球时密集的球堆碰撞分成可辨的瞬态。
const sound=(()=>{
  const files=['tip','click1','click2','rubber','bank','pot1','pot2','cluster','tick'];
  const raw=files.map(f=>fetch('sounds/'+f+'.wav').then(r=>r.arrayBuffer()).catch(()=>null));
  let ctx,bus,master,echo,noise,volume=.8,loading,playing=[];
  const data={};
  function init(context){
    if(!ctx){
      const AC=window.AudioContext||window.webkitAudioContext;
      if(!AC)return;
      ctx=context||new AC({latencyHint:'interactive'});
      bus=ctx.createGain();master=ctx.createGain();
      const limit=ctx.createDynamicsCompressor();
      limit.threshold.value=-10;limit.knee.value=12;limit.ratio.value=6;limit.attack.value=.001;limit.release.value=.11;
      bus.connect(limit);limit.connect(master);master.connect(ctx.destination);master.gain.value=volume;
      echo=ctx.createConvolver();const rate=ctx.sampleRate, ir=ctx.createBuffer(2,Math.floor(rate*.34),rate);
      for(let ch=0;ch<2;ch++){
        const a=ir.getChannelData(ch);
        for(let i=0;i<a.length;i++)a[i]=i<rate*.017?0:(Math.random()*2-1)*Math.exp(-i/rate*19);
      }
      echo.buffer=ir;const wet=ctx.createGain();wet.gain.value=.37;echo.connect(wet);wet.connect(bus);
      noise=ctx.createBuffer(1,rate,rate);const buf=noise.getChannelData(0);
      for(let i=0;i<rate;i++)buf[i]=Math.random()*2-1;
      loading=Promise.all(raw.map(async(f,i)=>{const bytes=await f;if(bytes)try{data[files[i]]=await ctx.decodeAudioData(bytes)}catch{}}));
    }
    if(ctx.state==='suspended'&&ctx.resume&&!ctx.startRendering)ctx.resume().catch(()=>{});
    return loading;
  }
  function spatial(src,x,z,amplitude,cut,time){
    const filter=ctx.createBiquadFilter(),gain=ctx.createGain(),pan=ctx.createStereoPanner();
    const p=vec(x,0,z).project(camera);
    filter.type='lowpass';filter.frequency.value=cut;filter.Q.value=.4;
    gain.gain.value=amplitude;pan.pan.value=clamp(p.x*.79,-.85,.85);
    src.connect(filter);filter.connect(gain);gain.connect(pan);pan.connect(bus);pan.connect(echo);
    src.start(time);playing.push(src);return gain;
  }
  function fx(k,time,x,z,level,pitch=1,cut=18500){
    if(!data[k])return;
    const src=ctx.createBufferSource();src.buffer=data[k];src.playbackRate.value=pitch;
    spatial(src,x,z,level,cut,time);
  }
  function stop(){for(const src of playing)try{src.stop()}catch{}playing=[]}
  function schedule(sim,delay=.25,speed=1){
    if(!ctx)return;stop();
    const start=ctx.currentTime+delay, cue=sim.frames[0][0], strength=sim.shot.power*.01;
    fx('tip',start,cue.x,cue.z,.23+.61*strength,.83+.20*strength,7200+strength*9700);
    fx('rubber',start+.001,cue.x,cue.z,.18+.21*strength,.93,2900);
    const impact=sim.events.find(e=>e.k==='ball');
    if(impact&&impact.v>2.2&&sim.events.filter(e=>e.k==='ball'&&e.t-impact.t<.046).length>6)
      fx('cluster',start+impact.t/speed,impact.x,impact.z,.61*strength,.89+strength*.092,12800);
    let cluster=0,last=-1,idx=0;
    for(const e of sim.events){
      const t=start+e.t/speed, force=clamp(e.v/3.5,0,1),jitter=.985+Math.random()*.03;
      if(e.k==='drop'){
        fx(idx++%2?'pot1':'pot2',t+.024,e.x,e.z,.43+.27*force,jitter*(.92+force*.13),11100);
      }else if(e.k==='ball'){
        cluster=e.t-last<.009?cluster+1:0;last=e.t;
        if(cluster>4&&force<.25)continue;
        const level=(.03+.93*force**.59)/sqrt(1+cluster*.85);
        fx(['click2','click1','tick'][idx++%3],t+min(.012,.0012*cluster),e.x,e.z,level,jitter*(.93+.092*force),7000+11900*force);
      }else{
        fx(e.k==='land'?'rubber':force>.71?'bank':'rubber',t,e.x,e.z,.035+.63*force**.55,jitter*(.79+.17*force),2100+force*3100);
      }
    }
    const src=ctx.createBufferSource();src.buffer=noise;src.loop=true;
    const rolling=spatial(src,cue.x,cue.z,0,435,start);
    for(let i=4;i<sim.frames.length;i+=5){
      const a=sim.frames[i-4],b=sim.frames[i];let sum=0;
      for(let j=0;j<b.length;j++)if(b[j].drop<0&&!b[j].y)sum+=hypot(b[j].x-a[j].x,b[j].z-a[j].z)*FPS/4;
      rolling.gain.linearRampToValueAtTime(min(.089,.031*sqrt(sum)),start+i/FPS/speed);
    }
    const end=start+sim.duration/speed;rolling.gain.linearRampToValueAtTime(0,end);src.stop(end+.08);
  }
  return {init,schedule,stop,set(v){volume=v;if(master)master.gain.setTargetAtTime(v,ctx.currentTime,.013)}};
})();
