import { z } from 'zod';
import { invalid } from './errors.mjs';

const date = z.iso.date();
const status = z.enum(['pending', 'approved', 'rejected']).default('pending');
export const SourceSchema = z.enum(['demo', 'real', 'institution']);
export const TopicRequestSchema = z.object({
  source: SourceSchema.default('demo'), platforms: z.array(z.string().trim().min(1)).min(1).max(15), user_requirement: z.string().max(2000).optional()
});
export const ReportRequestSchema = z.object({
  source: SourceSchema.default('demo'), account_id: z.string().min(1), platform: z.string().min(1).optional(), period_start: date, period_end: date
}).superRefine((x, ctx) => { if (x.period_start > x.period_end) ctx.addIssue({ code: 'custom', path: ['period_end'], message: '结束日期不能早于开始日期' }); });
export const ReviewRequestSchema = z.object({ action: z.enum(['approve', 'reject']), reviewer: z.string().max(100).optional(), comment: z.string().max(2000).optional() });
export const PaginationSchema = z.object({ page: z.coerce.number().int().min(1).max(10000000).default(1), page_size: z.coerce.number().int().min(1).max(100).default(20), source: SourceSchema.optional() });

export const TopicSchema = z.object({
  topic_id: z.string().min(1), topic_title: z.string().min(1), topic_summary: z.string().min(1), target_audience: z.string().min(1),
  evidence_case_ids: z.array(z.string()), evidence_metric_ids: z.array(z.string()), recommendation_reason: z.string().min(1), recommended_platforms: z.array(z.string().min(1)).min(1),
  suggested_format: z.string().min(1), suggested_hook: z.string().min(1), suggested_cta: z.string().min(1),
  validation_metrics: z.array(z.object({ metric_name: z.string().min(1), target_value: z.number().optional(), measurement_method: z.string().min(1) })),
  limitations: z.array(z.string().trim().min(1)).min(1), confidence: z.enum(['high', 'medium', 'low']), review_status: status, prompt_version: z.string().min(1), model_name: z.string().min(1), created_at: z.string().datetime()
});
export const ReportSchema = z.object({
  report_id: z.string().min(1), report_title: z.string().min(1), account_id: z.string().optional(), platform: z.string().optional(), period_start: z.string(), period_end: z.string(),
  data_status: z.enum(['complete', 'partial', 'insufficient']), executive_summary: z.string().min(1),
  key_findings: z.array(z.object({ finding: z.string().min(1), type: z.enum(['fact', 'calculation', 'inference']), evidence_metric_ids: z.array(z.string()), confidence: z.enum(['high', 'medium', 'low']) })),
  anomalies: z.array(z.object({ description: z.string().min(1), metric_ids: z.array(z.string()), possible_explanations: z.array(z.string()) })),
  recommendations: z.array(z.object({ action: z.string().min(1), reason: z.string().min(1), expected_metric: z.string().min(1), priority: z.enum(['high', 'medium', 'low']) })),
  limitations: z.array(z.string().trim().min(1)).min(1), review_status: status, prompt_version: z.string().min(1), model_name: z.string().min(1), created_at: z.string().datetime()
});

export function parseJson(raw) {
  if (typeof raw !== 'string') throw invalid('模型没有返回文本 JSON');
  const text = raw.trim().replace(/^\`\`\`(?:json)?\s*/i, '').replace(/\s*\`\`\`$/, '');
  let value;
  try { value = JSON.parse(text); } catch { throw invalid('模型返回的 JSON 格式无效', [{ reason: 'invalid_json' }]); }
  if (!value || Array.isArray(value) || typeof value !== 'object') throw invalid('模型须返回一个对象', [{ reason: 'object_required' }]);
  return value;
}

export function validateBusiness(kind, value, context) {
  const caseIds = new Set((context.cases || []).map(x => x.case_id));
  const metricIds = new Set((context.metrics || []).map(x => x.metric_id));
  if (kind === 'topic') {
    if (caseIds.size && !value.evidence_case_ids.length) throw invalid('缺少案例证据', [{ field: 'evidence_case_ids', reason: 'missing_evidence' }]);
    if (!caseIds.size && value.confidence !== 'low') throw invalid('无案例时只能给出低置信度', [{field:'confidence', reason:'low_required'}]);
    const missingCases = value.evidence_case_ids.filter(x => !caseIds.has(x));
    const missingMetrics = value.evidence_metric_ids.filter(x => !metricIds.has(x));
    if (missingCases.length || missingMetrics.length) throw invalid('生成结果引用了不存在的业务 ID', [
      ...(missingCases.length ? [{ field: 'evidence_case_ids', reason: 'unknown_reference' }] : []),
      ...(missingMetrics.length ? [{ field: 'evidence_metric_ids', reason: 'unknown_reference' }] : [])
    ]);
    return value;
  }
  if (!metricIds.size && (value.data_status !== 'insufficient' || value.key_findings.length || value.anomalies.length)) throw invalid('没有可用指标', [{field:'data_status', reason:'insufficient_required'}]);
  if (value.anomalies.some(x => !x.metric_ids.length) || (value.data_status !== 'insufficient' && !value.key_findings.length)) throw invalid('缺少报告证据', [{field:'key_findings/anomalies', reason:'missing_evidence'}]);
  const used = value.key_findings.flatMap(x => x.evidence_metric_ids).concat(value.anomalies.flatMap(x => x.metric_ids));
  const missing = used.filter(x => !metricIds.has(x));
  if (missing.length) throw invalid('报告引用了不存在的指标 ID', [{ field: 'evidence_metric_ids', reason: 'unknown_reference' }]);
  if (value.key_findings.some(x => x.evidence_metric_ids.length === 0)) throw invalid('每条关键发现都必须提供指标证据', [{ field: 'key_findings', reason: 'missing_evidence' }]);
  return value;
}
