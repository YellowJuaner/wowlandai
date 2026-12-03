# V1.0 验收矩阵

状态只用 PASS / FAIL / BLOCKED / NOT_TESTED；每项要有实际证据。2026-12-02 本机回归：`npm test` 12/12、`npm run build`、`npm audit` 0 漏洞。PASS 仅指列明的本机验收范围。

| 项目 | 状态 | 证据或阻塞 |
|---|---|---|
| V0.2 原有测试与构建 | PASS | `frontend/npm test` 12/12；`npm run build` 成功 |
| 15 账号/15 案例幂等迁移 | PASS | 隔离库重启后保持 15/15；原始 JSON 未写回 |
| CSV 导入、错误行、重复批次、冲突拒绝 | PASS | `tests/v1-backend.test.mjs`；仅隔离样本 |
| XLSX 解析与预览 | PASS | `tests/xlsx.test.mjs` 最小工作簿 API 预览；完整业务文件尚未验证 |
| 账号/计划/案例/作品/指标持久化 API | PASS | 隔离库写入后重启复读；浏览器逐项写回仍待独立 QA |
| 月捐同口径两期净增/缺失/不归因 | PASS | 隔离样本单期增长率 null、两期 10→12 净增 2；真实月捐文件仍 BLOCKED |
| 四类 AI 本地合同测试 | PASS | 四类 mock 运行均保留 `provider=mock`；真实扣子调用 BLOCKED |
| 报告生成与导出 | NOT_TESTED | API 创建/重启持久化已测；浏览器导出未复现 |
| 四平台官方接口真实调用 | BLOCKED | 无机构应用与授权 |
| 核心账号真实运营数据导入 | BLOCKED | 未收到授权导出文件 |
| 扣子企业版真实工作流 | BLOCKED | 未收到测试空间/工作流权限 |
| 火山引擎测试部署 | BLOCKED | 未收到服务器与部署许可 |
| V1.0 端到端 | NOT_TESTED | 尚未完成独立 QA 与真实文件端到端 |
| 独立子智能体交叉审查 | BLOCKED | 三个代理启动遭当前本地 Codex 代理额度保护 403；未产出审查结论 |
