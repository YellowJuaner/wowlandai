# 错误码与日志追踪

成功查询、预览、审核返回 200，成功生成和确认入库返回 201。错误体含 `success=false`、`error.code`、中文 `error.message`、`error.details` 数组、`meta.request_id` 和 `meta.timestamp`。下例为重复审核。

```json
{"success":false,"error":{"code":"REVIEW_STATE_ERROR","message":"记录已审核，请刷新后查看","details":[]},"meta":{"request_id":"req_xxx","timestamp":"2026-12-14T00:00:00.000Z"}}
```

|HTTP|错误码|处理建议|
|---|---|---|
|400|INVALID_REQUEST|检查 JSON 编码、请求体、数据源、模板类型，令牌超时或内容改变需重新预览|
|401|MODEL_AUTH_ERROR|模型服务拒绝认证，请管理员检查后端密钥、模型授权和服务地址|
|403|INSTITUTION_DATA_NOT_AUTHORIZED|机构数据外发被拦截，先核实授权范围|
|404|REFERENCE_NOT_FOUND|检查接口、账号、记录或批次编号及来源|
|409|REVIEW_STATE_ERROR|该记录已审核，刷新后查看，不重复提交|
|413|INVALID_REQUEST|超过 2 MB，按依赖顺序拆分|
|422|VALIDATION_ERROR|检查请求字段、日期、分页、账号匹配、导入表头及行级问题|
|429|MODEL_UNAVAILABLE|模型限流，等待后减少请求频次|
|500|DATABASE_ERROR|检查存储空间、数据库目录写权限和锁定情况|
|500|INTERNAL_ERROR|凭请求号排查后端日志|
|502|MODEL_UNAVAILABLE|检查模型配置、网络或上游运行情况|
|502|MODEL_OUTPUT_INVALID|输出为空、JSON 无效或结构、范围、引用校验未通过，查看失败字段|
|504|MODEL_TIMEOUT|上游超时，缩小输入范围或调整服务端超时|

客户端网络中断可能只得到 `NETWORK_ERROR`，此时没有可用的服务端请求号。预览结果即使 HTTP 200 也要检查 `failed` 和 `issues`。

## 排查一次操作

1. 从前端或响应头 `X-Request-ID` 取得编号，按同一 `request_id` 查询后端标准输出。`request` 记录接收时间、方法，`response` 记录路由模板、状态、耗时 `duration_ms` 与错误码。未知路径记为 `unmatched`，省略查询串和动态路径值。
2. 生成进入模型阶段后，`generation` 事件带 `kind,provider,model,prompt_version,input_summary,attempt,validation_outcome`。成功记录 `latency_ms,context_counts`，重试或失败记录 `error_code,reason,elapsed_ms`。摘要只列来源、日期、平台数、是否有补充要求等。前置校验失败直接查响应事件。
3. 审核事件按 `generation_id`、生成和审核请求号关联，`review_actions` 保留操作、审核人、备注和时间。导入通过 `import_preview`、`import_commit` 及 `preview_request_id,request_id,import_id` 关联。
4. 标准输出未配集中留存，部署时配置受限存储与轮转。日志不写密钥、原始请求体和完整模型答复。SQLite 会保存生成输入、结构化结果、审核备注和导入数据，须单独保护。排障请仅提供必要字段与请求号。
