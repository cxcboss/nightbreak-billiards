// GitHub Pages 直接发布仓库根目录。生成单次响应的流式入口，开发时也能直接打开 app.html。
import {readFileSync as read,writeFileSync as write} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {gzipSync} from 'node:zlib';
process.chdir(fileURLToPath(new URL('..',import.meta.url)));
const files=JSON.parse(read('game/sound.js','utf8').match(/const files=(\[[^;]+\]);/)[1].replaceAll("'",'"'));
// 只在音频内容变化时需要 flac 命令行工具。-V 会解码并逐样本核验。
if(process.argv.includes('--audio')){
  const parts=files.map(name=>execFileSync('flac',['--totally-silent','-8','-V','--no-padding','--no-seektable','-c','sounds/'+name+'.wav']));
  const sizes=Buffer.alloc(4*parts.length);
  parts.forEach((p,i)=>sizes.writeUInt32LE(p.length,i*4));
  write('sounds/pack-v5.bin',Buffer.concat([sizes,...parts]));
}
let markup=read('app.html','utf8').replace('<link rel="stylesheet" href="style.css?v=5">',()=>'<style>'+read('style.css','utf8')+'</style>');
markup=markup.replace(/url\("(art\/lobby-\w+\.webp)"\)/g,(_,file)=>'url("data:image/webp;base64,'+read(file).toString('base64')+'")');
markup=markup.replace(/<script src="((?:game|vendor)\/[\w.-]+\.js)(?:\?v=\d+)?"><\/script>/g,(_,name)=>{
  const source=read(name,'utf8');
  if(/<\/script/i.test(source))throw Error(name+' contains a script delimiter');
  return '<script data-source="'+name+'">\n'+source+'\n</script>';
});
const hash=createHash('sha256').update(markup).update(read('sounds/pack-v5.bin')).update(read('icon.svg')).digest('hex').slice(0,16);
markup=markup.replace('<html lang=', '<html data-build="'+hash+'" lang=');
const worker=read('sw.js','utf8').replace(/const revision='[a-z0-9]+';/,"const revision='"+hash+"';");
write('sw.js',worker);
const record='<!-- Generated from app.html by node tools/build.mjs. Edit the source files. -->';
write('index.html',markup.replace('<html',record+'\n<html'));
console.log('menu gzip',gzipSync(markup.split('<!-- engine -->')[0]).length,'full gzip',gzipSync(markup).length);
