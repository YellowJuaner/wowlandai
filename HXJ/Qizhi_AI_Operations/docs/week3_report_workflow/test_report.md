# 报告与数据闭环测试（2026-12-08 更新）

## 1. 自动化测试与构建

- 服务端 `npm test`：**10/10 通过**（`server/server.test.mjs` 4 项 + `server/h01.test.mjs` 6 项）：
  - 覆盖持久化重开、重复幂等、冲突整批回滚、V0.3 Schema、DEMO/real 分区隔离、外键、24h/7d 观察窗口 ±1h 与防重复计数、报告保存与请求 ID 冲突、真实分区模型调用拦截；
  - 覆盖 H01 五份官方 fixture、契约索引 24 份文件 SHA256 核验、`findings`/`actions` 越界字段及 `kind !== "hypothesis"` 拦截、数字/`%`/中文数词及因果断言拦截、扣子 4 种合法输出嵌套解包与 Markdown 围栏/非 JSON/HTTP 504/上游错误码拦截、`h05_summary` 生成；
  - 覆盖 `runTopic` 及 HTTP `/api/topics/run` 的前置 `C009/C010` 与 `model_input_allowed: false` 权限拦截（403）、H04 未配置阻塞（503）、Mock 选题返回保留 `review_status: pending` / `validation_result: untested` 且不篡改正式 H1/H2/H3 数据。
- 服务端 `npm run build`：**通过**（`store.mjs`、`reports.mjs`、`topics.mjs`、`http.mjs`、`workflow-protocol.mjs` 五模块语法检查通过）。
- 前端 `npm test`：**20/20 通过**。
- 前端 `npm run build`：**通过**（`tsc -b && vite build` 零报错；保留既有 `react-router` `"use client"` 打包忽略提示）。

## 2. 浏览器端到端验证（2026-12-08，本机 `http://127.0.0.1:5174/`）

1. **DEMO CSV 上传 → 预览 → 确认保存 → 刷新持久化 → 重复幂等 → 真实分区隔离**：**通过**
   - 在 DEMO 模式 `/import` 上传 `import_demo.csv`（`CHANNEL_W3_BROWSER_DEMO` / `第三周导入演示账号`），校验显示 `共 1 行 · 可导入 1 行 · 有错误 0 行 · 提醒 0 条`。
   - 填写来源说明并确认保存，返回成功批次；刷新后 `/accounts` 持久化显示 `第三周导入演示账号`（共 2 条 DEMO 账号）。
   - 再次上传同一 CSV，返回幂等提示 `该文件已保存，未重复写入`（同批次号）。
   - 切换至 `真实公开数据`，`/accounts` 仍为 15 条公开账号，未混入 DEMO 演示账号。
2. **运营报告页面（`/reports`）**：**通过**
   - DEMO 模式展示状态标签 `扣子 REPORT 未配置（仅离线摘要）`。
   - 生成并保存离线摘要，展示程序原值事实表、`证据支持的发现`、`待验证行动建议（hypothesis）` 与 `导出 H05 摘要` 按钮；刷新后持久化保留。
   - 切换 `扣子运营报告` 模式尝试生成，返回明确错误提示 `扣子工作流或权限尚未配置`，未保存残缺记录。
   - 切换至 `真实公开数据` 时自动重置为离线模式且禁用扣子选项。
3. **AI 分析与选题页面（`/topics`）**：**通过**
   - 真实公开数据模式下确认 H1/H3 保持 `审核：pending`，H2 保持 `审核：rejected`，全部 `效果状态：untested`。
   - 点击 `检查工作流接入` 返回 HTTP 503 阻塞提示 `选题工作流调用包与正式协议待李彦颜交付；未调用模型，未生成候选`，未生成任何假候选。

## 3. 未验证项声明

- 未调用真实扣子线上工作流；Mock 上游解包测试不代表扣子线上连通。
- 真实机构后台 CSV 导入、真实数据模型传输、李彦颜 H04 选题线上调用、24h/7d 真实发布复盘、机构多人审批与公网生产部署均未验证。
- Node 内置 SQLite 仍存在 `ExperimentalWarning` 提示，沿用已测版本 Node 24.14.1。

## 4. 直连工作流追加（2026-12-09）

- 服务端 npm test：14/14 通过（新增 direct.test.mjs 4 项：配置安全、OpenAI 兼容请求与 6 节点轨迹、真实分区/未配置/围栏/数字/无效引用/越权字段/因果/超时/504/500 均不入库、health 不泄露密钥）。
- 以上为 Mock 上游；真实模型调用未执行，待配置 server/.env 后另行冒烟记录。


## 5. 模型设置 UI 与安全存储追加（2026-12-09）

- 新增服务端 settings.mjs 与 settings.test.mjs（2 项）：覆盖本机私有文件保存、API Key 脱敏/永不回传明文、保存后无需重启即时生效、保留原密钥、清除与重置、安全 URL/内网拦截及 /models 连通探针（200/401/404/断网）。

