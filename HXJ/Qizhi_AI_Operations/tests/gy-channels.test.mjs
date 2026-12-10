import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { parseCsv } from '../frontend/src/services/importer.ts';

test('GY public snapshot matches delivered ledger and preserves provenance and missing URLs', () => {
  const raw = readFileSync(new URL('../../../GY/郭宇_第三周交付/data/channels.csv', import.meta.url));
  const [headers, ...values] = parseCsv(raw.toString('utf8'));
  const expected = values.filter(row => row.some(Boolean)).map(row => Object.fromEntries(headers.map((key, i) => [key, row[i] || null])));
  const read = name => JSON.parse(readFileSync(new URL(`../frontend/src/mock/real/${name}.json`, import.meta.url), 'utf8'));
  assert.deepEqual(read('channels'), expected);
  assert.equal(read('channels-source').source_sha256, createHash('sha256').update(raw).digest('hex'));
  assert.equal(expected.filter(row => row.profile_url === null).length, 9);
  assert.equal(expected.filter(row => /待核实|待核|待确认/.test(row.activity_status ?? '')).length, 8);
  assert.ok(expected.every(row => row.data_status === 'public'));
});
