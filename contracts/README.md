# 初始建议接口 V0.1（待李彦颜确认）
本目录仅为首轮开发起点，不是机构真实数据或已验证的平台接口。已提供六类对象的 JSON Schema（Draft 2020-12）、空白 CSV 与同字段 DEMO 样例。JSON 文件为记录数组，每条记录按对应 Schema 校验。

## 使用方式
- 郭宇：使用 `templates/channels.csv`，其余 Post、Metric、Plan 模板为后续扩展或首周可选，不要求填写。
- 张红：使用 `templates/cases.csv`，先交 3–5 条，再补足 10–15 条。
- 李彦颜：维护本目录，验证样例，修订字段；最小 AI 输出用 Topic，`analysis_results.json` 为 Topic 数组。
- 黄小娟：读取 `examples/*.json` 开发前端；首周不要求真实 API。

## 共同约定
- CSV UTF-8（带 BOM 便于 Excel/飞书导入），列名英文；空单元格表示未知，不能以 0 代替。JSON 未知值使用 null 或省略可选字段。数组在 CSV 中用 JSON 数组文本。
- ID 全局同类唯一；Post.channel_id、Metric.post_id、Topic.evidence_case_ids、Plan.channel_id / topic_id / post_id 必须引用已有记录，后两项可空。不能只做单条 Schema 校验而忽略跨表关联。
- 真实案例须保留来源链接及采集日期；日期采用 ISO 8601。各平台播放、阅读等指标保持原始口径，不擅自合并。真实、公开、演示数据分开标记；仅获准数据允许用于相应 AI 平台。
- 建议后续 API 按 `/api/v1/channels`、`/posts`、`/cases`、`/topics`、`/plans` 等资源命名。此处不是正式 OpenAPI 规格；首轮只需先统一数据契约。
- 所有修改由李彦颜统一更新 Schema、CSV、示例及 CHANGELOG；12.01 交接确认可用于第二周的版本。

样例校验：`python validate_examples.py`（需安装 jsonschema）。脚本校验随包样例；真实数据导入与校验由负责人进一步验证。
