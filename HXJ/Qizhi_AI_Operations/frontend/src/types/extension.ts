/**
 * 前端扩展层类型（契约建议，不是正式契约）。
 *
 * 这些对象和字段借鉴抖音创作者中心的“数据总览 / 作品数据”思路，用于第 2 周原型验证。
 * 正式字段由李彦颜决定；在她确认前，扩展数据只有 DEMO 样例（src/mock/ext/），
 * 真实数据模式下这些集合为空，页面显示“待契约确认”。确认后把对应字段迁入 contracts/ 与 contract.ts。
 *
 * 对应 docs/product_architecture.md 的编号：A1 导入、A2/A3 复盘卡与观察窗口、A4 基线、
 * A5 周看板、A6 发布前检查、A9 选题验证；月捐来源见“月捐结果的可靠取得方式”。
 */
import type { DataStatus, Optional } from './contract';

/** A3：只在发布后固定时点记录，保证同账号作品可比。 */
export type MetricWindow = '24h' | '7d';

/** A2：单条作品在某个观察窗口的指标。所有数值未知时为 null，不填 0。 */
export interface PostWindowMetric {
  window_metric_id: string;
  post_id: string;
  window: MetricWindow;
  collected_at: string;
  views: Optional<number>;
  completion_rate: Optional<number>;      // 0–1，平台口径
  avg_watch_seconds: Optional<number>;
  likes: Optional<number>;
  comments: Optional<number>;
  shares: Optional<number>;
  saves: Optional<number>;
  followers_gained: Optional<number>;
  profile_visits: Optional<number>;
  /** 播放来源占比（0–1），如 { 推荐: 0.62, 关注: 0.18, 搜索: 0.08, 主页: 0.07, 其他: 0.05 }。 */
  traffic_source: Optional<Record<string, number>>;
  /** 非粉丝观看占比（0–1）：判断“破圈”最接近的指标。 */
  non_follower_ratio: Optional<number>;
  import_batch_id: Optional<string>;
  data_status: DataStatus;
}

/** A2：运营人员写的一句话复盘。 */
export interface PostReview {
  post_id: string;
  review_note: string;
  reviewer_role: string;
  reviewed_at: string;
  data_status: DataStatus;
}

/** A5：账号周快照。数值保持平台原口径，不跨平台相加。 */
export interface ChannelSnapshot {
  snapshot_id: string;
  channel_id: string;
  period_start: string;
  period_end: string;
  followers: Optional<number>;
  followers_net: Optional<number>;
  posts_count: Optional<number>;
  views_total: Optional<number>;
  profile_visits: Optional<number>;
  collected_at: string;
  data_status: DataStatus;
}

/** A6：计划审核状态（建议在 Plan.status 基础上扩展）。 */
export type ReviewState = 'draft' | 'pending_review' | 'approved' | 'scheduled' | 'published' | 'cancelled';

export interface PlanReview {
  plan_id: string;
  review_state: ReviewState;
  /** 已完成的检查项编号，对应 CHECKLIST_ITEMS。 */
  checklist: string[];
  reviewer_role: Optional<string>;
  updated_at: string;
  data_status: DataStatus;
}

/** A9：选题假设的验证结论。 */
export type ValidationResult = 'untested' | 'supported' | 'not_supported' | 'inconclusive';

export interface TopicValidation {
  topic_id: string;
  validation_result: ValidationResult;
  validation_post_ids: string[];
  note: string;
  updated_at: string;
  data_status: DataStatus;
}

/**
 * 月捐来源记录：只接受机构月捐管理工具按“渠道专属官方入口”统计的新增人数。
 * 没有这类记录时，不计算转化率，也不从互动推断。
 */
export interface DonationSource {
  donation_record_id: string;
  channel_id: string;
  period_start: string;
  period_end: string;
  /** 渠道专属官方月捐入口的说明（如“抖音主页专属二维码”），不是个人信息。 */
  entry_point: string;
  new_monthly_donors: Optional<number>;
  /** 数据来自哪个系统、谁导出，便于追溯。 */
  source_system: string;
  data_status: DataStatus;
}

/** 扩展层全部集合。 */
export interface ExtensionData {
  windowMetrics: PostWindowMetric[];
  reviews: PostReview[];
  snapshots: ChannelSnapshot[];
  planReviews: PlanReview[];
  topicValidations: TopicValidation[];
  donations: DonationSource[];
}

export const EMPTY_EXTENSION: ExtensionData = {
  windowMetrics: [], reviews: [], snapshots: [], planReviews: [], topicValidations: [], donations: [],
};
