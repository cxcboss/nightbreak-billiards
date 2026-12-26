// 在包含 5660681 的仓库中执行 node tools/rebuild-baseline.cjs 可重算旧引擎基线。
const {execFileSync}=require('node:child_process');
const path=require('node:path'),fs=require('node:fs');
const root=path.resolve(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8');
let old=execFileSync('git',['show','5660681:game/physics.js'],{cwd:root,encoding:'utf8'});
// 旧入口每次都会击球。只给比球续算加上跳过出杆的分支，其他求解代码原样运行。
old=old.replace('const elevation=cueLift','const elevation=!shot?0:cueLift')
  .replace('Object.assign(w,strike','if(shot)Object.assign(w,strike');
const code=[old,read('game/drills.js'),read('tests/observations.js'),read('tests/replay.js')].join('\n');
const {runSample,measureRun,observations}=new Function(code+';return {runSample,measureRun,observations}')();
const rows=Object.keys(observations).map(k=>[k,measureRun(k,runSample(k))]);
const data=JSON.stringify(Object.fromEntries(rows)).replaceAll(']],"',']],\n"').replaceAll(']},"',']},\n"');
fs.writeFileSync(path.join(root,'tests/baseline.js'),"// 由 tools/rebuild-baseline.cjs 生成。与录像时间对齐的 5660681 版球心坐标，单位毫米。\nconst baseline="+data+";\n");
