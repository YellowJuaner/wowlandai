# AI 辅助运营报告

面向运营人员的页面操作请参阅[项目使用说明](ai_report_user_guide.md)，本文保留接口字段、校验规则和审核 API 说明。

打开[运营分析页](http://127.0.0.1:5173/analytics)。页面保留原有传播分析。试用时选择 DEMO 账号，起止日期均填 `2026-11-26`，点击「生成报告」，核对发现、证据、局限和待办事项。

`POST /api/v1/reports/generate` 请求示例

```json
{"source":"demo","account_id":"CHANNEL_DEMO_001","period_start":"2026-11-26","period_end":"2026-11-26"}
```

- 账号必须存在，`platform` 可由账号推导。日期含首尾。系统只取相同账号、对应平台和统计周期完整落入请求区间的指标。只有采集日时按单日处理。至少有一项有效计数才进入证据集。关联内容可在报告周期前发布。
- `ReportSchema` 校验标题、账号、平台、时间范围、摘要、发现、异常、建议和局限。`data_status` 可取 `complete`、`partial`、`insufficient`。没有有效指标时强制 `insufficient`，发现和异常为空。其他状态至少需要一条有依据的发现。
- 每条发现区分 `fact`、`calculation`、`inference`，用 `evidence_metric_ids` 引用指标。每条异常使用 `metric_ids`。服务端校验引用和请求范围。审核人仍须核算分母、统计口径和因果关系。月捐点击和转化需要独立授权的直接数据，不能通过互动量推断。
- 成功返回 201，SQLite `report_generations` 保存 `pending` 报告。通过 `GET /api/v1/reports?source=demo&page=1&page_size=20` 和 `GET /api/v1/reports/:id` 查看。向 `POST /api/v1/reports/:id/review` 提交 `{"action":"approve"}` 或 `{"action":"reject","comment":"请补充统计口径"}`。`:id` 使用 `report_id`，再次审核返回 409。

账号不存在返回 404，请求范围非法或平台不符返回 422，模型输出最终无效返回 502。默认 Mock 用于验证操作流程。公开快照缺少自有账号指标时不会自动补造，机构数据见[导入说明](data_import_protocol.md)。[响应样例](examples/api-responses.json) · [模型验证](ai_smoke_test.md)
