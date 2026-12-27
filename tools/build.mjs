// GitHub Pages 直接发布仓库根目录。生成单次响应的流式入口，开发时也能直接打开 app.html。
import {readFileSync as read,writeFileSync as write} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {gzipSync} from 'node:zlib';
import {transformSync} from 'esbuild';
process.chdir(fileURLToPath(new URL('..',import.meta.url)));
const files=JSON.parse(read('game/sound.js','utf8').match(/const files=(\[[^;]+\]);/)[1].replaceAll("'",'"'));
// 只在音频内容变化时需要 flac 命令行工具。-V 会解码并逐样本核验。
if(process.argv.includes('--audio')){
  const parts=files.map(name=>execFileSync('flac',['--totally-silent','-8','-V','--no-padding','--no-seektable','-c','sounds/'+name+'.wav']));
  const sizes=Buffer.alloc(4*parts.length);
  parts.forEach((p,i)=>sizes.writeUInt32LE(p.length,i*4));
  write('sounds/pack-v5.bin',Buffer.concat([sizes,...parts]));
}
const compile=(text,loader='js')=>transformSync(text,{loader,target:'es2022',charset:'utf8',minify:true,legalComments:'inline'}).code.trim();
const css=file=>compile(read(file,'utf8'),'css');
function publish(file,content){
  if(process.argv.includes('--check')){
    if(read(file,'utf8')!==content)throw Error(file+' 需要重新构建');
  }else write(file,content);
}
// 大厅只有一次按需请求。独立版本避免旧缓存载入另一版协议或样式。
const extra=compile('document.head.append(Object.assign(document.createElement("style"),{textContent:'+
  JSON.stringify(css('game/rooms.css'))+'}));\n'+read('game/rooms.js','utf8'));
const roomVersion=createHash('sha256').update(extra).digest('hex').slice(0,12);
publish('game/hall.min.js',extra+'\n');
let markup=read('app.html','utf8').replace('<link rel="stylesheet" href="style.css?v=5">',()=>'<style>'+css('style.css')+'</style>');
markup=markup.replace(/<script src="((?:game|vendor)\/[\w.-]+\.js)(?:\?v=\d+)?"><\/script>/g,(_,name)=>{
  let source=read(name,'utf8');
  if(name==='game/online.js')source=source.replace("Promise.all([resource('game/rooms.css'),resource('game/rooms.js')])","resource('game/hall.min.js')").replace("'?v=6'","'?v="+roomVersion+"'");
  if(!name.startsWith('vendor/'))source=compile(source);
  if(/<\/script/i.test(source))throw Error(name+' contains a script delimiter');
  return '<script data-source="'+name+'">\n'+source+'\n</script>';
});
const hash=createHash('sha256').update(markup).update(read('sounds/pack-v5.bin')).update(read('icon.svg')).update(read('art/lobby-narrow.webp')).update(read('art/lobby-wide.webp')).digest('hex').slice(0,16);
markup=markup.replace('<html lang=', '<html data-build="'+hash+'" lang=');
const worker=read('sw.js','utf8').replace(/const revision='[a-z0-9]+';/,"const revision='"+hash+"';");
publish('sw.js',worker);
const record='<!-- Generated from app.html by node tools/build.mjs. Edit the source files. -->';
publish('index.html',markup.replace('<html',record+'\n<html'));
console.log('menu gzip',gzipSync(markup.split('<!-- engine -->')[0]).length,'full gzip',gzipSync(markup).length);
