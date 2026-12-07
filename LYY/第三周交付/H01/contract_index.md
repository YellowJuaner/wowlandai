# H01｜正式数据契约索引（contract_index）

- 交接编号：H01（李彦颜 → 全员）
- 任务编号：LYY-W3-01
- 版本：index v0.1（初版）｜发布日期：2026-12-08｜接口负责人：李彦颜
- 正式契约版本：**V0.3 冻结版（2026-12-02）**
- 契约实际路径：`LYY/李彦颜_12.03交付/contracts/`
- GitHub：`https://github.com/YellowJuaner/wowlandai/tree/main/LYY/李彦颜_12.03交付/contracts`
- 状态：**初版发布**（12-08 先发接口，不等工作流完成；后续如有变更走 contract_validation.md 登记）

> 本索引只登记正式业务对象（九类）的现状，供全组统一引用。**新 AI 工作流传输协议（REPORT/TOPIC DTO）与正式业务对象分开管理**，见 `workflow_interface.md`；不要本协议字段当成正式契约字段。

## 1. 版本与口径要点（必须遵守）

- 正式版本 V0.3，九类业务对象，字段结构冻结，**本轮优先保持不变**。
- 三类新增对象：**PostWindowMetric**（作品窗口指标）、**ChannelSnapshot**（账号周期快照）、**DonationSource**（月捐来源，条件启用）。
- 观察窗口：`PostWindowMetric.window` 只取 `24h` / `7d`，**不设 cumulative**；账号级累计走 ChannelSnapshot；同账号基线仅用 7d、满 10 条启用、不跨账号跨平台。
- 数据状态 `data_status` 三值：`public` / `authorized` / `demo`。未知值**留空，不填 0**；DEMO 不参与真实统计。
- 时间：ISO 8601 带时区（+08:00）；比例字段统一 0–1（35% 记 0.35）；数组存 JSON，不在 CSV 自造分隔符。
- 月捐：无官方专属入口/无获准归因数据则 DonationSource 不记录，不从互动数据推断捐赠。

## 2. 正式对象索引（9 类）

| 对象 | Schema | 模板 | 主键 | 外键 | 关键状态/枚举 |
|---|---|---|---|---|---|
| 案例 Case | `schemas/case.schema.json` | `templates/cases.csv` | case_id | — | data_status: public/authorized/demo |
| 账号 Channel | `schemas/channel.schema.json` | `templates/channels.csv` | channel_id | — | data_status; activity_status 自由文本 |
| 作品 Post | `schemas/post.schema.json` | `templates/posts.csv` | post_id | channel_id | data_status |
| 指标 Metric | `schemas/metric.schema.json` | `templates/metrics.csv` | metric_id | post_id | data_status（旧版单时点采集） |
| 作品窗口指标 PostWindowMetric | `schemas/post_window_metric.schema.json` | `templates/post_window_metrics.csv` | window_metric_id | post_id | window: 24h/7d；比例 0–1 |
| 账号快照 ChannelSnapshot | `schemas/channel_snapshot.schema.json` | `templates/channel_snapshots.csv` | snapshot_id | channel_id | 按周快照 |
| 月捐来源 DonationSource | `schemas/donation_source.schema.json` | `templates/donation_sources.csv` | donation_record_id | channel_id | 条件启用 |
| 选题 Topic | `schemas/topic.schema.json` | `templates/topics.csv` | topic_id | evidence_case_ids[] | review_status: pending/approved/rejected；validation_result |
| 发布计划 Plan | `schemas/plan.schema.json` | `templates/plans.csv` | plan_id | channel_id/topic_id/post_id | status: draft/pending_review/approved/scheduled/published/cancelled |

### 必填字段（required，来自 Schema 实测）

| 对象 | 必填字段 |
|---|---|
| Case | case_id, organization, platform, title, topic, content_type, summary, data_status |
| Channel | channel_id, platform, account_name, data_status |
| Post | post_id, channel_id, title, data_status |
| Metric | metric_id, post_id, collected_at, data_status |
| PostWindowMetric | window_metric_id, post_id, window, collected_at, data_status |
| ChannelSnapshot | snapshot_id, channel_id, period_start, period_end, collected_at, data_status |
| DonationSource | donation_record_id, channel_id, period_start, period_end, entry_point, data_status |
| Topic | topic_id, topic_title, evidence_case_ids, recommendation_reason, limitations, review_status, data_status |
| Plan | plan_id, channel_id, plan_title, status, data_status |

## 3. 文件 SHA256（完整，实测 2026-12-07）

### Schemas
| 文件 | SHA256 |
|---|---|
| case.schema.json | `20574e4b51155c4c14c078da42aff6750793d397cabe16b991996980ec447eed` |
| channel.schema.json | `4d68e61ba47979d5cbfc792623a79ee6f87262217b5318f1fe29e726a59b60ef` |
| channel_snapshot.schema.json | `1dfd4e930ea4d0740905d03d75ee2aba1935a65ae90dd89ed73e5728d418794f` |
| donation_source.schema.json | `8137fd0ebdde20a5aeadcef048f7562e88fb83c611f5b0e6fdc294b99fcc594a` |
| metric.schema.json | `b2b02a11dfc593cbdb03a54c253ec5dbed8e63a8aeaa37e9741ecaabab970f7a` |
| plan.schema.json | `6ae6b2bc8d7726143ffce5674e5a5123dab95718680c3e31bdd1a87a71710d17` |
| post.schema.json | `d1f8d77af728f053e184ca7cfb1b517c7f313e9ea3b7d842aad8450d9bc5dd62` |
| post_window_metric.schema.json | `683d4ae26d0a981e655179d88f8856f6c2420486357661226f148e566ccb92ce` |
| topic.schema.json | `2b245d047ccf34451933c0d487143582d6c6d5d4fb3dba33ddfa40fbc146be6e` |

### Templates（导入模板）
| 文件 | SHA256 |
|---|---|
| cases.csv | `288b5434a9a569ac4720c9dd77a6ad54fa2420d063fda747389071f18c30bedc` |
| channel_snapshots.csv | `997702939adac46c98cacd0982c9240a88c6835bae75bc095bea53a00605656c` |
| channels.csv | `07994c39842d796047ab2b3410b50ccabd30648d25ec2954595c503e1ba54747` |
| donation_sources.csv | `528f59389fe76cffaba0a65ce5a68ba9c487fa089b7dffc83a1fa07c84623051` |
| metrics.csv | `315a9d50bc2f52d5fdc2308e480a5e3aae19af28e323683b2e9fe8f2f02ee534` |
| plans.csv | `2206aff9e8534dccbe40c56cf72152f5e02c883f7f4f87a14619036561c552e0` |
| post_window_metrics.csv | `56e6670f66fc965f4d08f10db19527d2e74095bcfabfaab3169f37c772077f0d` |
| posts.csv | `1242a183c8830d10393c497f7fc87e23164c24173273afb1c11392c43957cb5b` |
| topics.csv | `28662bcf8058b26de53eff78506e795286bd5c19fe83b8a1495d0a99aeed3672` |

### 核心文档与校验程序
| 文件 | SHA256 |
|---|---|
| CHANGELOG.md | `99bc0baa503065d69ca766817d83e6c7aa4d854d3d6042eb496304b1f3ae715e` |
| README.md | `8dabb5a9c9fafab8df7ddbf85cc0e61513854dc3ec0dd877716122524a4acf4e` |
| data_dictionary.csv | `df41be427b4c4bb0510f2a54fcd26b7e7cc15f44231d6e9e374292ee6b1c87f2` |
| validate_v03.py | `e4be73cb7c8783adcc80c920000727843688de9f651e74b43266fd20b7061caa` |
| validate_examples.py | `f9dfc8c67529ce489e259a07ac940e4185d96c746abc644ea68430292cdbd1ee` |
| validate_real_data.py | `ae1b75f3ab74e8a4eca1606ff7d8abe4fa4219e3913f90f890cc15395924bf70` |

> 校验方式：`sha256sum <文件>`（Git Bash）或 `certutil -hashfile <文件> SHA256`（Windows）。哈希基于 2026-12-07 本地 V0.3 冻结版实测，若正式契约文件变更需重新发布本索引。

## 4. 各人该用哪些对象

| 角色 | 主要对象 | 说明 |
|---|---|---|
| 黄小娟（Web + 运营报告） | Channel / Post / Metric / PostWindowMetric / ChannelSnapshot / Plan | 导入持久化、确定性统计、报告展示；统计数字由程序算，不用模型生成 |
| 李彦颜（选题工作流） | Case / Topic | 获准案例进、选题候选出；C009/C010 未确认前不入模 |
| 张红（人工复核） | Case（授权范围）/ Topic（review_status） | 复核结论走人工，不自动 approved |
| 郭宇（数据/账号） | Channel / Post / Metric / ChannelSnapshot / DonationSource | 后台导出与来源证据，字段缺失登记 |

## 5. 索引维护规则

- 正式契约**优先保持不变**；确需变更由接口负责人（李彦颜）核对授权、记差异/影响/迁移/兼容，确认后统一发布，不覆盖原始交付。
- 本索引与 `field_mapping.md`、`workflow_interface.md`、`contract_validation.md` 同批发布；任一份更新需同步版本号。
- 本索引不替代正式 Schema；有疑问以 `schemas/` 实际文件为准。
