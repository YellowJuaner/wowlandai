/** Mirrors the team's provisional contracts V0.1. Keep amendments with 李彦颜. */
export type DataStatus = 'public' | 'authorized' | 'demo';
export type Optional<T> = T | null;

export interface Channel {
  channel_id: string;
  platform: string;
  account_name: string;
  profile_url?: Optional<string>;
  content_type?: Optional<string>;
  activity_status?: Optional<string>;
  available_metrics?: Optional<string>;
  pilot_suggestion?: Optional<string>;
  data_status: DataStatus;
}

export interface Post {
  post_id: string;
  channel_id: string;
  title: string;
  publish_time?: Optional<string>;
  content_type?: Optional<string>;
  topic?: Optional<string>;
  source_url?: Optional<string>;
  data_status: DataStatus;
}

export interface Case {
  case_id: string;
  organization: Optional<string>;
  platform: Optional<string>;
  source?: string;
  verified?: boolean;
  title: string;
  source_url?: Optional<string>;
  publish_time?: Optional<string>;
  collected_at?: Optional<string>;
  topic: string;
  content_type: Optional<string>;
  summary: string;
  views?: Optional<number>;
  reads?: Optional<number>;
  likes?: Optional<number>;
  comments?: Optional<number>;
  shares?: Optional<number>;
  features?: Optional<string>;
  reference_value?: Optional<string>;
  data_status: DataStatus;
}

export interface Metric {
  metric_id: string;
  post_id: string;
  collected_at: string;
  period_start?: string;
  period_end?: string;
  saves?: Optional<number>;
  followers_gained?: Optional<number>;
  profile_visits?: Optional<number>;
  donation_clicks?: Optional<number>;
  donation_conversions?: Optional<number>;
  views?: Optional<number>;
  reads?: Optional<number>;
  likes?: Optional<number>;
  comments?: Optional<number>;
  shares?: Optional<number>;
  source_note?: Optional<string>;
  data_status: DataStatus;
}

export interface Topic {
  topic_id: string;
  topic_title: string;
  evidence_case_ids: string[];
  recommendation_reason: string;
  recommended_platforms?: Optional<string[]>;
  suggested_format?: Optional<string>;
  validation_metrics?: Optional<string[]>;
  limitations: string;
  review_status: 'pending' | 'approved' | 'rejected';
  data_status: DataStatus;
}

export interface Plan {
  plan_id: string;
  channel_id: string;
  topic_id?: Optional<string>;
  plan_title: string;
  scheduled_at?: Optional<string>;
  owner_role?: Optional<string>;
  status: 'draft' | 'scheduled' | 'published' | 'cancelled';
  post_id?: Optional<string>;
  data_status: DataStatus;
}

export interface ContractData {
  channels: Channel[];
  posts: Post[];
  cases: Case[];
  metrics: Metric[];
  topics: Topic[];
  plans: Plan[];
}
