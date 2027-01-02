# 余烬荒野的库选型

目前沿用 Three.js、TypeScript、Vite、Miniplex 和 PeerJS。优先改善守城时的模拟开销和移动端的绘制负担，保留现有的移动、技能瞄准、房间码和好友邀请。

## 已接入

| 库 | 用在何处 | 维护时注意 |
| --- | --- | --- |
| [Flatbush](https://github.com/mourner/flatbush) | 在局部范围内查找可能挡住攻击的树石和建筑，再用原来的圆形碰撞公式判断最先碰到哪一个 | 只索引静止的遮挡物。砍倒和再生直接检查当前生命值。增删实体后延迟重建。未来如果允许移动或缩放这些物体，必须同时更新索引和移动网格 |
| [Three.js 局部缓冲更新](https://threejs.org/docs/pages/BufferAttribute.html) | 地图物件、树木、怪物只向显卡更新本帧使用的实例矩阵、颜色与淡出值 | 当前帧从第 0 个槽位连续填写。首次创建缓冲仍要分配完整容量 |
| [ZzFX](https://github.com/KilledByAPixel/ZzFX) | 点击音效开关后缓存 8 种短音效，只为本机角色播放，最多 4 个同时发声 | 通过已有的攻击、技能冷却、采集和生命变化判断，无需额外联机消息。丢帧或断流可能漏掉很短的动作 |

## 下一步值得试

| 候选 | 在本项目中的用法 | 验证方式 |
| --- | --- | --- |
| [00GameDevs VFX](https://00gamedevs.com/en/) | 优先试一个轻量命中特效，例如电塔的分叉电弧。复用材质并限制同时可见数量 | 用同一场塔防战对比手机帧间隔 P95，检查首领预警圈是否仍清晰 |
| [EZ-Tree](https://github.com/dgreenheck/ez-tree) | 离线生成少量树形，按距离切换模型精度，复用现有实例绘制 | 对比密林视角的三角形数量、首屏资源体积和角色辨识度 |
| [WaveFunctionCollapse](https://github.com/mxgmn/WaveFunctionCollapse) | 先生成小型副本房间，检查入口、出口和首领之间可通行，再保存为模板 | 联机只同步模板编号，验证各端碰撞一致 |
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
