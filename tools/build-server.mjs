// 两端共用同一份 720 Hz 求解器及判罚逻辑。生成文件只供 Wrangler 打包。
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
const code=['physics','match'].map(file=>readFileSync(new URL('../game/'+file+'.js',import.meta.url),'utf8'));
const file=new URL('../server/engine.mjs',import.meta.url);
const source=code.join('\n')+'\nexport {ball,canPlace,newGame,resolve,simulate,X,Z};\n';
if(!existsSync(file)||readFileSync(file,'utf8')!==source)writeFileSync(file,source);
