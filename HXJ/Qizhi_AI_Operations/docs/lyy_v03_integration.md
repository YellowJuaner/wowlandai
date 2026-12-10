# 李彦颜 12.04 成果接入记录

日期：2026-12-04。状态：部分完成；接收执行助手已读取原件，人工签收由黄小娟确认。

正式契约权威位置为仓库 `LYY/李彦颜_12.03交付/contracts/`；12.04 文件实际位于根目录 `李彦颜_12.04交付/`，与交接中写的 LYY 子目录有差异。保持原件不移动、不改写，不把根目录旧 contracts 标为正式 V0.3。

本次在 HXJ Web 项目增量接入：

- `frontend/scripts/generate-v03.mjs` 从正式九类 Schema 生成 `src/types/contract.ts`，包含扩展 Plan/Topic/Post/Case 以及 PostWindowMetric、ChannelSnapshot、DonationSource。
- 导入模板/字段/校验对接正式 V0.3，真实数据空状态改为“待机构数据”，保留 DEMO 标识。
- 正式窗口仍为 24h/7d，不增加 cumulative；同账号基线按 7d、10 条门槛的上游规则待逐项核查。
- 不修改李彦颜原交付、根目录契约或其他成员材料，不替内容组确认 brief 提案。

重新生成类型：在 HXJ/Qizhi_AI_Operations/frontend 运行 `node scripts/generate-v03.mjs`。需保留主仓库 LYY 相对目录。之后运行 `npm test`、`npm run build`。

仍需：机构真实导出及李彦颜校验、brief 内容组确认、正式存储方案签收、实际运营人员试用。前端导入预览不能等同真实数据持久化验收。已有本机独立业务系统位于 D:/Projects/Qizhi_AI_Operations，与主仓库 HXJ 前端版本不同，本次不互相覆盖。

验证：npm test 17/17；npm run build 通过（react-router 既有 use client 指令忽略告警）。导入校验清单保存在 src/services/import-specs-v03.json；tests/v03-import.test.mjs 对照权威九份 CSV 模板逐列验证，无需复制或修改上游。Schema字段改变时需重新生成清单并复核，不能只更新页面文案。
