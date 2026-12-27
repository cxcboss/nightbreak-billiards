// 仅运行旧版求解器，使用当前试验的初始条件。不要以新版仿真输出作为基线。
const {execFileSync}=require('node:child_process');
const fs=require('node:fs'),path=require('node:path');
process.chdir(path.resolve(__dirname,'..'));
const physics=execFileSync('git',['show','f6a1bed:game/physics.js'],{encoding:'utf8'});
const files=['game/drills','tests/observations','tests/series','tests/replay'];
const code=[physics,...files.map(p=>fs.readFileSync(p+'.js','utf8'))].join('\n');
const {keys,runSample,measureRun}=new Function(code+';return {keys:Object.keys({...calibration5,...validation5}),runSample,measureRun}')();
const rows=keys.map(key=>[key,measureRun(key,runSample(key))]);
const format=JSON.stringify(Object.fromEntries(rows)).replaceAll(']},"',']},\n  "').replaceAll(']],"',']],\n  "');
fs.writeFileSync('tests/v4.js','// 由 node tools/baseline-v4.cjs 生成。旧版本 f6a1bed，球心单位为毫米。\nObject.assign(baseline,'+format+');\n');
