import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { buildBrief } from '../frontend/src/services/contentBridge.ts';
const read = name => JSON.parse(readFileSync(new URL(`../frontend/src/mock/real/${name}.json`, import.meta.url), 'utf8'));
test('ZH reviewed cases retain source hash, account attributes and privacy notes', () => {
  const rows = read('cases');
  assert.equal(rows.length, 15);
  assert.ok(rows.every(c => c.account_type && c.data_status === 'public'));
  assert.equal(read('cases-source').source_sha256, createHash('sha256').update(readFileSync(new URL('../../../ZH/张红_第二周交付/cases.csv', import.meta.url))).digest('hex'));
  for (const id of ['C009','C010']) assert.match(rows.find(c => c.case_id === id).features, /隐私待确认/);
});
test('review is separate from outcome validation; blocked evidence cannot enter briefs', () => {
  const topics = read('topics');
  assert.deepEqual(topics.map(t => t.review_status), ['pending','rejected','pending']);
  assert.ok(topics.every(t => t.validation_result === 'untested'));
  const plan = { plan_id:'TEST', topic_id:topics[1].topic_id, channel_id:'GY_CHANNEL_007', data_status:'public' };
  assert.throws(() => buildBrief(plan, topics[1], read('cases'), '抖音', null), /未通过/);
  assert.throws(() => buildBrief(plan, { ...topics[1], review_status:'approved' }, read('cases'), '抖音', null), /C009\/C010/);
});
