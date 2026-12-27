'use strict';
// 所有发声均由实际碰撞事件驱动。把开球时密集的球堆碰撞分成可辨的瞬态。
const sound=(()=>{
  const files=['tip','tiphard','tipsoft','rubber','ballhard','click1','click2','cluster','ballsoft','bank','pot1','pot2','tick'];
  // 单次请求，按声音出现的先后流式解包。可先解码击球声，进袋声无需阻塞第一杆。
  const pending={},samples={};
  for(const k of files)samples[k]=new Promise(resolve=>pending[k]=resolve);
  async function unpack(){
    const r=await fetch('sounds/pack-v5.bin',{priority:'low'});
    if(!r.ok||!r.body)throw Error('audio');
    const reader=r.body.getReader(),header=files.length*4;
    let buffer=new Uint8Array(header),offset=0,next=0,sizes;
    for(;;){
      const {value,done}=await reader.read();
      if(done)break;
      let i=0;
      while(i<value.length){
        const take=Math.min(value.length-i,buffer.length-offset);
        buffer.set(value.subarray(i,i+take),offset);i+=take;offset+=take;
        if(offset<buffer.length)continue;
        if(!sizes){
          const v=new DataView(buffer.buffer);
          sizes=files.map((_,j)=>v.getUint32(4*j,true));
          if(sizes.some(n=>n<4||n>262144))throw Error('audio size');
        }else{
          if(new DataView(buffer.buffer).getUint32(0)!==0x664c6143)throw Error('audio data');
          pending[files[next++]](buffer.buffer);
          if(next===files.length)return;
        }
        buffer=new Uint8Array(sizes[next]);offset=0;
      }
    }
    throw Error('audio incomplete');
  }
  unpack().catch(()=>{for(const k of files)pending[k](null)});
  let ctx,bus,master,echo,noise,volume=.8,loading,generation=0,playing=[];
  const data={},decoding={};
  async function decode(k){
    const packed=await samples[k];
    if(packed)try{return data[k]=await ctx.decodeAudioData(packed)}catch{}
    // 旧浏览器或音效包不可用时，逐个回退至原始 WAV。
    try{
      const wav=await fetch('sounds/'+k+'.wav');
      return data[k]=await ctx.decodeAudioData(await wav.arrayBuffer());
    }catch{return null}
  }
  function init(context){
    if(!ctx){
      const AC=window.AudioContext||window.webkitAudioContext;
      if(!AC)return;
      ctx=context||unlockedAudio||new AC({latencyHint:'interactive'});
      bus=ctx.createGain();master=ctx.createGain();
      const limit=ctx.createDynamicsCompressor();
      limit.threshold.value=-10;limit.knee.value=12;limit.ratio.value=6;limit.attack.value=.001;limit.release.value=.11;
      bus.connect(limit);limit.connect(master);master.connect(ctx.destination);master.gain.value=volume;
      echo=ctx.createConvolver();const rate=ctx.sampleRate, ir=ctx.createBuffer(2,Math.floor(rate*.34),rate);
      for(let ch=0;ch<2;ch++){
        const a=ir.getChannelData(ch);
        for(let i=0;i<a.length;i++)a[i]=i<rate*.017?0:(Math.random()*2-1)*Math.exp(-i/rate*19);
      }
      echo.buffer=ir;const wet=ctx.createGain();wet.gain.value=.24;echo.connect(wet);wet.connect(bus);
      noise=ctx.createBuffer(1,rate,rate);const buf=noise.getChannelData(0);
      for(let i=0;i<rate;i++)buf[i]=Math.random()*2-1;
      loading=Promise.all(files.map(k=>decoding[k]=decode(k)));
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
    if(!data[k]){
      const shot=generation;
      decoding[k].then(buffer=>{
        if(buffer&&shot===generation&&ctx.currentTime<=time+.12)fx(k,time,x,z,level,pitch,cut);
      });
      return;
    }
    const src=ctx.createBufferSource();src.buffer=data[k];src.playbackRate.value=pitch;
    spatial(src,x,z,level,cut,time);
  }
  // 按接触点法向速度等功率混合轻、中、重击采样，薄碰即使出杆快也应很轻。
  function impactSound(soft,mid,hard,time,x,z,force,level,pitch){
    const f=clamp(force*2,0,2),theta=(f>1?f-1:f)*PI/2;
    const cut=4600+force*13900;
    fx(f>1?mid:soft,time,x,z,level*cos(theta),pitch,cut);
    fx(f>1?hard:mid,time,x,z,level*sin(theta),pitch,cut);
  }
  function stop(){generation++;for(const src of playing)try{src.stop()}catch{}playing=[]}
  function schedule(sim,delay=.25,speed=1,from=0,until=sim.duration){
    if(!ctx)return;stop();
    const start=ctx.currentTime+delay-from/speed,cue=sim.frames[0][0];
    const strength=clamp(cueSpeed(sim.shot.power)/5.4,0,1);
    const level=.045+.92*strength**.67;
    if(!from)impactSound('tipsoft','tip','tiphard',start,cue.x,cue.z,strength,level,.92+.105*strength);
    if(!from)fx('rubber',start+.001,cue.x,cue.z,.29*level,.88+.07*strength,1900+1500*strength);
    const impact=sim.events.find(e=>e.k==='ball');
    if(impact&&impact.t>=from&&impact.t<=until&&impact.v>2.2&&sim.events.filter(e=>e.k==='ball'&&e.t-impact.t<.046).length>6)
      fx('cluster',start+impact.t/speed,impact.x,impact.z,.61*strength,.89+strength*.092,12800);
    let cluster=0,last=-1,idx=0;const recent=new Map();
    for(const e of sim.events){
      if(e.t<from||e.t>until)continue;
      const t=start+e.t/speed, force=clamp(e.v/5.6,0,1),jitter=.985+Math.random()*.03;
      if(e.k==='drop'){
        fx(idx++%2?'pot1':'pot2',t+.024,e.x,e.z,.43+.27*force,jitter*(.92+force*.13),11100);
      }else if(e.k==='ball'){
        cluster=e.t-last<.009?cluster+1:0;last=e.t;
        if(cluster>5||cluster>2&&force<.19)continue;
        const level=(.024+1.03*force**.57)/sqrt(1+cluster*.68);
        impactSound('ballsoft',idx++%2?'click1':'click2','ballhard',t,e.x,e.z,force,level,jitter*(.94+.092*force));
      }else{
        // 连续接触同一表面的短脉冲只发一次声，保留两次撞袋的时间差。
        const key=e.id+e.k;
        if(e.t-(recent.get(key)??-1)<.008)continue;
        recent.set(key,e.t);
        const level=.025+.73*force**.58;
        if(e.k==='jaw'){
          fx('rubber',t,e.x,e.z,.73*level,jitter,3800+force*3200);
          fx('tick',t,e.x,e.z,.32*level,1.04,7400);
        }else if(e.k==='liner'||e.k==='lip'){
          const lip=e.k==='lip';
          fx(lip?'tick':'bank',t,e.x,e.z,(lip?.37:.72)*level,lip?.75:.81,lip?5300:3600);
        }else{
          fx(e.k==='land'?'rubber':force>.55?'bank':'rubber',t,e.x,e.z,level,jitter*(.79+.17*force),2100+force*3100);
        }
      }
    }
    const src=ctx.createBufferSource();src.buffer=noise;src.loop=true;
    const rolling=spatial(src,cue.x,cue.z,0,435,max(0,start+from/speed));
    for(let i=4+Math.ceil(from*sim.fps);i<min(sim.frames.length,until*sim.fps);i+=5*sim.fps/FPS){
      const a=sim.frames[i-4],b=sim.frames[i];let sum=0;
      for(let j=0;j<b.length;j++)if(a[j]!==b[j]&&b[j].drop<0&&!b[j].y)sum+=hypot(b[j].x-a[j].x,b[j].z-a[j].z)*sim.fps/4;
      rolling.gain.linearRampToValueAtTime(min(.089,.031*sqrt(sum)),start+i/sim.fps/speed);
    }
    const end=start+until/speed;rolling.gain.linearRampToValueAtTime(0,end);src.stop(end+.08);
  }
  return {init,schedule,stop,set(v){volume=v;if(master)master.gain.setTargetAtTime(v,ctx.currentTime,.013)}};
})();
