import demoChannelsJson from '../mock/channels.json';
import demoPostsJson from '../mock/posts.json';
import demoCasesJson from '../mock/cases.json';
import demoMetricsJson from '../mock/metrics.json';
import demoTopicsJson from '../mock/topics.json';
import demoPlansJson from '../mock/plans.json';
import type { Channel, ContractData } from '../types/contract';

/**
 * DEMO 仍从 V0.1 样例及浏览器本地覆盖层读取。
 * 业务数据模式经 /api/v1/bootstrap 读取独立业务库，公开快照仅作幂等种子。
 */
export type DataSource = 'demo' | 'real';

export const DATA_SOURCE_META: Record<DataSource, {
  badge: string;
  foot: string;
  topbar: string;
  note: string;
  loading: string;
}> = {
  demo: {
    badge: 'DEMO 演示数据',
    foot: '数据契约 V0.1 · DEMO',
    topbar: '本地演示 · 无真实账号接入',
    note: '当前为本地演示环境；所有样例均非机构真实运营数据，尚无真实数据更新时点。',
    loading: '正在读取 DEMO 样例…',
  },
  real: {
    badge: '业务数据',
    foot: '公开快照 + 业务库 · 来源分离',
    topbar: '业务库 · 平台 API 待授权',
    note: '业务库保存公开快照和获准导入记录；来源与核验状态分别标记，平台 API 尚待授权。',
    loading: '正在读取业务库…',
  },
};

const DEMO_DATA: ContractData = {
  channels: demoChannelsJson as Channel[],
  posts: demoPostsJson as ContractData['posts'],
  cases: demoCasesJson as ContractData['cases'],
  metrics: demoMetricsJson as ContractData['metrics'],
  topics: demoTopicsJson as ContractData['topics'],
  plans: demoPlansJson as ContractData['plans'],
};

const CHANNEL_STORAGE_KEY = 'qizhi-demo-channels-v01';

function validChannel(value: unknown): value is Channel {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Partial<Channel>;
  return typeof candidate.channel_id === 'string'
    && candidate.channel_id.length > 0
    && typeof candidate.platform === 'string'
    && candidate.platform.length > 0
    && typeof candidate.account_name === 'string'
    && candidate.account_name.length > 0
    && ['public', 'authorized', 'demo'].includes(candidate.data_status ?? '');
}

function readSavedChannels(): Channel[] | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(CHANNEL_STORAGE_KEY);
    if (raw === null) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || !parsed.every(validChannel)) return null;
    const ids = parsed.map((item) => item.channel_id);
    if (new Set(ids).size !== ids.length) return null;
    return parsed;
  } catch {
    return null;
  }
}

/**
 * 读取指定数据源。业务库不叠加浏览器 DEMO 覆盖层。
 */
export async function loadData(source: DataSource = 'demo'): Promise<ContractData> {
  if (source === 'real') {
    const response = await fetch('/api/v1/bootstrap');
    if (!response.ok) throw new Error(`业务库读取失败 HTTP ${response.status}`);
    return await response.json() as ContractData;
  }
  return {
    ...DEMO_DATA,
    channels: readSavedChannels() ?? DEMO_DATA.channels,
  };
}

/** 仅用于 DEMO 模式的浏览器本地持久化；不会写入契约或真实数据快照。 */
export function saveChannels(channels: Channel[]): void {
  if (typeof window === 'undefined') throw new Error('仅支持浏览器本地保存');
  if (!channels.every(validChannel)) throw new Error('账号数据缺少契约必填字段');
  const ids = channels.map((channel) => channel.channel_id);
  if (new Set(ids).size !== ids.length) throw new Error('账号编号不能重复');
  window.localStorage.setItem(CHANNEL_STORAGE_KEY, JSON.stringify(channels));
}

/** Removes only the prototype account overlay. Existing DEMO snapshots remain intact. */
export function resetChannels(): void {
  if (typeof window !== 'undefined') window.localStorage.removeItem(CHANNEL_STORAGE_KEY);
}
