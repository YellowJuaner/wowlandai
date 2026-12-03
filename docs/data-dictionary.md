# V1.0 业务数据字典

V0.2 六类源快照保持不变。V1.0 的 `entity` SQLite 表按 `kind + id` 保存业务对象 JSON；`migration` 记录版本，`import_job` 记录已提交文件哈希。路径默认为 `%LOCALAPPDATA%\Qizhi_AI_Operations\business-v1.sqlite`，可用 `QIZHI_DB_DIR` 改为独立测试目录。业务数据不得进前端 bundle 或 Git。

| 类别 | ID | 来源及关键字段 |
|---|---|---|
| channels | `channel_id` | 15 条公开种子；`platform, account_name, owner, activity_status, certification_status, auth_status, source_type` |
| cases | `case_id` | 15 条公开种子；`source_url, summary, review_status, verification_status` |
| topics | `topic_id` | 3 条 V0.2 离线选题；不是实时 AI |
| posts | `post_id` | `channel_id, title, content_url, published_at, source_ref`；账号须存在 |
| metrics | `metric_id` | `subject_type, subject_id, metric_key, value, unit, snapshot_at, aggregation_type, source_ref`；长表，不跨平台混加 |
| plans | `plan_id` | `title, channel_id, owner, due_at, status, objective, feedback, linked_ai_run_id` |
| donations | `donation_id` | `period_start/end, project, fundraising_platform, metric_key, value, unit, source_ref, attribution_status`；只收脱敏汇总 |
| reports | `report_id` | `period, summary, evidence_ids, limitations, created_at`；确定性数据摘要 |
| ai_runs | `run_id` | `type, provider, workflow_id, evidence_ids, status, result, review_status` |

指标 `value=0` 只代表真实观测零；空值不得转 0。`source_type` 和 `verification_status` 不可合并。导入文件哈希决定同批幂等；不同文件同 ID 的冲突审计仍待增强，在此之前请先预览并人工确认来源。模板在 `contracts/v1-templates/`，空白表头不构成真实数据。
