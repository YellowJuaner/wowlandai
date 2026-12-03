# 统一数据接口 V0.2（首轮修订预检版，待 12.01 确认）

本目录为齐志公益多平台运营工作台的统一数据契约。V0.2 在 V0.1 基础上纳入真实公开案例与账号台账，契约结构（六类对象、字段、类型、必填项）未变更。提供 JSON Schema（Draft 2020-12）、空白 CSV 模板、DEMO 样例、真实样例与校验脚本。**DEMO 与真实数据分开存放，不得混用。**

## 目录说明

- `data_dictionary.csv`：六类对象字段字典（唯一来源）。
- `schemas/`：六份 JSON Schema（channel/post/case/metric/topic/plan）。
- `templates/`：六类对象空白 CSV 录入模板。
- `examples/`：DEMO 样例（JSON + `*_demo.csv`），仅用于开发与联调，不代表真实数据。
- `real_data/`：真实公开数据（2026-11-30 采集）——`cases.csv` 15 条、`channels.csv` 15 个账号，附同字段 JSON。
- `validate_examples.py`：DEMO 样例校验。
- `validate_real_data.py`：真实样例 + AI 输出校验（Schema、ID 唯一、跨表引用、缺失值口径）。
- `CHANGELOG.md`：版本变更记录。

## 使用方式

- 张红：真实案例见 `real_data/cases.csv`（源自其 `cases.xlsx`）；证据与选题方向见 `case_findings.md`。
- 郭宇：真实账号见 `real_data/channels.csv`（源自其账号台账）；功能取舍见其交付文件。
- 李彦颜：维护本目录；最小 AI 输出 `analysis_results.json` 为 Topic 数组，存放于交付物根目录。
- 黄小娟：前端可读取 `examples/*.json`（DEMO）或 `real_data/*.json`（真实）；页面字段需求待补，接口变化由李彦颜同步。

## 共同约定

- CSV UTF-8（带 BOM 便于 Excel/飞书导入），列名英文；空单元格表示未知，不能以 0 代替。JSON 未知值使用 null 或省略可选字段。数组在 CSV 中用 JSON 数组文本。
- ID 同类唯一；Post.channel_id、Metric.post_id、Topic.evidence_case_ids、Plan.channel_id / topic_id / post_id 必须引用已有记录。不能只做单条 Schema 校验而忽略跨表关联。
- 真实案例须保留 `source_url` 与 `collected_at`；日期采用 ISO 8601（如 `2026-11-30T00:00:00`）。各平台指标保持原始口径，不擅自合并。真实、公开、演示分开标记；仅获准数据可上传相应 AI 平台。
- 收藏数当前无独立字段，记在 `features`；详见 `validation_notes.md` 的处理决定。
- 建议后续 API 按 `/api/v1/channels`、`/posts`、`/cases`、`/topics`、`/plans` 命名；此处不是正式 OpenAPI 规格。

## 校验

```bash
python validate_examples.py      # DEMO 样例
python validate_real_data.py     # 真实样例 + AI 输出（需 jsonschema）
```
本次运行：15 项全部通过。版本变更见 `CHANGELOG.md`，校验详情见交付物根目录 `validation_notes.md`。
