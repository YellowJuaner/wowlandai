# AI 公益选题生成

打开[选题页](http://127.0.0.1:5173/topics)，选择数据源和目标平台，输入需解决的问题，点击「生成选题」。例如要求说明志愿者参与门槛、可验证指标和需机构核实的事实。请勿输入个人信息或凭证。

## 生成与审核

`POST /api/v1/topics/generate` 接收 1 至 8 个平台和可选的补充要求（最多 2000 字符）。

```json
{"source":"demo","platforms":["示例平台"],"user_requirement":"提出一个志愿参与选题，说明如何核实效果"}
```

1. 后端从 `demo`、`real` 或 `institution` 读取当前来源的案例、指标。平台是选题目标，参考案例可能跨平台。参见[提示词工程](prompt_engineering.md)。
2. `TopicSchema` 校验标题、摘要、受众、推荐理由、平台、形式、开场、行动建议、验证指标、局限及置信度。`evidence_case_ids` 和 `evidence_metric_ids` 必须来自本次上下文。有案例时至少引用一条，缺少案例时只允许 `low` 置信度。引用有效仍需核实事实、授权及适用性。
3. 成功返回 201，结果在 `data`，`topic_id` 和 `request_id` 可追踪。SQLite `topic_generations` 保存生成记录，初始 `review_status=pending`。通过 `GET /api/v1/topics/generations?source=demo&page=1&page_size=20` 回看历史。
4. 人工核对证据与隐私后，向 `POST /api/v1/topics/:id/review` 提交 `{"action":"approve"}` 或 `{"action":"reject","comment":"请核实案例出处"}`。将 `:id` 换成 `topic_id`。成功返回 200，重复审核返回 409。审核不会发布内容。

Mock 采用本地规则填充样例。真实模型连通状态见[测试记录](ai_smoke_test.md)。请求字段不合规返回 422，模型输出修复后仍无效返回 502，失败结果不入生成表。[完整响应示例](examples/api-responses.json) · [错误排查](error_codes.md)
