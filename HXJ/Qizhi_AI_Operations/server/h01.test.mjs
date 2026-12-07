import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { validateEnvelope, validateTopicRequest, validateTopicResponse, unwrapReport } from './workflow-protocol.mjs';
import { validateReport } from './reports.mjs';
import { createReport, coze } from './reports.mjs';
import { openStore } from './store.mjs';
const base=new URL('../../../LYY/第三周交付/H01/',import.meta.url);
const example=name=>JSON.parse(readFileSync(new URL(`examples/${name}_demo.json`,base),'utf8'));
test('H01 authoritative REPORT and TOPIC fixtures pass adapter validation',()=>{
  const req=example('report_request'),res=example('report_response');
  validateEnvelope(req);validateReport(unwrapReport(res,req),req.payload);
  const topicReq=example('topic_request');validateTopicRequest(topicReq);validateTopicResponse(example('topic_response'),topicReq);
  validateEnvelope(example('topic_error_permission'));
});
test('H01 rejects response identity mismatches, missing item IDs and unapproved candidates',()=>{
  const req=example('report_request'),res=example('report_response');
  assert.throws(()=>unwrapReport({...res,request_id:'OTHER'},req),/不一致/);
  assert.throws(()=>unwrapReport({...res,payload:{...res.payload,report_id:'OTHER'}},req),/编号/);
  assert.throws(()=>validateReport({...res.payload,findings:[{statement:'说明',fact_ids:['DEMO-F001']}]},req.payload),/编号/);
  const tq=example('topic_request'),tr=example('topic_response');
  assert.throws(()=>validateTopicResponse({...tr,payload:{candidates:[{...tr.payload.candidates[0],review_status:'approved'}]}},tq),/越权/);
  assert.throws(()=>validateTopicRequest({...tq,payload:{...tq.payload,case_refs:['C009'],permitted_cases:[{case_ref:'C009',model_input_allowed:true}]}}),/禁用/);
  assert.throws(()=>validateTopicRequest({...tq,payload:{...tq.payload,permitted_cases:[{case_ref:'DEMO-C001',model_input_allowed:false}]}}),/许可/);
});
test('H01 contract index hashes match authoritative contract files',()=>{
  const index=readFileSync(new URL('contract_index.md',base),'utf8');
  const contract=new URL('../../../LYY/李彦颜_12.03交付/contracts/',import.meta.url);
  const entries=[...index.matchAll(/\| ([\w.]+) \| `([a-f0-9]{64})` \|/g)];
  assert.equal(entries.length,24);
  for(const [,name,expected] of entries) {
    const file=['schemas/','templates/',''].map(p=>new URL(p+name,contract)).find(existsSync);
    assert.ok(file,name);assert.equal(createHash('sha256').update(readFileSync(file)).digest('hex'),expected,name);
  }
});
test('mocked Coze REPORT envelope is correlated and persisted; invalid envelopes never save',async()=>{
  const s=openStore(':memory:');
  const mock=wrong=>async(_url,options)=>{
    const request=JSON.parse(JSON.parse(options.body).parameters.request_json);
    assert.ok(request.payload.report_id);assert.deepEqual(request.payload.permitted_context_refs,[]);
    assert.match(request.payload.period_start,/T00:00:00\+08:00$/);assert.match(request.payload.period_end,/T23:59:59\+08:00$/);
    const payload={...example('report_response').payload,report_id:request.payload.report_id,findings:[{finding_id:'FIND',statement:'已取得样例记录。',fact_ids:[request.payload.facts[0].fact_id]}],actions:[]};
    const response={...request,request_id:wrong?'wrong':request.request_id,status:'ok',error:null,payload};
    return {ok:true,json:async()=>({code:0,data:JSON.stringify({output:JSON.stringify(response)})})};
  };
  try{
    const req={space:'demo',start:'2026-12-01',end:'2026-12-07',mode:'coze',request_id:'H01_MOCK'};
    const report=await createReport(s,req,{token:'TEST_ONLY',reportId:'TEST_ONLY',fetcher:mock(false)});
    assert.equal(report.output.report_id,report.id);assert.equal(report.workflow_response.request_id,req.request_id);
    await assert.rejects(()=>createReport(s,{...req,request_id:'H01_BAD'},{token:'TEST_ONLY',reportId:'TEST_ONLY',fetcher:mock(true)}),/不一致/);
    assert.equal(s.db.prepare('SELECT count(*) AS n FROM reports').get().n,1);
    await assert.rejects(()=>coze('REPORT',{}, {token:'TEST_ONLY',reportId:'TEST_ONLY'},async()=>{throw Object.assign(new Error('test'),{name:'TimeoutError'});}),e=>e.code==='UPSTREAM_TIMEOUT'&&e.details.retryable);
  }finally{s.close();}
});
