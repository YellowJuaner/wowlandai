/**
 * A1 数据导入中心：CSV 解析与逐行校验（纯函数）。
 * 首版只在浏览器内预览校验结果，不写入后台、不写入 contracts/。
 *
 * 校验规则来自 AGENTS.md 与契约约定：必填字段、ID 唯一、外键存在、未知值留空不填 0 的提醒、
 * 日期为 ISO 8601、比例字段在 0–1 之间。
 */

export interface ImportSpec {
  key: string;
  label: string;
  /** 是否为正式契约对象；false 表示扩展层建议对象，入库前需李彦颜确认。 */
  contract: boolean;
  columns: string[];
  required: string[];
  idField: string;
  dateFields: string[];
  intFields: string[];
  ratioFields: string[];
  /** 外键：字段 → 引用集合名（posts / channels / topics）。 */
  foreignKeys: Record<string, 'posts' | 'channels' | 'topics'>;
  enums: Record<string, string[]>;
}

export const IMPORT_SPECS: ImportSpec[] = [
  {
    key: 'window_metrics', label: '作品窗口指标（A2/A3，扩展建议）', contract: false,
    columns: ['window_metric_id', 'post_id', 'window', 'collected_at', 'views', 'completion_rate', 'avg_watch_seconds', 'likes', 'comments', 'shares', 'saves', 'followers_gained', 'profile_visits', 'non_follower_ratio', 'data_status'],
    required: ['window_metric_id', 'post_id', 'window', 'collected_at', 'data_status'],
    idField: 'window_metric_id', dateFields: ['collected_at'],
    intFields: ['views', 'likes', 'comments', 'shares', 'saves', 'followers_gained', 'profile_visits'],
    ratioFields: ['completion_rate', 'non_follower_ratio'],
    foreignKeys: { post_id: 'posts' }, enums: { window: ['24h', '7d'], data_status: ['public', 'authorized', 'demo'] },
  },
  {
    key: 'snapshots', label: '账号周快照（A5，扩展建议）', contract: false,
    columns: ['snapshot_id', 'channel_id', 'period_start', 'period_end', 'followers', 'followers_net', 'posts_count', 'views_total', 'profile_visits', 'collected_at', 'data_status'],
    required: ['snapshot_id', 'channel_id', 'period_start', 'period_end', 'collected_at', 'data_status'],
    idField: 'snapshot_id', dateFields: ['period_start', 'period_end', 'collected_at'],
    intFields: ['followers', 'posts_count', 'views_total', 'profile_visits'], ratioFields: [],
    foreignKeys: { channel_id: 'channels' }, enums: { data_status: ['public', 'authorized', 'demo'] },
  },
  {
    key: 'donations', label: '渠道月捐来源（扩展建议）', contract: false,
    columns: ['donation_record_id', 'channel_id', 'period_start', 'period_end', 'entry_point', 'new_monthly_donors', 'source_system', 'data_status'],
    required: ['donation_record_id', 'channel_id', 'period_start', 'period_end', 'entry_point', 'source_system', 'data_status'],
    idField: 'donation_record_id', dateFields: ['period_start', 'period_end'],
    intFields: ['new_monthly_donors'], ratioFields: [],
    foreignKeys: { channel_id: 'channels' }, enums: { data_status: ['public', 'authorized', 'demo'] },
  },
  {
    key: 'posts', label: '历史内容 Post（正式契约）', contract: true,
    columns: ['post_id', 'channel_id', 'title', 'publish_time', 'content_type', 'topic', 'source_url', 'data_status'],
    required: ['post_id', 'channel_id', 'title', 'data_status'],
    idField: 'post_id', dateFields: ['publish_time'], intFields: [], ratioFields: [],
    foreignKeys: { channel_id: 'channels' }, enums: { data_status: ['public', 'authorized', 'demo'] },
  },
];

/** 极简 CSV 解析：支持双引号包裹、字段内逗号与换行、"" 转义、UTF-8 BOM、CRLF。 */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some(c => c !== '')) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some(c => c !== '')) rows.push(row);
  return rows;
}

export interface RowIssue { row: number; field: string; level: 'error' | 'warning'; message: string }
export interface ImportResult {
  header: string[];
  records: Record<string, string | number | null>[];
  issues: RowIssue[];
  okRows: number;
  errorRows: number;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2})?)?$/;

/** 逐行校验。refs 提供外键可引用的 ID 集合。 */
export function validateImport(text: string, spec: ImportSpec, refs: Record<'posts' | 'channels' | 'topics', Set<string>>): ImportResult {
  const rows = parseCsv(text);
  const issues: RowIssue[] = [];
  if (!rows.length) return { header: [], records: [], issues: [{ row: 0, field: '', level: 'error', message: '文件为空' }], okRows: 0, errorRows: 0 };
  const header = rows[0].map(h => h.trim());
  for (const col of spec.required) if (!header.includes(col)) issues.push({ row: 1, field: col, level: 'error', message: `缺少必填列 ${col}` });
  for (const col of header) if (!spec.columns.includes(col)) issues.push({ row: 1, field: col, level: 'warning', message: `未知列 ${col}，导入时忽略` });
  const seen = new Set<string>();
  const records: ImportResult['records'] = [];
  const badRows = new Set<number>();
  rows.slice(1).forEach((cells, idx) => {
    const line = idx + 2;
    const rec: Record<string, string | number | null> = {};
    const err = (field: string, message: string) => { issues.push({ row: line, field, level: 'error', message }); badRows.add(line); };
    const warn = (field: string, message: string) => issues.push({ row: line, field, level: 'warning', message });
    if (cells.length !== header.length) err('', `列数 ${cells.length} 与表头 ${header.length} 不一致`);
    header.forEach((col, i) => {
      if (!spec.columns.includes(col)) return;
      const raw = (cells[i] ?? '').trim();
      if (raw === '') { rec[col] = null; if (spec.required.includes(col)) err(col, '必填字段为空'); return; }
      if (spec.intFields.includes(col)) {
        if (!/^-?\d+$/.test(raw)) { err(col, `应为整数，实际为“${raw}”（缩写如 1.7万 请留空）`); rec[col] = null; return; }
        const n = Number(raw);
        if (n < 0 && col !== 'followers_net') err(col, '不应为负数');
        if (n === 0) warn(col, '值为 0：请确认是平台显示的 0，而不是未知值（未知应留空）');
        rec[col] = n; return;
      }
      if (spec.ratioFields.includes(col)) {
        const n = Number(raw.replace(/%$/, '')) / (raw.endsWith('%') ? 100 : 1);
        if (!Number.isFinite(n) || n < 0 || n > 1) { err(col, `比例应在 0–1 之间或写成百分数，实际为“${raw}”`); rec[col] = null; return; }
        rec[col] = n; return;
      }
      if (spec.dateFields.includes(col) && !ISO_DATE.test(raw)) err(col, `日期应为 ISO 8601（如 2026-12-02），实际为“${raw}”`);
      if (spec.enums[col] && !spec.enums[col].includes(raw)) err(col, `取值应为 ${spec.enums[col].join(' / ')}，实际为“${raw}”`);
      const fk = spec.foreignKeys[col];
      if (fk && !refs[fk].has(raw)) err(col, `引用的 ${col}=${raw} 在当前数据中不存在`);
      rec[col] = raw;
    });
    const id = rec[spec.idField];
    if (typeof id === 'string') { if (seen.has(id)) err(spec.idField, `ID ${id} 重复`); seen.add(id); }
    records.push(rec);
  });
  return { header, records, issues, okRows: records.length - badRows.size, errorRows: badRows.size };
}

/** 生成某个对象的空白 CSV 模板（带 BOM，Excel 打开不乱码）。 */
export function templateCsv(spec: ImportSpec): string {
  return `﻿${spec.columns.join(',')}\r\n`;
}
