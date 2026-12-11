import test from 'node:test';
import assert from 'node:assert/strict';
import { isSafeLlmBaseUrl, isDirectLlmConfigured, buildChatCompletionsUrl } from './report-workflow.mjs';
import { createReport } from './reports.mjs';
import { apiServer } from './http.mjs';
import { openStore } from './store.mjs';

const OLLAMA = { llmBaseUrl: 'http://127.0.0.1:11434/v1', llmModel: 'qwen2.5:7b' };
const CLOUD = { llmBaseUrl: 'https://api.deepseek.com/v1', llmModel: 'deepseek-chat', llmApiKey: 'TEST_ONLY_KEY' };
const req = id => ({ space: 'demo', start: '2026-12-01', end: '2026-12-07', mode: 'direct', request_id: id });

function llmMock(mutate) {
  const calls = [];
  const fetcher = async (url, options) => {
    calls.push({ url, options });
    const envelope = JSON.parse(JSON.parse(options.body).messages[1].content);
    let payload = {
      report_id: envelope.payload.report_id,
      summary: '当前仅能描述已导入记录的覆盖情况。',
      findings: [{ finding_id: 'OBS1', statement: '已取得账号发布记录。', fact_ids: [envelope.payload.facts[0].fact_id] }],
      actions: [{ action_id: 'ACTION1', statement: '后续补采同口径窗口数据。', fact_ids: [envelope.payload.facts[0].fact_id], kind: 'hypothesis', validation_metric_refs: [] }],
      limitations: ['没有可靠月捐归因数据。'],
    };
    let content = { ...envelope, status: 'ok', error: null, payload };
    if (mutate) content = mutate(content, envelope);
    const text = typeof content === 'string' ? content : JSON.stringify(content);
    return { ok: true, json: async () => ({ choices: [{ message: { content: text } }] }) };
  };
  return { fetcher, calls };
}

test('direct LLM config safety: local without key ok; cloud needs https + key; private/metadata hosts rejected', () => {
  assert.ok(isSafeLlmBaseUrl('http://127.0.0.1:11434/v1'));
  assert.ok(isDirectLlmConfigured(OLLAMA));
  assert.ok(isDirectLlmConfigured(CLOUD));
  assert.ok(!isDirectLlmConfigured({ ...CLOUD, llmApiKey: '' }));
  assert.ok(!isDirectLlmConfigured({ ...CLOUD, llmBaseUrl: 'http://api.deepseek.com/v1' }));
  assert.ok(!isSafeLlmBaseUrl('http://169.254.169.254/latest'));
  assert.ok(!isSafeLlmBaseUrl('https://192.168.1.5/v1'));
  assert.ok(!isDirectLlmConfigured({ llmBaseUrl: OLLAMA.llmBaseUrl }));
  assert.equal(buildChatCompletionsUrl('https://x.com/v1/'), 'https://x.com/v1/chat/completions');
  assert.equal(buildChatCompletionsUrl('https://x.com/v1/chat/completions'), 'https://x.com/v1/chat/completions');
});

test('direct workflow: OpenAI-compatible request, 6-node trace, provider meta, H05 stays model_input_allowed=false', async () => {
  const s = openStore(':memory:');
  try {
    const { fetcher, calls } = llmMock();
    const report = await createReport(s, req('DIRECT_OK'), { ...CLOUD, fetcher });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, 'https://api.deepseek.com/v1/chat/completions');
    const body = JSON.parse(calls[0].options.body);
    assert.equal(body.model, 'deepseek-chat');
    assert.deepEqual(body.response_format, { type: 'json_object' });
    assert.equal(body.messages[0].role, 'system');
    assert.equal(calls[0].options.headers.Authorization, 'Bearer TEST_ONLY_KEY');
    assert.deepEqual(report.workflow_trace.map(t => t.node), ['Start', 'ValidateInput', 'BranchInputValid', 'LLM_ReportExplain', 'ValidateOutput', 'End']);
    assert.equal(report.provider_meta.provider, 'direct_llm');
    assert.equal(report.h05_summary.model_input_allowed, false);
    assert.ok(!JSON.stringify(report).includes('TEST_ONLY_KEY'));
    // Ollama: no Authorization header, JSON mode can be disabled
    const second = llmMock();
    await createReport(s, req('DIRECT_OLLAMA'), { ...OLLAMA, llmJsonMode: false, fetcher: second.fetcher });
    assert.equal(second.calls[0].options.headers.Authorization, undefined);
    assert.equal(JSON.parse(second.calls[0].options.body).response_format, undefined);
  } finally { s.close(); }
});

test('direct workflow guards: real space, unconfigured, bad output and upstream failures never save', async () => {
  const s = openStore(':memory:');
  const count = () => s.db.prepare('SELECT count(*) AS n FROM reports').get().n;
  try {
    let called = 0;
    const spy = async () => { called++; throw new Error('must not be called'); };
    await assert.rejects(() => createReport(s, { ...req('D_REAL'), space: 'real' }, { ...CLOUD, fetcher: spy }), e => e.code === 'PERMISSION_DENIED' && e.status === 403);
    assert.equal(called, 0);
    await assert.rejects(() => createReport(s, req('D_UNCFG'), {}), e => e.code === 'UPSTREAM_UNAVAILABLE' && e.status === 503);
    const bad = {
      fence: () => '```json\n{}\n```',
      digit: c => ({ ...c, payload: { ...c.payload, summary: '增长99' } }),
      numeral: c => ({ ...c, payload: { ...c.payload, summary: '百分之九十' } }),
      badfact: c => ({ ...c, payload: { ...c.payload, findings: [{ finding_id: 'X', statement: '说明', fact_ids: ['F999'] }] } }),
      approved: c => ({ ...c, payload: { ...c.payload, findings: [{ ...c.payload.findings[0], review_status: 'approved' }] } }),
      causal: c => ({ ...c, payload: { ...c.payload, summary: '导致月捐增长' } }),
      notjson: () => '不是JSON',
    };
    for (const [name, fn] of Object.entries(bad)) {
      await assert.rejects(() => createReport(s, req(`D_BAD_${name}`), { ...CLOUD, fetcher: llmMock(fn).fetcher }), e => e.code === 'INVALID_OUTPUT' && e.status === 422, name);
    }
    await assert.rejects(() => createReport(s, req('D_TO'), { ...CLOUD, fetcher: async () => { throw Object.assign(new Error('t'), { name: 'TimeoutError' }); } }), e => e.code === 'UPSTREAM_TIMEOUT' && e.details.retryable === true);
    await assert.rejects(() => createReport(s, req('D_504'), { ...CLOUD, fetcher: async () => ({ ok: false, status: 504 }) }), e => e.code === 'UPSTREAM_TIMEOUT' && e.details.retryable === true);
    await assert.rejects(() => createReport(s, req('D_500'), { ...CLOUD, fetcher: async () => ({ ok: false, status: 500 }) }), e => e.code === 'UPSTREAM_UNAVAILABLE');
    assert.equal(count(), 0);
  } finally { s.close(); }
});

test('/api/health reports direct workflow readiness without leaking secrets', async () => {
  const s = openStore(':memory:');
  const server = apiServer(s, { ...CLOUD, token: 'COZE_SECRET' });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  try {
    const text = await (await fetch(`http://127.0.0.1:${server.address().port}/api/health`)).text();
    const health = JSON.parse(text);
    assert.equal(health.direct_report_configured, true);
    assert.equal(health.direct_report_model, 'deepseek-chat');
    assert.ok(!text.includes('TEST_ONLY_KEY') && !text.includes('COZE_SECRET'));
  } finally { await new Promise(r => server.close(r)); s.close(); }
});


test('invalid model output gets one bounded correction without weakening evidence checks', async()=>{
 const s=openStore(':memory:');try{
  let n=0;const mock=llmMock(c=>++n===1?{...c,payload:{...c.payload,summary:'增长99'}}:c);
  const report=await createReport(s,req('CORRECT_ONCE'),{...CLOUD,fetcher:mock.fetcher});
  assert.equal(mock.calls.length,2);assert.equal(report.provider_meta.attempts,2);
  const retry=JSON.parse(mock.calls[1].options.body);assert.equal(retry.messages.length,4);assert.match(retry.messages[3].content,/summary含禁用数字或数词字符：9/);
  assert.equal(report.workflow_trace.length,6);assert.equal(report.output.summary,'当前仅能描述已导入记录的覆盖情况。');
  const bad=llmMock(c=>({...c,payload:{...c.payload,findings:[{finding_id:'X',statement:'缺少数据',fact_ids:['FAKE']}]}}));
  await assert.rejects(()=>createReport(s,req('BAD_AFTER_REPAIR'),{...CLOUD,fetcher:bad.fetcher}),e=>e.code==='INVALID_OUTPUT');
  assert.equal(bad.calls.length,2);assert.equal(s.db.prepare('SELECT count(*) n FROM reports').get().n,1);
  let authCalls=0;await assert.rejects(()=>createReport(s,req('AUTH_NO_RETRY'),{...CLOUD,fetcher:async()=>{authCalls++;return {ok:false,status:401};}}),e=>e.details.upstream_status===401&&/鉴权/.test(e.message));assert.equal(authCalls,1);
 }finally{s.close();}
});

test('correction shares total timeout instead of granting a fresh model budget',async()=>{
 const {setTimeout:wait}=await import('node:timers/promises');const s=openStore(':memory:');let calls=0;
 try{const invalid=llmMock(c=>({...c,payload:{...c.payload,summary:'99'}}));
  await assert.rejects(()=>createReport(s,req('REPAIR_BUDGET'),{...CLOUD,timeoutMs:120,fetcher:async(...args)=>{calls++;await wait(80,null,{signal:args[1].signal});return invalid.fetcher(...args);}}),e=>e.code==='UPSTREAM_TIMEOUT');assert.equal(calls,2);assert.equal(s.db.prepare('SELECT count(*) n FROM reports').get().n,0);
 }finally{s.close();}
});


test('nonquantitative idioms and missing-value disclaimers pass, measured or invented numerals still fail',async()=>{
 const {validateReport}=await import('./reports.mjs');const {unverifiedNumerals}=await import('./report-text.mjs');
 for(const text of ['同一批作品需进一步复核。','仅能确认这一项事实，其他覆盖有限。','缺失值不可视为零。','未按零处理，统一口径后评估。'])assert.deepEqual(unverifiedNumerals(text),[]);
 for(const text of ['同一批作品有一百次播放','统一为零条','增长99','百分之九十','增加两万','播放量为零','不可视为零，实际有九条'])assert.ok(unverifiedNumerals(text).length>0,text);
 const input={facts:[{fact_id:'F1'}]};const output={report_id:'R',summary:'同一批作品需进一步复核。',findings:[{finding_id:'O',statement:'缺失值不可视为零。',fact_ids:['F1']}],actions:[],limitations:['数据覆盖有限，未按零处理。']};
 assert.doesNotThrow(()=>validateReport(output,input));assert.throws(()=>validateReport({...output,summary:'播放量为零'},input),e=>e.code==='INVALID_OUTPUT');
});
