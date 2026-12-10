import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openStore } from './store.mjs';
import { apiServer } from './http.mjs';
import { maskApiKey, testLlmConnection } from './settings.mjs';

test('settings API saves to local server file, masks key, updates health and enables direct report immediately', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'qizhi-settings-'));
  const settingsPath = join(dir, 'llm-settings.json');
  const store = openStore(':memory:');
  const calls = [];
  const fetcher = async (url, options) => {
    calls.push({ url, options });
    if (url.endsWith('/models')) return { ok: true, status: 200 };
    const envelope = JSON.parse(JSON.parse(options.body).messages[1].content);
    const response = {
      ...envelope,
      status: 'ok',
      error: null,
      payload: {
        report_id: envelope.payload.report_id,
        summary: '当前仅能描述样例账号的覆盖情况。',
        findings: [{ finding_id: 'OBS1', statement: '已取得账号发布记录。', fact_ids: [envelope.payload.facts[0].fact_id] }],
        actions: [{ action_id: 'ACTION1', statement: '后续补齐同口径观测记录。', fact_ids: [envelope.payload.facts[0].fact_id], kind: 'hypothesis', validation_metric_refs: [] }],
        limitations: ['没有可靠月捐归因数据。'],
      },
    };
    return { ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify(response) } }] }) };
  };
  const server = apiServer(store, { settingsPath, fetcher });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const secretKey = 'sk-test-secret-987654321';
  try {
    // Initially unconfigured
    const initHealth = await (await fetch(`${base}/api/health`)).json();
    assert.equal(initHealth.direct_report_configured, false);
    assert.equal(maskApiKey(secretKey), 'sk-****4321');
    assert.equal(maskApiKey('short'), '已配置');

    // Save cloud settings via UI endpoint
    const saveRes = await fetch(`${base}/api/settings/llm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        llm_base_url: 'https://api.deepseek.com/v1',
        llm_model: 'deepseek-chat',
        llm_api_key: secretKey,
        llm_json_mode: true,
        llm_timeout_ms: 45000,
      }),
    });
    assert.equal(saveRes.status, 200);
    const saveText = await saveRes.text();
    assert.ok(!saveText.includes(secretKey), 'plaintext API key must never be returned');
    const savedView = JSON.parse(saveText);
    assert.equal(savedView.configured, true);
    assert.equal(savedView.source, 'ui_local');
    assert.equal(savedView.has_api_key, true);
    assert.equal(savedView.api_key_masked, 'sk-****4321');
    assert.ok(existsSync(settingsPath));

    // GET /api/settings/llm and /api/health reflect update immediately without exposing key
    const getText = await (await fetch(`${base}/api/settings/llm`)).text();
    assert.ok(!getText.includes(secretKey));
    const healthText = await (await fetch(`${base}/api/health`)).text();
    assert.ok(!healthText.includes(secretKey));
    const health = JSON.parse(healthText);
    assert.equal(health.direct_report_configured, true);
    assert.equal(health.direct_report_model, 'deepseek-chat');

    // Update model without re-entering API key preserves existing key
    const updateRes = await fetch(`${base}/api/settings/llm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        llm_base_url: 'https://api.deepseek.com/v1',
        llm_model: 'deepseek-reasoner',
      }),
    });
    assert.equal(updateRes.status, 200);
    const updated = await updateRes.json();
    assert.equal(updated.llm_model, 'deepseek-reasoner');
    assert.equal(updated.has_api_key, true);
    assert.equal(updated.api_key_masked, 'sk-****4321');

    // Connectivity probe works via HTTP
    const probeRes = await fetch(`${base}/api/settings/llm/test`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    assert.equal(probeRes.status, 200);
    const probe = await probeRes.json();
    assert.equal(probe.ok, true);

    // Direct report generation immediately uses UI-saved settings without server restart
    const reportRes = await fetch(`${base}/api/reports`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ space: 'demo', start: '2026-12-01', end: '2026-12-07', mode: 'direct', request_id: 'UI_SETTINGS_DIRECT_1' }),
    });
    assert.equal(reportRes.status, 200);
    const reportText = await reportRes.text();
    assert.ok(!reportText.includes(secretKey));
    const report = JSON.parse(reportText);
    assert.equal(report.provider_meta.model, 'deepseek-reasoner');
    assert.equal(report.workflow_trace.length, 6);

    // Clear key + switch to local Ollama succeeds without API key
    const ollamaRes = await fetch(`${base}/api/settings/llm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        llm_base_url: 'http://127.0.0.1:11434/v1',
        llm_model: 'qwen2.5:7b',
        clear_api_key: true,
      }),
    });
    assert.equal(ollamaRes.status, 200);
    const ollamaView = await ollamaRes.json();
    assert.equal(ollamaView.configured, true);
    assert.equal(ollamaView.has_api_key, false);
    assert.equal(ollamaView.is_local_endpoint, true);

    // Reset deletes saved settings file and reverts to unconfigured
    const resetRes = await fetch(`${base}/api/settings/llm/reset`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    assert.equal(resetRes.status, 200);
    const resetView = await resetRes.json();
    assert.equal(resetView.configured, false);
    assert.equal(resetView.source, 'none');
    assert.ok(!existsSync(settingsPath));
  } finally {
    await new Promise(r => server.close(r));
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('settings API rejects unsafe URLs, missing cloud API keys, and handles probe failure statuses', async () => {
  const store = openStore(':memory:');
  const server = apiServer(store, {});
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    // Missing cloud key -> 400
    const noKey = await fetch(`${base}/api/settings/llm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ llm_base_url: 'https://api.deepseek.com/v1', llm_model: 'deepseek-chat' }),
    });
    assert.equal(noKey.status, 400);

    // Unsafe plain HTTP external URL -> 400
    const badHttp = await fetch(`${base}/api/settings/llm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ llm_base_url: 'http://api.deepseek.com/v1', llm_model: 'deepseek-chat', llm_api_key: 'sk-12345678' }),
    });
    assert.equal(badHttp.status, 400);

    // Metadata IP -> 400
    const metaIp = await fetch(`${base}/api/settings/llm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ llm_base_url: 'https://169.254.169.254/v1', llm_model: 'x', llm_api_key: 'sk-12345678' }),
    });
    assert.equal(metaIp.status, 400);

    // Probe unit tests: 401, 404 partial-ok, network error
    const cfg = { llmBaseUrl: 'https://ark.cn-beijing.volces.com/api/v3', llmModel: 'ep-demo', llmApiKey: 'sk-secret-1234' };
    const r401 = await testLlmConnection(cfg, async () => ({ ok: false, status: 401 }));
    assert.equal(r401.ok, false);
    assert.match(r401.message, /鉴权失败/);
    assert.ok(!r401.message.includes('sk-secret'));

    const r404 = await testLlmConnection(cfg, async () => ({ ok: false, status: 404 }));
    assert.equal(r404.ok, true);
    assert.equal(r404.partial, true);

    const rNet = await testLlmConnection(cfg, async () => { throw new Error('ECONNREFUSED'); });
    assert.equal(rNet.ok, false);
    assert.equal(rNet.status, 0);
  } finally {
    await new Promise(r => server.close(r));
    store.close();
  }
});
