import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from './server.mjs';
import { openDatabase } from './generationRecordService.mjs';
import { OpenAICompatibleProvider } from './modelProvider.mjs';
import http from 'node:http';

async function running(app) {
  const server = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  const port = server.address().port;
  return { server, url: `http://127.0.0.1:${port}` };
}
async function json(url, path, init = {}) {
  const r = await fetch(url + path, { ...init, headers: { 'Content-Type': 'application/json', ...(init.headers || {}) } });
  return { response: r, body: await r.json() };
}
const topicInput = { source: 'demo', platforms: ['示例平台'], user_requirement: '测试' };
const reportInput = { source: 'demo', account_id: 'CHANNEL_DEMO_001', platform: '示例平台', period_start: '2026-01-01', period_end: '2026-12-31' };

test('v1 and legacy APIs use envelopes and request IDs', async t => {
  const db = openDatabase(':memory:'); const { server, url } = await running(createApp({ db, config: { provider: 'mock', model: 'mock-model', retries: 1, timeout: 1000 } , logger: () => {} }));
  t.after(() => { server.close(); db.close(); });
  const modern = await json(url, '/api/v1/topics/generate', { method: 'POST', headers: { 'X-Request-ID': 'req_test_1' }, body: JSON.stringify(topicInput) });
  assert.equal(modern.response.status, 201); assert.equal(modern.body.success, true); assert.match(modern.body.meta.request_id, /^req_[0-9a-f]{32}$/); assert.equal(modern.response.headers.get('X-Request-ID'), modern.body.meta.request_id); assert.equal(modern.body.data.review_status, 'pending');
  const old = await json(url, '/api/topics/generations');
  assert.equal(old.body.success, true); assert.equal(old.body.data.items.length, 1);
  const bad = await json(url, '/api/v1/reports/generate', { method: 'POST', body: JSON.stringify({ ...reportInput, period_end: '2025-01-01' }) });
  assert.equal(bad.response.status, 422); assert.equal(bad.body.success, false); assert.equal(bad.body.error.code, 'VALIDATION_ERROR'); assert.ok(bad.body.meta.request_id);
});

test('report generation scopes account, platform and date to evidence metrics', async t => {
  const db = openDatabase(':memory:'); const { server, url } = await running(createApp({ db, config: { provider: 'mock', model: 'mock-model', retries: 1, timeout: 1000 }, logger: () => {} }));
  t.after(() => { server.close(); db.close(); });
  const x = await json(url, '/api/v1/reports/generate', { method: 'POST', body: JSON.stringify(reportInput) });
  assert.equal(x.response.status, 201); assert.equal(x.body.data.data_status, 'partial'); assert.deepEqual(x.body.data.key_findings[0].evidence_metric_ids, ['METRIC_DEMO_001']);
});

test('review is persisted and a second review returns state conflict', async t => {
  const db = openDatabase(':memory:'); const { server, url } = await running(createApp({ db, config: { provider: 'mock', model: 'mock-model', retries: 1, timeout: 1000 }, logger: () => {} }));
  t.after(() => { server.close(); db.close(); });
  const created = await json(url, '/api/v1/topics/generate', { method: 'POST', body: JSON.stringify(topicInput) });
  const id = created.body.data.topic_id;
  const first = await json(url, `/api/v1/topics/${id}/review`, { method: 'POST', body: JSON.stringify({ action: 'approve', reviewer: 'tester' }) });
  const second = await json(url, `/api/v1/topics/${id}/review`, { method: 'POST', body: JSON.stringify({ action: 'reject' }) });
  assert.equal(first.body.data.review_status, 'approved'); assert.equal(second.response.status, 409); assert.equal(second.body.error.code, 'REVIEW_STATE_ERROR');
});

test('institution JSON and CSV imports require preview and preserve source rows', async t => {
  const db = openDatabase(':memory:'); const { server, url } = await running(createApp({ db, config: { provider: 'mock', model: 'mock-model', retries: 1, timeout: 1000 }, logger: () => {} }));
  t.after(() => { server.close(); db.close(); });
  const account = [{ account_id: 'A1', account_name: '授权账号', platform: '抖音', organization: '齐志', status: 'active' }];
  const preview = await json(url, '/api/v1/import/accounts/preview', { method: 'POST', body: JSON.stringify(account) });
  assert.equal(preview.body.data.successful, 1);
  const committed = await json(url, '/api/v1/import/accounts', { method: 'POST', body: JSON.stringify({ preview_token: preview.body.data.preview_token }) });
  assert.equal(committed.response.status, 201);
  const csv = 'content_id,account_id,platform,title,publish_time,content_type,topic,url\nC1,A1,抖音,公益活动,2026-12-01,video,志愿服务,https://example.org/c1\n';
  const contentPreview = await json(url, '/api/v1/import/content/preview', { method: 'POST', headers: { 'Content-Type': 'text/csv' }, body: csv });
  assert.equal(contentPreview.body.data.successful, 1);
  const contentCommit = await json(url, '/api/v1/import/content', { method: 'POST', body: JSON.stringify({ preview_token: contentPreview.body.data.preview_token }) });
  assert.equal(contentCommit.response.status, 201);
  const context = await json(url, '/api/v1/contexts/institution');
  assert.equal(context.body.data.channels[0].channel_id, 'A1'); assert.equal(context.body.data.posts[0].post_id, 'C1');
  const dupPreview = await json(url, '/api/v1/import/accounts/preview', { method: 'POST', body: JSON.stringify(account) });
  assert.equal(dupPreview.body.data.failed, 1);
  const noPreview = await json(url, '/api/v1/import/cases', { method: 'POST', body: JSON.stringify({ rows: [] }) });
  assert.equal(noPreview.response.status, 400);
});

test('OpenAI-compatible provider maps authentication and non-JSON failures', async t => {
  const authServer = await new Promise(resolve => { const s = requirelessListen(401, resolve); });
  t.after(() => authServer.close());
  const auth = new OpenAICompatibleProvider({ provider: 'openai-compatible', model: 'x', key: 'secret', base: `http://127.0.0.1:${authServer.address().port}`, timeout: 1000, retries: 0 });
  await assert.rejects(() => auth.generateStructured({ systemPrompt: 'x', userPrompt: 'x', requestId: 'r' }), e => e.code === 'MODEL_AUTH_ERROR' && e.status === 401);
  const badServer = await new Promise(resolve => { const s = requirelessListen(200, resolve); });
  t.after(() => badServer.close());
  const bad = new OpenAICompatibleProvider({ provider: 'openai-compatible', model: 'x', key: 'secret', base: `http://127.0.0.1:${badServer.address().port}`, timeout: 1000, retries: 0 });
  await assert.rejects(() => bad.generateStructured({ systemPrompt: 'x', userPrompt: 'x', requestId: 'r' }), e => e.code === 'MODEL_OUTPUT_INVALID');
});
test('institution data is blocked from external providers without explicit authorization', async t => {
  const db = openDatabase(':memory:'); const { server, url } = await running(createApp({ db, config: { provider: 'openai-compatible', model: 'x', key: 'secret', base: 'http://127.0.0.1:9', retries: 0, timeout: 1000, allowInstitution: false }, logger: () => {} }));
  t.after(() => { server.close(); db.close(); });
  const x = await json(url, '/api/v1/topics/generate', { method: 'POST', body: JSON.stringify({ source: 'institution', platforms: ['抖音'] }) });
  assert.equal(x.response.status, 403); assert.equal(x.body.error.code, 'INSTITUTION_DATA_NOT_AUTHORIZED');
});
function requirelessListen(status, done) {
  const s = http.createServer((req, res) => { res.statusCode = status; res.setHeader('Content-Type', 'text/plain'); res.end(status === 200 ? 'not json' : 'no'); });
  s.listen(0, '127.0.0.1', () => done(s)); return s;
}

import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { mockTopic, mockReport } from './promptBuilder.mjs';
import { loadContext } from './context.mjs';
import { validateBusiness } from './validationService.mjs';

async function fixture(t, options = {}) {
  const events = [], db = openDatabase(':memory:');
  const config = { provider:'mock', model:'mock-model', timeout:1500, retries:1, ...options };
  const {server,url} = await running(createApp({db,config,logger:e => events.push(e)}));
  t.after(() => { server.close(); db.close(); });
  return { events, get:path => json(url,path), post:(path,body,headers) => json(url,path,{
    method:'POST', headers, body: typeof body==='string' ? body : JSON.stringify(body)
  }) };
}
async function modelFixture(t, answer, options) {
  const requests = [];
  const { server, url } = await running(http.createServer(async (req,res) => {
    let data = '';
    for await (const chunk of req) data += chunk;
    requests.push({id:req.headers['x-request-id'], path:req.url, body:JSON.parse(data)});
    const value = answer(requests.length);
    if (value === undefined) return;
    if (typeof value === 'number') {res.writeHead(value); res.end(); return;}
    res.end(JSON.stringify({choices:[{message:{content:value}}]}));
  }));
  t.after(() => {server.closeAllConnections(); server.close();});
  const api = await fixture(t,{provider:'openai-compatible',model:'test-model',key:'never-log-key',base:url, ...options});
  return {...api,requests,generate:()=>api.post('/api/v1/topics/generate',topicInput)};
}

test('timeout aborts a stalled compatible HTTP response, returning 504', async t=>{
  const api = await modelFixture(t,()=>undefined,{timeout:100,retries:0});
  const x = await api.generate();
  assert.equal(x.response.status,504); assert.equal(x.body.error.code,'MODEL_TIMEOUT');
  assert.equal(api.requests.length,1);
});
test('429 and authentication errors stop immediately', async t=>{
  for (const status of [429,401,403]) {
    const api = await modelFixture(t,()=>status);
    assert.equal((await api.generate()).response.status,status===403?401:status);
    assert.equal(api.requests.length,1);
  }
});
test('empty, malformed and schema-invalid output repair includes feedback and same request ID', async t=>{
  const topic = mockTopic(topicInput, loadContext('demo'));
  const api = await modelFixture(t,i=>['  ','{broken-secret','{}',JSON.stringify(topic)][i-1],{retries:3});
  const x = await api.generate();
  assert.equal(x.response.status,201); assert.equal(x.body.data.retries.length,3);
  assert.equal(api.requests.length,4);
  for(const [index,req] of api.requests.entries()) {
    assert.equal(req.id,x.body.meta.request_id); assert.equal(req.path,'/chat/completions');
    assert.equal(req.body.response_format.type,'json_object');
    if(index) assert.match(req.body.messages[1].content,/failed validation/);
  }
  assert.doesNotMatch(JSON.stringify(api.events),/broken-secret|never-log-key|测试/);
  assert.deepEqual(Object.keys((await api.get('/api/v1/system/config')).body.data).sort(),['backend_version','model','prompt_version','provider']);
});
test('invented case ID exhausts retry limit without saving a record',async t=>{
  const api = await modelFixture(t,()=>JSON.stringify({...mockTopic(topicInput,loadContext('demo')),evidence_case_ids:['UNKNOWN']}));
  const x=await api.generate();
  assert.equal(x.response.status,502); assert.equal(x.body.error.code,'MODEL_OUTPUT_INVALID');
  assert.equal(api.requests.length,2); assert.equal((await api.get('/api/v1/topics/generations')).body.data.total,0);
});
test('public case and metric derived from published counts require exact references',()=>{
  const context=loadContext('real'); const c=context.cases.find(c=>Number.isFinite(c.likes));
  assert.ok(c); context.cases=[c]; context.metrics=[{metric_id:`PUBLIC_CASE_METRIC_${c.case_id}_LIKES`,likes:c.likes}];
  const topic=mockTopic(topicInput,context), report=mockReport(reportInput,context);
  assert.equal(topic.evidence_case_ids[0],c.case_id);
  validateBusiness('topic',topic,context); validateBusiness('report',report,context);
  topic.evidence_metric_ids=['invented']; report.key_findings[0].evidence_metric_ids=['invented'];
  assert.throws(()=>validateBusiness('topic',topic,context)); assert.throws(()=>validateBusiness('report',report,context));
  assert.throws(()=>validateBusiness('report',report,{metrics:[]}));
});
test('legacy create, review, list and detail share v1 history, audit logs and source isolation', async t=>{
  const {get,post,events}=await fixture(t);
  const headers={'X-Request-ID':'req_repeat'};
  const topic=await post('/api/topics/generate',{...topicInput,user_requirement:'private-text'},headers);
  const other=await post('/api/v1/topics/generate',{...topicInput,source:'real'},headers);
  assert.notEqual(topic.body.meta.request_id,other.body.meta.request_id);
  const history=(await get('/api/v1/topics/generations?source=real&page_size=1')).body.data;
  assert.equal(history.total,1); assert.equal(history.items[0].source,'real');
  assert.equal((await get('/api/v1/topics/generations?source=institution')).body.data.total,0);
  assert.equal((await post(`/api/topics/${topic.body.data.topic_id}/review`,{action:'approve'})).response.status,200);
  const report=(await post('/api/reports/generate',reportInput)).body.data;
  const path=`/api/reports/${report.report_id}`;
  const review=await post(path+'/review',{action:'reject',comment:'private-text'});
  assert.equal(review.response.status,200);
  for(const item of [(await get(path)).body.data,(await get('/api/reports')).body.data.items[0],(await get(path.replace('/api/','/api/v1/'))).body.data]) {
    assert.equal(item.review_status,'rejected'); assert.ok(item.reviewed_at); assert.equal(item.review_request_id,review.body.meta.request_id);
  }
  assert.ok(events.some(e=>e.action==='reject' && e.generation_request_id===report.request_id && e.request_id===review.body.meta.request_id));
  assert.ok(events.some(e=>e.action==='response' && e.status===201 && e.duration_ms>=0 && e.method==='POST'));
  await get('/api/v1/unknown/private-text');
  await get('/api/v1/reports/private-text');
  assert.ok(events.some(e=>e.route==='/api/v1/reports/:id' && e.status===404));
  assert.doesNotMatch(JSON.stringify(events),/private-text/);
});
test('unknown route, bad JSON, mismatched account, empty range and pagination',async t=>{
  const {get,post}=await fixture(t);
  for (const [x,status] of [[await get('/api/v1/unknown'),404],[await post('/api/v1/topics/generate','{'),400],
    [await get('/api/v1/reports?page=0'),422],[await post('/api/v1/reports/generate',{...reportInput,platform:'wrong'}),422],
    [await post('/api/v1/reports/generate',{...reportInput,account_id:'wrong'}),404]]) {
    assert.equal(x.response.status,status); assert.equal(x.body.success,false); assert.ok(Array.isArray(x.body.error.details));
    assert.equal(x.response.headers.get('x-request-id'),x.body.meta.request_id); assert.ok(Date.parse(x.body.meta.timestamp));
  }
  const empty=(await post('/api/v1/reports/generate',{...reportInput,period_end:'2026-01-02'})).body.data;
  assert.equal(empty.data_status,'insufficient'); assert.deepEqual(empty.key_findings,[]); assert.deepEqual(empty.anomalies,[]);
});
test('import rejects missing fields, reused IDs, invalid dates, unsafe counts and mismatched ownership',async t=>{
  const {get,post}=await fixture(t);
  const base='/api/v1/import/';
  const preview=async (kind,rows)=>(await post(base+kind+'/preview',rows)).body.data;
  async function commit(kind,rows) {
    const {preview_token,request_id}=await preview(kind,rows);
    const path=base+kind;
    assert.equal((await post(path,{preview_token,rows:[]})).response.status,400);
    const result=await post(path,{preview_token}); assert.equal(result.response.status,201);
    assert.equal(result.body.data.preview_request_id,request_id);
    assert.equal((await post(path,{preview_token})).response.status,400);
    const detail=(await get('/api/v1/imports/'+result.body.data.import_id)).body.data;
    assert.equal(detail.rows.length,rows.length); return detail;
  }
  const invalid=await preview('accounts',[{account_id:'A'}]);
  assert.ok(invalid.issues.some(i=>i.field==='account_name' && i.row===2));
  assert.equal((await post(base+'accounts',{preview_token:invalid.preview_token})).response.status,422);
  await commit('accounts',['A','B'].map(account_id=>({account_id,account_name:'示例',platform:'P'})));
  const content={account_id:'A',content_id:'C',platform:'P',title:'示例'};
  assert.equal((await preview('content',[{...content,content_id:'A'},{...content,platform:'X'}])).failed,2);
  await commit('content',[content]);
  const m={metric_id:'M',account_id:'A',content_id:'C',platform:'P',period_start:'2026-01-01',period_end:'2026-02-01'};
  for (const override of [{views:-1},{likes:'9007199254740992'},{period_end:'2026-02-29'},{period_end:'2025-01-01'},{account_id:'B'}]) {
    assert.equal((await preview('metrics',[{...m,...override}])).failed,1);
  }
  const detail=await commit('metrics',[{...m,views:0}]); assert.equal(detail.rows[0].data.likes,null); assert.equal(detail.rows[0].data.views,0);
  assert.equal((await get('/api/v1/imports')).body.data.total,3);
});
test('mock smoke script checks both public evidence paths with no real provider',()=>{
  const stdout=execFileSync(process.execPath,[fileURLToPath(new URL('./smoke.mjs',import.meta.url)),'--mock'],{encoding:'utf8',env:{...process.env,AI_API_KEY:'never-log-key'}});
  assert.doesNotMatch(stdout,/never-log-key/);
  const result=JSON.parse(stdout); assert.equal(result.mode,'mock'); assert.ok(result.topic.evidence_cases && result.report.evidence_metrics);
});

test('compatible transport limits public fields and validates both task responses', async t => {
  const snapshot = loadContext('real');
  const account = snapshot.channels[0];
  const input = { ...reportInput, source:'real', account_id:account.channel_id, platform:account.platform };
  const api = await modelFixture(t, i => JSON.stringify(i === 1 ? mockTopic(topicInput, snapshot) : mockReport(input, snapshot)));
  assert.equal((await api.post('/api/v1/topics/generate', {...topicInput,source:'real'})).response.status, 201);
  const report = await api.post('/api/v1/reports/generate', input);
  assert.equal(report.response.status, 201);
  assert.equal(report.body.data.data_status,'insufficient');
  assert.equal(api.requests.length, 2);
  const outbound = api.requests.map(x => x.body.messages[1].content).join(' ');
  assert.match(outbound, /case_id/);
  assert.doesNotMatch(outbound, /source_url|features|account_name|profile_url|organization|reference_value|https?:/);
  assert.ok(!outbound.includes(snapshot.cases[0].title));
});
