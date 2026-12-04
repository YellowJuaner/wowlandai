/** Generated from LYY/李彦颜_12.03交付/contracts V0.3; do not edit by hand. */
export type DataStatus = "public" | "authorized" | "demo";
export type Optional<T> = T | null;
export interface Channel {
  channel_id: string;
  platform: string;
  account_name: string;
  profile_url?: string | null;
  content_type?: string | null;
  activity_status?: string | null;
  available_metrics?: string | null;
  pilot_suggestion?: string | null;
  data_status: "public" | "authorized" | "demo";
}
export interface Post {
  post_id: string;
  channel_id: string;
  title: string;
  publish_time?: string | null;
  content_type?: string | null;
  topic?: string | null;
  source_url?: string | null;
  data_status: "public" | "authorized" | "demo";
  review_note?: string | null;
  series?: string | null;
}
export interface Case {
  case_id: string;
  organization: string;
  platform: string;
  title: string;
  source_url?: string | null;
  publish_time?: string | null;
  collected_at?: string | null;
  topic: string;
  content_type: string;
  summary: string;
  views?: number | null;
  reads?: number | null;
  likes?: number | null;
  comments?: number | null;
  shares?: number | null;
  features?: string | null;
  reference_value?: string | null;
  data_status: "public" | "authorized" | "demo";
  account_type?: string | null;
}
export interface Metric {
  metric_id: string;
  post_id: string;
  collected_at: string;
  views?: number | null;
  reads?: number | null;
  likes?: number | null;
  comments?: number | null;
  shares?: number | null;
  source_note?: string | null;
  data_status: "public" | "authorized" | "demo";
}
export interface Topic {
  topic_id: string;
  topic_title: string;
  evidence_case_ids: (string)[];
  recommendation_reason: string;
  recommended_platforms?: (string)[] | null;
  suggested_format?: string | null;
  validation_metrics?: (string)[] | null;
  limitations: string;
  review_status: "pending" | "approved" | "rejected";
  data_status: "public" | "authorized" | "demo";
  validation_result?: string | null;
  validation_post_ids?: (string)[] | null;
  validation_note?: string | null;
}
export interface Plan {
  plan_id: string;
  channel_id: string;
  topic_id?: string | null;
  plan_title: string;
  scheduled_at?: string | null;
  owner_role?: string | null;
  status: "draft" | "pending_review" | "approved" | "scheduled" | "published" | "cancelled";
  post_id?: string | null;
  data_status: "public" | "authorized" | "demo";
  checklist?: (string)[] | null;
  reviewer_role?: string | null;
}
export interface PostWindowMetric {
  window_metric_id: string;
  post_id: string;
  window: "24h" | "7d";
  collected_at: string;
  views?: number | null;
  completion_rate?: number | null;
  avg_watch_seconds?: number | null;
  likes?: number | null;
  comments?: number | null;
  shares?: number | null;
  saves?: number | null;
  followers_gained?: number | null;
  profile_visits?: number | null;
  traffic_source?: Record<string, number> | null;
  non_follower_ratio?: number | null;
  import_batch_id?: string | null;
  data_status: "public" | "authorized" | "demo";
}
export interface ChannelSnapshot {
  snapshot_id: string;
  channel_id: string;
  period_start: string;
  period_end: string;
  followers?: number | null;
  followers_net?: number | null;
  posts_count?: number | null;
  views_total?: number | null;
  profile_visits?: number | null;
  collected_at: string;
  data_status: "public" | "authorized" | "demo";
}
export interface DonationSource {
  donation_record_id: string;
  channel_id: string;
  period_start: string;
  period_end: string;
  entry_point: string;
  new_monthly_donors?: number | null;
  source_system?: string | null;
  data_status: "public" | "authorized" | "demo";
}
export interface ContractData { channels: Channel[]; posts: Post[]; cases: Case[]; metrics: Metric[]; topics: Topic[]; plans: Plan[]; }
