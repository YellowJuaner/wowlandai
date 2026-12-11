import { requireValue, AppError } from './store.mjs';
import { INTERFACE_VERSION, unwrapReport } from './workflow-protocol.mjs';
import {unverifiedNumerals} from './report-text.mjs';

/**
 * Built-in, Coze-independent REPORT workflow (6 nodes) driven by any OpenAI-compatible
 * Chat Completions endpoint (DeepSeek / Qwen / Doubao / Zhipu / OpenAI / local Ollama).
 * Nodes: Start -> ValidateInput -> BranchInputValid -> LLM_ReportExplain -> ValidateOutput -> End.
 */
export const REPORT_SYSTEM_PROMPT = `你是齐志公益多平台账号运营分析助手。你的唯一任务是基于输入 JSON 中的程序确定性统计事实（payload.facts）与数据质量说明（payload.data_quality），输出结构化解释与待验证运营假设。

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
仅返回合法 JSON 对象，不要包含 Markdown 代码块（不要 \`\`\`json），不要附加前后说明。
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
      { "finding_id": "OBS1", "statement": "<基于事实的客观描述>", "fact_ids": ["<输入中存在的 fact_id>"] }
    ],
    "actions": [
      { "action_id": "ACTION1", "statement": "<待验证的下一步补采或观察建议>", "fact_ids": ["<输入中存在的 fact_id>"], "kind": "hypothesis", "validation_metric_refs": [] }
    ],
    "limitations": ["<明确说明样本覆盖、缺失值及月捐归因缺失等局限>"]
  }
}`;

const PRIVATE_HOST = /^(0\.0\.0\.0|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/;

function parseUrl(rawUrl) {
  try { return new URL(rawUrl); } catch { return null; }
}

export function isLocalLlmBaseUrl(rawUrl) {
  const u = typeof rawUrl === 'string' ? parseUrl(rawUrl) : null;
  return !!u && ['http:', 'https:'].includes(u.protocol) && ['127.0.0.1', 'localhost'].includes(u.hostname);
}

export function isSafeLlmBaseUrl(rawUrl) {
  const u = typeof rawUrl === 'string' ? parseUrl(rawUrl) : null;
  if (!u) return false;
  if (isLocalLlmBaseUrl(rawUrl)) return true;
  return u.protocol === 'https:' && !PRIVATE_HOST.test(u.hostname);
}

export function isDirectLlmConfigured(config = {}) {
  return typeof config.llmBaseUrl === 'string' && isSafeLlmBaseUrl(config.llmBaseUrl)
    && typeof config.llmModel === 'string' && config.llmModel.trim().length > 0
    && (isLocalLlmBaseUrl(config.llmBaseUrl) || (typeof config.llmApiKey === 'string' && config.llmApiKey.trim().length > 0));
}

export function buildChatCompletionsUrl(rawUrl) {
  const base = String(rawUrl).replace(/\/+$/, '');
  return base.endsWith('/chat/completions') ? base : `${base}/chat/completions`;
}

export async function runDirectReportWorkflow(envelope, config = {}, fetcher = fetch, validateOutput = null, strategy = null) {
  const trace = [];
  let attempts = 0;
  const step = async (node, detail, fn) => {
    const started = Date.now();
    try {
      const result = await fn();
      trace.push({ node, status: 'ok', duration_ms: Date.now() - started, detail });
      return result;
    } catch (error) {
      trace.push({ node, status: 'error', duration_ms: Date.now() - started, detail: error instanceof AppError ? error.code : 'ERROR' });
      throw error;
    }
  };

  await step('Start', `request_id=${envelope?.request_id ?? ''}; report_id=${envelope?.payload?.report_id ?? ''}; fact_count=${Array.isArray(envelope?.payload?.facts) ? envelope.payload.facts.length : 0}`, async () => {});

  await step('ValidateInput', '信封版本、数据状态与 facts 校验', async () => {
    if(strategy){strategy.validateInput(envelope);return;}
    requireValue(envelope && envelope.interface_version === INTERFACE_VERSION && envelope.contract_version === '0.3' && envelope.workflow_kind === 'REPORT' && typeof envelope.request_id === 'string' && envelope.request_id.length > 0, 'INVALID_INPUT', 'H01 信封版本、工作流类型或 request_id 无效');
    requireValue(envelope.data_status === 'demo', 'PERMISSION_DENIED', '真实数据模型传输许可未确认，直连工作流仅允许 demo 数据', 403);
    requireValue(envelope.payload && typeof envelope.payload.report_id === 'string' && envelope.payload.report_id.length > 0, 'INVALID_INPUT', '缺少 report_id');
    requireValue(Array.isArray(envelope.payload.facts) && envelope.payload.facts.length > 0, 'INSUFFICIENT_DATA', '缺少可用统计事实，未调用模型', 422);
  });

  await step('BranchInputValid', '输入合法，进入大模型节点', async () => {});

  const parsed = await step(strategy?.node ?? 'LLM_ReportExplain', `model=${typeof config.llmModel === 'string' ? config.llmModel.trim() : ''}`, async () => {
    requireValue(typeof config.llmBaseUrl !== 'string' || isSafeLlmBaseUrl(config.llmBaseUrl), 'UPSTREAM_UNAVAILABLE', 'LLM_BASE_URL 不安全（外部地址须为 https 且不得为内网地址）', 503, { retryable: false });
    requireValue(isDirectLlmConfigured(config), 'UPSTREAM_UNAVAILABLE', '本机直连 AI 工作流尚未配置（请在 server/.env 配置 LLM_BASE_URL、LLM_MODEL 及所需 LLM_API_KEY）', 503, { retryable: false });
    const timeoutMs = Number.isInteger(config.timeoutMs) && config.timeoutMs > 0 ? config.timeoutMs : 45000;
    const body = {
      model: config.llmModel.trim(),
      temperature: 0.1,
      messages: [{ role: 'system', content: strategy?.prompt ?? REPORT_SYSTEM_PROMPT }, { role: 'user', content: JSON.stringify(envelope) }],
    };
    if (config.llmJsonMode !== false) body.response_format = { type: 'json_object' };
    const headers = { 'Content-Type': 'application/json' };
    if (typeof config.llmApiKey === 'string' && config.llmApiKey.trim()) headers.Authorization = `Bearer ${config.llmApiKey.trim()}`;
    // One correction at most, within the SAME total timeout budget. No network/auth retry.
    const deadline = Date.now() + timeoutMs;
    for (let attempt = 0; attempt < 2; attempt++) {
      attempts++;
      let response;
      const remaining = deadline - Date.now();
      if (remaining <= 0) throw new AppError('UPSTREAM_TIMEOUT', '模型调用超时，未保存结果', 503, { retryable: true });
      try {
        response = await fetcher(buildChatCompletionsUrl(config.llmBaseUrl), { method: 'POST', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(remaining) });
      } catch (error) {
        const timeout = ['TimeoutError', 'AbortError'].includes(error?.name);
        throw new AppError(timeout ? 'UPSTREAM_TIMEOUT' : 'UPSTREAM_UNAVAILABLE', timeout ? '模型调用超时，未保存结果' : '模型请求失败，请检查接口地址与网络，未保存结果', 503, { retryable: timeout });
      }
      if (!response.ok) {
        const timeout = [408, 504].includes(response.status);
        const messages = {400:'模型接口拒绝请求，请核对模型名称或 JSON 模式兼容性',401:'模型接口鉴权失败，请核对已保存的 API Key',403:'模型接口拒绝访问，请核对密钥与模型调用权限',404:'模型接口或模型不存在，请核对 Base URL 与模型名称',429:'模型接口限流或额度不足，请检查账号余额与调用限制'};
        throw new AppError(timeout ? 'UPSTREAM_TIMEOUT' : 'UPSTREAM_UNAVAILABLE', timeout ? '模型网关超时，未保存结果' : (messages[response.status] ?? '模型服务返回失败'), 503, { retryable: timeout, upstream_status: response.status });
      }
      let content = '', out;
      try {
        let data;
        try { data = await response.json(); } catch { throw new AppError('INVALID_OUTPUT', '模型响应不是合法 JSON', 422, { retryable: false }); }
        content = data?.choices?.[0]?.message?.content;
        requireValue(typeof content === 'string' && content.trim().length > 0, 'INVALID_OUTPUT', '模型响应缺少内容', 422);
        const text = content.trim();
        requireValue(!text.startsWith('```'), 'INVALID_OUTPUT', '模型输出包含 Markdown 围栏，已拒绝', 422);
        try { out = JSON.parse(text); } catch { throw new AppError('INVALID_OUTPUT', '模型未返回合法 JSON', 422, { retryable: false }); }
        const candidate = strategy ? strategy.unwrap(out,envelope) : unwrapReport(out,envelope);
        if (validateOutput) validateOutput(candidate,envelope.payload);
        return out;
      } catch (error) {
        if (!(error instanceof AppError) || error.code !== 'INVALID_OUTPUT' || attempt > 0) throw error;
        let hints = '';
        if (!strategy && out?.payload) {
          const p = out.payload;
          const texts = [['summary',p.summary],...(Array.isArray(p.findings)?p.findings.map((f,i)=>['findings.'+i,f?.statement]):[]),...(Array.isArray(p.actions)?p.actions.map((f,i)=>['actions.'+i,f?.statement]):[]),...(Array.isArray(p.limitations)?p.limitations.map((v,i)=>['limitations.'+i,v]):[])];
          hints = texts.filter(([,v])=>typeof v==='string').flatMap(([path,v])=>{const chars=unverifiedNumerals(v);return chars.length?[path+'含禁用数字或数词字符：'+[...new Set(chars)].join('、')]:[];}).join('；');
        }
        body.messages.push({role:'assistant',content:typeof content==='string'?content.slice(0,60000):''});
        body.messages.push({role:'user',content:'上个响应未通过校验：'+error.message+'。'+hints+'。请仅根据原输入纠正并重新输出完整 H01 JSON 信封，保持所有关联编号不变，不要说明修复过程。'+(strategy?'选题只引用输入中存在的案例和目标账号，保持风险与局限。':'报告正文不要出现任何数字、百分号或中文数词；用“后续、缺少观测、记录覆盖有限”等措辞，具体数值只由系统证据表展示。')+'不得新增事实或批准发布。'});
      }
    }
    throw new AppError('INVALID_OUTPUT','模型输出纠正后仍不符合约定，未保存结果',422);
  });

  const payload = await step('ValidateOutput', '信封关联与引用/数字/越权校验', async () => {
    const p = strategy ? strategy.unwrap(parsed,envelope) : unwrapReport(parsed, envelope);
    if (validateOutput) validateOutput(p, envelope.payload);
    return p;
  });

  trace.push({ node: 'End', status: 'ok', duration_ms: 0, detail: '输出合法，待入库' });
  return { responseEnvelope: parsed, payload, workflow_trace: trace, provider_meta: { provider: 'direct_llm', model: config.llmModel.trim(), attempts } };
}
