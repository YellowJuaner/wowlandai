# topic_workflow｜工作流引用配置（workflow_ref）

- 版本：`0.1-draft`｜2026-12-11
- 说明：按任务书"可合法共享的工作流导出或 ID/版本配置说明"。真实导出文件与工作流 ID 需机构/Coze 环境授权后补，未授权前**不虚构 ID、不提交密钥**。

## 1. 环境

- 目标环境：机构认可的 Coze/扣子环境，或经批准的替代方案。
- 调用入口：Web 服务端统一调用（黄小娟适配层），前端不直连、不暴露密钥。
- 不依赖：全网爬取、大模型微调、运营报告工作流。

## 2. 版本与接口对应

| 项 | 值 |
|---|---|
| workflow_version | `0.1-draft` |
| interface_version | `0.1-draft`（见 H01 workflow_interface.md） |
| contract_version | `0.3`（V0.3 冻结版） |
| workflow_kind | `TOPIC` |
| workflow_id | 待授权后填写（当前不虚构） |
| 共享边界 | ID/版本可在授权范围内共享；密钥、token、内部 URL 不进 Git、不写前端 |

## 3. 配置要点（供重建）

1. 输入节点：`case_refs` + `permitted_cases[]`（含 `model_input_allowed`）+ `project_context_refs` + `target_channel_ids` + 可选 `report_summary`。
2. 过滤节点：按 H02 `case_use_scope.csv` 四类权限判断；`model_input_allowed=false` 或状态未知 → `PERMISSION_DENIED`，输入端终止。
3. 分析节点：提示词见 `workflow_design.md` §3。
4. 校验节点：按 `topic.schema.json` + H01 `field_mapping.md`，检查无禁止案例引用、`review_status=pending`、`validation_result=untested`。
5. 输出节点：信封见 `workflow_interface.md`；错误码见 `workflow_design.md` §4。

## 4. 授权状态

- 当前：**离线验证完成，真实在线调用待授权**（见 test_report.md）。
- 待补：机构/Coze 环境审批 → 填 workflow_id → 导出工作流文件（如可合法共享）→ 单独记录真实调用证据。
- 不得把手写 JSON 或离线 fixture 当作真实模型输出。
