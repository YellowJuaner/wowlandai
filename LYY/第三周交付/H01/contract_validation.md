# H01｜契约校验记录与变更声明（contract_validation）

- 交接编号：H01（李彦颜 → 全员）｜任务：LYY-W3-01｜版本 v0.1（初版）｜校验执行：2026-12-07
- 校验对象：正式 V0.3 冻结版，`LYY/李彦颜_12.03交付/contracts/`
- 校验人：李彦颜｜环境：Python（jsonschema ≥4.18）

## 1. 变更声明

**本轮无正式契约变更。** V0.3 冻结版（2026-12-02）保持唯一正式版本，九类对象、字段结构、枚举、空值/窗口规则均不改动。H01 只做索引发布、字段映射确认与传输协议定义；**传输 DTO（REPORT/TOPIC）与正式业务对象分开管理，不新增/修改正式 Schema、不覆盖原始交付**。

## 2. 校验执行结果（实测）

| 项 | 内容 |
|---|---|
| 校验命令 | `python validate_v03.py`（在 `LYY/李彦颜_12.03交付/contracts/` 执行） |
| 校验范围 | 9 类 Schema 样例校验、ID 唯一、外键引用存在、traffic_source 合计≈1、window 取值、比例字段 0–1 |
| 结果 | **总计 31 项，通过 31，失败 0** |
| 附加校验 | `validate_examples.py`、`validate_real_data.py`（顶部已注明 jsonschema ≥4.18） |
| 结论 | V0.3 冻结版数据自洽，可作为本周 Web 与两条工作流的唯一正式契约 |

## 3. 契约现状核对（9 类对象）

| 对象 | Schema | 模板 | 必填字段数 | 状态 |
|---|---|---|---|---|
| Case | case.schema.json | cases.csv | 8 | ✅ |
| Channel | channel.schema.json | channels.csv | 4 | ✅ |
| Post | post.schema.json | posts.csv | 4 | ✅ |
| Metric | metric.schema.json | metrics.csv | 4 | ✅ |
| PostWindowMetric | post_window_metric.schema.json | post_window_metrics.csv | 5 | ✅（window 24h/7d） |
| ChannelSnapshot | channel_snapshot.schema.json | channel_snapshots.csv | 6 | ✅（按周快照） |
| DonationSource | donation_source.schema.json | donation_sources.csv | 6 | ✅（条件启用） |
| Topic | topic.schema.json | topics.csv | 7 | ✅（review_status 三值） |
| Plan | plan.schema.json | plans.csv | 5 | ✅（status 六值） |

核心口径已确认：`window` 只取 24h/7d、无 cumulative；同账号基线仅 7d 且满 10 条启用、不跨账号；数据状态 public/authorized/demo、未知留空不填 0；比例 0–1；月捐无入口不推断。

## 4. 传输协议校验（新 DTO，与正式契约分离）

| 项 | 内容 |
|---|---|
| 协议版本 | `interface_version: 0.1-draft`（初版建议，待联调确认） |
| 信封字段 | interface_version / contract_version / request_id / workflow_kind / data_status / payload；响应加 status / error |
| 样例文件 | 5 个（report 请求/响应、topic 请求/响应、1 个 PERMISSION_DENIED 失败样例） |
| 样例性质 | **全部为手工 DEMO fixture，不是真实 AI 调用结果**；只用于验证协议结构 |
| 错误码 | INVALID_INPUT / PERMISSION_DENIED / INSUFFICIENT_DATA / INVALID_OUTPUT / UPSTREAM_TIMEOUT / UPSTREAM_UNAVAILABLE |
| 映射结论 | 传输字段到正式对象的映射见 `field_mapping.md`；未映射字段独立保留，未进正式模板 |

## 5. 差异与待确认（不阻塞 H01 初版发布）

| # | 差异/待确认 | 处理 | 状态 |
|---|---|---|---|
| 1 | Topic 无 `target_audience` 正式字段 | 本轮放候选 DTO + H06 附表，不改正式模板 | 待确认 |
| 2 | Channel 无 `updated_at`/`source_note` | 用 import_batch_id 与数据字典追溯，不新增字段 | 待黄小娟确认 |
| 3 | `activity_status` 自由文本 | 原文展示，枚举化走后续变更 | 待黄小娟确认 |
| 4 | Post 无审核状态 | 归 Plan.status 与 Topic.review_status | 待确认 |
| 5 | 真实在线 AI 调用 | 未取得授权，暂离线 fixture 验证；在线调用单独记录 | 外部阻塞 |

> 任何正式契约变更须由接口负责人核对授权、记录差异/影响/迁移/兼容，经全组确认后统一发布，**不由任一工作流开发者单方修改**；变更时更新本文件版本并重发 contract_index 哈希。

## 6. 校验记录签署

| 项 | 值 |
|---|---|
| 执行时间 | 2026-12-07 |
| 执行人 | 李彦颜 |
| 契约版本 | V0.3 冻结版（2026-12-02） |
| 校验结果 | 31/31 PASS |
| 变更 | 无 |
| 状态 | 已完成（H01 初版校验部分） |
