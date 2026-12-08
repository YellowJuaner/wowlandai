# REPORT 运营报告工作流：可搭建节点蓝图、完整提示词与测试矩阵

适用协议：H01 `interface_version: 0.1-draft` / 业务契约 `contract_version: 0.3`  
负责人：黄小娟（仅实现 REPORT；不重写李彦颜的 TOPIC 核心逻辑）  
对应服务端代码：`server/reports.mjs`、`server/workflow-protocol.mjs`、`server/http.mjs`

---

## 1. 扣子接口与服务端适配核对表

依据扣子官方工作流执行接口（`POST https://api.coze.cn/v1/workflow/run`）与 `server/reports.mjs` 实际代码逐项核对：

| 核对项 | 扣子工作流配置要求 | 服务端代码实现（`server/reports.mjs`） | 核对结果 |
|---|---|---|---|
| 请求地址 | `https://api.coze.cn/v1/workflow/run` | 固定硬编码扣子官方地址，禁止动态 URL 注入 | 一致 |
| 鉴权头 | `Authorization: Bearer <PAT>`（仅需 `runWorkflow` 权限） | 读取服务端环境变量 `COZE_TOKEN`，不进前端/日志/Git | 一致 |
| 开始节点入参 | 单一必填字符串变量 `request_json`（类型 `String`） | 请求体：`{ workflow_id, parameters: { request_json: JSON.stringify(envelope) } }` | 一致 |
| 入参内容 | 完整 H01 `REPORT` 请求信封 JSON（含 `interface_version`、`contract_version`、`request_id`、`workflow_kind="REPORT"`、`data_status`、`payload.{report_id, period_start, period_end, channel_ids, facts, data_quality, permitted_context_refs}`） | `reportRequest()` 按 H01 构造，`period_start` 补 `T00:00:00+08:00`，`period_end` 补 `T23:59:59+08:00` | 一致 |
| 结束节点模式 | 选择「返回变量」，定义单一输出变量 `output`（类型 `String`，内容为完整 H01 响应信封 JSON 字符串） | `coze()` 先校验 HTTP `response.ok` 与 `body.code === 0`，再兼容解析 `body.data`（JSON 字符串或对象）中的 `output`（JSON 字符串或对象）或根级信封对象 | 一致（且兼容三种合法嵌套） |
| 响应层级 | 必须返回**完整 H01 响应信封**（`status="ok"`、`error=null`、`payload.{report_id,summary,findings,actions,limitations}`），不能只返回 `payload` | `unwrapReport()` 校验信封版本、`request_id`、`workflow_kind`、`data_status`、`report_id` 全部与请求一致 | 一致 |
| 正文数字约束 | 模型正文禁止出现阿拉伯数字、`%`/`％` 及中文数词字符；具体数值由前端页面直接从 `input.facts` 渲染 | `validateReport()` 强校验 `/\d|[%％]|[零〇一二三四五六七八九十百千万亿两]/` | 一致（提示词已显式避坑） |
| 越权与因果约束 | `findings` 仅允许 `finding_id/statement/fact_ids`；`actions` 仅允许 `action_id/statement/fact_ids/kind/validation_metric_refs` 且 `kind="hypothesis"`；禁止因果/月捐增长/审批断言 | `validateReport()` 逐项白名单检查字段并拦截禁用断言；失败返回 422 且不入库 | 一致 |
| 超时与重试 | 服务端默认 `30000ms` 超时；超时映射 `UPSTREAM_TIMEOUT (retryable: true)` | 服务端**不自动重试付费模型调用**，由人工确认后沿用原 `request_id` 重试 | 一致 |

---

## 2. 扣子工作流逐节点搭建蓝图（共 6 个节点）

```text
[1. 开始节点 Start]
        │ (request_json: String)
        ▼
[2. 代码节点 Code_ValidateInput]  ── 校验信封/权限/非空 facts
        │ (ok: Boolean, error_json: String, normalized_json: String, allowed_fact_ids_json: String)
        ▼
[3. 选择器节点 Branch_InputValid]
   ├── ok == false ──────────────────────────────────────────┐
   │                                                         ▼
   └── ok == true ──► [4. 大模型节点 LLM_ReportExplain]       │
                              │ (raw_output: String)         │
                              ▼                              │
                      [5. 代码节点 Code_ValidateOutput]       │
                              │ (final_json: String)         │
                              ▼                              ▼
                      [6. 结束节点 End]  ── 输出变量: output (String)
```

### 节点 1：开始节点（Start）
- 输入参数：`request_json`，类型 `String`，必填。

### 节点 2：代码节点（`Code_ValidateInput`，JavaScript）
- 输入变量：`request_json` ← `Start.request_json`
- 输出变量：
  - `ok` (`Boolean`)
  - `error_json` (`String`)
  - `normalized_json` (`String`)
  - `allowed_fact_ids_json` (`String`)
- 代码（可直接粘贴进扣子 JS 代码节点）：

```javascript
async function main({ params }) {
  const mkErr = (req, code, message, retryable = false, field_path = null) => JSON.stringify({
    interface_version: req?.interface_version || '0.1-draft',
    contract_version: req?.contract_version || '0.3',
    request_id: req?.request_id || 'UNKNOWN',
    workflow_kind: 'REPORT',
    data_status: ['demo', 'public', 'authorized'].includes(req?.data_status) ? req.data_status : 'demo',
    status: 'error',
    error: { code, message, retryable, field_path },
    payload: null
  });

  let req;
  try {
    req = JSON.parse(params.request_json);
  } catch {
    return { ok: false, error_json: mkErr(null, 'INVALID_INPUT', 'request_json 不是合法 JSON', false, 'request_json'), normalized_json: '', allowed_fact_ids_json: '[]' };
  }

  if (req.interface_version !== '0.1-draft' || req.contract_version !== '0.3' || req.workflow_kind !== 'REPORT' || !req.request_id) {
    return { ok: false, error_json: mkErr(req, 'INVALID_INPUT', 'H01 信封版本、工作流类型或 request_id 无效', false, 'interface_version'), normalized_json: '', allowed_fact_ids_json: '[]' };
  }

  // 机构真实数据模型传输书面许可未落地前，工作流侧同样执行硬拦截（双保险）。
  if (req.data_status !== 'demo') {
    return { ok: false, error_json: mkErr(req, 'PERMISSION_DENIED', '真实数据模型传输许可未确认，当前仅允许 demo 数据测试', false, 'data_status'), normalized_json: '', allowed_fact_ids_json: '[]' };
  }

  const p = req.payload || {};
  if (!p.report_id || !Array.isArray(p.facts) || p.facts.length === 0) {
    return { ok: false, error_json: mkErr(req, 'INSUFFICIENT_DATA', '缺少 report_id 或可用统计事实 facts，无法生成报告', false, 'payload.facts'), normalized_json: '', allowed_fact_ids_json: '[]' };
  }

  const allowedIds = p.facts.map(f => f.fact_id).filter(Boolean);
  return {
    ok: true,
    error_json: '',
    normalized_json: JSON.stringify(req),
    allowed_fact_ids_json: JSON.stringify(allowedIds)
  };
}
```

### 节点 3：选择器节点（`Branch_InputValid`）
- 分支 1：条件 `Code_ValidateInput.ok == true` → 连接 `LLM_ReportExplain`
- 否则（Default）：直接连接 `End`（结束节点取 `Code_ValidateInput.error_json`）

### 节点 4：大模型节点（`LLM_ReportExplain`）
- 建议参数：温度 `0.1`（降低格式漂移），输出格式选 `文本` 或 `JSON`（输出变量 `raw_output`，类型 `String`）。
- 输入变量：`normalized_json` ← `Code_ValidateInput.normalized_json`

#### 完整系统提示词（System Prompt）

```text
你是齐志公益多平台账号运营分析助手。你的唯一任务是基于输入 JSON 中的程序确定性统计事实（payload.facts）与数据质量说明（payload.data_quality），输出结构化解释与待验证运营假设。

【绝对红线】
1. 输入中的 payload.facts 是唯一客观统计来源：不得重算、不得补数、不得引用外部知识扩充机构事实。
2. 缺失数据（value 为 null）不得解释为零；不同平台、不同指标、不同窗口不得混算或跨账号求和；无同口径可比条件时不得比较增长。
3. 严禁推断因果关系、捐款转化或月捐增长；严禁生成宣传文章、文案、短视频脚本；严禁输出任何审核状态（如 review_status、approved）或验证结论（validation_result）。
4. 每条 finding 和 action 必须引用输入中真实存在的 fact_id（放入 fact_ids 数组），禁止编造 fact_id。
5. 所有 action 仅代表待验证假设，kind 必须固定为 "hypothesis"，validation_metric_refs 必须为字符串数组（无对应指标时为空数组 []）。

【正文无数字硬规则（服务端将逐字校验）】
6. summary、findings[].statement、actions[].statement、limitations[] 的自然语言正文中，禁止出现任何阿拉伯数字（0-9）、百分号（% / ％），也禁止出现任何中文数词字符（零、〇、一、二、三、四、五、六、七、八、九、十、百、千、万、亿、两）。
   - 注意避开含上述字符的常见词：不要写“进一步/统一/单一/一般/一致/一定/唯一/两类/十分/零散/24h/7d/C001”，请改写为“后续/同口径/单账号/常规/吻合/多类/明显/稀疏/短期窗口/中期窗口/对应案例”。
   - 具体数字全部由 Web 页面从 facts 表渲染；编号字段（request_id、report_id、finding_id、action_id、fact_ids、interface_version、contract_version）可正常保留原编号。
7. 禁止出现以下未经验证断言用词：导致、证明了、显著提升、月捐增长、月捐转化提升、转化率提升、带来月捐、拉动月捐、已验证有效、批准发布。

【严格输出格式】
仅返回合法 JSON 对象，不要包含 Markdown 代码块（不要 ```json），不要附加前后说明。
必须原样复制输入信封字段，结构如下：
{
  "interface_version": "<原样复制输入 interface_version>",
  "contract_version": "<原样复制输入 contract_version>",
  "request_id": "<原样复制输入 request_id>",
  "workflow_kind": "REPORT",
  "data_status": "<原样复制输入 data_status>",
  "status": "ok",
  "error": null,
  "payload": {
    "report_id": "<原样复制输入 payload.report_id>",
    "summary": "<简短概况，不含数字及中文数词>",
    "findings": [
      {
        "finding_id": "OBS1",
        "statement": "<基于事实的客观描述，不含数字及中文数词>",
        "fact_ids": ["<输入中存在的 fact_id>"]
      }
    ],
    "actions": [
      {
        "action_id": "ACTION1",
        "statement": "<待验证的下一步补采或观察建议，不含数字及中文数词>",
        "fact_ids": ["<输入中存在的 fact_id>"],
        "kind": "hypothesis",
        "validation_metric_refs": []
      }
    ],
    "limitations": [
      "<明确说明样本覆盖、缺失值及月捐归因缺失等局限，不含数字及中文数词>"
    ]
  }
}
```

#### 完整用户提示词（User Prompt）

```text
请严格按系统规则解析以下 H01 REPORT 请求信封 JSON，并直接返回完整 H01 响应信封 JSON（不含 Markdown 标记）：

{{normalized_json}}
```

### 节点 5：代码节点（`Code_ValidateOutput`，JavaScript）
作用：在工作流结束前先做与服务端同口径的复核，若大模型输出违规 JSON、无效 `fact_id`、越权字段或正文含数字，直接转成标准 H01 `INVALID_OUTPUT` 错误信封，避免下游解析异常。
- 输入变量：
  - `normalized_json` ← `Code_ValidateInput.normalized_json`
  - `raw_output` ← `LLM_ReportExplain.raw_output`
- 输出变量：`final_json` (`String`)
- 代码：

```javascript
async function main({ params }) {
  const req = JSON.parse(params.normalized_json);
  const mkErr = (message, field_path = 'payload') => JSON.stringify({
    interface_version: req.interface_version,
    contract_version: req.contract_version,
    request_id: req.request_id,
    workflow_kind: 'REPORT',
    data_status: req.data_status,
    status: 'error',
    error: { code: 'INVALID_OUTPUT', message, retryable: false, field_path },
    payload: null
  });

  const numRe = /\d|[%％]|[零〇一二三四五六七八九十百千万亿两]/;
  const claimRe = /导致|证明了|显著提升|月捐增长|月捐转化提升|转化率提升|带来月捐|拉动月捐|已验证有效|批准发布/;
  let res;
  try {
    const cleaned = String(params.raw_output || '').trim();
    if (cleaned.startsWith('```')) return { final_json: mkErr('模型输出包含 Markdown 围栏，已拒绝') };
    res = JSON.parse(cleaned);
  } catch {
    return { final_json: mkErr('模型未返回合法 JSON') };
  }

  for (const k of ['interface_version', 'contract_version', 'request_id', 'workflow_kind', 'data_status']) {
    if (res[k] !== req[k]) return { final_json: mkErr(`响应信封字段 ${k} 与请求不一致`, k) };
  }
  const p = res.payload;
  const factIds = new Set((req.payload.facts || []).map(f => f.fact_id));
  if (res.status !== 'ok' || res.error !== null || !p || p.report_id !== req.payload.report_id) {
    return { final_json: mkErr('响应状态或 report_id 不一致') };
  }
  if (!Object.keys(p).every(k => ['report_id', 'summary', 'findings', 'actions', 'limitations'].includes(k))) {
    return { final_json: mkErr('payload 包含越界字段') };
  }
  if (typeof p.summary !== 'string' || !p.summary.trim() || numRe.test(p.summary)) {
    return { final_json: mkErr('summary 为空或包含数字/数词', 'payload.summary') };
  }
  if (!Array.isArray(p.limitations) || p.limitations.length === 0 || p.limitations.some(s => typeof s !== 'string' || !s.trim() || numRe.test(s))) {
    return { final_json: mkErr('limitations 缺失或包含数字/数词', 'payload.limitations') };
  }
  const seen = new Set();
  for (const f of (p.findings || [])) {
    if (!Object.keys(f).every(k => ['finding_id', 'statement', 'fact_ids'].includes(k))) return { final_json: mkErr('finding 包含越界字段', 'payload.findings') };
    if (!f.finding_id || seen.has(f.finding_id)) return { final_json: mkErr('finding_id 缺失或重复', 'payload.findings') };
    seen.add(f.finding_id);
    if (!f.statement || numRe.test(f.statement) || !Array.isArray(f.fact_ids) || !f.fact_ids.length || !f.fact_ids.every(id => factIds.has(id))) {
      return { final_json: mkErr('finding 包含无效引用或数字/数词', 'payload.findings') };
    }
  }
  for (const a of (p.actions || [])) {
    if (!Object.keys(a).every(k => ['action_id', 'statement', 'fact_ids', 'kind', 'validation_metric_refs'].includes(k))) return { final_json: mkErr('action 包含越界字段', 'payload.actions') };
    if (!a.action_id || seen.has(a.action_id)) return { final_json: mkErr('action_id 缺失或重复', 'payload.actions') };
    seen.add(a.action_id);
    if (a.kind !== 'hypothesis' || !Array.isArray(a.validation_metric_refs)) return { final_json: mkErr('action 必须标为 hypothesis', 'payload.actions') };
    if (!a.statement || numRe.test(a.statement) || !Array.isArray(a.fact_ids) || !a.fact_ids.length || !a.fact_ids.every(id => factIds.has(id))) {
      return { final_json: mkErr('action 包含无效引用或数字/数词', 'payload.actions') };
    }
  }
  if (claimRe.test(JSON.stringify(p))) return { final_json: mkErr('包含未经验证的因果或增长断言') };
  return { final_json: JSON.stringify(res) };
}
```

### 节点 6：结束节点（End）
- 返回模式：**返回变量**
- 输出变量名：`output`，类型：`String`
- 变量值绑定：
  - 正常分支来自 `Code_ValidateOutput.final_json`
  - 异常分支来自 `Code_ValidateInput.error_json`

---

## 3. 正常与异常测试矩阵（离线自动化 + 上线前手工复测）

| 用例编号 | 类别 | 输入场景 | 预期结果 | 自动化验证位置 |
|---|---|---|---|---|
| R-T01 | 正常 DEMO | 含有效 24h 观测值的 DEMO 区间（含 `post_count` 与 `views` 非空事实），Mock 扣子返回合法 H01 信封 | 200 OK；校验通过并持久化；`output.report_id === id`；导出 H05 摘要 `model_input_allowed=false` | `server/h01.test.mjs` |
| R-T02 | 缺失/不可比窗口 | 周期内有作品或无作品但 7d 窗口全 `null` | `statistics()` 保持 `value: null` 并附 `comparability_reason`；不补 0、不编造增长率 | `server/server.test.mjs` / `server/h01.test.mjs` |
| R-T03 | 权限拦截 | `space="real"` 且 `mode="coze"` | 服务端前置返回 `403 PERMISSION_DENIED`，不发起外部请求，不保存 | `server/server.test.mjs` |
| R-T04 | 虚构数字/百分比 | 模型正文出现阿拉伯数字（`99%`）或中文数词（`百分之九十`） | `422 INVALID_OUTPUT`，拒绝保存 | `server/server.test.mjs` / `server/h01.test.mjs` |
| R-T05 | 无效引用/越界字段 | `fact_ids` 引用不存在的 `F999`；或 `findings`/`actions` 夹带 `review_status: "approved"`；或 `actions[].kind !== "hypothesis"` | `422 INVALID_OUTPUT`，拒绝保存 | `server/h01.test.mjs` |
| R-T06 | 因果/月捐断言 | 模型输出“显著提升”“导致月捐增长” | `422 INVALID_OUTPUT`，拒绝保存 | `server/h01.test.mjs` |
| R-T07 | 嵌套格式兼容 | 扣子 `body.data` 为 JSON 字符串（含字符串 `output` / 对象 `output` / 根对象）或异常非 JSON / Markdown 围栏 | 合法嵌套均成功解包；非 JSON 与 Markdown 围栏稳定返回 `422 INVALID_OUTPUT` | `server/h01.test.mjs` |
| R-T08 | 超时/不可用/幂等冲突 | 模拟 `TimeoutError`、HTTP 504、缺少 token/ID、同一 `request_id` 对应不同日期区间 | 分别返回 `503 UPSTREAM_TIMEOUT (retryable:true)`、`503 UPSTREAM_UNAVAILABLE`、`409 CONFLICT`，失败均不入库 | `server/server.test.mjs` / `server/h01.test.mjs` |

---

## 4. 错误码处理规范

| 错误码 | HTTP 状态 | 是否保存 | 是否自动重试 | 处理要求 |
|---|---|---|---|---|
| `INVALID_INPUT` | 400 / 422 | 否 | 否 | 检查日期、账号编号或字段格式 |
| `PERMISSION_DENIED` | 403 | 否 | 否 | 补齐书面授权或使用 DEMO，严禁外发未获准数据 |
| `INSUFFICIENT_DATA` | 422 | 否 | 否 | 当前范围无可用统计事实，不调用模型 |
| `INVALID_OUTPUT` | 422 | 否 | 否 | 拒绝入库并展示脱敏原因，排查提示词或节点输出 |
| `UPSTREAM_TIMEOUT` | 503 | 否 | 否（仅允许人工确认后沿用原 `request_id` 重试） | 避免付费模型重复扣费 |
| `UPSTREAM_UNAVAILABLE` | 503 | 否 | 否 | 核查工作流是否发布、`COZE_TOKEN` 及 `runWorkflow` 权限 |
| `CONFLICT` | 409 | 否 | 否 | 同一 `request_id` 不得复用在不同输入上，请换新 ID |
