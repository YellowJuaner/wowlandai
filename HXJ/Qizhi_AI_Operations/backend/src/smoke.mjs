import assert from 'node:assert/strict';
import dotenv from 'dotenv';
import { createApp } from './server.mjs';
import { openDatabase } from './generationRecordService.mjs';
import { settings, configured } from './modelProvider.mjs';
import { loadContext } from './context.mjs';

dotenv.config({ quiet:true, path: new URL('../../.env', import.meta.url) });
const mock = process.argv.includes('--mock');
const baseConfig = settings();
if (!mock && (baseConfig.provider === 'mock' || !configured(baseConfig))) {
  console.log('AI provider is not configured. Run in mock mode or configure AI_API_KEY.');
  process.exit(0);
}
const config = mock ? { ...baseConfig, provider: 'mock', model: 'mock-model' } : baseConfig;
// Limit the outbound fixture to public categories, identifiers, dates and exact counts.
const publicSnapshot = { source: 'real', cases: loadContext('real').cases
  .filter(c => c.platform === '抖音')
  .map(({case_id, topic, content_type, collected_at, likes, comments, shares}) => ({
    case_id, title: topic, topic, content_type, collected_at, likes, comments, shares, data_status: 'public'
  })) };
const smokeChannelId = 'SMOKE_PUBLIC_CASE_CHANNEL';
const publicPosts = publicSnapshot.cases.map(c => ({ post_id: `PUBLIC_CASE_POST_${c.case_id}`, channel_id: smokeChannelId, title: c.title, content_type: c.content_type, topic: c.topic, data_status: 'public' }));
const publicMetrics = publicSnapshot.cases.flatMap(c => ['likes', 'comments', 'shares'].filter(field => Number.isFinite(c[field])).map(field => ({
  metric_id: `PUBLIC_CASE_METRIC_${c.case_id}_${field.toUpperCase()}`, post_id: `PUBLIC_CASE_POST_${c.case_id}`, account_id: smokeChannelId, collected_at: c.collected_at.slice(0, 10), [field]: c[field], source_note: `SMOKE ONLY: derived from public case ${c.case_id} field ${field}; not institution-owned account analytics`, data_status: 'public'
})));
const smokeContext = {
  ...publicSnapshot,
  channels: [{ channel_id: smokeChannelId, platform: '抖音', account_name: '公开案例快照（smoke）', data_status: 'public' }],
  posts: publicPosts,
  metrics: publicMetrics
};
const db = openDatabase(':memory:');
const app = createApp({ db, config, logger: () => {}, contextLoader: source => source === 'real' ? smokeContext : loadContext(source) });
const server = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
const address = server.address();
const url = `http://127.0.0.1:${address.port}`;
async function call(path, body) {
  const response = await fetch(url + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const payload = await response.json();
  if (!response.ok || !payload.success) throw new Error(`${path}: ${payload.error?.code || response.status} ${payload.error?.message || ''}`);
  return payload;
}
try {
  const dates = publicMetrics.map(m => m.collected_at).sort();
  assert.ok(dates.length, 'No numeric evidence in public snapshot');
  const topic = await call('/api/v1/topics/generate', { source: 'real', platforms: ['抖音'], user_requirement: '只基于公开案例，明确限制' });
  const report = await call('/api/v1/reports/generate', { source: 'real', account_id: smokeChannelId, platform: '抖音', period_start: dates[0], period_end: dates.at(-1) });
  for (const {data, meta} of [topic, report]) {
    assert.equal(data.provider, config.provider);
    assert.equal(data.model_name, config.model);
    assert.equal(data.source, 'real');
    assert.match(meta.request_id, /^req_/);
    assert.equal(data.request_id, meta.request_id);
    assert.equal(data.review_status, 'pending');
  }
  assert.notEqual(topic.meta.request_id, report.meta.request_id);
  const cases = new Set(publicSnapshot.cases.map(c => c.case_id));
  const metrics = new Set(publicMetrics.map(m => m.metric_id));
  assert.ok(topic.data.evidence_case_ids.length && topic.data.evidence_case_ids.every(id => cases.has(id)));
  assert.ok(report.data.key_findings.length && report.data.key_findings.every(f =>
    f.evidence_metric_ids.length && f.evidence_metric_ids.every(id => metrics.has(id))));
  console.log(JSON.stringify({ mode: mock ? 'mock' : 'real', public_snapshot_smoke_derived: true, metric_provenance: 'PUBLIC_CASE_METRIC_* derived only from numeric fields already present in frontend/src/mock/real/cases.json; isolated smoke database', topic: { id: topic.data.topic_id, model: topic.data.model_name, provider: topic.data.provider, evidence_cases: topic.data.evidence_case_ids.length, evidence_metrics: topic.data.evidence_metric_ids.length, request_id: topic.meta.request_id, latency_ms: topic.data.latency_ms }, report: { id: report.data.report_id, model: report.data.model_name, provider: report.data.provider, data_status: report.data.data_status, evidence_metrics: report.data.key_findings.flatMap(x => x.evidence_metric_ids).length, request_id: report.meta.request_id, latency_ms: report.data.latency_ms } }, null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await new Promise(resolve => server.close(resolve));
  db.close();
}
