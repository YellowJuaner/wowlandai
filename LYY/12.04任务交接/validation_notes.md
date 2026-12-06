# 接口与 AI 验证记录（李彦颜，第二周更新）

契约版本：V0.3 冻结版｜日期：2026-12-02｜样例：`contracts/real_data/`、`contracts/examples/`｜数据类型：真实公开（public）+ DEMO，分开存放

## 校验结果

| 检查项 | 结果 | 说明 |
|---|---|---|
| 九类 Schema（含新对象） | 通过 | `validate_v03.py` 校验 9 类对象 Schema、ID 唯一、外键引用、比例与窗口约定 |
| traffic_source 约定 | 通过 | 示例各项 0–1、合计≈1；软校验提示不阻断 |
| V0.2 真实样例向后兼容 | 通过 | `validate_real_data.py` 15 项全过；旧样例在新 Schema 下仍合法 |
| DEMO 样例 | 通过 | `validate_examples.py` 6 类通过 |
| 总计 | **31 + 15 + 6 项全过** | V0.3 31 项、真实 15 项、DEMO 6 项 |

校验命令见 `contracts/README.md`；依赖 `jsonschema>=4.18`。

## 最小 AI 验证补强（LYY-W2-06）

按任务要求"保存原始模型输出；再跑一次不预先给出 H1–H3 的提示词，对比两次结果"：

| 项 | 内容 |
|---|---|
| 输入 | 同一批 15 条真实公开案例（`contracts/real_data/cases.json`） |
| 模型 | 单一模型（WorkBuddy 会话模型），两次相同；不比较多模型 |
| 第一次 | 提示词含 H1/H2/H3 与证据方向 → `ai_demo/runs/run1_with_H1H3.json`（= `analysis_results.json`） |
| 第二次 | 提示词不含任何假设或证据编号（`prompt_blind.md`）→ `ai_demo/runs/run2_blind_raw.json`，**原始输出未编辑** |
| 校验 | 两次输出均通过 V0.3 Topic Schema；证据 ID 均真实存在 |
| 对比结论 | 3 条主题高度收敛：1 条证据完全相同（C001/C008），2 条核心证据重合；说明假设更可能来自案例本身而非提示词引导。差异（盲测多取 C006、少取 C011）有信息量。详见 `ai_demo/runs/comparison.md`。 |
| 局限 | 同一模型收敛≠结论正确；高互动案例多为第三方大账号，未控制粉丝量与事件热度；views/reads 全空；互动数不代表月捐增长。需张红逐条复核（ZH-W2-01）。 |

不提交密钥；本流程无需 API Key。

## 字段变更（V0.2.1 → V0.3）

- 扩展：Plan（status 6 值 + checklist + reviewer_role）、Topic（validation 三字段）、Post（review_note + series）、Case（account_type）
- 新增对象：PostWindowMetric（含 saves 收藏量）、ChannelSnapshot、DonationSource（条件启用）
- 约定：比例 0–1、窗口仅 24h/7d、未知留空不填 0、不计算转化率
- 累计口径：见 `cumulative_decision.md`；不改字段结构

## 已知限制与冻结前置

- 郭宇后台字段截图（12.03）未到：导不出的字段标"待核实"、允许为空、不估算。
- 机构月捐专属入口答复（12.05）未到：DonationSource 保持空、不计算。
- `views`/`reads` 全空，无法计算触达/互动率；三条选题缺同账号对照组。
- 利用固定窗口建立同账号基线需至少 10 条作品，预计第 3 周启用。
