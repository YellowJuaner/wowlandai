# API v1 通信协议与接口审计

后端默认 `http://127.0.0.1:5180`。下表以 `V` 表示 `/api/v1`，`GET` 无请求体，`POST` 默认使用 UTF-8 `application/json`。导入预览也支持 UTF-8 `text/csv`。请求体上限 2 MB。示例见[可执行调用](api_usage.md)、[隔离测试原样响应](examples/api-responses.json)及[导入协议](data_import_protocol.md)。

## 响应和追踪

成功示例为 `GET /api/v1/system/config` 的结果。

```json
{"success":true,"data":{"provider":"mock","model":"mock-model","prompt_version":"v1.2.0","backend_version":"v1"},"meta":{"request_id":"req_b5257d36aebb4744bd2016d8b8371d75","timestamp":"2026-12-14T13:38:24.789Z"}}
```

省略选题平台可得到 HTTP 422。下例的请求号为占位符。

```json
{"success":false,"error":{"code":"VALIDATION_ERROR","message":"请求数据校验失败","details":[{"field":"platforms","reason":"invalid_type"}]},"meta":{"request_id":"req_xxx","timestamp":"2026-12-14T00:00:00.000Z"}}
```

服务端为每次请求新建 `req_` 加 32 位十六进制编号，不沿用客户端提供的编号。响应头 `X-Request-ID` 和 `meta.request_id` 相同，时间为 UTC ISO 8601。历史条目内的 `request_id` 属于原始生成，`review_request_id` 属于审核，本次查询另有自己的 `meta`。旧数据可能缺少追踪字段。出错时提供请求号、操作和时间，参阅[错误与日志](error_codes.md)。

## 逐接口清单

表中返回值均在 `data` 内。通用异常另含请求体错误 400、过大 413、数据库或内部故障 500。表中“模型错误”包括 401、403、429、502、504。前端请求由 `frontend/src/services/ai.ts` 封装，经 `apiResponse.ts` 解包。`App.tsx` 传入生成、查询和审核函数，`pages/GenerationHistory.tsx` 负责显示、翻页与审核交互。

|方法和路径|请求参数或请求体|成功码及内容|主要错误|前端位置或用途|
|---|---|---|---|---|
|GET `/health`|无|200 `ok,provider,configured`，另保留同名顶层字段和顶层 request_id|500|运维探活|
|GET `V/system/status`|无|200 `ok,provider,model,configured,uptime_seconds`|500|GenerationHistory · getSystemStatus|
|GET `V/system/config`|无|200 `provider,model,prompt_version,backend_version`|500|运维 REST，无独立页面|
|GET `V/contexts/:source`|路径数据源|200 `source,channels,cases,topics,posts,metrics,plans`|400|services/data.ts · institutionContext，其他源本地读取|
|POST `V/topics/generate`|选题请求|201 选题记录|422、模型错误|App · generateTopic|
|GET `V/topics/generations`|分页、可选 source|200 选题分页|422|GenerationHistory · listTopics|
|POST `V/topics/:id/review`|topic_id、审核请求|200 更新后选题|404、409、422|GenerationHistory · reviewTopic|
|POST `V/reports/generate`|报告请求|201 报告记录|404、422、模型错误|App · generateReport|
|GET `V/reports`|分页、可选 source|200 报告分页|422|GenerationHistory · listReports|
|GET `V/reports/:id`|report_id|200 报告记录|404|REST，页面直接使用列表记录|
|POST `V/reports/:id/review`|report_id、审核请求|200 更新后报告|404、409、422|GenerationHistory · reviewReport|
|GET `V/import/templates/:type`|路径类型|200 `type,filename,content_type,content`|400|ImportCenter · getTemplate|
|POST `V/import/:type/preview`|路径类型、CSV 或 JSON|200 预览、行级问题、令牌|422|ImportCenter · previewRows|
|POST `V/import/accounts`|账号预览令牌|201 账号批次回执|400、422|ImportCenter · commitRows|
|POST `V/import/content`|内容预览令牌|201 内容批次回执|400、422|ImportCenter · commitRows|
|POST `V/import/metrics`|指标预览令牌|201 指标批次回执|400、422|ImportCenter · commitRows|
|POST `V/import/cases`|案例预览令牌|201 案例批次回执|400、422|ImportCenter · commitRows|
|GET `V/imports`|分页|200 批次回执分页|422|REST，未单设历史页面|
|GET `V/imports/:id`|import_id|200 回执和 `rows:[{row,data}]`|404|REST，限获授权人员使用|

## 请求和业务字段

`source` 可选，生成默认 `demo`，可选 `real`（本地公开快照）或 `institution`（本地机构导入）。`source` 与模型 `provider` 独立。`configured=true` 表示当前模式配置可用，不能证明外部连通。

**选题请求**需要 1 至 8 个非空平台名，可选补充要求最多 2000 字。

```json
{"source":"demo","platforms":["示例平台"],"user_requirement":"分析可验证的公益选题"}
```

**报告请求**需要账号与起止日，平台可省略并从账号推导。日期按 `YYYY-MM-DD`，含首尾，结束日不得早于开始日。

```json
{"source":"demo","account_id":"CHANNEL_DEMO_001","platform":"示例平台","period_start":"2026-11-01","period_end":"2026-11-30"}
```

**审核请求**的 `action` 必填。`approve` 使 `pending` 转为 `approved`，`reject` 使其转为 `rejected`。终态重复审核返回 409。可选 `reviewer` 最多 100 字，默认 operator，`comment` 最多 2000 字。审核人来自请求，系统尚无实名鉴权。通过审核不会向任何平台发布。

```json
{"action":"approve","reviewer":"operator","comment":"已核实引用"}
```

**分页**使用 `?page=1&page_size=20`，页码 1 至 10000000，页大小 1 至 100，默认分别为 1 和 20。生成列表可加 `&source=demo`，省略则跨源查询。前端每页 10 条。导入列表只包含机构批次。按创建时间倒序，空页形如 `{"items":[],"page":1,"page_size":20,"total":0}`。

**生成记录**包含业务结果、`source,provider,model_name,prompt_version,review_status,created_at,request_id,latency_ms,input_summary,context_counts,retries`。审核后增加 `reviewed_at,review_request_id`。选题结构见[选题说明](ai_topic_generation.md)，报告结构见[报告说明](ai_report_generation.md)。类型定义见 `frontend/src/services/ai.ts`，运行校验见 `backend/src/validationService.mjs`。

## 旧路径迁移

原有 `/api/topics/*`、`/api/reports` 及子路径、`/api/system/*`、`/api/contexts/:source` 的表内对应方法均保留为别名，与 v1 使用同一处理器和数据库。旧路径将逐步弃用，尚无下线日期。旧客户端要同步改读 `data`、`error` 和 `meta`，原裸对象或数组格式没有保留。导入仅开放 v1。健康检查路径不变。

当前没有抖音、微信、B 站等平台的在线接口，未提供自动发布。接口没有正式登录与角色隔离，部署时必须限制网络访问。
