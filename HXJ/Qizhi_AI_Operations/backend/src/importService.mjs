import { createHash } from 'node:crypto';
import { parse } from 'csv-parse/sync';
import { z } from 'zod';
import { invalid } from './errors.mjs';

const datePattern = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})?)?$/;
const metricFields = ['views','likes','comments','shares','favorites','followers_gained','profile_visits','donation_clicks','donation_conversions'];
export const IMPORT_SPECS = {
  accounts: { required: ['account_id','account_name','platform'], fields: ['account_id','account_name','platform','organization','status'], id: 'account_id' },
  content: { required: ['content_id','account_id','platform','title'], fields: ['content_id','account_id','platform','title','publish_time','content_type','topic','url'], id: 'content_id' },
  metrics: { required: ['metric_id','content_id','account_id','platform','period_start','period_end'], fields: ['metric_id','content_id','account_id','platform','period_start','period_end',...metricFields], id: 'metric_id' },
  cases: { required: ['case_id','title','summary','category','source','source_url','published_at','verified'], fields: ['case_id','title','summary','category','source','source_url','published_at','verified','platform'], id: 'case_id' }
};
const ensureType = type => { if (!Object.hasOwn(IMPORT_SPECS, type)) throw invalid('不支持的数据导入类型', [{ field: 'type', reason: Object.keys(IMPORT_SPECS).join(', ') }]); return IMPORT_SPECS[type]; };
const clean = value => value === undefined || value === null || String(value).trim() === '' ? null : String(value).trim();
const parseNumber = (value, field, row, issues) => {
  const x = clean(value); if (x === null) return null;
  if (!/^\d+$/.test(x) || !Number.isSafeInteger(Number(x))) { issues.push({ row, field, reason: '必须为非负整数，未知值请留空' }); return null; }
  return Number(x);
};
const parseDate = (value, field, row, issues) => {
  const x = clean(value); if (x === null) return null;
  if (!datePattern.test(x) || !z.iso.date().safeParse(x.slice(0,10)).success || Number.isNaN(Date.parse(x)) || x.includes('T24:') || (field.startsWith('period_') && x.length !== 10)) issues.push({ row, field, reason: '日期格式无效，应为 YYYY-MM-DD 或 ISO 日期时间' });
  return x;
};
const parseBool = (value, field, row, issues) => {
  const x = clean(value); if (x === null) return null;
  if (['true','1','是','yes'].includes(x.toLowerCase())) return true;
  if (['false','0','否','no'].includes(x.toLowerCase())) return false;
  issues.push({ row, field, reason: '布尔值应为 true/false、1/0 或 是/否' }); return null;
};
export function parseImportBody(type, body, rawText = '') {
  const spec = ensureType(type);
  let rows;
  if (rawText) {
    try { rows = parse(rawText.replace(/^\uFEFF/, ''), { columns: headers => {
      if (new Set(headers).size !== headers.length) throw new Error('duplicate_header');
      return headers;
    }, skip_empty_lines: true, bom: true, relax_column_count: false, trim: true }); }
    catch (e) { throw invalid('CSV 解析失败', [{ field: 'csv', reason: e.code || 'invalid_or_duplicate_header' }]); }
  } else {
    rows = Array.isArray(body) ? body : body?.rows ?? body?.data;
    if (!Array.isArray(rows)) throw invalid('JSON 导入内容必须是数组，或 {rows:[...]}');
  }
  if (!rows.length) throw invalid('导入内容为空');
  if (!rawText) return { spec, rawRows: rows };
  const headers = Object.keys(rows[0] || {});
  const missingFields = spec.required.filter(x => !headers.includes(x));
  const unknownFields = headers.filter(x => !spec.fields.includes(x));
  if (missingFields.length || unknownFields.length) throw invalid('导入表头不符合协议', [
    ...missingFields.map(field => ({ field, reason: 'missing_required_column' })),
    ...unknownFields.map(field => ({ field, reason: 'unknown_column' }))
  ]);
  return { spec, rawRows: rows };
}
export function existingIds(db) {
  return new Set(db.prepare('SELECT id FROM institution_rows').all().map(x => x.id));
}
export function validateImportRows(type, rawRows, db) {
  const spec = ensureType(type);
  const issues = [], validRows = [], ids = existingIds(db), seen = new Set();
  const lookup = db.prepare('SELECT payload FROM institution_rows WHERE kind=? AND id=?');
  const lookupRow = (kind, id) => JSON.parse(lookup.get(kind, id)?.payload || 'null');
  for (const [index, raw] of rawRows.entries()) {
    const row = index + 2, normalized = {};
    const errorBefore = issues.length;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      issues.push({row, field:'row', reason:'object_required'});
      continue;
    }
    for (const field of Object.keys(raw)) {
      if (!spec.fields.includes(field)) issues.push({row, field, reason:'unknown_column'});
    }
    for (const field of spec.fields) {
      const value = raw[field];
      if (value != null && (typeof value === 'object' || (typeof value === 'boolean' && field !== 'verified'))) {
        issues.push({row, field, reason:'invalid_type'});
        normalized[field] = null;
        continue;
      }
      if (['source_url','url'].includes(field) && clean(value) && !z.url({protocol:/^https?$/}).safeParse(clean(value)).success) issues.push({row,field,reason:'invalid_url'});
      if (spec.required.includes(field) && clean(value) === null) issues.push({ row, field, reason: 'required' });
      if (['publish_time','period_start','period_end','published_at'].includes(field)) normalized[field] = parseDate(value, field, row, issues);
      else if (metricFields.includes(field)) normalized[field] = parseNumber(value, field, row, issues);
      else if (field === 'verified') normalized[field] = parseBool(value, field, row, issues);
      else normalized[field] = clean(value);
    }
    const id = normalized[spec.id];
    if (id !== null && (seen.has(id) || ids.has(id))) issues.push({ row, field: spec.id, reason: 'duplicate_or_existing_id' });
    if (id !== null) seen.add(id);
    if (type === 'content' || type === 'metrics') {
      const account = lookupRow('accounts', normalized.account_id);
      if (!account) issues.push({row, field:'account_id', reason:'account_not_found'});
      else if (normalized.platform !== account.platform) issues.push({row, field:'platform', reason:'account_platform_mismatch'});
    }
    if (type === 'metrics') {
      const content = lookupRow('content', normalized.content_id);
      if (!content) issues.push({row, field:'content_id', reason:'content_not_found'});
      else if (content.account_id !== normalized.account_id || content.platform !== normalized.platform) issues.push({row,field:'content_id',reason:'content_owner_mismatch'});
      if (normalized.period_start > normalized.period_end) issues.push({row,field:'period_end',reason:'invalid_period'});
    }
    if (issues.length === errorBefore) validRows.push(normalized);
  }
  return { validRows, issues, total: rawRows.length, successful: validRows.length, failed: rawRows.length - validRows.length, skipped: 0, id_field: spec.id };
}
export function digestRows(type, rows) { return createHash('sha256').update(JSON.stringify({ type, rows })).digest('hex'); }
export function templateCsv(type) { const spec = ensureType(type); return spec.fields.join(',') + '\r\n'; }
export function importTypes() { return Object.keys(IMPORT_SPECS); }
