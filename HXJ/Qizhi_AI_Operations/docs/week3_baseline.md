# 第三周基线核查

日期：2026-12-07；执行者：Codex（黄小娟任务）。

仓库：D:/Projects/wowlandai-publication；原分支 feat/zh-week2-integration，原整合提交 9fa53cf；新任务分支 feat/hxj-week3。已 fetch 并合入 origin/main（fb2728a），保留郭宇升级后的字段对照和李彦颜补交材料。PR #1—#5 有包含关系，不批量合并。

现状：现有 React/Vite 项目；原无服务端入库，CSV 只预览；账号 DEMO 本地编辑保留。新增同项目 Node/SQLite 轻量服务，未复制旧 D:/Projects/Qizhi_AI_Operations 业务系统。

正式九对象对应：channels/Channel、posts/Post、cases/Case、metrics/Metric、topics/Topic、plans/Plan、window_metrics/PostWindowMetric、snapshots/ChannelSnapshot、donations/DonationSource。服务端读取 LYY 正式 schemas，前端导入规则仍由正式契约生成。

六类既有快照首次启动播种；其余三类默认空。新增数据通过 CSV 明确确认后保存；原数据不被覆盖。真实窗口数据可读取进现有看板，报告从数据库计算。审核/复核附表仍有浏览器演示态，尚未实现机构多人审批签收，不标已生产验收。

原20项测试与构建通过；本轮新增服务端4项集成测试通过。新数据库不提交 Git。当前无扣子密钥或已发布工作流 ID，无李彦颜第三周调用包，真实数据向模型传输权限未取得。
