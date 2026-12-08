# 向李彦颜索要 H04 选题工作流调用包的最小清单（黄小娟 → 李彦颜）

日期：2026-12-08  
协议基线：已接收 `LYY/第三周交付/H01/`（`interface_version: 0.1-draft`，`contract_version: 0.3`）  
Web 适配现状：服务端已完成 `server/topics.mjs` + `server/workflow-protocol.mjs` 适配边界（前置 `C009`/`C010` 及 `model_input_allowed` 权限拦截、H01 信封与响应校验、越权字段拦截、防覆盖 H1/H3 `pending` 与 H2 `rejected`），**未重写你的核心选题逻辑**；在 H04 交付前，`/api/topics/run` 保持明确阻塞（`503 UPSTREAM_UNAVAILABLE`），不生成假候选。

---

## 一、接入 H04 所需最小交付清单（请逐项确认/提供）

| 序号 | 必需项 | 说明与验收标准 | 对应 Web 适配位置 |
|---|---|---|---|
| 1 | **已发布工作流标识** | 扣子 `workflow_id`、已发布版本号 `workflow_version`、所在空间说明（**不含密钥**；密钥由机构管理员单独通过安全通道提供给 `server/.env`） | `COZE_TOPIC_WORKFLOW_ID`（`server/http.mjs`） |
| 2 | **协议版本确认** | 确认 `interface_version` 仍为 `0.1-draft` 还是升级定稿版本；如升级，说明变更字段 | `INTERFACE_VERSION`（`server/workflow-protocol.mjs`） |
| 3 | **开始节点入参名** | 确认扣子开始节点是否与 REPORT 一致，采用单一字符串参数 `request_json`（内容为完整 H01 `TOPIC` 请求信封 JSON）；如采用拆散参数，请给出精确参数名和类型 | `coze('TOPIC', ...)`（`server/reports.mjs`） |
| 4 | **结束节点输出层级** | 确认结束节点返回变量名是否为 `output`（字符串或对象），且内容为完整 H01 `TOPIC` 响应信封 JSON（包含 `status`/`error`/`payload.candidates[]`） | `coze('TOPIC', ...)` + `validateTopicResponse()` |
| 5 | **超时与重试策略** | 给出建议服务端超时时间（当前默认 `30s`）及超时重试上限；确认是否沿用同一 `request_id` 且默认不自动重试付费调用 | `server/topics.mjs` |
| 6 | **3 类最小可复现样例（纯 DEMO）** | ① 正常带 `report_summary=null` 的请求/响应样例；② 正常带 `report_summary`（H05）的请求/响应样例；③ 权限拦截或错误响应样例（如 `C009/C010` 返回 `PERMISSION_DENIED`，或 `INSUFFICIENT_DATA`） | `server/h01.test.mjs` 自动化联调回归 |
| 7 | **H02 权限字段映射确认** | 确认张红 H02 `case_use_scope.csv` 交付后，`permitted_cases[]` 除 `case_ref`、`summary`、`model_input_allowed` 外是否需要额外字段（如 `restrictions`、`evidence_ref`） | `server/topics.mjs` |
| 8 | **H2 改写版本追溯规则** | 确认候选 `candidate_version_ref` 与 `previous_version_ref` 在 H06/H07 人工复核通过后如何映射到正式 `Topic`（确保永远保留原 `TOPIC_H2_002` 的 `rejected` 记录不覆盖） | `server/store.mjs` / 前端复核展示 |

---

## 二、黄小娟侧已就绪的 H05 协同支持

- 服务端 `reports.mjs` 与前端「运营报告」页面均已支持导出标准 H05 `report_summary.json`（含 `report_id`、`data_status`、`period_start`、`period_end`、`fact_refs`、`supported_findings`、`limitations`、`model_input_allowed`）。
- 离线摘要及未获准真实报告的 `model_input_allowed` 默认锁定为 `false`；`TOPIC` 工作流在 `report_summary: null` 时可完全独立运行，不依赖运营报告完成。
- 两条工作流独立触发、不互相修改正式记录、不形成循环调用。
