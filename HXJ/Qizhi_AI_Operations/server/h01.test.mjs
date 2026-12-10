import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { validateEnvelope, validateTopicRequest, validateTopicResponse, unwrapReport } from './workflow-protocol.mjs';
import { validateReport, createReport, coze, buildReportSummary } from './reports.mjs';
import { runTopic } from './topics.mjs';
import { apiServer } from './http.mjs';
import { openStore } from './store.mjs';

const base = new URL('../../../LYY/第三周交付/H01/', import.meta.url);
const example = name => JSON.parse(readFileSync(new URL(`examples/${name}_demo.json`, base), 'utf8'));

test('H01 authoritative REPORT and TOPIC fixtures pass adapter validation', () => {
  const req = example('report_request'), res = example('report_response');
  validateEnvelope(req); validateReport(unwrapReport(res, req), req.payload);
  const topicReq = example('topic_request'); validateTopicRequest(topicReq); validateTopicResponse(example('topic_response'), topicReq);
  validateEnvelope(example('topic_error_permission'));
});

test('H01 rejects response identity mismatches, missing item IDs, forbidden item fields and unapproved candidates', () => {
  const req = example('report_request'), res = example('report_response');
  assert.throws(() => unwrapReport({ ...res, request_id: 'OTHER' }, req), /不一致/);
  assert.throws(() => unwrapReport({ ...res, payload: { ...res.payload, report_id: 'OTHER' } }, req), /编号/);
  assert.throws(() => validateReport({ ...res.payload, findings: [{ statement: '说明', fact_ids: ['DEMO-F001'] }] }, req.payload), /编号/);
  assert.throws(() => validateReport({ ...res.payload, findings: [{ finding_id: 'F1', statement: '说明', fact_ids: ['DEMO-F001'], review_status: 'approved' }] }, req.payload), /越界字段/);
  assert.throws(() => validateReport({ ...res.payload, actions: [{ action_id: 'A1', statement: '建议观察', fact_ids: ['DEMO-F001'], kind: 'verified', validation_metric_refs: [] }] }, req.payload), /hypothesis/);
  assert.throws(() => validateReport({ ...res.payload, actions: [{ action_id: 'A1', statement: '建议观察', fact_ids: ['DEMO-F001'], kind: 'hypothesis', validation_metric_refs: [], approved: true }] }, req.payload), /越界字段/);
  assert.throws(() => validateReport({ ...res.payload, summary: '显著提升互动表现' }, req.payload), /因果|增长/);
  assert.throws(() => validateReport({ ...res.payload, limitations: [] }, req.payload), /局限/);
  assert.throws(() => validateReport({ ...res.payload, summary: '互动占比提升%' }, req.payload), /数字/);
  const tq = example('topic_request'), tr = example('topic_response');
  assert.throws(() => validateTopicResponse({ ...tr, payload: { candidates: [{ ...tr.payload.candidates[0], review_status: 'approved' }] } }, tq), /越权/);
  assert.throws(() => validateTopicRequest({ ...tq, payload: { ...tq.payload, case_refs: ['C009'], permitted_cases: [{ case_ref: 'C009', model_input_allowed: true }] } }), /禁用/);
  assert.throws(() => validateTopicRequest({ ...tq, payload: { ...tq.payload, permitted_cases: [{ case_ref: 'DEMO-C001', model_input_allowed: false }] } }), /许可/);
});

test('H01 contract index hashes match authoritative contract files', () => {
  const index = readFileSync(new URL('contract_index.md', base), 'utf8');
  const contract = new URL('../../../LYY/李彦颜_12.03交付/contracts/', import.meta.url);
  const entries = [...index.matchAll(/\| ([\w.]+) \| `([a-f0-9]{64})` \|/g)];
  assert.equal(entries.length, 24);
  for (const [, name, expected] of entries) {
    const file = ['schemas/', 'templates/', ''].map(p => new URL(p + name, contract)).find(existsSync);
    assert.ok(file, name); assert.equal(createHash('sha256').update(readFileSync(file)).digest('hex'), expected, name);
  }
});

test('Coze adapter handles valid output nestings and rejects malformed or markdown-fenced responses', async () => {
  const cfg = { token: 'TEST_ONLY', reportId: 'TEST_ONLY' };
  const sample = { ok: true };
  // 1. data is JSON string containing stringified output
  assert.deepEqual(await coze('REPORT', {}, cfg, async () => ({ ok: true, json: async () => ({ code: 0, data: JSON.stringify({ output: JSON.stringify(sample) }) }) })), sample);
  // 2. data is JSON string containing object output
  assert.deepEqual(await coze('REPORT', {}, cfg, async () => ({ ok: true, json: async () => ({ code: 0, data: JSON.stringify({ output: sample }) }) })), sample);
  // 3. data is JSON string containing root object directly
  assert.deepEqual(await coze('REPORT', {}, cfg, async () => ({ ok: true, json: async () => ({ code: 0, data: JSON.stringify(sample) }) })), sample);
  // 4. data is already an object containing stringified output
  assert.deepEqual(await coze('REPORT', {}, cfg, async () => ({ ok: true, json: async () => ({ code: 0, data: { output: JSON.stringify(sample) } }) })), sample);
  // 5. markdown fenced output -> INVALID_OUTPUT (422)
  await assert.rejects(() => coze('REPORT', {}, cfg, async () => ({ ok: true, json: async () => ({ code: 0, data: JSON.stringify({ output: '```json\n{"ok":true}\n```' }) }) })), e => e.code === 'INVALID_OUTPUT' && e.status === 422);
  // 6. non-JSON HTTP body -> INVALID_OUTPUT (422)
  await assert.rejects(() => coze('REPORT', {}, cfg, async () => ({ ok: true, json: async () => { throw new SyntaxError('bad'); } })), e => e.code === 'INVALID_OUTPUT' && e.status === 422);
  // 7. HTTP 504 -> UPSTREAM_TIMEOUT (retryable: true)
  await assert.rejects(() => coze('REPORT', {}, cfg, async () => ({ ok: false, status: 504 })), e => e.code === 'UPSTREAM_TIMEOUT' && e.details.retryable === true);
  // 8. Coze code != 0 -> UPSTREAM_UNAVAILABLE (retryable: false)
  await assert.rejects(() => coze('REPORT', {}, cfg, async () => ({ ok: true, json: async () => ({ code: 4000, msg: 'secret-token-should-not-leak' }) })), e => e.code === 'UPSTREAM_UNAVAILABLE' && !e.message.includes('secret'));
});

test('mocked Coze REPORT envelope is correlated, persisted with H05 summary, and invalid envelopes never save', async () => {
  const s = openStore(':memory:');
  const mock = wrong => async (_url, options) => {
    const request = JSON.parse(JSON.parse(options.body).parameters.request_json);
    assert.ok(request.payload.report_id); assert.deepEqual(request.payload.permitted_context_refs, []);
    assert.match(request.payload.period_start, /T00:00:00\+08:00$/); assert.match(request.payload.period_end, /T23:59:59\+08:00$/);
    const payload = { ...example('report_response').payload, report_id: request.payload.report_id, findings: [{ finding_id: 'FIND', statement: '已取得样例记录。', fact_ids: [request.payload.facts[0].fact_id] }], actions: [] };
    const response = { ...request, request_id: wrong ? 'wrong' : request.request_id, status: 'ok', error: null, payload };
    return { ok: true, json: async () => ({ code: 0, data: JSON.stringify({ output: JSON.stringify(response) }) }) };
  };
  try {
    const req = { space: 'demo', start: '2026-12-01', end: '2026-12-07', mode: 'coze', request_id: 'H01_MOCK' };
    const report = await createReport(s, req, { token: 'TEST_ONLY', reportId: 'TEST_ONLY', fetcher: mock(false) });
    assert.equal(report.output.report_id, report.id);
    assert.equal(report.workflow_response.request_id, req.request_id);
    assert.equal(report.h05_summary.model_input_allowed, false);
    assert.equal(report.h05_summary.report_id, report.id);
    assert.equal(buildReportSummary(report).data_status, 'demo');
    assert.ok(report.input.facts.some(f => f.value === null && typeof f.comparability_reason === 'string'));
    await assert.rejects(() => createReport(s, { ...req, request_id: 'H01_BAD' }, { token: 'TEST_ONLY', reportId: 'TEST_ONLY', fetcher: mock(true) }), /不一致/);
    assert.equal(s.db.prepare('SELECT count(*) AS n FROM reports').get().n, 1);
    await assert.rejects(() => coze('REPORT', {}, { token: 'TEST_ONLY', reportId: 'TEST_ONLY' }, async () => { throw Object.assign(new Error('test'), { name: 'TimeoutError' }); }), e => e.code === 'UPSTREAM_TIMEOUT' && e.details.retryable);
  } finally { s.close(); }
});

test('TOPIC adapter enforces pre-call permission filtering, blocks unconfigured H04, and never mutates formal topics', async () => {
  const s = openStore(':memory:');
  const server = apiServer(s);
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  try {
    const demo = s.read('demo');
    const demoCaseId = demo.cases[0].case_id;
    const demoChannelId = demo.channels[0].channel_id;
    const realBefore = s.read('real').topics;

    // 1. Pre-call C009/C010 block returns 403 PERMISSION_DENIED even before Coze config check
    const c009Res = await fetch(`${baseUrl}/api/topics/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        space: 'real',
        request_id: 'TOPIC-PERM-001',
        payload: {
          case_refs: ['C009'],
          permitted_cases: [{ case_ref: 'C009', summary: '化名案例', model_input_allowed: true }],
          project_context_refs: [],
          target_channel_ids: [s.read('real').channels[0].channel_id],
          report_summary: null,
        },
      }),
    });
    assert.equal(c009Res.status, 403);
    assert.equal((await c009Res.json()).error.code, 'PERMISSION_DENIED');

    // 2. Real space permitted case still blocked until H02 & org model permission granted
    await assert.rejects(() => runTopic(s, {
      space: 'real',
      request_id: 'TOPIC-REAL-001',
      payload: {
        case_refs: ['C001'],
        permitted_cases: [{ case_ref: 'C001', summary: '公开案例', model_input_allowed: true }],
        project_context_refs: [],
        target_channel_ids: [s.read('real').channels[0].channel_id],
        report_summary: null,
      },
    }, { token: 'TEST_ONLY', topicId: 'TEST_ONLY' }), e => e.code === 'PERMISSION_DENIED' && e.status === 403);

    // 3. Valid DEMO payload without COZE_TOPIC_WORKFLOW_ID returns 503 UPSTREAM_UNAVAILABLE
    await assert.rejects(() => runTopic(s, {
      space: 'demo',
      request_id: 'TOPIC-UNCFG-001',
      payload: {
        case_refs: [demoCaseId],
        permitted_cases: [{ case_ref: demoCaseId, summary: '模拟案例', model_input_allowed: true }],
        project_context_refs: [],
        target_channel_ids: [demoChannelId],
        report_summary: null,
      },
    }, {}), e => e.code === 'UPSTREAM_UNAVAILABLE' && e.status === 503);

    // 4. Mocked H04 TOPIC response passes validation, enforces review_status=pending & validation_result=untested, never writes DB
    const mockTopicFetcher = async (_url, options) => {
      const request = JSON.parse(JSON.parse(options.body).parameters.request_json);
      const response = {
        ...request,
        status: 'ok',
        error: null,
        payload: {
          candidates: [{
            candidate_ref: 'DEMO-CAND-1',
            candidate_version_ref: 'DEMO-CAND-1-v1',
            title: '公益透明纪实方向（测试）',
            target_audience: '关注公益透明度的公众',
            target_channel_ids: [demoChannelId],
            suggested_format: '活动纪实',
            evidence_case_refs: [demoCaseId],
            reason: '仅作待复核候选方向。',
            validation_metric_refs: [],
            risks: ['需复核案例权限与事实边界'],
            limitations: ['离线 Mock 测试，不代表真实选题模型效果'],
            review_required: true,
          }],
        },
      };
      return { ok: true, json: async () => ({ code: 0, data: JSON.stringify({ output: JSON.stringify(response) }) }) };
    };
    const topicResult = await runTopic(s, {
      space: 'demo',
      request_id: 'TOPIC-MOCK-001',
      payload: {
        case_refs: [demoCaseId],
        permitted_cases: [{ case_ref: demoCaseId, summary: '模拟案例', model_input_allowed: true }],
        project_context_refs: [],
        target_channel_ids: [demoChannelId],
        report_summary: null,
      },
    }, { token: 'TEST_ONLY', topicId: 'TEST_TOPIC_ID', fetcher: mockTopicFetcher });
    assert.equal(topicResult.persisted, false);
    assert.equal(topicResult.requires_human_review, true);
    assert.equal(topicResult.candidates[0].review_status, 'pending');
    assert.equal(topicResult.candidates[0].validation_result, 'untested');
    // Formal real H1/H2/H3 topics remain completely untouched (H1/H3 pending, H2 rejected, all untested)
    assert.deepEqual(s.read('real').topics, realBefore);
    assert.equal(realBefore.find(t => t.topic_id === 'TOPIC_H2_002')?.review_status, 'rejected');
    assert.ok(realBefore.every(t => t.validation_result === 'untested'));
  } finally {
    await new Promise(r => server.close(r));
    s.close();
  }
});
