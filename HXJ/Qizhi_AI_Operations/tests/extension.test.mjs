// 扩展层（契约建议）测试：DEMO 样例口径 + 看板 / 导入 / 审核 / 创作接口的纯函数。
// 直接导入 .ts 源文件，需要 Node.js 22.18+ / 23.6+（默认去除类型注解）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { median, compareToBaseline, weekSummary, donationConversion, BASELINE_MIN_POSTS } from '../frontend/src/services/analytics.ts';
import { parseCsv, validateImport, IMPORT_SPECS } from '../frontend/src/services/importer.ts';
import { canTransition, missingRequired, CHECKLIST_ITEMS } from '../frontend/src/services/workflow.ts';
import { buildBrief, validateDraft, BRIEF_SCHEMA_VERSION } from '../frontend/src/services/contentBridge.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ext = (name) => JSON.parse(readFileSync(path.join(root, 'frontend', 'src', 'mock', 'ext', `${name}.json`), 'utf8'));
const demo = (name) => JSON.parse(readFileSync(path.join(root, 'frontend', 'src', 'mock', `${name}.json`), 'utf8'));
const E = Object.fromEntries(['posts', 'window_metrics', 'reviews', 'snapshots', 'donations', 'plan_reviews', 'topic_validations'].map(n => [n, ext(n)]));

test('extension samples are all DEMO and reference existing ids', () => {
  for (const [name, rows] of Object.entries(E)) assert.ok(rows.every(r => r.data_status === 'demo'), `${name} must be demo`);
  const channelIds = new Set(demo('channels').map(c => c.channel_id));
  const postIds = new Set(E.posts.map(p => p.post_id));
  assert.equal(postIds.size, E.posts.length, 'ext post ids unique');
  for (const p of demo('posts')) assert.ok(!postIds.has(p.post_id), 'ext posts must not collide with contract DEMO posts');
  assert.ok(E.posts.every(p => channelIds.has(p.channel_id)));
  assert.ok(E.window_metrics.every(m => postIds.has(m.post_id) && ['24h', '7d'].includes(m.window)));
  assert.ok(E.snapshots.every(s => channelIds.has(s.channel_id)));
  assert.ok(E.donations.every(d => channelIds.has(d.channel_id) && d.entry_point && d.source_system));
  const ids = E.window_metrics.map(m => m.window_metric_id);
  assert.equal(new Set(ids).size, ids.length);
});

test('extension samples keep null discipline and cumulative windows', () => {
  for (const m of E.window_metrics) {
    for (const k of ['completion_rate', 'non_follower_ratio']) if (m[k] !== null) assert.ok(m[k] >= 0 && m[k] <= 1, `${m.window_metric_id}.${k} ratio`);
    const sum = Object.values(m.traffic_source).reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(sum - 1) < 0.02, `${m.window_metric_id} traffic sums to 1 (${sum})`);
  }
  for (const p of E.posts) {
    const a = E.window_metrics.find(m => m.post_id === p.post_id && m.window === '24h');
    const b = E.window_metrics.find(m => m.post_id === p.post_id && m.window === '7d');
    assert.ok(a && b, `${p.post_id} has both windows`);
    for (const k of ['views', 'likes', 'comments', 'followers_gained']) assert.ok(a[k] <= b[k], `${p.post_id}.${k} 24h <= 7d`);
  }
  assert.ok(E.window_metrics.some(m => m.shares === null), 'sample includes an unknown value to exercise null handling');
});

test('median skips null and handles even counts', () => {
  assert.equal(median([3, null, 1, undefined, 2]), 2);
  assert.equal(median([4, 1, 3, 2]), 2.5);
  assert.equal(median([null, undefined]), null);
});

test('baseline compares only within the same channel and needs enough samples', () => {
  const mk = (id, ch, views) => ({ id, ch, m: { window_metric_id: id, post_id: id, window: '7d', views } });
  const rows = [...Array.from({ length: 10 }, (_, i) => mk(`A${i}`, 'A', 100)), mk('B0', 'B', 100000), mk('B1', 'B', 100000)];
  const all = rows.map(r => r.m);
  const pc = new Map(rows.map(r => [r.id, r.ch]));
  const hi = { ...all[0], views: 150 };
  const r = compareToBaseline(hi, all, pc, 'views');
  assert.equal(r.level, 'above'); assert.equal(r.baseline, 100); assert.equal(r.sample, 9, 'other channel excluded, self excluded');
  assert.equal(compareToBaseline({ ...all[0], views: 110 }, all, pc, 'views').level, 'near');
  assert.equal(compareToBaseline({ ...all[0], views: 50 }, all, pc, 'views').level, 'below');
  assert.equal(compareToBaseline(all[10], all, pc, 'views').level, 'insufficient', 'channel B has only 1 peer');
  assert.equal(compareToBaseline({ ...all[0], views: null }, all, pc, 'views').level, 'unknown', 'null value is not treated as 0');
  assert.equal(BASELINE_MIN_POSTS, 10);
});

test('weekly summary and donation conversion never invent denominators', () => {
  const w = weekSummary(E.snapshots, 'CHANNEL_DEMO_001');
  assert.equal(w.current.period_start, '2026-11-23');
  assert.equal(w.delta.views_total, 2210 - 7350);
  assert.equal(w.delta.profile_visits, null, 'current week profile_visits is null -> delta null');
  const rows = donationConversion(E.donations, E.snapshots, 'CHANNEL_DEMO_001');
  assert.equal(rows.length, 4);
  assert.ok(Math.abs(rows[0].per_thousand_views - 3 / 4120 * 1000) < 1e-9);
  assert.equal(rows[3].new_monthly_donors, null);
  assert.equal(rows[3].per_thousand_views, null, 'unknown donors -> no rate');
  const orphan = donationConversion([{ ...E.donations[0], period_start: '2030-01-01', period_end: '2030-01-07' }], E.snapshots, 'CHANNEL_DEMO_001');
  assert.equal(orphan[0].views_total, null); assert.equal(orphan[0].per_thousand_views, null, 'no matching snapshot -> no rate');
  assert.equal(donationConversion(E.donations, E.snapshots, 'OTHER').length, 0, 'other channel gets nothing');
});

test('CSV parser handles BOM, quotes, embedded commas and CRLF', () => {
  const rows = parseCsv('﻿a,b,c\r\n1,"x, y","he said ""hi"""\r\n\r\n2,,\n');
  assert.deepEqual(rows, [['a', 'b', 'c'], ['1', 'x, y', 'he said "hi"'], ['2', '', '']]);
});

test('import validation flags required, FK, duplicates, abbreviations, ratios and zero', () => {
  const spec = IMPORT_SPECS.find(s => s.key === 'window_metrics');
  const refs = { posts: new Set(['P1']), channels: new Set(), topics: new Set() };
  const csv = [
    'window_metric_id,post_id,window,collected_at,views,completion_rate,likes,data_status',
    'W1,P1,7d,2026-12-09,1200,35%,0,demo',
    'W1,P9,30d,12/09/2026,1.7万,1.4,,demo',
    ',P1,24h,2026-12-03,,,,demo',
  ].join('\n');
  const r = validateImport(csv, spec, refs);
  assert.equal(r.records.length, 3);
  assert.equal(r.okRows, 1); assert.equal(r.errorRows, 2);
  assert.equal(r.records[0].completion_rate, 0.35, 'percent string converted');
  assert.equal(r.records[1].views, null, 'abbreviated number not coerced');
  const msgs = r.issues.map(i => `${i.row}:${i.field}:${i.level}`);
  for (const expected of ['2:likes:warning', '3:post_id:error', '3:window:error', '3:collected_at:error', '3:views:error', '3:completion_rate:error', '3:window_metric_id:error', '4:window_metric_id:error']) assert.ok(msgs.includes(expected), `expected ${expected} in ${msgs.join(' ')}`);
  const missingCol = validateImport('post_id\nP1', spec, refs);
  assert.ok(missingCol.issues.some(i => i.message.includes('缺少必填列 window_metric_id')));
});

test('review workflow blocks approval until required checklist items are done', () => {
  const required = CHECKLIST_ITEMS.filter(i => i.required).map(i => i.id);
  assert.equal(missingRequired([]).length, required.length);
  assert.equal(canTransition('pending_review', 'approved', required.slice(1)).ok, false);
  assert.equal(canTransition('pending_review', 'approved', required).ok, true);
  assert.equal(canTransition('draft', 'published', required).ok, false, 'cannot skip review');
  assert.equal(canTransition('published', 'draft', required).ok, false, 'published is terminal');
  assert.equal(canTransition('approved', 'published', required).ok, true);
});

test('content brief carries evidence and constraints; draft validation rejects mismatches', () => {
  const plan = demo('plans')[0];
  const topic = demo('topics')[0];
  const brief = buildBrief(plan, topic, demo('cases'), '示例平台', 'DEMO 专属入口', new Date('2026-12-02T00:00:00Z'));
  assert.equal(brief.schema_version, BRIEF_SCHEMA_VERSION);
  assert.equal(brief.brief_id, `BRIEF_${plan.plan_id}`);
  assert.deepEqual(brief.evidence.map(e => e.case_id), topic.evidence_case_ids);
  assert.equal(brief.constraints.length, CHECKLIST_ITEMS.length);
  assert.equal(brief.limitations, topic.limitations);
  const good = { schema_version: BRIEF_SCHEMA_VERSION, draft_id: 'D1', brief_id: brief.brief_id, plan_id: plan.plan_id, title: 't', kind: 'video', asset_url: 'https://example.org/x', caption: null, hashtags: ['#a'], self_checked: ['minor_privacy'], ai_generated: false, submitted_by_role: '创作组', submitted_at: '2026-12-03', data_status: 'demo' };
  assert.deepEqual(validateDraft(good, [brief]), []);
  assert.ok(validateDraft({ ...good, plan_id: 'X' }, [brief]).some(e => e.includes('plan_id')));
  assert.ok(validateDraft({ ...good, brief_id: 'NOPE' }, [brief]).some(e => e.includes('brief_id')));
  assert.ok(validateDraft({ ...good, asset_url: 'javascript:alert(1)' }, [brief]).some(e => e.includes('asset_url')));
  assert.ok(validateDraft({ ...good, ai_generated: 'no' }, [brief]).some(e => e.includes('ai_generated')));
  assert.ok(validateDraft([], [brief]).length > 0);
});
