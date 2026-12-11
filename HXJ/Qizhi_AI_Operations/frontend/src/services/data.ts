import type { Channel, ContractData } from '../types/contract';
import { api } from './api';

/**
 * 首周原型有两个互不混用的数据集：
 * - demo：随包 V0.1 DEMO 样例，可本地新增/编辑账号；
 * - real：李彦颜 V0.2 真实公开数据快照（15 账号 / 15 案例 / 3 条离线 AI 选题），只读。
 *
 * 页面只依赖 loadData()；第二周接入正式 API 时替换本文件内部实现即可。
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
    badge: '公开数据 · 郭宇第三周',
    foot: '正式契约 V0.3 · 公开数据',
    topbar: '公开数据只读 · 未连接平台 API',
    note: '郭宇第三周：15 个账号、8 条公开作品、8 条单时点指标；张红第三周补齐 15 条案例权限、3 条选题复核及 H1 创作简报。无实际排期或 24h/7d 数据，机构后台授权待确认；H02 案例权限单独管理，真实模型调用尚未开放。',
    loading: '正在读取真实公开数据…',
  },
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
  const stored = await api<ContractData>(`/data?space=${source}`);
  if (source === 'real') return stored;
  return {
    ...stored,
    channels: readSavedChannels() ?? stored.channels,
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
