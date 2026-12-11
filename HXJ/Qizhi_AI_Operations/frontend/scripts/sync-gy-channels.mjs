import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { parseCsv } from '../src/services/importer.ts';

const source = new URL('../../../../GY/郭宇12.4交付/channels.csv', import.meta.url);
const raw = readFileSync(source);
const [headers, ...values] = parseCsv(raw.toString('utf8'));
const rows = values.filter(row => row.some(Boolean)).map(row => {
  assert.equal(row.length, headers.length);
  return Object.fromEntries(headers.map((key, index) => [key, row[index] || null]));
});
assert.equal(rows.length, 15);
assert.equal(new Set(rows.map(row => row.channel_id)).size, 15);
assert.ok(rows.every(row => row.data_status === 'public' && row.platform && row.account_name));
const save = (name, value) => writeFileSync(new URL(`../src/mock/real/${name}.json`, import.meta.url), JSON.stringify(value, null, 2) + '\n');
save('channels', rows);
save('channels-source', {
  source: 'GY/郭宇12.4交付/channels.csv',
  source_sha256: createHash('sha256').update(raw).digest('hex'),
  review_date: '2026-12-04', data_status: 'public', count: rows.length,
  note: '郭宇公开核查台账；非后台授权或自动同步；缺失主页链接保持 null。',
});
console.log(`Synced ${rows.length} public channels; source unchanged.`);
