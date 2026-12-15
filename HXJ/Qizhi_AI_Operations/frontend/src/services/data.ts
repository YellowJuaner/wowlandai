import { institutionContext } from './ai';
import demoChannelsJson from '../mock/channels.json';
import demoPostsJson from '../mock/posts.json';
import demoCasesJson from '../mock/cases.json';
import demoMetricsJson from '../mock/metrics.json';
import demoTopicsJson from '../mock/topics.json';
import demoPlansJson from '../mock/plans.json';
import realChannelsJson from '../mock/real/channels.json';
import realCasesJson from '../mock/real/cases.json';
import realTopicsJson from '../mock/real/topics.json';
import realPostsJson from '../mock/real/posts.json';
import realMetricsJson from '../mock/real/metrics.json';
import realPlansJson from '../mock/real/plans.json';
import type { Channel, ContractData } from '../types/contract';

/**
 * 机构数据通过 API 独立读取。另有两组只读快照：
 * - demo：随包 V0.1 DEMO 样例，可本地新增/编辑账号；
 * - real：李彦颜 V0.2 真实公开数据快照（15 账号 / 15 案例 / 3 条离线 AI 选题），只读。
 *
 * 页面只依赖 loadData()。
 */
export type DataSource = 'demo' | 'real' | 'institution';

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
    badge: 'V0.2 公开数据',
    foot: '数据契约 V0.2 · 公开数据',
    topbar: '公开数据只读 · 未连接平台 API',
    note: '真实公开数据快照：15 个账号、15 条案例、3 条离线 AI 选题；不含 Post / Metric / Plan 记录，未连接平台 API。',
    loading: '正在读取真实公开数据…',
  },
  institution: {
    badge: '机构授权数据',
    foot: '机构导入 · 授权数据',
    topbar: '机构数据 · 按授权范围使用',
    note: '当前读取后端机构导入数据；仅在机构确认授权和审核责任后用于 AI 分析。',
    loading: '正在读取机构数据…',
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

const REAL_DATA: ContractData = {
  channels: realChannelsJson as Channel[],
  posts: realPostsJson as ContractData['posts'],
  cases: realCasesJson as ContractData['cases'],
  metrics: realMetricsJson as ContractData['metrics'],
  topics: realTopicsJson as ContractData['topics'],
  plans: realPlansJson as ContractData['plans'],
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
 * 读取指定数据源。真实数据不叠加浏览器本地编辑，避免 public 记录被 DEMO 覆盖层污染。
 */
export async function loadData(source: DataSource = 'demo'): Promise<ContractData> {
  if (source === 'real') return REAL_DATA;
  if (source === 'institution') return institutionContext();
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
