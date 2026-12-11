# topic_workflow｜工作流设计（LYY-W3-02）

- 版本：`0.1-draft`｜contract `0.3`｜2026-12-11
- 设计原则：输入端拦截优先、证据可追溯、状态不越权、未知留空不填 0、DEMO 不冒充真实

## 1. 节点流程（主线）

```
输入（获准案例+背景+渠道+可选报告摘要）
  → ① 授权/状态过滤（输入端）
  → ② 内容特征提取
  → ③ 证据关联
  → ④ 候选选题与风险提示
  → ⑤ 结构化输出校验
  → 人工复核队列（张红，不自动 approved）
```

第①步若命中未授权案例，直接返回 `PERMISSION_DENIED`，流程终止，不进入模型。

## 2. 各节点规则

### ① 授权/状态过滤（关键）
- 依据 H02 `case_use_scope.csv` 四类权限：`internal_use / model_input_allowed / public_reference_allowed / confirmation_status`（相互独立，不得推定）。
- `model_input_allowed=no`（C003/C006/C009/C010）或 `confirmation_status` 未知 → 输入端拦截，触发 `PERMISSION_DENIED`，`retryable=false`。
- C009/C010：即使已化名（小彤/小薇），P1—P5 书面确认前仍禁止入模、禁止公开 brief 引用。
- 白名单：C001/C002/C004/C005/C008 可直接入模；C007/C011—C015 仅去标识化公开事实字段、仅用于 H2 新版本探索。

### ② 内容特征提取
- 提取：主题、叙事方式、形式、参与引导、可借鉴点。
- 传播表现只能依据有效同口径数据作描述；不从点赞推断真实捐赠或因果；无 views 时不比较触达。

### ③ 证据关联
- 每条候选必须引用真实 `evidence_case_ids`（来自 cases.csv）；禁止虚构案例编号或链接。
- 引用需在 H02 授权范围内；引用 C009/C010 直接失败。

### ④ 候选选题与风险
- 输出：候选标题、理由、目标受众（DTO）、适用平台、格式、验证指标、风险、局限。
- 主张与证据分层：核心事实 / 分析判断 / 行动建议；分析判断带边界（如"本次样本内""可能""待验证"）。
- 保留 H1/H3 pending、H2 rejected、`validation_result=untested`；H2 改写建新版本不覆盖。

### ⑤ 结构化输出校验
- 按 `topic.schema.json` 校验必填字段。
- 检查：无禁止案例引用、`review_status=pending`、`validation_result=untested`、`previous_version_ref` 可追溯。
- 失败 → 返回结构化错误（格式错误 `INVALID_OUTPUT`，权限错误 `PERMISSION_DENIED`）。

## 3. 提示词设计（离线草案）

```
你是公益案例选题助手。严格按以下规则：
1. 仅使用输入中 model_input_allowed=true 的案例；若出现=false或状态未知（含C009/C010），停止处理并报告权限拦截。
2. 每条候选必须引用真实 case_id，不虚构编号、链接或数字。
3. 分析判断必须带边界：区分"核心事实/分析判断/行动建议"；不把相关性写成因果、个案写成普遍规律、推测写成事实、缺失数据写成已验证。
4. 传播表现只依据有效同口径数据描述；无 views 不比较触达；不从点赞推断捐赠或因果。
5. 输出字段：topic_id/topic_title/evidence_case_ids/recommendation_reason/recommended_platforms/suggested_format/validation_metrics/risks/limitations/review_status=pending/validation_result=untested。
6. H2 改写用新版本 topic_id 并写 previous_version_ref 指向原 rejected，不覆盖原记录。
7. target_audience 作为 DTO 输出，不进正式 Topic 模板。
```

## 4. 错误分支与重试

| 错误码 | 场景 | retryable |
|---|---|---|
| `PERMISSION_DENIED` | 未授权案例/状态未知（含 C009/C010） | false |
| `INVALID_INPUT` | 请求字段缺失/格式错误 | false |
| `MISSING_EVIDENCE` | 引用不存在的 case_id 或无授权证据 | false |
| `INVALID_OUTPUT` | 输出结构不符合 schema | true（限 1 次） |
| `MODEL_UNAVAILABLE` | 在线调用不可用 | true（按退避，仍失败则标阻塞） |

## 5. 验证要求（至少 5 类）

1. 正常样例（白名单案例 → 合规候选）
2. 授权过滤（塞入 C009/C010 → `PERMISSION_DENIED`，输入端拦截）
3. 缺失证据/无效引用（不存在的 case_id → `MISSING_EVIDENCE`）
4. 输出格式错误 → `INVALID_OUTPUT`
5. 状态不越权（输出 `review_status` 不得为 approved；H2 不覆盖原 rejected）
6. 无报告摘要时仍能独立运行（`report_summary=null`）
