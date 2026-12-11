import { randomUUID } from 'node:crypto';
import { requireValue, AppError } from './store.mjs';
import { reportRequest, unwrapReport } from './workflow-protocol.mjs';
import { runDirectReportWorkflow } from './report-workflow.mjs';

import {hasUnverifiedNumericText} from './report-text.mjs';
const UNVERIFIED_CLAIM = /导致|证明了|显著提升|月捐增长|月捐转化提升|转化率提升|带来月捐|拉动月捐|已验证有效|批准发布/;
const FINDING_KEYS = new Set(['finding_id', 'statement', 'fact_ids']);
const ACTION_KEYS = new Set(['action_id', 'statement', 'fact_ids', 'kind', 'validation_metric_refs']);

export function statistics(data, { start, end, channel_ids = [] }) {
  requireValue(typeof start === 'string' && typeof end === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(start) && /^\d{4}-\d{2}-\d{2}$/.test(end) && start <= end && Number.isFinite(Date.parse(end)), 'INVALID_INPUT', '请选择有效起止日期');
  requireValue([start, end].every(v => Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v), 'INVALID_INPUT', '日期不存在');
  requireValue(Array.isArray(channel_ids) && channel_ids.every(id => data.channels.some(c => c.channel_id === id)), 'INVALID_INPUT', '账号编号无效');
  const inPeriod = v => typeof v === 'string' && v.slice(0, 10) >= start && v.slice(0, 10) <= end;
  const channels = data.channels.filter(c => !channel_ids.length || channel_ids.includes(c.channel_id));
  const facts = [];
  const add = (channel_id, metric_key, window, value, unit, rows, comparability_reason = null) => {
    const fact = { fact_id: `F${facts.length + 1}`, channel_id, metric_key, window, value, unit, sample_count: rows.length, source_refs: rows };
    if (comparability_reason) fact.comparability_reason = comparability_reason;
    facts.push(fact);
  };
  for (const c of channels) {
    const posts = data.posts.filter(p => p.channel_id === c.channel_id && inPeriod(p.publish_time));
    add(c.channel_id, 'post_count', 'period', posts.length, 'posts', posts.map(p => `posts:${p.post_id}`));
    for (const window of ['24h', '7d']) for (const key of ['views', 'likes', 'comments', 'shares', 'saves']) {
      const observations = data.window_metrics.filter(m => posts.some(p => p.post_id === m.post_id) && m.window === window && typeof m[key] === 'number');
      add(
        c.channel_id,
        key,
        window,
        observations.length ? observations.reduce((s, m) => s + m[key], 0) : null,
        'count',
        observations.map(m => `window_metrics:${m.window_metric_id}`),
        observations.length ? null : '周期内缺少同窗口观测记录，不可比较'
      );
    }
  }
  return {
    period_start: start,
    period_end: end,
    channel_ids: channels.map(c => c.channel_id),
    facts,
    data_quality: [
      '作品按发布时间筛选；窗口指标分别统计，未知保持 null。',
      '无可靠月捐归因，不计算转化率；不使用累计指标替代窗口值。',
      '已导入作品记录覆盖有限，不能据此判断账号实际发布情况。',
    ],
  };
}

export function validateReport(output, input) {
  requireValue(output && typeof output === 'object' && !Array.isArray(output), 'INVALID_OUTPUT', '报告结构无效', 422);
  requireValue(typeof output.summary === 'string' && output.summary.trim().length > 0 && output.summary.length <= 5000 && Array.isArray(output.findings) && Array.isArray(output.actions) && Array.isArray(output.limitations), 'INVALID_OUTPUT', '报告结构无效', 422);
  const ids = new Set(input.facts.map(f => f.fact_id));
  requireValue(typeof output.report_id === 'string' && output.report_id.trim().length > 0, 'INVALID_OUTPUT', 'H01 report_id 缺失', 422);
  requireValue(Object.keys(output).every(k => ['summary', 'findings', 'actions', 'limitations', 'report_id'].includes(k)) && output.findings.length <= 200 && output.actions.length <= 30 && output.limitations.length > 0 && output.limitations.length <= 50, 'INVALID_OUTPUT', '报告包含越界字段、缺少局限或条目过多', 422);
  const itemIds = new Set();
  for (const item of output.findings) {
    requireValue(item && typeof item === 'object' && !Array.isArray(item) && Object.keys(item).every(k => FINDING_KEYS.has(k)), 'INVALID_OUTPUT', '发现条目包含越界字段', 422);
    requireValue(typeof item.finding_id === 'string' && item.finding_id.trim().length > 0 && !itemIds.has(item.finding_id), 'INVALID_OUTPUT', 'H01 发现或行动编号缺失/重复', 422);
    itemIds.add(item.finding_id);
    // Numeric values are rendered by the UI from facts; model prose must contain no digits or percentages.
    requireValue(typeof item.statement === 'string' && item.statement.trim().length > 0 && !hasUnverifiedNumericText(item.statement) && Array.isArray(item.fact_ids) && item.fact_ids.length > 0 && item.fact_ids.every(id => ids.has(id)), 'INVALID_OUTPUT', '报告存在无效证据或未经核对的文字数字', 422);
  }
  for (const item of output.actions) {
    requireValue(item && typeof item === 'object' && !Array.isArray(item) && Object.keys(item).every(k => ACTION_KEYS.has(k)), 'INVALID_OUTPUT', '行动建议包含越界字段', 422);
    requireValue(typeof item.action_id === 'string' && item.action_id.trim().length > 0 && !itemIds.has(item.action_id), 'INVALID_OUTPUT', 'H01 发现或行动编号缺失/重复', 422);
    itemIds.add(item.action_id);
    requireValue(typeof item.statement === 'string' && item.statement.trim().length > 0 && !hasUnverifiedNumericText(item.statement) && Array.isArray(item.fact_ids) && item.fact_ids.length > 0 && item.fact_ids.every(id => ids.has(id)), 'INVALID_OUTPUT', '报告存在无效证据或未经核对的文字数字', 422);
    requireValue(item.kind === 'hypothesis' && Array.isArray(item.validation_metric_refs) && item.validation_metric_refs.every(x => typeof x === 'string' && x.trim().length > 0), 'INVALID_OUTPUT', '行动建议必须标为 hypothesis 且验证指标格式合法', 422);
  }
  requireValue(!hasUnverifiedNumericText(output.summary) && output.limitations.every(x => typeof x === 'string' && x.trim().length > 0 && !hasUnverifiedNumericText(x)), 'INVALID_OUTPUT', '模型摘要或局限不得生成数字', 422);
  requireValue(!UNVERIFIED_CLAIM.test(JSON.stringify(output)), 'INVALID_OUTPUT', '报告包含未经验证的因果、增长或越权断言', 422);
  return output;
}

export function buildReportSummary(report) {
  const dataStatus = report.workflow_request?.data_status ?? (report.space === 'demo' ? 'demo' : 'public');
  return {
    report_id: report.id,
    data_status: dataStatus,
    period_start: report.workflow_request?.payload?.period_start ?? `${report.input.period_start}T00:00:00+08:00`,
    period_end: report.workflow_request?.payload?.period_end ?? `${report.input.period_end}T23:59:59+08:00`,
    fact_refs: report.input.facts.map(f => f.fact_id),
    supported_findings: report.mode === 'offline' ? [] : report.output.findings.map(f => ({ finding_id: f.finding_id, statement: f.statement, fact_ids: f.fact_ids })),
    limitations: report.mode === 'offline'
      ? ['离线DEMO摘要，未调用AI，不作为真实运营结论', ...report.output.limitations]
      : [...report.output.limitations],
    model_input_allowed: false,
  };
}

export async function coze(kind, payload, config, fetcher = fetch) {
  const workflow = kind === 'REPORT' ? config.reportId : config.topicId;
  requireValue(config.token && workflow, 'UPSTREAM_UNAVAILABLE', '扣子工作流或权限尚未配置', 503, { retryable: false });
  const timeoutMs = Number.isInteger(config.timeoutMs) && config.timeoutMs > 0 ? config.timeoutMs : 30000;
  let response;
  try {
    response = await fetcher('https://api.coze.cn/v1/workflow/run', {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ workflow_id: workflow, parameters: { request_json: JSON.stringify(payload) } }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    const timeout = ['TimeoutError', 'AbortError'].includes(error?.name);
    throw new AppError(timeout ? 'UPSTREAM_TIMEOUT' : 'UPSTREAM_UNAVAILABLE', timeout ? '工作流超时，未保存结果' : '工作流请求失败，未保存结果', 503, { retryable: timeout });
  }
  if (!response.ok) {
    const timeout = [408, 504].includes(response.status);
    throw new AppError(timeout ? 'UPSTREAM_TIMEOUT' : 'UPSTREAM_UNAVAILABLE', timeout ? '工作流网关超时，未保存结果' : '工作流服务返回失败', 503, { retryable: timeout, upstream_status: response.status });
  }
  let body;
  try { body = await response.json(); }
  catch { throw new AppError('INVALID_OUTPUT', '工作流响应不是合法 JSON', 422, { retryable: false }); }
  requireValue(body && body.code === 0, 'UPSTREAM_UNAVAILABLE', '工作流执行失败', 503, { retryable: false, upstream_code: typeof body?.code === 'number' ? body.code : null });
  try {
    const parsed = typeof body.data === 'string' ? JSON.parse(body.data) : body.data;
    requireValue(parsed && typeof parsed === 'object' && !Array.isArray(parsed), 'INVALID_OUTPUT', '工作流未返回合法 JSON', 422);
    const extracted = 'output' in parsed
      ? (typeof parsed.output === 'string' ? JSON.parse(parsed.output) : parsed.output)
      : parsed;
    requireValue(extracted && typeof extracted === 'object' && !Array.isArray(extracted), 'INVALID_OUTPUT', '工作流未返回合法 JSON', 422);
    return extracted;
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError('INVALID_OUTPUT', '工作流未返回合法 JSON', 422, { retryable: false });
  }
}

export async function createReport(store, request, config = {}) {
  const { space, mode = 'offline', request_id } = request;
  requireValue(['offline', 'direct', 'coze'].includes(mode) && typeof request_id === 'string' && request_id.length > 0 && request_id.length < 150, 'INVALID_INPUT', '模式或请求编号无效');
  const fingerprint = JSON.stringify({ ...request, request_id: undefined });
  const previous = store.db.prepare('SELECT body FROM reports WHERE space=? AND id=?').get(space, request_id);
  if (previous) {
    const old = JSON.parse(previous.body);
    requireValue(old.fingerprint === fingerprint, 'CONFLICT', '同一请求编号不能用于不同输入', 409);
    return old;
  }
  const data = store.read(space);
  const input = statistics(data, request);
  const used = input.facts.flatMap(f => f.source_refs).map(ref => { const [kind, key] = ref.split(':'); return data[kind]?.find(r => r.post_id === key || r.window_metric_id === key); }).filter(Boolean);
  const states = new Set((used.length ? used : data.channels.filter(c => input.channel_ids.includes(c.channel_id))).map(r => r.data_status));
  requireValue(states.size <= 1, 'DATA_ISOLATION', '报告来源含不同数据状态，请按单一状态整理后生成');
  const dataStatus = states.values().next().value ?? (space === 'demo' ? 'demo' : 'public');
  const id = randomUUID();
  const envelope = reportRequest({ ...input, period_start: `${request.start}T00:00:00+08:00`, period_end: `${request.end}T23:59:59+08:00` }, request_id, dataStatus, id);
  requireValue(mode === 'offline' || space === 'demo', 'PERMISSION_DENIED', '真实数据模型传输许可尚未接入，当前仅允许 DEMO 在线调用', 403);
  if (mode !== 'offline') requireValue(input.facts.length > 0, 'INSUFFICIENT_DATA', '所选范围缺少可用统计事实，未调用模型', 422);
  let workflow_trace = null;
  let provider_meta = { provider: mode === 'coze' ? 'coze' : 'offline', model: null };
  let output;
  if (mode === 'direct') {
    const direct = await runDirectReportWorkflow(envelope, config, config.fetcher ?? fetch, validateReport);
    output = direct.payload; workflow_trace = direct.workflow_trace; provider_meta = direct.provider_meta;
  } else output = mode === 'offline'
    ? {
        report_id: id,
        summary: '离线模板摘要，未调用大模型。',
        findings: input.facts.filter(f => f.value !== null).map((f, i) => ({ finding_id: `OBS${i + 1}`, statement: '已导入记录可用于描述当前覆盖情况。', fact_ids: [f.fact_id] })),
        actions: input.facts.length ? [{ action_id: 'ACTION1', statement: '补齐同口径观察数据后再评估传播表现。', fact_ids: input.facts.slice(0, 1).map(f => f.fact_id), kind: 'hypothesis', validation_metric_refs: [] }] : [],
        limitations: ['离线模板不代表模型调用或运营成效。', '没有可靠月捐归因数据。'],
      }
    : unwrapReport(await coze('REPORT', envelope, config, config.fetcher ?? fetch), envelope);
  validateReport(output, input);
  const report = {
    id,
    request_id,
    fingerprint,
    space,
    mode,
    created_at: new Date().toISOString(),
    input,
    output,
    human_confirmed: false,
    provider_meta,
    workflow_trace,
    workflow_request: envelope,
    workflow_response: { interface_version: envelope.interface_version, contract_version: envelope.contract_version, request_id, workflow_kind: 'REPORT', data_status: envelope.data_status, status: 'ok', error: null, payload: output },
  };
  report.h05_summary = buildReportSummary(report);
  store.db.prepare('INSERT INTO reports VALUES(?,?,?)').run(space, request_id, JSON.stringify(report));
  return report;
}
