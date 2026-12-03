# LYY｜李彦颜 · 数据契约与最小 AI 验证

负责人：李彦颜。本目录存放首轮统一数据接口（V0.2）与最小 AI 验证交付。

## 内容

`李彦颜_首轮交付物_V0.2/`：

- `contracts/`：数据字典、6 份 JSON Schema、录入模板、DEMO 样例、真实样例 `real_data/`（15 个账号、15 条案例）、README、CHANGELOG。
- `ai_demo/`：最小 AI 验证的提示词、转换脚本与操作说明。
- `analysis_results.json`：3 条选题建议（H1/H2/H3），引用真实案例 ID。
- `validation_notes.md`：校验结果与已知限制。
- `handoff.md`：首轮交接记录骨架。
- `_manifest.json`：飞书下载清单与 SHA256。

## 状态与约定

- `contracts/validate_real_data.py` 校验 15 项全部通过（见 `validation_notes.md`）。
- 本包为 2026-11-30 预检版；12.01 交接确认状态以会议记录补记。
- 仓库根目录 `contracts/` 仍为 V0.1 初始契约，V0.2 修订版在本目录内；V0.3 评审建议见 `HXJ/Qizhi_AI_Operations/docs/contract_proposal_v0.3.md`。
- 真实数据与 DEMO 样例分目录存放；未知指标留空，不填 0。
