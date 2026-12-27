const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=key=>fs.readFileSync(path.join(__dirname,'..',key),'utf8');
test('发布页包含最新源文件，菜单绑定早于三维库，缓存版本一致',()=>{
  const html=read('index.html');
  const revision=html.match(/data-build="([a-f0-9]+)"/)[1];
  assert(read('sw.js').includes("const revision='"+revision+"'"));
  require('node:child_process').execFileSync(process.execPath,[path.join(__dirname,'../tools/build.mjs'),'--check']);
  assert(html.includes('game/hall.min.js'));
  assert(!html.includes('game/rooms.css')&&!html.includes('vendor/peerjs'));
  assert(!html.includes('data:image/webp;base64'));
  assert(html.includes('art/lobby-wide.webp')&&html.includes('art/lobby-narrow.webp'));
  for(const [,name] of read('app.html').matchAll(/<script src="(.*?\.js)\?/g)){
    assert(html.includes('data-source="'+name+'">'),name+' 缺失');
  }
  assert(!html.includes('<script src='));
  assert(html.indexOf('<script>activateLobby()')<html.indexOf('data-source="vendor/three.js"'));
});
test('流式音效包的每一段对应一个完整的 FLAC 容器',()=>{
  const raw=fs.readFileSync(path.join(__dirname,'../sounds/pack-v5.bin'));
  const files=JSON.parse(read('game/sound.js').match(/const files=(\[[^;]+\]);/)[1].replaceAll("'",'"'));
  let offset=4*files.length,unpacked=0;
  files.forEach((f,i)=>{
    const wav=fs.readFileSync(path.join(__dirname,'../sounds',f+'.wav'));
    unpacked+=wav.length;
    assert.equal(raw.toString('ascii',offset,offset+4),'fLaC');
    const size=raw.readUInt32LE(i*4);
    assert(size>32&&size<262144);offset+=size;
  });
  assert.equal(offset,raw.length);assert(offset<unpacked);
});
