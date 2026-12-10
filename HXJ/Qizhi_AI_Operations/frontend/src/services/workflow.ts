/**
 * A6 发布前检查清单与 A9 选题验证的常量和规则（纯函数）。
 * 清单条目为建议稿，最终条目和审核人角色由机构确认。
 */
import type { ReviewState, ValidationResult } from '../types/extension';

export const CHECKLIST_ITEMS: { id: string; text: string; required: boolean }[] = [
  { id: 'minor_privacy', text: '涉及未成年人时，机构书面确认、监护人书面授权（豁免须有机构书面依据）及去标识化均已完成；覆盖画面、声音、姓名、学校、住址、封面、字幕、话题与链接预览，记录确认/授权文件编号；任一无法确认不得发布', required: true },
  { id: 'facts_checked', text: '金额、物资、受益人数与条件、时间地点、机构项目名称及捐赠入口已逐项按书面口径核对并留存依据、版本、日期及核对人；区分计划/承诺与已执行/已发放、累计与单次，无依据不估算', required: true },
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
