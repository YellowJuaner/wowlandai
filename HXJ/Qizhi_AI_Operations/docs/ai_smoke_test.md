# AI 连通性验证记录与复验步骤

2026-12-14 在 Windows、Node.js 24.14.1 上执行。**Mock 通过。外部模型缺少项目配置，已跳过。** 本次没有外部推理结果、费用或真实模型耗时记录。

## 复验

从项目根目录运行。首次解压且没有依赖时先运行 `npm ci --omit=dev`。脚本独立启动临时回环端口，无需先开网页。

```powershell
npm run ai:smoke-mock
npm run ai:smoke-test
```

第二条命令在本次环境的输出如下。该分支正常退出，不能只用退出码判定连通。

```text
AI provider is not configured. Run in mock mode or configure AI_API_KEY.
```

管理员获得机构批准的模型服务后，按以下方式准备本地配置。已有 `.env` 时保留原文件。

```powershell
if (-not (Test-Path -LiteralPath '.env')) {
    Copy-Item -LiteralPath '.env.example' -Destination '.env'
}
notepad.exe .env
```

在后端填写 `AI_PROVIDER=openai-compatible`、`AI_BASE_URL`（含服务方指定的版本路径，不含 `/chat/completions`）、`AI_MODEL`，通过受限环境变量或本机受保护的 `.env` 设置 `AI_API_KEY`。不要把密钥放进聊天、前端、代码库或压缩包。保留 `AI_ALLOW_INSTITUTION_DATA=false` 和 `AI_LOG_RAW_OUTPUT=false`。确认允许发送下述公开字段并核对预算后再运行 `npm run ai:smoke-test`。已运行的工作台需重启才能读取新配置。

## 如何判定结果

`backend/src/smoke.mjs` 读取项目根目录 `.env`，通过内存 SQLite 和临时 Express 实例调用 `POST /api/v1/topics/generate` 和 `POST /api/v1/reports/generate`。各提交一次业务请求，内部可按配置重试。先检查公开证据，任何一步失败会终止后续步骤。结果不进入工作台历史。

- 取 `frontend/src/mock/real/cases.json` 中公开抖音案例的分类、类型、ID、日期及已有数值。只用确切的点赞、评论、转发计数构造 `PUBLIC_CASE_METRIC_*`，用测试账号 `SMOKE_PUBLIC_CASE_CHANNEL` 连接内容和指标。未登录平台，未从机构自有后台读取数据。
- 流程校验 JSON、Zod、证据范围和报告周期。脚本再核对模型、来源、待审核状态、不同的请求号、非空案例引用和报告发现的指标引用。真实验证须看到 `mode=real`、两个任务的 `provider=openai-compatible` 和预期模型，并确认脚本成功退出。`source=real` 或 `configured=true` 单独出现都不能证明连通。
- 记录两次 `request_id`、模型、引用数、数据状态和 `latency_ms`。该耗时为成功尝试的模型调用时间。401、429、502、504 及重试方式见[模型协议](model_provider_protocol.md)。本地模拟上游仅验证传输、错误映射和修复逻辑。

## 本次离线结果

|任务|生成编号|请求号|证据与结果|模型耗时|
|---|---|---|---|---|
|选题|`TOPIC-GEN-e7631b6d-23c4-4fe1-bd10-f95a76c18a1d`|`req_8eee14ce7c574d868d8f68ed5bbba21b`|1 条公开案例，1 条派生指标，pending|0 ms|
|报告|`REPORT-GEN-a1b7186a-3579-4a45-baec-3ae57bbd60b5`|`req_a12e91b1fb7942b6947b832f93d0d435`|3 条派生指标，partial，pending|0 ms|

模型为 `mock-model`，耗时按毫秒取整。重新运行会产生新编号。参见[完整验收范围](phase2_acceptance_report.md)。
