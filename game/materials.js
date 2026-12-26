'use strict';
const vertex=`
varying vec3 wp,n,local;
varying vec2 tex;
void main(){
  vec4 pos=modelMatrix*vec4(position,1.);
  wp=pos.xyz;local=position;n=normalize(mat3(modelMatrix)*normal);tex=uv;
  gl_Position=projectionMatrix*viewMatrix*pos;
}`;
const shaderHead=`
varying vec3 wp,n,local;
varying vec2 tex;
float sq(float v){return v*v;}
float rnd(vec2 p){
  vec3 p3=fract(vec3(p.xyx)*.1031);
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
float noise(vec2 p){
  vec2 ip=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(rnd(ip),rnd(ip+vec2(1,0)),f.x),mix(rnd(ip+vec2(0,1)),rnd(ip+1.),f.x),f.y);
}
float slab(vec2 p,vec2 halfSize,float blur){
  vec2 d=abs(p)-halfSize;
  return 1.-smoothstep(-blur,blur,max(d.x,d.y));
}
`;
function material(fragment,uniforms={}){
  return new T.ShaderMaterial({uniforms,vertexShader:vertex,fragmentShader:shaderHead+fragment,side:T.DoubleSide});
}
const feltShader=`
uniform float rail;
uniform vec3 tint;
void main(){
  vec2 p=wp.xz;
  float dist=min(.635-abs(p.y),1.27-abs(p.x));
  float edge=1.-.26*exp(-max(0.,dist)*49.)-.32*exp(-max(0.,dist)*290.);
  float big=noise(p*vec2(7.,4.));
  float nap=noise(p*vec2(70.,130.))-.5;
  float fine=rnd(floor(p*1750.))-.5;
  float detail=clamp(1.-length(fwidth(p))*340.,0.,1.);
  float grain=mix(.75*(rnd(gl_FragCoord.xy)-.5),fine,detail);
  float weave=sin(p.x*5950.-p.y*1570.)*sin(p.y*7700.)*detail;
  float glow=exp(-.85*sq(p.x)-1.9*sq(p.y+.08));
  float light=.56+.52*glow+.15*exp(-sq(p.x+.87)*2.-sq(p.y)*3.);
  float fuzz=1.+big*.033+.046*nap+.115*grain+.026*weave;
  vec3 V=normalize(cameraPosition-wp);
  if(rail>.5){
    edge=.88+.14*n.y-.09*n.x-.06*n.z;
    if(wp.y<.028)edge*=.64+.36*max(0.,wp.y/.028);
  }
  float pos=min(length(p-vec2(.635,0.)),length(p+vec2(.635,0.)));
  float dotSpot=(1.-smoothstep(.008,.0095,pos))*(1.-rail);
  vec3 color=tint*fuzz*light*edge;
  color*=1.-.24*dotSpot;
  color+=vec3(.015,.04,.035)*max(0.,.7-V.y)+vec3(.09,.16,.14)*pow(1.-abs(V.y),5.);
  color+=vec3(.24,.46,.40)*step(.99968,rnd(floor(p*740.)))*detail;
  gl_FragColor=vec4(color,1.);
}`;
const timberShader=`
uniform float across;
uniform float floorMode;
void main(){
 vec2 p=across>.5?wp.zx:wp.xz;
 vec3 V=normalize(cameraPosition-wp);
 float board=floor(p.y/.145),m=fract(p.y/.145);
 if(floorMode>.5)p.x+=board*1.73;
 float q=p.y*105.+noise(p*vec2(2.,13.))*1.1+.26*sin(p.x*11.);
 float veins=noise(vec2(p.x*1.2,q))*1.1+.37*noise(vec2(p.x*4.,q*4.))+.24*noise(vec2(p.x*6.,q*12.));
 float polish=.88+.12*sin(q*7.+veins*4.);
 vec3 N=normalize(n);
 vec3 color=mix(vec3(.107,.047,.033),vec3(.40,.198,.081),veins*.62)*polish;
 color*=.62+.38*max(0.,N.y);
 color+=vec3(.14,.125,.106)*pow(1.-abs(dot(V,N)),3.);
 vec3 rr=reflect(-V,N);
 color+=vec3(.23,.19,.12)*pow(max(0.,dot(rr,normalize(vec3(-.5,.9,-.43)))),28.);
 if(floorMode>.5){
   color*=.34+.07*rnd(vec2(board,0.));
   color*=.55+.45*smoothstep(.0,.013,min(m,1.-m));
   color+=vec3(.046,.026,.011)*exp(-sq(p.x-1.4)-sq(p.y-.4)*2.);
   color*=.23+.77*smoothstep(.0,.74,length(max(abs(wp.xz)-vec2(1.19,.52),vec2(.0))));
 }
 gl_FragColor=vec4(color,1.);
}`;
const colors=['#f5ebd8','#ffb309','#1646bb','#d4161f','#66389a','#f36606','#018457','#800f27','#101117'];
function numberAtlas(){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=1024;
  const c=canvas.getContext('2d');
  c.fillStyle='#fff';c.fillRect(0,0,1024,1024);c.fillStyle='#090a0a';c.textAlign='center';c.textBaseline='middle';
  for(let i=1;i<=15;i++){
    let x=i%4*256+128,y=Math.floor(i/4)*256+128;
    c.font='bold '+(i<10?183:139)+'px Arial';c.fillText(i,x,y+8);
    if(i===6||i===9)c.fillRect(x-34,y+78,68,7);
  }
  return new T.CanvasTexture(canvas);
}
const sphereShader=`
uniform float id;
uniform float visibility;
uniform vec3 color;
uniform sampler2D marks;
vec3 studio(vec3 d){
  float a=atan(d.z,d.x);
  vec3 room=mix(vec3(.012,.015,.021),vec3(.055,.049,.043),smoothstep(-.04,.38,d.y));
  float wall=1.-smoothstep(.0,.19,abs(d.y-.065));
  room+=vec3(.16,.097,.046)*wall*(.5+.5*sin(a*37.))*(.6+.4*sin(a*7.));
  room+=vec3(.016,.119,.082)*(1.-smoothstep(-.34,-.015,d.y));
  vec2 p=d.xz/max(.015,d.y);
  float lamps=0.;
  for(int i=-1;i<=1;i++){
    vec2 r=p-vec2(float(i)*.57-.14,-.16);
    lamps+=slab(r,vec2(.215,.107),.017)+.31*slab(r,vec2(.26,.14),.11);
  }
  room+=vec3(1.18,1.15,1.03)*lamps;
  room+=vec3(.9,.88,.82)*slab(p-vec2(.08,.64),vec2(.53,.02),.018);
  room+=vec3(.90,.66,.39)*slab(p-vec2(-1.48,.1),vec2(.05,.61),.06);
  room+=vec3(.61,.71,.86)*slab(p-vec2(1.39,-.12),vec2(.073,.56),.05);
  room+=vec3(1.,.67,.38)*pow(max(0.,dot(d,normalize(vec3(-.26,.18,-.81)))),158.);
  return room;
}
void main(){
 vec3 N=normalize(n),V=normalize(cameraPosition-wp),P=normalize(local);
 float facing=max(0.,dot(N,V));float aa=clamp(length(fwidth(P)),.003,.085);
 vec3 ivory=vec3(.971,.946,.86);
 vec3 base=color;
 if(id>8.5)base=mix(color,ivory,smoothstep(.525-aa,.525+aa,abs(P.y)));
 if(id>.5){
   vec2 q=P.xy*vec2(sign(P.z),1.);
   float radius=length(q);
   vec2 tile=vec2(mod(id,4.),3.-floor(id*.25));
   vec2 pos=tile+clamp(q/.79+.5,.015,.985);
   float ink=texture2D(marks,pos*.25).r;
   vec3 mark=mix(vec3(.039,.035,.023),ivory,ink);
   base=mix(mark,base,smoothstep(.398-aa*.56,.398+aa*.56,radius));
 }else{
   vec3 u=abs(P);
   float spot=min(length(u.xy),min(length(u.yz),length(u.xz)));
   base=mix(vec3(.70,.026,.01),ivory,smoothstep(.056-aa*.5,.056+aa*.5,spot));
 }
 vec3 L=normalize(vec3(-.22-wp.x*.30,1.,-.23-wp.z*.3));
 float diff=max(0.,dot(N,L))*.44+.48+.12*max(0.,N.y);
 diff+=.12*max(0.,dot(N,normalize(vec3(.64,.58,.57))));
 float occlusion=.66+.34*smoothstep(-1.,-.07,N.y);
 vec3 reflection=studio(reflect(-V,N));
 float fres=.045+.73*pow(1.-facing,4.);
 vec3 col=base*diff*occlusion*(1.-fres*.7);
 col+=vec3(.008,.098,.074)*max(0.,.05-N.y)*occlusion;
 col+=reflection*(.58+fres*1.32)*(1.-base*.55);
 col+=vec3(.14,.14,.135)*pow(max(0.,dot(reflect(-V,N),L)),8.);
 col+=vec3(.023,.023,.021)*sq(1.-facing);
 gl_FragColor=vec4(col*mix(.045,1.,smoothstep(-.096,0.,wp.y)),visibility);
}`;
function shadowMap(){
  const c=document.createElement('canvas');c.width=c.height=192;
  const ctx=c.getContext('2d');
  function spot(x,y,s,a){
    const grad=ctx.createRadialGradient(x,y,0,x,y,s);
    for(const [p,v] of [[0,a],[.39,a*.77],[.62,a*.43],[.82,a*.13],[1,0]])grad.addColorStop(p,'rgba(0,0,0,'+v+')');
    ctx.fillStyle=grad;ctx.fillRect(0,0,192,192);
  }
  spot(110,105,73,.16);spot(81,102,54,.105);spot(96,96,38,.54);spot(96,96,21,.47);
  return new T.CanvasTexture(c);
}
// 球房远景绘在圆柱内壁，近景反射和投影随镜头、球的位置变化。
function roomMap(){
  const c=document.createElement('canvas');c.width=4096;c.height=512;
  const g=c.getContext('2d');
  let seed=807;const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const grad=g.createLinearGradient(0,0,0,512);
  for(const [t,s] of [[0,'#05090a'],[.42,'#171c1f'],[.67,'#251811'],[1,'#080a0b']])grad.addColorStop(t,s);
  g.fillStyle=grad;g.fillRect(0,0,4096,512);
  function light(x,y,r,col){const gr=g.createRadialGradient(x,y,0,x,y,r);
    gr.addColorStop(0,col);gr.addColorStop(1,'transparent');g.fillStyle=gr;g.fillRect(x-r,y-r,r*2,r*2)}
  for(let i=0;i<24;i++){
    let x=i*171;
    g.fillStyle='#100e0c';g.fillRect(x,0,22,430);
    if(i%3===0){
      g.fillStyle='#102026';g.fillRect(x+24,16,142,253);
      for(let j=0;j<4;j++){g.fillStyle='#324246';g.fillRect(x+28+35*j,50,21,185)}
    }else{
      g.fillStyle='#211814';g.fillRect(x+20,0,150,380);
      for(let j=0;j<3;j++){
        g.fillStyle='#553825';g.fillRect(x+20,144+j*60,149,6);
        for(let n=0;n<9;n++){g.fillStyle=rand()>.4?'#462916':'#19201e';g.fillRect(x+23+n*16,111+j*60,12,36)}
      }
    }
    light(x+76,153,99,'#9d512449');
    for(let j=0;j<8;j++){g.fillStyle=rand()>.2?'#ffb963ac':'#96d5e188';
      g.beginPath();g.arc(x+153*rand(),66+rand()*191,2+rand()*6,0,2*PI);g.fill()}
    if(i%2){
      g.fillStyle='#050909';g.fillRect(x+30,0,4,148);
      g.fillStyle='#0c1716';g.beginPath();g.moveTo(x-21,147);g.lineTo(x+21,108);g.lineTo(x+43,108);g.lineTo(x+85,147);g.fill();
      g.fillStyle='#ffcf83';g.fillRect(x-20,146,102,7);light(x+32,154,81,'#ffd1829f');
    }
  }
  g.fillStyle='#0c1010';g.fillRect(0,285,4096,227);
  g.fillStyle='#614025';g.fillRect(0,288,4096,6);
  const ceiling=g.createLinearGradient(0,0,0,88);
  ceiling.addColorStop(0,'#05090a');ceiling.addColorStop(1,'#05090a00');
  g.fillStyle=ceiling;g.fillRect(0,0,4096,88);
  const soft=document.createElement('canvas');soft.width=4096;soft.height=512;
  const ctx=soft.getContext('2d');ctx.filter='blur(6px)';ctx.drawImage(c,0,0);
  const t=new T.CanvasTexture(soft);t.colorSpace=T.SRGBColorSpace;return t;
}
