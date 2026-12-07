# H01｜工作流字段 → 正式业务对象映射（field_mapping）

- 交接编号：H01（李彦颜 → 全员）｜任务：LYY-W3-01｜版本 v0.1（初版）｜2026-12-08
- 正式契约：V0.3 冻结版，`LYY/李彦颜_12.03交付/contracts/`
- 传输协议：见 `workflow_interface.md`（`interface_version: 0.1-draft`）
- 原则：**正式字段优先**。下表左列是两条工作流的传输/建议字段，右列是正式 V0.3 对象字段；映射不成立的字段独立保留为 DTO/附表字段，**未经同意不加入正式模板**。

## 1. REPORT 工作流 → 正式对象（黄小娟实现）

REPORT 输入 `facts[]` 由程序对正式数据做确定性统计得出，AI 只解释不产数。

| REPORT 字段（DTO） | 正式对象.字段 | 映射规则 | 备注 |
|---|---|---|---|
| `payload.channel_ids[]` | `channel.channel_id` | 直接 | 外键，必须存在 |
| `facts[].metric_key` | 依指标类型分发 | 见下 | metric_key 是统计维度名，非新字段 |
| ├ views / likes / comments / shares | `post_window_metric.{views,likes,comments,shares}` 或 `metric.*` | 按 window 选对象 | 24h/7d → PostWindowMetric；单时点 → Metric |
| ├ completion_rate / avg_watch_seconds / saves / followers_gained / non_follower_ratio | `post_window_metric.*` | 直接 | 仅 V0.3 有，比例 0–1 |
| ├ profile_visits | `post_window_metric.profile_visits` 或 `channel_snapshot.profile_visits` | 按粒度 | 作品级/账号级 |
| ├ followers / views_total / posts_count | `channel_snapshot.*` | 直接 | 账号级累计 |
| ├ new_monthly_donors | `donation_source.new_monthly_donors` | 条件 | 无专属入口则 null，不推断 |
| `facts[].window` | `post_window_metric.window` | 直接 | 只取 24h/7d，无 cumulative |
| `facts[].value` / `unit` / `sample_count` | 无正式字段（DTO 内部） | **不映射** | 统计结果在响应内引用，不写成正式业务数值 |
| `facts[].source_refs[]` | `data_dictionary` 的数据来源列 / ObservationLog 附表 | 附表 | 追溯引用，不新建正式主键 |
| `payload.period_start` / `period_end` | `channel_snapshot.period_start/period_end`、`donation_source.period_*` | 直接 | ISO 8601 +08:00 |
| `data_status` | 各对象 `data_status` | 直接 | public/authorized/demo，不混算 |
| 输出 `report_id` / `summary` / `findings[]` / `actions[]` / `limitations[]` | **无正式 REPORT 对象** | **独立 REPORT DTO** | V0.3 无报告对象，Web 自行决定存储边界；数字用 fact_ids 引用原值渲染 |

### REPORT 未映射字段（独立保留，不进正式模板）
`report_id`, `finding_id`, `action_id`, `statement`, `fact_ids`, `kind`(hypothesis), `validation_metric_refs`, `comparison_value`, `denominator`, `comparability_reason`, `permitted_context_refs`, `data_quality`。
> 这些是报告解释层字段，正式契约没有对应对象。**黄小娟如需持久化报告，定义独立 REPORT DTO 与 Web 存储表，不改共享契约。**

## 2. TOPIC 工作流 → 正式对象（李彦颜实现）

| TOPIC 字段（DTO） | 正式对象.字段 | 映射规则 | 备注 |
|---|---|---|---|
| 输入 `case_refs[]` | `case.case_id` | 直接 | 仅获准案例；C009/C010 未确认前拦截 |
| 输入 `permitted_cases[]` | `case`（授权子集） | 过滤后映射 | `model_input_allowed` 来自 H02 张红授权清单，非正式字段 |
| 输入 `project_context_refs[]` | 无正式字段 | **不映射** | 项目背景引用，脱敏索引 |
| 输入 `target_channel_ids[]` | `channel.channel_id` | 直接（可选） | 目标渠道 |
| 输入 `report_summary`（可选） | 无正式字段 | **不映射** | 来自 H05 REPORT DTO；为 null 时 TOPIC 独立运行 |
| 输出 `candidate_ref` / `candidate_version_ref` | `topic.topic_id` / 版本追溯字段 | 由 Web 依据正式映射写入 | 模型自带 ID 不直接当正式 topic_id |
| 输出 `title` | `topic.topic_title` | 直接 | |
| 输出 `evidence_case_refs[]` | `topic.evidence_case_ids[]` | 直接 | 必须引用存在的 case_id |
| 输出 `reason` | `topic.recommendation_reason` | 直接 | |
| 输出 `suggested_format` | `topic.suggested_format` | 直接 | |
| 输出 `validation_metric_refs[]` | `topic.validation_metrics[]` | 直接 | 数组存 JSON |
| 输出 `risks` / `limitations` | `topic.limitations` | 合并 writing | 风险并入 limitations 或附表；无独立 risk 正式字段 |
| 输出 `review_required` | `topic.review_status` | 由人工写入 | 模型值不直接赋值；默认 pending |
| 输出 目标受众 | **无正式字段** | 未映射 | 见下方 P0 决策 |
| `validation_result` / `validation_post_ids[]` / `validation_note` | `topic.*` | 保留原值 | 当前 untested；有实际依据按正式规则才更新 |

### TOPIC 未映射字段（需裁决）
| 字段 | 现状 | 建议处理 |
|---|---|---|
| 目标受众（target_audience） | V0.3 Topic **无此字段**；黄小娟首周曾提 P0 建议 | 本轮**不进正式模板**；先放候选 DTO `target_audience` 与 H06 附表，待确认后按契约变更流程统一加 |
| 风险风险细分（risks 数组） | Topic 只有 `limitations` 文本 | 合并进 limitations，或 H06 附表记 risk，不改正式 Schema |
| candidate_version_ref | 无独立版本字段 | 用 H06 附表 `topic_version_or_ref` / `previous_version_ref` 追溯；H2 改写建新候选不覆盖原 rejected |

## 3. 需要黄小娟/张红配合确认的字段决策（本轮不擅自改契约）

| # | 事项 | 来源 | 李彦颜裁决（初版） | 状态 |
|---|---|---|---|---|
| 1 | Channel 缺 `updated_at` / `source_note` | 黄小娟 contract_feedback（首周 P0） | 本轮不新增字段；采集时间/来源用 `data_dictionary` 与导入批次 `import_batch_id` 追溯 | 待黄确认 |
| 2 | Channel `activity_status` 自由文本 | 黄小娟首周 P0 | V0.3 维持自由文本，筛选前原文展示；枚举化走后续变更 | 待黄确认 |
| 3 | Topic 缺 `target_audience` | 黄小娟首周 P0 + 本周 TOPIC 输出 | 本轮不进正式模板，DTO + H06 附表承载 | 待确认 |
| 4 | Post 无审核状态 | 黄小娟首周 P1 | 审核状态归 Plan.status 与 Topic.review_status，Post 不重复加 | 待黄确认 |
| 5 | Metric 归因 | 黄小娟首周 P1 | 首轮不计算转化率；归因走 DonationSource 条件启用，无证据不推断 | 已按 V0.3 口径 |

> 以上均为**初版裁决，需对方确认**。任何正式契约字段变更必须走 `contract_validation.md` 的变更登记和全组确认，不由任一工作流开发者单方修改。

## 4. 映射校验

- 正式九类对象字段均来自 `schemas/` 实测（31 项校验全过，见 contract_validation.md）。
- 传输 DTO 字段来自 `05_统一交接接口与字段清单.md` 第 3 节建议协议，本次仅确认映射关系，未新增/修改正式 Schema。
- 未映射字段已显式列出，禁止把 DTO 字段塞进正式 CSV 模板。
