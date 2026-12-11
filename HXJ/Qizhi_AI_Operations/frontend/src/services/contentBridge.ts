/**
 * 内容创作组接口（预留）。
 *
 * 本工作台不生成宣传成品（AGENTS.md）。内容创作由另一组负责，两边通过两个 JSON 对象交接：
 *   1. 出站 ContentBrief：运营侧把“已审核的选题 + 计划 + 证据 + 硬性约束”交给创作组；
 *   2. 入站 ContentDraft：创作组把草稿元数据交回，进入本工作台的发布前检查（A6）。
 * 首版用文件交换（下载 / 上传 JSON）；接口稳定后再按 docs/content_creation_interface.md 的 REST 草案接后端。
 * 字段变更需两组与李彦颜共同确认，并升级 BRIEF_SCHEMA_VERSION。
 */
import type { Case, Plan, Topic } from '../types/contract';
import { CHECKLIST_ITEMS } from './workflow.ts';
import { assertHandoffBrief } from './zhWeek3.ts';
import type {PlanReview} from '../types/extension';

export const BRIEF_SCHEMA_VERSION = 'brief-0.1';

export interface ContentBrief {
  schema_version: typeof BRIEF_SCHEMA_VERSION;
  brief_id: string;
  plan_id: string;
  topic_id: string;
  topic_title: string;
  channel_id: string;
  platform: string | null;
  scheduled_at: string | null;
  suggested_format: string | null;
  recommendation_reason: string;
  /** 只给出处与摘要，不复制他人素材。 */
  evidence: { case_id: string; title: string; source_url: string | null; summary: string | null }[];
  limitations: string;
  validation_metrics: string[];
  /** 创作组必须满足的约束，对应发布前检查清单。 */
  constraints: { id: string; text: string }[];
  /** 发布时必须使用的官方月捐入口说明；空表示待机构提供。 */
  official_donation_entry: string | null;
  created_at: string;
  data_status: 'public' | 'authorized' | 'demo';
}

export type DraftKind = 'video' | 'image_text' | 'article' | 'live_script';

export interface ContentDraft {
  schema_version: typeof BRIEF_SCHEMA_VERSION;
  draft_id: string;
  brief_id: string;
  plan_id: string;
  title: string;
  kind: DraftKind;
  /** 草稿存放位置（创作组网盘 / 飞书链接），本工作台不存素材本体。 */
  asset_url: string | null;
  caption: string | null;
  hashtags: string[];
  /** 创作组自查：已满足的约束 ID。 */
  self_checked: string[];
  /** 是否用到 AI 生成内容；平台要求标注时必须为 true。 */
  ai_generated: boolean;
  submitted_by_role: string;
  submitted_at: string;
  data_status: 'public' | 'authorized' | 'demo';
}

export function buildBrief(plan: Plan, topic: Topic, cases: Case[], platform: string | null, donationEntry: string | null, now = new Date()): ContentBrief {
  if (topic.review_status === 'rejected') throw new Error('选题复核未通过，请改写并重新提交审核。');
  if (topic.data_status !== 'demo' && topic.evidence_case_ids.some(id => ['C009', 'C010'].includes(id))) throw new Error('C009/C010 的机构书面确认尚未取得，暂不能导出创作 brief。');
  if (topic.data_status !== 'demo' || plan.data_status !== 'demo') assertHandoffBrief(topic.topic_id, topic.evidence_case_ids);
  const byId = new Map(cases.map(c => [c.case_id, c]));
  return {
    schema_version: BRIEF_SCHEMA_VERSION,
    brief_id: `BRIEF_${plan.plan_id}`,
    plan_id: plan.plan_id,
    topic_id: topic.topic_id,
    topic_title: topic.topic_title,
    channel_id: plan.channel_id,
    platform,
    scheduled_at: plan.scheduled_at ?? null,
    suggested_format: topic.suggested_format ?? null,
    recommendation_reason: topic.recommendation_reason,
    evidence: topic.evidence_case_ids.map(id => {
      const c = byId.get(id);
      return { case_id: id, title: c?.title ?? '（案例库中不存在）', source_url: c?.source_url ?? null, summary: c?.summary ?? null };
    }),
    limitations: topic.limitations,
    validation_metrics: topic.validation_metrics ?? [],
    constraints: CHECKLIST_ITEMS.map(({ id, text }) => ({ id, text })),
    official_donation_entry: donationEntry,
    created_at: now.toISOString(),
    data_status: plan.data_status,
  };
}

const KINDS: DraftKind[] = ['video', 'image_text', 'article', 'live_script'];

/** A replacement draft invalidates the previous checklist and approval. */
export function reviewAfterDraft(review: PlanReview, updatedAt: string): PlanReview {
  if (!['draft','pending_review','approved'].includes(review.review_state)) throw new Error('该计划已排期、发布或取消，请先按审核流程调整计划状态。');
  return {...review,review_state:'pending_review',checklist:[],reviewer_role:null,updated_at:updatedAt};
}

/** 校验创作组交回的草稿 JSON；返回错误列表，空数组表示通过。 */
export function validateDraft(value: unknown, briefs: Pick<ContentBrief, 'brief_id' | 'plan_id'>[]): string[] {
  const errors: string[] = [];
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return ['草稿应为一个 JSON 对象'];
  const d = value as Record<string, unknown>;
  const str = (k: string, required = true) => {
    const v = d[k];
    if (v === null || v === undefined || v === '') { if (required) errors.push(`缺少 ${k}`); return; }
    if (typeof v !== 'string') errors.push(`${k} 应为字符串`);
  };
  if (d.schema_version !== BRIEF_SCHEMA_VERSION) errors.push(`schema_version 应为 ${BRIEF_SCHEMA_VERSION}`);
  ['draft_id', 'brief_id', 'plan_id', 'title', 'submitted_by_role', 'submitted_at'].forEach(k => str(k));
  ['asset_url', 'caption'].forEach(k => str(k, false));
  if (!KINDS.includes(d.kind as DraftKind)) errors.push(`kind 应为 ${KINDS.join(' / ')}`);
  if (!Array.isArray(d.hashtags) || !d.hashtags.every(x => typeof x === 'string')) errors.push('hashtags 应为字符串数组');
  if (!Array.isArray(d.self_checked) || !d.self_checked.every(x => typeof x === 'string')) errors.push('self_checked 应为字符串数组');
  if (typeof d.ai_generated !== 'boolean') errors.push('ai_generated 应为 true 或 false');
  if (!['public', 'authorized', 'demo'].includes(d.data_status as string)) errors.push('data_status 应为 public / authorized / demo');
  if (typeof d.asset_url === 'string' && d.asset_url && !/^https?:\/\//.test(d.asset_url)) errors.push('asset_url 应为 http(s) 链接');
  const brief = briefs.find(b => b.brief_id === d.brief_id);
  if (typeof d.brief_id === 'string' && !brief) errors.push(`brief_id ${d.brief_id} 不对应任何已创建的简报`);
  if (brief && d.plan_id !== brief.plan_id) errors.push('plan_id 与简报不一致');
  return errors;
}
