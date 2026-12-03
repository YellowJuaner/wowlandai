/**
 * A6 发布前检查清单与 A9 选题验证的常量和规则（纯函数）。
 * 清单条目为建议稿，最终条目和审核人角色由机构确认。
 */
import type { ReviewState, ValidationResult } from '../types/extension';

export const CHECKLIST_ITEMS: { id: string; text: string; required: boolean }[] = [
  { id: 'minor_privacy', text: '未成年人肖像、姓名、学校等信息已获监护人授权，或已打码 / 化名处理', required: true },
  { id: 'facts_checked', text: '金额、物资数量、受益人数等事实已与项目负责人核对', required: true },
  { id: 'official_donation', text: '月捐 / 捐赠入口为机构官方渠道（该账号专属入口）', required: true },
  { id: 'source_cited', text: '引用的案例、数据和素材已注明来源，无未授权他人素材', required: true },
  { id: 'ai_label', text: '如使用 AI 生成内容，已按平台要求标注', required: true },
  { id: 'tags_series', text: '话题、合集 / 系列已选择', required: false },
];

export const REVIEW_STATE_LABEL: Record<ReviewState, string> = {
  draft: '草稿', pending_review: '待审核', approved: '已审核', scheduled: '已排期', published: '已发布', cancelled: '已取消',
};

export const VALIDATION_LABEL: Record<ValidationResult, string> = {
  untested: '未验证', supported: '初步支持', not_supported: '不支持', inconclusive: '证据不足',
};

/** 必填检查项是否全部完成。 */
export function missingRequired(checked: string[]): string[] {
  return CHECKLIST_ITEMS.filter(i => i.required && !checked.includes(i.id)).map(i => i.id);
}

/**
 * 允许的状态流转。进入“已审核”前必须完成全部必填项；
 * “已发布”只能从“已排期”或“已审核”进入（人工在平台发布后回填）。
 */
export function canTransition(from: ReviewState, to: ReviewState, checked: string[]): { ok: boolean; reason?: string } {
  const allowed: Record<ReviewState, ReviewState[]> = {
    draft: ['pending_review', 'cancelled'],
    pending_review: ['draft', 'approved', 'cancelled'],
    approved: ['scheduled', 'published', 'pending_review', 'cancelled'],
    scheduled: ['published', 'approved', 'cancelled'],
    published: [],
    cancelled: ['draft'],
  };
  if (!allowed[from].includes(to)) return { ok: false, reason: `不能从“${REVIEW_STATE_LABEL[from]}”直接改为“${REVIEW_STATE_LABEL[to]}”` };
  if (to === 'approved') {
    const miss = missingRequired(checked);
    if (miss.length) return { ok: false, reason: `还有 ${miss.length} 项必填检查未完成` };
  }
  return { ok: true };
}
