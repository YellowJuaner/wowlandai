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
  decimalFields: string[];
  jsonFields: string[];
  /** 外键：字段 → 引用集合名（posts / channels / topics）。 */
  foreignKeys: Record<string, 'posts' | 'channels' | 'topics'>;
  enums: Record<string, string[]>;
}

import officialSpecs from './import-specs-v03.json' with { type: 'json' };
export const IMPORT_SPECS: ImportSpec[] = officialSpecs as unknown as ImportSpec[];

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
  records: Record<string, string | number | object | null>[];
  issues: RowIssue[];
  okRows: number;
  errorRows: number;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2})?(Z|[+-]\d{2}:\d{2})?)?$/;

/** 逐行校验。refs 提供外键可引用的 ID 集合。 */
export function validateImport(text: string, spec: ImportSpec, refs: Record<'posts' | 'channels' | 'topics', Set<string>>): ImportResult {
  const rows = parseCsv(text);
  const issues: RowIssue[] = [];
  if (!rows.length) return { header: [], records: [], issues: [{ row: 0, field: '', level: 'error', message: '文件为空' }], okRows: 0, errorRows: 0 };
  const header = rows[0].map(h => h.trim());
  for (const col of spec.required) if (!header.includes(col)) issues.push({ row: 1, field: col, level: 'error', message: `缺少必填列 ${col}` });
  for (const col of header) if (!spec.columns.includes(col)) issues.push({ row: 1, field: col, level: 'error', message: `正式 V0.3 不支持列 ${col}` });
  const seen = new Set<string>();
  const records: ImportResult['records'] = [];
  const badRows = new Set<number>();
  rows.slice(1).forEach((cells, idx) => {
    const line = idx + 2;
    const rec: Record<string, string | number | object | null> = {};
    const err = (field: string, message: string) => { issues.push({ row: line, field, level: 'error', message }); badRows.add(line); };
    const warn = (field: string, message: string) => issues.push({ row: line, field, level: 'warning', message });
    if (cells.length !== header.length) err('', `列数 ${cells.length} 与表头 ${header.length} 不一致`);
    header.forEach((col, i) => {
      if (!spec.columns.includes(col)) return;
      const raw = (cells[i] ?? '').trim();
      if (raw === '') { rec[col] = null; if (spec.required.includes(col)) err(col, '必填字段为空'); return; }
      if (spec.jsonFields.includes(col)) {
        try {
          const value: unknown = JSON.parse(raw);
          const arrayField = ['checklist','evidence_case_ids','recommended_platforms','validation_metrics','validation_post_ids'].includes(col);
          if (arrayField ? !Array.isArray(value) || value.some(v => typeof v !== 'string' || !v.trim()) : value === null || Array.isArray(value) || typeof value !== 'object') throw new Error();
          if (col === 'traffic_source') {
            const values = Object.values(value as Record<string, unknown>);
            if (values.some(v => typeof v !== 'number' || v < 0 || v > 1)) throw new Error();
            const sum = (values as number[]).reduce((a,b) => a+b,0);
            if (Math.abs(sum-1)>0.05) warn(col,'来源比例之和不接近 1，请核对口径');
          }
          rec[col] = value as object;
        } catch { err(col,'应为符合 V0.3 的 JSON 数组或对象'); rec[col]=null; }
        return;
      }
      if (spec.decimalFields.includes(col)) {
        const value=Number(raw);if(!Number.isFinite(value)||value<0)err(col,'应为非负有限数值');rec[col]=Number.isFinite(value)?value:null;return;
      }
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
      if (fk && col !== spec.idField && !refs[fk].has(raw)) err(col, `引用的 ${col}=${raw} 在当前数据中不存在`);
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
