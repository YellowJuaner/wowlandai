# 齐志公益 AI 运营工作台 · 第二阶段验收报告

验收日期为 2026 年 12 月 14 日。环境为 Windows、Node.js 24.14.1、npm 11.11.0。**本机 Mock 流程通过，真实模型连通性待验收。** 本次没有远程部署或发布操作。

|状态|范围与证据|
|---|---|
|已完成|API v1、模型适配、选题和报告的生成与审核、请求追踪、机构数据预览和确认入库。原 `contracts/` V0.1 保留。|
|已测试|38 项自动化测试、生产构建、Mock 双任务、模拟模型异常、四类虚构样例导入、Edge 桌面与移动视口。|
|仅预留|平台数据映射入口和原始输出日志配置项。`AI_LOG_RAW_OUTPUT` 即使打开也不会记录完整模型原文。|
|未接入|外部模型尚无可用配置。抖音、微信、B 站、月捐后台无在线同步或发布。未实现正式登录、角色权限或机构隔离。|
|需要机构配合|提供脱敏导出、指标定义、审核责任人、模型服务授权和部署环境。外部联调见第 8、14 节。|

## 快速复验

在安装 Node.js 24 的电脑上解压至新目录，双击根目录的 `启动齐志工作台.cmd`，首次安装依赖需要联网。保留命令窗口。打开[工作台](http://127.0.0.1:5173/)并选择「DEMO 样例」。

1. 进入[公益选题](http://127.0.0.1:5173/topics)，选择平台并生成，核对案例、局限和请求号。
2. 进入[运营报告](http://127.0.0.1:5173/analytics)，选择 DEMO 账号 `CHANNEL_DEMO_001`，开始和结束日期均选 `2026-11-26`。生成后核对指标 `METRIC_DEMO_001`。
3. 确认内容后通过或驳回，刷新核对历史。审核为终态，演示请仅使用测试记录。导入另见[机构导入](http://127.0.0.1:5173/import)。

运行目录需包含服务端、提示词、前端产物和数据快照。持久库为 `backend/data/qizhi.sqlite`。部署包不包含当前数据库、密钥或依赖目录。请按[运行与受限服务器部署说明](../README.md)配置，禁止直接公开整个目录。

## 1. 本阶段修改的文件

清单按本阶段实施与复验记录归类，项目开始时已有未提交工作。首周历史报告、原图和此前工作区变动不计入本阶段。下表文件名均相对于首列目录。

|目录|文件|
|---|---|
|根目录|`README.md`、`.env.example`、`package.json`、`package-lock.json`|
|`backend/src/`|`server.mjs`、`context.mjs`、`generationRecordService.mjs`、`modelProvider.mjs`、`promptBuilder.mjs`、`validationService.mjs`|
|`backend/prompts/`|`topic.system.md`、`topic.user.md`、`report.system.md`、`report.user.md`|
|`frontend/src/`|`App.tsx`、`ui.tsx`、`style.css`、`types/contract.ts`|
|`frontend/src/services/`|`ai.ts`、`data.ts`、`extension.ts`|
|`frontend/src/pages/`|`ImportCenter.tsx`、`Workflow.tsx`、`Dashboard.tsx`|
|`docs/`|`api_usage.md`、`ai_topic_generation.md`、`ai_report_generation.md`、`prompt_engineering.md`、`development_status.md`|

复用 `backend/src/structuredOutputParser.mjs` 和 `backend/src/backend.test.mjs`。构建产物单列于第 12 节。

## 2. 本阶段新增的文件

|目录|文件|
|---|---|
|根目录|`启动齐志工作台.cmd`|
|`backend/src/`|`errors.mjs`、`importService.mjs`、`local.mjs`、`smoke.mjs`、`protocol.test.mjs`|
|`frontend/src/`|`services/apiResponse.ts`、`pages/GenerationHistory.tsx`|
|`tests/`|`api-response.test.mjs`、`browser-acceptance.mjs`|
|`docs/`|`api_protocol_v1.md`、`model_provider_protocol.md`、`data_import_protocol.md`、`error_codes.md`、`ai_smoke_test.md`、`institution_data_template.md`、`phase2_acceptance_report.md`|
|`docs/templates/`|`accounts.csv`、`content.csv`、`metrics.csv`、`cases.csv`|
|`docs/examples/`|`accounts.csv`、`content.csv`、`metrics.csv`、`cases.csv`、`api-responses.json`|

## 3. API v1 清单

下表除 `/health` 外均以 `/api/v1` 为前缀。[逐接口审计表](api_protocol_v1.md)记录请求体、响应内容、状态码、前端调用位置及错误。[请求示例](api_usage.md)和[十组隔离调用记录](examples/api-responses.json)可用于联调。

|用途|GET|POST|
|---|---|---|
|系统|`/health`（根路径）、`/system/status`、`/system/config`、`/contexts/:source`|无|
|选题|`/topics/generations`|`/topics/generate`、`/topics/:id/review`|
|报告|`/reports`、`/reports/:id`|`/reports/generate`、`/reports/:id/review`|
|预览与导入|`/import/templates/:type`|`/import/:type/preview`、`/import/accounts`、`/import/content`、`/import/metrics`、`/import/cases`|
|导入批次|`/imports`、`/imports/:id`|无|

## 4. 旧接口兼容范围

`/api/topics/*`、`/api/reports` 及子路径、`/api/system/*`、`/api/contexts/:source` 保留对应方法别名，与 v1 共用处理器和存储，后续逐步弃用。旧客户端须改读统一响应，原裸对象和数组格式未保留。`/health` 额外保留旧顶层字段。导入只开放 v1。

## 5. 响应、分页、审核和追踪

成功返回 `success=true`、`data`、`meta`，失败返回 `success=false`、`error` 和 `meta`。`error` 含 `code`、`message` 和 `details` 数组。查询、预览及审核成功为 200，创建生成记录和确认导入为 201。

- `meta.timestamp` 为 UTC 时间。`meta.request_id` 与 `X-Request-ID` 一致，格式为 `req_` 加 32 位十六进制字符。按该编号关联方法、路由、时间、状态码、耗时、错误码及模型校验日志。日志只记录必要摘要。数据库另存输入、结果和审核信息，应限制访问。
- 列表使用 `page=1&page_size=20`，每页最多 100 条。`data` 含 `items,page,page_size,total`。生成历史支持 `source` 筛选。
- `approve` 或 `reject` 将 `pending` 变为 `approved` 或 `rejected`，重复审核返回 409。记录区分生成请求号和审核请求号。审核人由调用方提供，身份尚未核验。

## 6. 错误码

|HTTP|错误码|含义|
|---|---|---|
|400 / 413|`INVALID_REQUEST`|请求或预览令牌无效、请求体过大|
|401|`MODEL_AUTH_ERROR`|上游认证失败|
|403|`INSTITUTION_DATA_NOT_AUTHORIZED`|机构数据未获准外发|
|404|`REFERENCE_NOT_FOUND`|接口、账号、记录或批次不存在|
|409|`REVIEW_STATE_ERROR`|审核状态冲突|
|422|`VALIDATION_ERROR`|请求、导入字段或业务条件不满足|
|429 / 502|`MODEL_UNAVAILABLE`|上游限流或服务不可用|
|500|`DATABASE_ERROR`、`INTERNAL_ERROR`|数据库或其他内部错误|
|502|`MODEL_OUTPUT_INVALID`|空响应、JSON、结构或证据校验最终失败|
|504|`MODEL_TIMEOUT`|模型响应超时|

客户端断网时可能仅有 `NETWORK_ERROR`。排查示例见[错误码与日志](error_codes.md)。

## 7. 模型 Provider 协议与提示词

`MockProvider` 与 `OpenAICompatibleProvider` 均实现 `generateStructured({systemPrompt,userPrompt,schemaName,requestId})`，异步返回 `{rawText,model,provider,latencyMs}`。前者执行本地规则，后者由服务端请求配置地址下的 `/chat/completions`，密钥只在后端使用。公开快照、DEMO、机构库三种来源与模型模式独立。

[提示词 v1.2.0](prompt_engineering.md)按任务拆分系统规则和用户输入，由 Zod 派生输出结构。后端解析 JSON、检查 Schema，再核查案例、指标和报告周期，校验通过才保存为待审。默认单次超时 60000 ms、最多重试 1 次，输出错误带有限校验反馈，认证失败和限流不重试。详见[模型协议](model_provider_protocol.md)。

## 8. 真实模型测试结果 · 跳过

项目没有配置可用的外部模型。已执行 `npm run ai:smoke-test`，输出如下。

```text
AI provider is not configured. Run in mock mode or configure AI_API_KEY.
```

该分支退出码为 0，未发起外部请求。无真实模型延迟、费用或效果结论。后续按[模型测试记录](ai_smoke_test.md)配置并复跑，确认两项均使用指定外部模型、引用有效，记录各自请求号和耗时。模拟上游测试只覆盖协议和异常处理。

## 9. Mock 测试结果 · 通过

`npm run ai:smoke-mock` 使用内存 SQLite 和公开抖音案例已有精确互动计数。以测试账号关联派生指标 `PUBLIC_CASE_METRIC_*`。本次未读取机构后台，结果不进入日常工作台历史。

|任务|请求号|核验结果|
|---|---|---|
|选题|`req_8eee14ce7c574d868d8f68ed5bbba21b`|引用 1 条公开案例和 1 条派生指标，待审，0 ms|
|运营报告|`req_a12e91b1fb7942b6947b832f93d0d435`|引用 3 条派生指标，`partial`，待审，0 ms|

以上为 `mock-model` 的毫秒取整值。未知数据保留为空。互动量不能证明月捐增长。

## 10. 数据导入协议与实测

支持 UTF-8 CSV 和 JSON 数组、`{rows:[...]}` 或 `{data:[...]}`，每次不超过 2 MB。按账号、内容、指标顺序导入，案例可独立导入。预览核对 `failed` 和 `issues`，确认时复查令牌、摘要、全局唯一主键、日期、数值和关联关系。令牌最长有效 10 分钟，进程内最多保留 32 份。事务整批写入，禁止覆盖。回执含 `successful,failed,skipped` 和批次编号。

[四份关联样例](institution_data_template.md)在隔离库各入库并回读 1 条。账号 `EX_A01`、内容 `EX_C01`、指标 `EX_M01`、案例 `EX_K01` 均为虚构。选题和报告引用对应案例和指标，空白月捐转化保留为 `null`。详情见[导入协议](data_import_protocol.md)。

## 11. 测试命令与结果

从项目根目录运行。完整开发复验先执行 `npm ci` 和 `npm --prefix frontend ci`。浏览器验收另需 Playwright 和 Chromium 或 Edge，包内未附浏览器。可在独立工具目录安装 Playwright，将 `NODE_PATH` 指向其 `node_modules`，`BROWSER_PATH` 指向浏览器程序。

|命令|实测|
|---|---|
|`npm test`|后端 20/20，前端及数据 18/18，合计 38/38，失败 0、跳过 0。覆盖响应格式、请求号、别名、模型异常、证据引用、导入校验、前端错误提示等。|
|`npm run ai:smoke-mock`|两项生成及引用核验通过。|
|`npm run ai:smoke-test`|无配置，跳过，单独计列。|
|`npm run test:browser`|Edge + Playwright，生产构建、临时端口、内存库和 Mock。桌面生成、审核、刷新、来源切换、四类模板及导入、机构证据、401/422/502/504 提示通过。390 × 844 移动视口检查 9 个路由，无页面异常。|

## 12. 生产构建与本机服务

`npm run build` 执行 TypeScript 检查和 Vite 7.3.8 构建，74 个模块处理完成。React Router 的 `use client` 提示及 Node SQLite 实验特性提示未阻塞测试或构建。

`frontend/dist/` 包含 `index.html`、`assets/index-ChI_TMNX.js`、`assets/index-DjwwVwm8.css` 和 `assets/qizhi-logo.png`。本机四个入口、三项静态资源、系统状态、安全配置和健康检查均返回 HTTP 200。页面和资源与磁盘构建逐字节一致。安全配置为 `mock`、`mock-model`、`v1.2.0`、`v1`。

## 13. 尚未接入的平台

抖音、微信、B 站及月捐后台均无在线直连。公开快照仅供只读分析。当前不自动发布，不获取未经授权的后台数据。

## 14. 机构需要提供的资料和权限

- 经授权且脱敏的账号、内容、统计周期、互动、粉丝、访问、月捐点击与转化、案例来源及核验状态。提供指标口径、时区、去重规则和归因窗口。不要提供个人或儿童敏感信息。
- 确认模型供应方、地址、模型名、预算和允许外发的字段。由管理员通过受限后端环境配置密钥，勿放入聊天、前端或交付包。默认 `AI_ALLOW_INSTITUTION_DATA=false`。
- 指定审核人、最小只读权限、服务器与受限访问方式，确定备份恢复、日志保留和账号撤权流程。

## 15. 下一阶段建议

先对照授权导出文件完成字段映射与人工对账，再在受限环境验证真实模型双任务和错误处理。确认登录、权限隔离、HTTPS 和备份后，选择一个有正式授权的平台进行只读试点，对账一致再扩展。保留人工审核，不启动自动发布。
