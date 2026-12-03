# 统一数据接口 V0.3（冻结版，2026-12-02）

齐志公益多平台运营工作台数据契约。V0.3 在 V0.2.1 基础上按第二周试点闭环扩展，由李彦颜唯一维护。**已冻结并通知全组用于第二周开发**（原定 12.04 节点提前完成）。评审答复见根目录 `contract_review.md`，累计口径决策见 `cumulative_decision.md`。

冻结前置未到项的处理：郭宇后台字段截图（12.03）与机构月捐入口答复（12.05）到位前，对应字段标注"待核实"、允许为空、不估算；DonationSource 在答复前保持空、不计算转化率。

## 相对 V0.2.1 的变化

| 类别 | 内容 |
|---|---|
| 扩展既有对象 | Plan.status 扩为 6 值 + checklist + reviewer_role；Topic + validation_result/validation_post_ids/validation_note；Post + review_note/series；Case + account_type |
| 新增对象（3 个） | PostWindowMetric（固定窗口指标，含 saves、traffic_source JSON）、ChannelSnapshot（账号周快照）、DonationSource（**条件启用**，仅渠道专属官方入口） |
| 新约定 | 比例字段 0–1（导入 35% → 0.35）；观察窗口仅 24h/7d；未知留空不填 0；不计算转化率、不从互动推断月捐 |

向后兼容：既有字段保持 V0.2.1 定义，V0.2 样例仍通过校验；新增字段均可空。

## 目录

- `data_dictionary.csv`：九类对象字段字典（唯一来源，UTF-8 BOM）
- `schemas/`：九份 JSON Schema（Draft 2020-12）：channel/post/case/metric/topic/plan/post_window_metric/channel_snapshot/donation_source
- `templates/`：九类对象空白 CSV 录入模板
- `examples/`：DEMO 样例（`*_demo.csv` + 同名 JSON），仅开发联调用
- `real_data/`：真实公开数据（V0.2 沿用，15 案例 / 15 账号）
- `validate_examples.py`、`validate_real_data.py`：校验脚本（需 jsonschema>=4.18）

## 使用约定

- CSV UTF-8 带 BOM，列名英文；空单元格=未知，不填 0。JSON 未知值用 null 或省略可选字段。
- 数组/对象在 CSV 中用 JSON 文本（如 evidence_case_ids、traffic_source）。
- ID 同类唯一；外键须指向现存记录。traffic_source 各项 0–1、合计接近 1（软校验提示不阻断）。
- DonationSource 仅当机构为渠道设置专属官方月捐入口且月捐工具按周导出新增人数时填写；无入口不记录、不计算。
- 所有修改由李彦颜统一更新字典、Schema、模板、示例与 CHANGELOG。

## 校验

```bash
python validate_examples.py      # DEMO 样例（含三个新对象）
python validate_real_data.py     # 真实 V0.2 样例与 AI 输出
```
需求：`jsonschema>=4.18`。版本变更见 `CHANGELOG.md`。
