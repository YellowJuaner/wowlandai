# H01｜双工作流传输协议（workflow_interface）

- 交接编号：H01（李彦颜 → 全员）｜任务：LYY-W3-01｜版本：`interface_version: 0.1-draft`｜2026-12-08
- 接口负责人：李彦颜（统一发布双方协议）｜REPORT 实现：黄小娟｜TOPIC 实现：李彦颜
- **本协议只规定 Web 服务端与工作流之间的 DTO，不是正式九类业务对象的增删改**。正式对象以 V0.3 契约为唯一依据。
- 依据：`05_统一交接接口与字段清单.md` 第 3 节建议协议；字段映射见 `field_mapping.md`。

## 1. 共用信封

| 字段 | 类型 | 必填 | 语义 |
|---|---|---|---|
| `interface_version` | string | 是 | 本传输协议版本（当前 `0.1-draft`），**不等同** `contract_version` |
| `contract_version` | string | 是 | 正式业务契约版本（当前 `0.3`） |
| `request_id` | string | 是 | 请求关联/幂等标识；重试沿用同一 id |
| `workflow_kind` | string | 是 | `REPORT` 或 `TOPIC` |
| `data_status` | string | 是 | public/authorized/demo，映射至正式定义；DEMO 不进真实统计 |
| `payload` | object | 是 | 各工作流独立输入/输出 |
| `status` | string | 响应必填 | `ok` / `error`（传输状态，**不是审核状态**） |
| `error` | object/null | 响应必填 | `{code, message, retryable, field_path?}`；成功时 null |

## 2. 调用方式

- 调用方：**Web 服务端**（黄小娟统一适配），不在前端直接调工作流、不暴露密钥。
- 工作流平台：Coze/扣子或经批准替代方案；具体调用路径、workflow_id、SDK 以实际授权环境为准，本文件不虚构 URL。
- 密钥：在服务端安全配置管理，不提交 Git、不写前端、不打印到日志。
- 失败：**不写入正式记录**；仅在幂等且 `retryable=true` 时按 `request_id` 有限重试，避免重复保存。
- 返回 JSON 后做 Schema / 引用 / 权限校验；**模型文本不直接成为业务事实**，数字用 `fact_ids` 引用程序原值渲染。
- 两条工作流**独立调用、不循环触发**：REPORT 摘要可选传给 TOPIC，TOPIC 不依赖 REPORT 即可运行。

## 3. REPORT（黄小娟实现）

### 输入（payload）
`report_id`, `period_start`, `period_end`, `channel_ids[]`, `facts[]`, `data_quality[]`, `permitted_context_refs[]`
- `facts[]` 每项：`fact_id`, `channel_id`, `metric_key`, `window`, `value`, `unit`, `sample_count`, `source_refs[]`，可选 `comparison_value` / `denominator` / `comparability_reason`
- **facts 由程序确定性计算**；无数据填 null；比较条件不满足不得填推算值。

### 输出（payload）
`report_id`, `summary`, `findings[]`, `actions[]`, `limitations[]`
- 每条 finding/action 含自身 ID、陈述、`fact_ids[]`；探索性建议标 `kind: hypothesis`，不作实证发现。
- 若模型文本含数字，需匹配对应 fact，无法匹配则拒绝或要求修订；月捐归因缺失时明确"不可评估"。

### 样例
见 `examples/report_request_demo.json`、`report_response_demo.json`（纯 DEMO fixture，**不是真实 AI 调用结果**）。

## 4. TOPIC（李彦颜实现）

### 输入（payload）
`case_refs[]`, `permitted_cases[]`（获准的最少内容/事实/引用）, `project_context_refs[]`, `target_channel_ids[]`, `report_summary`（可选/null）
- `permitted_cases[].model_input_allowed` 由 H02 张红授权清单决定；**输入端拦截**权限未知及 C009/C010 未确认案例，不能只靠提示词。

### 输出（payload）
`candidates[]`，每项：`candidate_ref`, `candidate_version_ref`, `title`, `target_audience`, `target_channel_ids[]`, `suggested_format`, `evidence_case_refs[]`, `reason`, `validation_metric_refs[]`, `risks[]`, `limitations[]`, `review_required`
- 正式 `topic_id`、`review_status`、`validation_result` **由 Web 依正式映射和人工规则写入**，不从模型自带批准状态直接赋值。
- 候选返回后交张红复核（H06）；保留 H2 原 rejected 记录，改写建新版本不覆盖。

### 样例
见 `examples/topic_request_demo.json`、`topic_response_demo.json`；失败样例见 `examples/topic_error_permission_demo.json`。

## 5. 错误码与处理

| 错误码 | 触发 | 处理 | retryable |
|---|---|---|---|
| `INVALID_INPUT` | 缺必填字段/类型错误 | 拒绝，返回字段路径 `field_path` | false |
| `PERMISSION_DENIED` | 授权不足或禁用案例（含 C009/C010 未确认） | 拒绝模型调用，不泄露受限内容 | false |
| `INSUFFICIENT_DATA` | 无可用证据、无法指定比较 | 返回限制或错误；不可伪造 | false |
| `INVALID_OUTPUT` | 格式、引用、数字或状态校验失败 | 拒绝保存，记录脱敏原因 | false |
| `UPSTREAM_TIMEOUT` | 模型服务超时 | 按批准策略有限重试，沿用 request_id | true |
| `UPSTREAM_UNAVAILABLE` | 工作流/授权不可用 | 明确阻塞；可离线 fixture 验证工程 | false |

## 6. 权限与审核边界（硬约束）

- C009/C010 未取得机构书面确认前**不得进入模型输入**，输入端拦截。
- 不得把 `rejected` 选题当可发布项；H1/H3 `pending`、H2 `rejected`、`validation_result=untested` 保留到有实际依据按正式规则更新。
- 选题工作流**不自动把人工状态改成 approved**；AI 与开发者都不擅自批准正式发布。
- 报告不修改选题审核/数据原值；选题不改统计结果。
- 数据可读 / 内部研究 / 发送外部模型 / 公开发布是独立权限，未确认不执行。

## 7. 联调约定（12-11）

- 黄小娟按本协议做 Web 适配层，不改共享契约；李彦颜提供 TOPIC 工作流与协议最终确认。
- 联调核对：数据持久化、报告数字引用、选题证据、审核拦截、跨人接口（H04/H05/H06）。
- 无授权时用离线 fixture 验证工程链路，在线调用/离线模拟/未验证分别记录；不伪造真实调用结果。
