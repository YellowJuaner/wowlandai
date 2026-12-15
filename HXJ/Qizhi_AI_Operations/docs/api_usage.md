# API 调用示例

从[启动说明](../README.md)启动服务后可在 PowerShell 中执行。以下生成和审核会写入当前 SQLite。只想测试时运行 `npm run ai:smoke-mock`，使用隔离数据库。

```powershell
$base = 'http://127.0.0.1:5180/api/v1'
Invoke-RestMethod "$base/system/status"
Invoke-RestMethod "$base/system/config"
$headers = @{ 'Content-Type' = 'application/json; charset=utf-8' }
$body = @{ source='demo'; platforms=@('示例平台'); user_requirement='请说明证据与局限' } | ConvertTo-Json
$topic = Invoke-RestMethod "$base/topics/generate" -Method Post -Headers $headers -Body ([Text.Encoding]::UTF8.GetBytes($body))
$topic.meta.request_id
$topic.data
$report = Invoke-RestMethod "$base/reports/generate" -Method Post -Headers $headers -Body '{"source":"demo","account_id":"CHANNEL_DEMO_001","period_start":"2026-11-01","period_end":"2026-11-30"}'
Invoke-RestMethod "$base/reports/$($report.data.report_id)"
Invoke-RestMethod "$base/topics/generations?source=demo&page=1&page_size=10"
Invoke-RestMethod "$base/reports?source=demo&page=1&page_size=10"
```

人工核实后按实际决定单独执行对应操作。下方仅展示如何驳回需补证的选题。通过使用 `approve`，报告路径使用 `reports/{report_id}/review`。

```powershell
Invoke-RestMethod "$base/topics/$($topic.data.topic_id)/review" -Method Post -Headers $headers -Body '{"action":"reject","comment":"Please check the evidence"}'
```

[完整接口和兼容范围](api_protocol_v1.md) · [错误定位](error_codes.md) · [机构导入](data_import_protocol.md) · [模型连接](ai_smoke_test.md)
