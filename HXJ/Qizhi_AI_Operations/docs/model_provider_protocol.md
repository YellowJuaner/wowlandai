# 模型服务通信协议 v1

适用 Prompt `v1.2.0`。HTTP 入口为 `POST /api/v1/topics/generate` 和 `POST /api/v1/reports/generate`。前端只向业务服务发送[生成请求](api_protocol_v1.md)，不持有模型凭证。后端 `backend/src/modelProvider.mjs` 实现以下内部约定。

```ts
interface ModelProvider {
  generateStructured(input: {
    systemPrompt: string
    userPrompt: string
    schemaName: 'topic' | 'report'
    requestId: string
  }): Promise<{
    rawText: string
    model: string
    provider: string
    latencyMs: number
  }>
}
```

`systemPrompt` 包含规则与输出 Schema，`userPrompt` 包含任务、证据和可选校验反馈。`schemaName` 选择任务，`requestId` 由业务服务创建。`rawText` 为待解析文本，`model` 为配置模型名，`provider` 为调用模式，`latencyMs` 为单次调用耗时，单位毫秒。生成记录使用 `model_name`、`latency_ms` 和 `request_id`。总耗时见同请求号的 `response.duration_ms`。

## 传输

- `MockProvider` 以 `mock` 和 `mock-model` 标识，按任务和本地数据生成固定规则样例，不访问模型网络。它验证接口与校验路径，无法验证提示词的实际生成质量。
- `OpenAICompatibleProvider` 以 `openai-compatible` 标识。后端向 `${AI_BASE_URL}/chat/completions` 发送 JSON，带 `Authorization: Bearer <后端密钥>` 和 `X-Request-ID`。基础地址包含服务方要求的版本路径，禁止在 URL 内放用户名、密码、查询串和片段。仅允许 HTTPS 或回环 HTTP，禁止跟随重定向。

下例为上游请求结构，文本和模型名为占位符。上游须支持 JSON 对象模式。

```json
{"model":"approved-model","temperature":0.2,"response_format":{"type":"json_object"},"messages":[{"role":"system","content":"系统规则及 JSON Schema"},{"role":"user","content":"任务和限定范围的证据"}]}
```

上游成功返回 HTTP 200 时，从 `choices[0].message.content` 取非空字符串。以下片段演示传输层，缺少业务字段，不能通过生成校验。

```json
{"choices":[{"message":{"content":"{\"topic_title\":\"志愿服务体验\"}"}}]}
```

后端解析单个 JSON 对象，按任务补齐受控字段，执行 Zod 和证据校验。成功后以 HTTP 201 返回持久化记录，完整示例见[请求与响应](examples/api-responses.json)。无效输出不会写入生成表。

## 配置、失败与重试

|配置|默认值和范围|
|---|---|
|`AI_PROVIDER`|`mock`，外部服务设 `openai-compatible`|
|`AI_BASE_URL`、`AI_MODEL`、`AI_API_KEY`|外部服务三项必填，仅在后端配置|
|`AI_TIMEOUT_MS`|每次调用 60000 毫秒，整数 1 至 300000|
|`AI_MAX_RETRIES`|首次调用之外最多重试 1 次，整数 0 至 3|
|`AI_LOG_RAW_OUTPUT`|默认 `false`。当前只解析配置，未启用原文日志，即使设为 true 也不输出全文|
|`AI_ALLOW_INSTITUTION_DATA`|默认 `false`。只有机构明确同意向该模型传输指定数据且已脱敏后才可启用|

|上游情况|业务 API 失败结果|自动重试|
|---|---|---|
|401 或 403|401 `MODEL_AUTH_ERROR`|否|
|429|429 `MODEL_UNAVAILABLE`|否|
|超时或 408、504|504 `MODEL_TIMEOUT`|在次数限制内重试|
|无法连接、配置无效、其他非成功状态|502 `MODEL_UNAVAILABLE`|在次数限制内重试|
|非 JSON、空内容、Schema 或业务引用错误|502 `MODEL_OUTPUT_INVALID`|附错误原因重新组装 Prompt|
|机构外发授权关闭|403 `INSTITUTION_DATA_NOT_AUTHORIZED`|调用前拦截|

各次尝试共享 `request_id`。错误示意如下。完整错误码见[错误与日志](error_codes.md)。

```json
{"success":false,"error":{"code":"MODEL_OUTPUT_INVALID","message":"模型输出无法通过校验","details":[{"field":"evidence_case_ids","reason":"unknown_reference"}]},"meta":{"request_id":"req_xxx","timestamp":"2026-12-14T00:00:00.000Z"}}
```

`GET /api/v1/system/config` 只返回 provider、model、prompt_version、backend_version。`GET /api/v1/system/status` 的 `configured` 只检查所选模式的配置条件，实际连通性以[真实模型测试](ai_smoke_test.md)为准。模型不会取得平台操作权限，当前不提供平台发布。
