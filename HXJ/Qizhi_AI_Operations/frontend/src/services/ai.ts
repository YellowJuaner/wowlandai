export type ReviewStatus = 'pending' | 'approved' | 'rejected';
export interface GeneratedTopic { topic_id: string; topic_title: string; topic_summary: string; target_audience: string; evidence_case_ids: string[]; evidence_metric_ids: string[]; recommendation_reason: string; recommended_platforms: string[]; suggested_format: string; suggested_hook: string; suggested_cta: string; validation_metrics: { metric_name: string; target_value?: number; measurement_method: string }[]; limitations: string[]; confidence: 'high' | 'medium' | 'low'; review_status: ReviewStatus; prompt_version: string; model_name: string; created_at: string; source?: string; provider?: string; latency_ms?: number; request_id?: string; review_request_id?: string; reviewed_at?: string; }
export interface GeneratedReport { report_id: string; report_title: string; account_id?: string; platform?: string; period_start: string; period_end: string; data_status: 'complete' | 'partial' | 'insufficient'; executive_summary: string; key_findings: { finding: string; type: 'fact' | 'calculation' | 'inference'; evidence_metric_ids: string[]; confidence: 'high' | 'medium' | 'low' }[]; anomalies: { description: string; metric_ids: string[]; possible_explanations: string[] }[]; recommendations: { action: string; reason: string; expected_metric: string; priority: 'high' | 'medium' | 'low' }[]; limitations: string[]; review_status: ReviewStatus; prompt_version: string; model_name: string; created_at: string; source?: string; provider?: string; latency_ms?: number; request_id?: string; review_request_id?: string; reviewed_at?: string; }
import type { DataSource } from './data';
import type { ContractData } from '../types/contract';
import { ApiClientError, readResponse } from './apiResponse';
export { ApiClientError, formatApiError } from './apiResponse';
const API = (import.meta.env?.VITE_API_BASE || (import.meta.env?.DEV ? 'http://127.0.0.1:5180' : '')).replace(/\/$/, '');
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API}/api/v1${path}`, init).catch(() => {
    throw new ApiClientError('NETWORK_ERROR', 0, '无法连接后端，请检查网络和服务是否已启动。');
  });
  return readResponse<T>(response);
}
const post = <T>(path: string, body: unknown) => request<T>(path, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
});
export type Page<T> = { items: T[]; page: number; page_size: number; total: number };
export type Decision = 'approve' | 'reject';
export const generateTopic = (body: Record<string, unknown>) => post<GeneratedTopic>('/topics/generate', body);
export const generateReport = (body: Record<string, unknown>) => post<GeneratedReport>('/reports/generate', body);
export const listTopics = (source: DataSource, page: number) => request<Page<GeneratedTopic>>(`/topics/generations?source=${source}&page=${page}&page_size=10`);
export const listReports = (source: DataSource, page: number) => request<Page<GeneratedReport>>(`/reports?source=${source}&page=${page}&page_size=10`);
export const reviewTopic = (id: string, action: Decision, comment?: string) => post<GeneratedTopic>(`/topics/${encodeURIComponent(id)}/review`, {action, comment});
export const reviewReport = (id: string, action: Decision, comment?: string) => post<GeneratedReport>(`/reports/${encodeURIComponent(id)}/review`, {action, comment});
export const getSystemStatus = () => request<{ ok: boolean; provider: string; model: string; configured: boolean }>('/system/status');
export const institutionContext = () => request<ContractData>('/contexts/institution');

export interface SettingsModel {
  revision: number;
  provider: ModelProvider;
  base: string;
  model: string;
  hasKey: boolean;
  locked: boolean;
}
export type ModelProvider = 'mock' | 'openai-compatible' | 'deepseek' | 'qwen' | 'doubao' | 'zhipu' | 'kimi' | 'siliconflow' | 'custom';
export type PlatformKey = 'website' | 'app' | 'wechatMini' | 'wechatService' | 'wechatSubscription' | 'wechatVideo' | 'douyin' | 'bilibili' | 'xiaohongshu' | 'weibo' | 'baidu' | 'nanfang' | 'toutiao' | 'netease' | 'sohu';
export interface PlatformPermission { import: boolean; topic: boolean; report: boolean; }
export interface PlatformSettings { revision: number; endpoints: Record<PlatformKey, string>; permissions: Record<PlatformKey, PlatformPermission>; }
export interface SettingsRuntime {
  model: string;
  configured: boolean;
  allowInstitution: boolean;
  uptime: number;
  database: boolean;
}
export interface PromptVersion {
  revision: number;
  version: string;
  system: string;
  user: string;
  created_at: string | null;
}
export interface SettingsEvent {
  created_at: string;
  kind: string;
  model: string;
  outcome: string;
  error_code: string | null;
  elapsed_ms: number | null;
  request_id: string | null;
}
export interface LocalSettings {
  model: SettingsModel;
  runtime: SettingsRuntime;
  platforms: PlatformSettings;
  prompts: { topic: PromptVersion[]; report: PromptVersion[] };
  events: SettingsEvent[];
}
export interface ModelSettingsInput {
  revision: number;
  provider: SettingsModel['provider'];
  base: string;
  model: string;
  key: string;
  clear?: boolean;
}
const settingsHeaders = { 'X-Qizhi-Settings': '1' };
const settingsPost = <T>(path: string, body: unknown) => request<T>(path, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...settingsHeaders },
  body: JSON.stringify(body),
});
export const getLocalSettings = () => request<LocalSettings>('/system/settings', { headers: settingsHeaders });
export const saveLocalModel = (body: ModelSettingsInput) => settingsPost<LocalSettings>('/system/settings/model', body);
export const testLocalModel = (body: ModelSettingsInput) => settingsPost<{ mock: boolean; model: string; latency: number }>('/system/settings/test', body);
export const saveLocalPrompt = (body: { revision: number; kind: 'topic' | 'report'; system: string; user: string }) => settingsPost<LocalSettings>('/system/settings/prompt', body);
export const saveLocalPlatforms = (body: { revision: number; endpoints: LocalSettings['platforms']['endpoints']; permissions: LocalSettings['platforms']['permissions'] }) => settingsPost<LocalSettings>('/system/settings/platforms', body);
export const getPlatformPermissions = () => request<{ revision: number; permissions: LocalSettings['platforms']['permissions'] }>('/system/platform-permissions');
export type ImportKind = 'accounts' | 'content' | 'metrics' | 'cases';
interface Counts { successful: number; failed: number; skipped: number; request_id: string }
export interface Preview extends Counts {
  preview_token: string; total: number; issues: { row: number; field: string; reason: string }[];
  rows: Record<string, unknown>[];
}
export interface Receipt extends Counts { import_id: string; preview_request_id: string }
export const getTemplate = (kind: ImportKind) => request<{filename: string; content: string}>(`/import/templates/${kind}`);
export const previewRows = (kind: ImportKind, text: string, json: boolean) => request<Preview>(`/import/${kind}/preview`, {
  method: 'POST', headers: { 'Content-Type': json ? 'application/json' : 'text/csv' }, body: text,
});
export const commitRows = (kind: ImportKind, preview_token: string) => post<Receipt>(`/import/${kind}`, {preview_token});
