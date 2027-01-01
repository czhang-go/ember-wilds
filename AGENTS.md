# 项目提交约定

- 每次完成一项改动后，运行相关验证，并为这次改动创建本地 Git commit。
- 提交前检查暂存内容，只提交本次任务涉及的文件。提交信息简要说明改动。
- 完成后告诉用户提交短哈希和验证结果。仅在用户要求时推送到远程仓库。

## 精简工作方式

- 默认用中文简短沟通，只说明本次变化、验证结果和未解决的问题。避免重复历史、计划和完整日志。
- 先看 `git status -sb`，用 `rg -n` 定位符号，只读相关片段。复用已知上下文，避免反复读取整份文件。默认跳过依赖、构建产物、资源和旧版 `game.js`。
- 入口在 `src/main.ts`。玩法看 `simulation.ts`、`systems.ts`、`ecs.ts`，画面看 `render.ts`、`world.ts`、`views/`，触控看 `touch.ts`、`skillStick.ts`，联机看 `party.ts`、`room.ts`、`guestMotion.ts`。界面兼顾中文和简单英文。
- 迭代时先跑相关测试（`node --import tsx --test tests/文件名.test.ts`）。跨模块或发布前用 `npm run predeploy` 一次完成全量测试、类型检查和构建。性能改动按需跑 `npm run stress`、`npm run stress:party`。纯文档改动检查差异即可。
- 长输出存临时文件，先看退出码、摘要和失败片段，必要时再展开。推送 main 会触发部署，按提交哈希核对 Actions 结果。
