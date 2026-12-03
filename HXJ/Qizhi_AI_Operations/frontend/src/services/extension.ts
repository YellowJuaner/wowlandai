/**
 * 扩展层数据读取（契约建议，待李彦颜确认）。
 * - demo：读取 src/mock/ext/ 的 DEMO 样例，并叠加浏览器本地的审核 / 验证编辑；
 * - real：V0.2 没有这些对象，返回空集合，页面显示“待契约确认 / 待授权数据导入”。
 * 扩展样例里的 12 条 Post 只在 DEMO 模式下并入，不写回 contracts/。
 */
import extPosts from '../mock/ext/posts.json';
import windowMetrics from '../mock/ext/window_metrics.json';
import reviews from '../mock/ext/reviews.json';
import snapshots from '../mock/ext/snapshots.json';
import donations from '../mock/ext/donations.json';
import planReviews from '../mock/ext/plan_reviews.json';
import topicValidations from '../mock/ext/topic_validations.json';
import type { Post } from '../types/contract';
import type { ExtensionData, PlanReview, TopicValidation } from '../types/extension';
import { EMPTY_EXTENSION } from '../types/extension';
import type { DataSource } from './data';

const DEMO_EXT: ExtensionData = {
  windowMetrics: windowMetrics as ExtensionData['windowMetrics'],
  reviews: reviews as ExtensionData['reviews'],
  snapshots: snapshots as ExtensionData['snapshots'],
  planReviews: planReviews as ExtensionData['planReviews'],
  topicValidations: topicValidations as ExtensionData['topicValidations'],
  donations: donations as ExtensionData['donations'],
};

export const DEMO_EXT_POSTS = extPosts as Post[];

const PLAN_REVIEW_KEY = 'qizhi-demo-plan-reviews-v03';
const TOPIC_VALIDATION_KEY = 'qizhi-demo-topic-validations-v03';

function readLocal<T>(key: string, isValid: (v: unknown) => v is T): T[] | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return null;
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.every(isValid) ? parsed : null;
  } catch {
    return null;
  }
}

const isPlanReview = (v: unknown): v is PlanReview => typeof v === 'object' && v !== null && typeof (v as PlanReview).plan_id === 'string' && Array.isArray((v as PlanReview).checklist) && (v as PlanReview).data_status === 'demo';
const isTopicValidation = (v: unknown): v is TopicValidation => typeof v === 'object' && v !== null && typeof (v as TopicValidation).topic_id === 'string' && Array.isArray((v as TopicValidation).validation_post_ids) && (v as TopicValidation).data_status === 'demo';

export function loadExtension(source: DataSource): ExtensionData {
  if (source === 'real') return EMPTY_EXTENSION;
  return {
    ...DEMO_EXT,
    planReviews: readLocal(PLAN_REVIEW_KEY, isPlanReview) ?? DEMO_EXT.planReviews,
    topicValidations: readLocal(TOPIC_VALIDATION_KEY, isTopicValidation) ?? DEMO_EXT.topicValidations,
  };
}

/** 仅 DEMO：保存计划审核状态与检查项。 */
export function savePlanReviews(list: PlanReview[]): void {
  if (!list.every(isPlanReview)) throw new Error('只能保存 DEMO 审核记录');
  window.localStorage.setItem(PLAN_REVIEW_KEY, JSON.stringify(list));
}

/** 仅 DEMO：保存选题验证结论。 */
export function saveTopicValidations(list: TopicValidation[]): void {
  if (!list.every(isTopicValidation)) throw new Error('只能保存 DEMO 验证记录');
  window.localStorage.setItem(TOPIC_VALIDATION_KEY, JSON.stringify(list));
}

export function resetExtensionEdits(): void {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(PLAN_REVIEW_KEY);
  window.localStorage.removeItem(TOPIC_VALIDATION_KEY);
}
