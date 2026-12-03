# 李彦颜首轮交付物（V0.2 预检版）

对应任务单：`02_李_首轮任务与交接单.md`（LYY-01 统一数据接口、LYY-02 最小 AI 验证）。生成日期：2026-11-30。契约版本：V0.2，待 12.01 交接确认。

## 四项提交物对照

| 任务单提交项 | 本目录文件 |
|---|---|
| `contracts/`（数据字典、6 Schema、模板、JSON 样例、README、CHANGELOG） | `contracts/`（含真实样例 `real_data/`） |
| `ai_demo/`、README.md | `ai_demo/`（README、prompt.md、convert_real_data.py） |
| `analysis_results.json` | `analysis_results.json`（3 条选题，H1/H2/H3） |
| `validation_notes.md` | `validation_notes.md` |

附：`handoff.md` 交接记录骨架（按《使用说明》第 4 条，四人通用交接动作）。对黄小娟页面字段需求的 4 项回复已并入 `contracts/CHANGELOG.md` 末尾。

## 校验状态

`contracts/validate_real_data.py` 运行：**15 项全部通过**（DEMO Schema ×6、真实 case/channel Schema、ID 唯一 ×3、证据引用存在、缺失值口径、来源与采集日期）。

## 完成状态

四项提交物全部完成，校验 15 项通过，**无本交付物阻塞项**。

12.01 交接时的共同验收动作（非本交付物未完成项）：黄小娟演示 Web 原型并验证样例读取；张红核对 AI 选题依据；郭宇确认账号台账。按任务单，黄交给李的是"页面字段需求"（已到位并核对，4 项决定回复见 `contracts/CHANGELOG.md`），原型源码是黄交给全员的交付物。

运行与复现步骤见 `ai_demo/README.md` 和 `contracts/README.md`。
