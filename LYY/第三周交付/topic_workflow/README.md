# topic_workflow｜公益 AI 选题工作流（LYY-W3-02）

- 负责人：李彦颜
- 版本：workflow_version `0.1-draft`｜interface_version `0.1-draft`｜contract_version `0.3`
- 日期：2026-12-11
- 运行环境：机构认可的 Coze/扣子环境或经批准的替代方案；**不需要全网爬取、不需要微调**
- 边界：只做选题工作流；不做运营报告工作流、Web 页面、数据库、客观统计计算、案例授权审批、发布

## 1. 它做什么

把"获准案例 + 项目背景 + 目标渠道"作为输入，经授权过滤 → 内容特征分析 → 证据关联 → 候选选题与风险 → 结构化输出校验，产出供人工复核的候选选题。**AI 不自动批准，正式 `review_status` 由获准审核角色（张红）按 V0.3 提交。**

## 2. 调用方式

- 入口：Web 服务端统一调用（黄小娟适配），不在前端直连、不暴露密钥。
- 请求/响应信封见 `workflow_interface.md`：`interface_version / contract_version / request_id / workflow_kind=TOPIC / data_status / payload`。
- 具体请求样例：`topic_request.json`；响应样例：`topic_response.json`；错误样例见 H01 `examples/topic_error_permission_demo.json`。
- 密钥不提交 Git、不写前端代码；工作流 ID/版本在授权范围内共享（见 `workflow_ref.md`）。
- 运营报告摘要 `report_summary` 为**可选**输入，未提供时工作流仍能独立运行。

## 3. 输入要求

- `case_refs` + `permitted_cases[]`：每条带 `model_input_allowed`（来自 H02 `case_use_scope.csv`）。
- `project_context_refs`：项目背景索引；`target_channel_ids`：目标渠道。
- **授权过滤在输入端**：`model_input_allowed=false` 或状态未知的案例（含 C009/C010）直接触发 `PERMISSION_DENIED`，不发送至模型，不能只在输出阶段隐藏或只靠提示词。

## 4. 输出

- 结构化候选（字段见 `topic.schema.json` + H01 `field_mapping.md`）：`topic_id / topic_version_or_ref / evidence_case_ids / recommendation_reason / target_audience(DTO) / recommended_platforms / suggested_format / validation_metrics / risks / limitations / review_status=pending / validation_result=untested / previous_version_ref`。
- `target_audience` 不进正式 Topic 模板，放 H06 附表/DTO。
- H2 改写建新版本（如 `TOPIC_H2_002_v2`），`previous_version_ref` 指向原 `rejected` 记录，不覆盖。

## 5. 文件清单

| 文件 | 内容 |
|---|---|
| README.md | 本说明 |
| workflow_design.md | 节点流程、提示词、过滤、校验、错误分支 |
| workflow_ref.md | 工作流 ID/版本配置与共享边界（导出待授权后补） |
| topic_request.json | 脱敏、标记状态的请求样例 |
| topic_response.json | 映射到正式契约的输出样例 |
| topic_review_candidates.json | H06 供张红复核的候选（含 H2 合规新版本） |
| test_report.md | 测试记录、调用证据、失败处理、阻塞 |

## 6. 当前状态

- **离线验证已完成**（结构校验、授权过滤、状态不越权）；H02 授权清单已到位。
- **真实在线调用待授权**：Coze 环境授权/工作流 ID 未确认前，不声称真实调用；test_report 按"离线验证 + 在线阻塞"如实记录。
