# 夜局台球

[手机或电脑直接开球](https://cxcboss.github.io/nightbreak-billiards/?v=5) · [试用可调视角](https://cxcboss.github.io/nightbreak-billiards/?v=5#cut) · [实战球路对照](https://cxcboss.github.io/nightbreak-billiards/comparison/?v=5) · [体验袋口回弹](https://cxcboss.github.io/nightbreak-billiards/?v=5#pocket)

网页中式八球，支持三档人机、同屏轮流、双端好友房间和自由练球。进入「好友对局」创建房间，复制邀请链接、分享或展示二维码。好友打开链接自动进房，也可以直接粘贴链接或输入六位房号按回车。双方保持页面打开。客方掉线后可在原浏览器标签页用同一房号重进。房主退出或刷新会结束房间。

### 上手

- 点目标球，再点袋口可对准几何进球线。实际球路还会受塞量、摩擦和碰撞影响。全台和俯视下，直接拖动球杆或白球前方的瞄准线。拖动空白处可转向。双指或鼠标滚轮可放大，球停后恢复。微调尺每 30 像素转 0.1°。
- 点左下方的白球，拖红点选择击点。上方为高杆，下方为低杆，左右加塞。调整抬杆角度可以练弧线球、跳球。
- 调好力度点「出杆」，或从出杆键向上拖后松手，向左划出可取消。用拖动方式时，明显的横向偏移会带来小幅出杆误差。点按出杆不加随机误差。
- 电脑用 A / D 或 ← / → 转杆，单击调 0.012°，同时按 Shift 调 0.003°。W / S 调高低杆，Q / E 加左右塞，Z / X 调抬杆，R 重置击点与抬杆，↑ / ↓ 调力度，空格出杆，V 换视角。
- 「全台」保留透视，「俯视」采用正交投影。「俯身」下竖拖球台调眼高，横拖瞄准。拖左下观察区或按住鼠标右键可升降和侧看，球杆方向不动。也可以用滚轮或 I / K 升降，J / L 左右观察，按住 Shift 精调。C 回正，H 在俯身与站立间切换。侧看范围左右各 65°，眼睛离地 91 至 165 厘米，贴库时会临时升高以避开遮挡。
- 出杆后仍可手动调整，镜头不会追球。保存所选眼高，每杆开始时回正。默认球停后从俯身淡切回全台，可在设置里打开「连杆时保持俯身视角」。
- 在「自由练球 → 球型」可试高低杆走位、左右塞碰库、跳球解障、弧线球。用「撤回」保留上一杆的设置，用「回放」慢放复盘。
- 「袋口回弹」球型默认 96% 力度，打完点「慢放」可放大袋口看红 3 撞后衬、碰袋沿后回台。撤回，调至 26% 再打，红 3 落袋。36% 时白球也会跟袋。示例依赖球位、击点、角度和力度。不同球型的临界力度不同。

### 比赛复现

V5 可以试打[高杆跟进](https://cxcboss.github.io/nightbreak-billiards/?v=5#high)、[回拉碰库](https://cxcboss.github.io/nightbreak-billiards/?v=5#low)、[左低塞](https://cxcboss.github.io/nightbreak-billiards/?v=5#left)、[右低塞](https://cxcboss.github.io/nightbreak-billiards/?v=5#right)、[左高塞大力角袋](https://cxcboss.github.io/nightbreak-billiards/?v=5#bank)，也能查看另一场比赛的[角袋弹回偏差](https://cxcboss.github.io/nightbreak-billiards/comparison/?v=5#rattle)。调参和验证依据不同场次，样本、误差和限制见[采样记录](comparison/README.md)。


在「自由练球 → 球型」选择[长台切 4 号](https://cxcboss.github.io/nightbreak-billiards/?v=5#cut)、[中八近球中杆](https://cxcboss.github.io/nightbreak-billiards/?v=5#rail)或[7 号角袋弹出](https://cxcboss.github.io/nightbreak-billiards/?v=5#jaw)。直接点出杆可使用估算参数。7 号球打完可以放大慢放。独牙台的可测片段来自中式九球，另有一杆中式八球，后者球桌品牌未确认。[测量记录](comparison/README.md)列出了录像、击点估计、新旧版误差和适用范围。

### 本作球房规则

以[中式台球规则](https://www.cbsa.org.cn/MobileAdaptations/NewListDetails.aspx?id=7B05B751AAB9D6F6&key=8088BC038344C4523B5F8ECBC7425072)的基本分组和击球顺序为参考，简化为休闲对局。开球有目标球进袋或至少四颗目标球碰库才有效，否则换人重开。开球黑八入袋复位，开球不定组。开放局合法打进与首碰同组的球后定组。清完本组后下一杆合法打进黑八获胜，无需指袋。白球落袋、先碰错球、球出台、碰球后无落袋也无碰库时给对方自由球。有效开球犯规给线后自由球。提前进黑八或进黑八同时犯规判负。完整赛事执裁和争议判罚不在本版范围。

### 尺寸依据和校验

以中国台球协会[《中式台球规则》器材条款](https://www.cbsa.org.cn/MobileAdaptations/NewListDetails.aspx?id=7B05B751AAB9D6F6&key=8088BC038344C4523B5F8ECBC7425072)及[《中国台球协会比赛球台标准（试行）》第 4.3、5.1 节](https://www.cbsa.org.cn/MobileAdaptations/NewListDetails.aspx?id=66ECC887213BA515&key=8088BC038344C4523B5F8ECBC7425072)的华彩台球桌标称值为依据。

| 项目 | 游戏采用值 |
|---|---|
| 台面内沿、球台外径 | 2540 × 1270 毫米、2830 × 1560 毫米 |
| 台高、库高、袋口皮厚 | 840、42、3 毫米 |
| 球直径、球质量 | 57.15 毫米、168 克。质量从 156 至 170 克范围内取值 |
| 置球点、开球线 | 各距对应短库 635 毫米 |
| 角袋、中袋 | 两侧库嘴最小净距分别为 84、87 毫米 |

物理与美术共用球半径、库嘴轮廓及袋口位置。正俯视下球径占台面长边 2.25%、短边 4.5%。以开球线中点为起点，单颗白球正对短库中杆满力击出，模拟结果为碰库四次后停在距台面中点约 80 毫米处，作为四库半回弹距离的检查。

### 模拟与限制

物理单位为米、千克和秒。每秒推进 720 步，普通回放每秒采样 120 帧，袋口慢放逐物理步采样。求解球的滑动、滚动、旋转、偏转、离台与落台。球间碰撞按接触时间处理，密集开球用短步弹性接触模型计算多球传力。球越过库嘴后还会受到重力、袋沿和后衬的作用，球心下沉至台面以下才记落袋。碰撞不抽签，音效按出杆速度或实际碰撞速度混合。

球杆长 1.48 米、质量 540 克和石板厚度 45 毫米为本作取值。台呢摩擦、皮头和胶边恢复系数、库嘴圆角、后衬角度及弹性为近似建模，参数范围参考[台球物理参数资料](https://drdavepoolinfo.com/FAQ/physics/physical-properties/)。尚未用独牙实桌和高速摄影标定。杆身弯曲、皮头打滑、台呢磨损及袋内深处的运动均未完整模拟。

房间使用 [PeerJS](https://peerjs.com/docs/) 公共信令和 WebRTC 数据通道，双方之间传输游戏操作与球局状态，房主端结算。仅联机时初始化，游戏不访问麦克风和摄像头。设备所在网络需要允许建立 WebRTC 连接，部分公司网络、运营商网络可能无法连通。只和信任的朋友分享房号。单机、同屏模式不需要连接房间服务。

### 本地运行

在项目目录执行 `python3 -m http.server 8080 --bind 127.0.0.1` 后访问 [本地球桌](http://127.0.0.1:8080/)。浏览器需支持 WebGL 2 和 Web Audio。用 `node --test tests/*.cjs` 运行录像对照、物理、规则及 AI 完局测试。GitHub Pages 使用 main 分支根目录。源码入口为 app.html。改动后运行 `node tools/build.mjs` 并同时提交生成的 index.html。修改 WAV 时另需本机安装 FLAC，并用 `node tools/build.mjs --audio` 同步生成无损音效包。

- `game/physics.js` 处理刚体运动、撞击、口袋与碰库。
- `game/match.js` 处理球局规则、选球与 AI 试打。
- `game/materials.js` 及 `game/room.js` 负责渲染和镜头。
- `game/play.js`、`game/online.js`、`game/sound.js` 分别处理操作与球局、联机和音效。
- `sounds/` 的短音效由 Sound 生成，经裁切、混音、响度和触发时机调整。滚动底噪和房间混响由 Web Audio 生成。
- `vendor/` 随附 Three.js 0.180.0、PeerJS 1.5.5、qrcode-generator 1.4.4 及许可信息。
