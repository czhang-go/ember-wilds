# 余烬荒野的库选型

目前沿用 Three.js、TypeScript、Vite、Miniplex 和 PeerJS。优先改善守城时的模拟开销和移动端的绘制负担，保留现有的移动、技能瞄准、房间码和好友邀请。

## 已接入

| 库 | 用在何处 | 维护时注意 |
| --- | --- | --- |
| [Flatbush](https://github.com/mourner/flatbush) | 在局部范围内查找可能挡住攻击的树石和建筑，再用原来的圆形碰撞公式判断最先碰到哪一个 | 只索引静止的遮挡物。砍倒和再生直接检查当前生命值。增删实体后延迟重建。未来如果允许移动或缩放这些物体，必须同时更新索引和移动网格 |
| [Three.js 局部缓冲更新](https://threejs.org/docs/pages/BufferAttribute.html) | 地图物件、树木、怪物只向显卡更新本帧使用的实例矩阵、颜色与淡出值 | 当前帧从第 0 个槽位连续填写。首次创建缓冲仍要分配完整容量 |
| [ZzFX](https://github.com/KilledByAPixel/ZzFX) | 点击音效开关后缓存 8 种短音效，只为本机角色播放，最多 4 个同时发声 | 通过已有的攻击、技能冷却、采集和生命变化判断，无需额外联机消息。丢帧或断流可能漏掉很短的动作 |

## 离线生成工具

部署只需要 `npm run predeploy` 生成的 `dist`。下列生成步骤仅用于修改素材，产物已随代码提交。

| 工具 | 用途 | 更新方式 |
| --- | --- | --- |
| [EZ-Tree](https://github.com/dgreenheck/ez-tree) | 提取冷杉和橡树的三维枝干和叶片几何，复用游戏的叶片纹理和实例绘制 | `node scripts/trees.mjs` 生成 `art/trees.json`，每棵不超过 1200 个三角形 |
| [WaveFunctionCollapse JS](https://github.com/kchapelier/wavefunctioncollapse) | 在 7×7 网格生成 24 套星兽巢，留出中心通道，联机按编号还原 | `node scripts/rooms.mjs` 生成 `src/denPlans.ts`。调整房间时同时跑 `tests/denPlans.test.ts`，联机各端需要相同的模板版本 |
| [00GameDevs VFX](https://github.com/00vchannel/00GameDevs-VFX-Library) | 使用四种 MIT 特效离线渲染 64 帧，每帧 128×128，通过 HUD 叠加在地形上 | 使用下列命令准备临时素材，然后在本机打开生成页 |

```sh
base=https://raw.githubusercontent.com/00vchannel/00GameDevs-VFX-Library/b8df661d2d4adb07199e5d3e043acf66080cb7e5
dir=node_modules/.ew-vfx
mkdir -p "$dir/runtime" "$dir/effects/explosions"
for file in runtime/legacy.js effects/explosions/{fire-explosion,energy-burst,ice-shatter,shockwave}.js
do
  curl -fsSL "$base/$file" -o "$dir/$file" || exit 1
done
python3 -m http.server 5188 --bind 127.0.0.1
```

在 Chrome 打开[生成页](http://127.0.0.1:5188/scripts/vfx.html)，点击 Save WebP，保存为 `art/bursts.webp`。重新构建后分别在低、高画质下测试火球命中、冰阵和首领预警，确认背景透明。许可证见 `public/third-party.txt`。

## 下一步值得试

| 候选 | 在本项目中的用法 | 验证方式 |
| --- | --- | --- |
| [Postprocessing](https://github.com/pmndrs/postprocessing) | 只对高画质档试验低分辨率泛光 | 对比手机发热和长时间帧率，再决定是否开放 |

## 暂缓引入

| 候选 | 原因或适用时机 |
| --- | --- |
| [Babylon.js](https://github.com/BabylonJS/Babylon.js)、[PlayCanvas](https://github.com/playcanvas/engine)、[LittleJS](https://github.com/KilledByAPixel/LittleJS)、[Q1K3](https://github.com/phoboslab/q1k3) | 前三项会牵涉现有的模型、材质、相机和动画迁移。Q1K3 是一款小型游戏，可参考它控制体积的做法 |
| [WebGL Fluid Simulation](https://github.com/PavelDoGreat/WebGL-Fluid-Simulation)、[Spark](https://github.com/sparkjsdev/spark) | 流体适合局部演示。当前场景没有高斯泼溅资产，水面已有反射效果 |
| [Procedural Terrains](https://github.com/ZyFou/ProceduralTerrains) | 若指这个项目，可做离线地形实验。主世界的高差、桥梁、射程和寻路依赖同一套高度计算 |
| [Rapier](https://rapier.rs/docs/user_guides/javascript/getting_started_js/) | 将来需要车辆刚体碰撞、翻车或可推物体时再评估。当前多为平面移动和线段遮挡 |
| [Camera Controls](https://github.com/yomotsu/camera-controls)、[nipplejs](https://github.com/yoannmoinet/nipplejs)、[Anime.js](https://animejs.com/) | 固定俯视镜头和双指操作已有专门处理。若更换摇杆，先在 iPhone 对比移动时按住攻击、拖技能、移出屏幕和系统中断。界面出现复杂动画需求时再看 Anime.js |
| [Trystero](https://github.com/dmotz/trystero) | 现有 PeerJS 联机已有四位房间码。先区分房主模拟慢、同步间隔大和加入者绘制慢，再决定是否需要替换连接方式 |
| [vite-plugin-singlefile](https://github.com/richardtallent/vite-plugin-singlefile) | 适合另做单文件演示版。Cloudflare 版继续独立缓存 Three.js，按需加载联机与音效模块 |

## 如何复测

用相同的 Node 版本分别在基线和改动版交替运行三轮 `npm run stress`，比较每轮平均值和 P95 的中位数。`npm run stress:party` 单独测量四人快照。两者都不包含真实网络延迟和画面绘制。

浏览器中使用相同窗口、相同画质打开 `?trial=boss&lang=zh`，不移动角色。跳过前 6 帧，记录随后 30 帧 WebGL 的 `bufferSubData` 调用，每帧按实际传递的数组元素数量乘单个元素字节数求和，取中位数。这个指标只反映缓冲更新的数据量。衡量手机体验还需用真机跑完整夜袭，分别观察房主和加入者的帧间隔。
