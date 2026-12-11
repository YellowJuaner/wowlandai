/**
 * 看板计算（纯函数，无 React 依赖，tests/analytics.test.mjs 直接导入）。
 *
 * 口径约束（AGENTS.md）：
 * - 未知值保持 null，计算时跳过，不当作 0；
 * - 只在同一账号内比较，不跨账号、跨平台相加或比较；
 * - 月捐转化率只用机构月捐工具按渠道专属入口统计的新增人数，不由互动推断。
 */
import type { PostWindowMetric, MetricWindow, ChannelSnapshot, DonationSource } from '../types/extension';

export type Num = number | null | undefined;

export const isNum = (v: Num): v is number => typeof v === 'number' && Number.isFinite(v);

export function median(values: Num[]): number | null {
  const xs = values.filter(isNum).sort((a, b) => a - b);
  if (!xs.length) return null;
  const mid = Math.floor(xs.length / 2);
  return xs.length % 2 ? xs[mid] : (xs[mid - 1] + xs[mid]) / 2;
}

/** 同账号基线至少需要的作品数（A4）。 */
export const BASELINE_MIN_POSTS = 10;
/** 与基线相差 ±20% 以内视为“接近基线”。 */
export const BASELINE_BAND = 0.2;

export type BaselineLevel = 'above' | 'near' | 'below' | 'insufficient' | 'unknown';

export interface BaselineResult {
  level: BaselineLevel;
  value: number | null;
  baseline: number | null;
  /** 参与计算的同账号作品数（不含本条）。 */
  sample: number;
  ratio: number | null;
}

type MetricField = 'views' | 'completion_rate' | 'avg_watch_seconds' | 'likes' | 'comments' | 'shares' | 'saves' | 'followers_gained' | 'profile_visits' | 'non_follower_ratio';

/**
 * 把一条作品某窗口的指标与同账号其他作品同窗口指标的中位数比较。
 * postChannel：post_id → channel_id，用来限定“同账号”。
 */
export function compareToBaseline(
  target: PostWindowMetric,
  all: PostWindowMetric[],
  postChannel: Map<string, string>,
  field: MetricField,
  minPosts = BASELINE_MIN_POSTS,
): BaselineResult {
  const value = target[field] as Num;
  // V0.3 冻结决策：24h 仅展示快照，不用于同账号 7d 基线。
  if(target.window !== '7d') return {level:'insufficient',value:isNum(value)?value:null,baseline:null,sample:0,ratio:null};
  const channel = postChannel.get(target.post_id);
  const peers = all.filter(m => m.window === target.window && m.post_id !== target.post_id && channel !== undefined && postChannel.get(m.post_id) === channel);
  const peerValues = peers.map(m => m[field] as Num).filter(isNum);
  const sample = peerValues.length;
  if (!isNum(value)) return { level: 'unknown', value: null, baseline: null, sample, ratio: null };
  if (sample < minPosts - 1) return { level: 'insufficient', value, baseline: null, sample, ratio: null };
  const baseline = median(peerValues);
  if (!isNum(baseline) || baseline === 0) return { level: 'unknown', value, baseline, sample, ratio: null };
  const ratio = value / baseline;
  const level: BaselineLevel = ratio > 1 + BASELINE_BAND ? 'above' : ratio < 1 - BASELINE_BAND ? 'below' : 'near';
  return { level, value, baseline, sample, ratio };
}

export function windowOf(metrics: PostWindowMetric[], postId: string, window: MetricWindow): PostWindowMetric | undefined {
  return metrics.find(m => m.post_id === postId && m.window === window);
}

export interface WeekSummary {
  current: ChannelSnapshot | null;
  previous: ChannelSnapshot | null;
  /** 本周相对上周的变化；任一端未知时为 null。 */
  delta: Record<'followers_net' | 'posts_count' | 'views_total' | 'profile_visits', number | null>;
}

/** A5：取某账号最近一周和上一周快照。 */
export function weekSummary(snapshots: ChannelSnapshot[], channelId: string): WeekSummary {
  const list = snapshots.filter(s => s.channel_id === channelId).sort((a, b) => a.period_start.localeCompare(b.period_start));
  const current = list.at(-1) ?? null;
  const previous = list.length > 1 ? list[list.length - 2] : null;
  const diff = (k: keyof WeekSummary['delta']) => current && previous && isNum(current[k]) && isNum(previous[k]) ? (current[k] as number) - (previous[k] as number) : null;
  return { current, previous, delta: { followers_net: diff('followers_net'), posts_count: diff('posts_count'), views_total: diff('views_total'), profile_visits: diff('profile_visits') } };
}

export interface ConversionRow {
  period_start: string;
  period_end: string;
  entry_point: string;
  new_monthly_donors: number | null;
  views_total: number | null;
  profile_visits: number | null;
  /** 每千次播放新增月捐人数；分子或分母未知、分母为 0 时为 null。 */
  per_thousand_views: number | null;
  /** 主页访问 → 新增月捐的比例；同上。 */
  per_profile_visit: number | null;
  source_system: string;
}

/**
 * 月捐转化：只把同一账号、同一周期的“渠道专属入口新增月捐人数”和该周期快照放在一起。
 * 找不到对应快照时分母为 null，不估算。
 */
export function donationConversion(donations: DonationSource[], snapshots: ChannelSnapshot[], channelId: string): ConversionRow[] {
  return donations
    .filter(d => d.channel_id === channelId)
    .sort((a, b) => a.period_start.localeCompare(b.period_start))
    .map(d => {
      const snap = snapshots.find(s => s.channel_id === channelId && s.period_start === d.period_start && s.period_end === d.period_end) ?? null;
      const donors = isNum(d.new_monthly_donors) ? d.new_monthly_donors : null;
      const views = snap && isNum(snap.views_total) ? snap.views_total : null;
      const visits = snap && isNum(snap.profile_visits) ? snap.profile_visits : null;
      return {
        period_start: d.period_start,
        period_end: d.period_end,
        entry_point: d.entry_point,
        new_monthly_donors: donors,
        views_total: views,
        profile_visits: visits,
        per_thousand_views: donors !== null && views ? (donors / views) * 1000 : null,
        per_profile_visit: donors !== null && visits ? donors / visits : null,
        source_system: d.source_system,
      };
    });
}

export const fmtPct = (v: Num, digits = 0) => isNum(v) ? `${(v * 100).toFixed(digits)}%` : '暂无数据';
export const fmtNum = (v: Num, digits = 0) => isNum(v) ? v.toLocaleString('zh-CN', { maximumFractionDigits: digits }) : '暂无数据';
export const fmtDelta = (v: Num) => isNum(v) ? `${v > 0 ? '+' : ''}${v.toLocaleString('zh-CN')}` : '—';
