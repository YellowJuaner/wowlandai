import test from 'node:test';
import assert from 'node:assert/strict';
import {openStore} from './store.mjs';
import {generateTopics,listTopicRuns,reviewCandidate} from './topic-workflow.mjs';
import {apiServer} from './http.mjs';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
const request=s=>({space:'demo',request_id:'TOPIC-TEST',mode:'offline',case_ids:[s.read('demo').cases[0].case_id],channel_ids:[s.read('demo').channels[0].channel_id]});
const mock=(bad=false)=>async(_url,options)=>{
 const body=JSON.parse(options.body),e=JSON.parse(body.messages[1].content);
 assert.match(body.messages[0].content,/选题/);assert.equal(e.workflow_kind,'TOPIC');
 const c={candidate_ref:'AI1',candidate_version_ref:'AI1-v1',title:'公益活动参与过程',target_audience:'公众',target_channel_ids:e.payload.target_channel_ids,suggested_format:'活动纪实',evidence_case_refs:bad?['GHOST']:e.payload.case_refs,reason:'根据输入案例探索待验证叙事。',validation_metric_refs:['评论分类计数'],risks:['素材授权待核'],limitations:['演示样例不代表真实结果'],review_required:true};
 return {ok:true,json:async()=>({choices:[{message:{content:JSON.stringify({...e,status:'ok',error:null,payload:{candidates:[c]}})}}]})};
};
test('candidate persistence and review add a new pending topic without changing prior records',async()=>{
 const s=openStore(':memory:');try{const req=request(s),before=s.read('real').topics,old=s.read('demo').topics;
 const run=await generateTopics(s,req);assert.equal((await generateTopics(s,req)).request_id,run.request_id);assert.equal(listTopicRuns(s,'demo').length,1);
 const result=reviewCandidate(s,{space:'demo',request_id:req.request_id,candidate_ref:run.candidates[0].candidate_ref,decision:'accepted',note:'DEMO核对通过，仅纳入待审'});
 const topic=s.read('demo').topics.find(t=>t.topic_id===result.topic_id);assert.equal(topic.review_status,'pending');assert.equal(topic.validation_result,'untested');assert.equal(s.read('demo').topics.length,old.length+1);assert.deepEqual(s.read('real').topics,before);
 assert.throws(()=>reviewCandidate(s,{space:'demo',request_id:req.request_id,candidate_ref:run.candidates[0].candidate_ref,decision:'accepted',note:'重复'}),/已有复核/);
 }finally{s.close();}
});
test('direct TOPIC validates references and uses only server-owned demo case text',async()=>{
 const s=openStore(':memory:');try{const req={...request(s),mode:'direct',payload:{permitted_cases:[{summary:'SHOULD_NOT_LEAK'}]}};
 const config={llmBaseUrl:'http://127.0.0.1:11434/v1',llmModel:'TEST_ONLY',fetcher:mock()};
 const run=await generateTopics(s,req,config);assert.equal(run.mode,'direct');assert.equal(run.workflow_trace.length,6);assert.ok(!JSON.stringify(run.workflow_request).includes('SHOULD_NOT_LEAK'));
 await assert.rejects(()=>generateTopics(s,{...req,request_id:'BAD'},{...config,fetcher:mock(true)}),/无效证据/);assert.equal(listTopicRuns(s,'demo').length,1);
 let calls=0;await assert.rejects(()=>generateTopics(s,{...req,space:'real'},{...config,fetcher:()=>{calls++;}}),/许可/);assert.equal(calls,0);
 await assert.rejects(()=>generateTopics(s,{...req,request_id:'NO_CONFIG'},{}),/未配置/);
 }finally{s.close();}
});
test('HTTP UI workflow shares in-flight request, saves candidates and records needs-changes review',async()=>{
 const s=openStore(':memory:');let calls=0;const config={llmBaseUrl:'http://127.0.0.1:11434/v1',llmModel:'TEST_ONLY',fetcher:async(...args)=>{calls++;return mock()(...args);}};
 const server=apiServer(s,config);await new Promise(r=>server.listen(0,'127.0.0.1',r));const base=`http://127.0.0.1:${server.address().port}`;
 const post=(path,body)=>fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 try{const req={...request(s),mode:'direct'};const responses=await Promise.all([post('/api/topics/generate',req),post('/api/topics/generate',req)]);assert.ok(responses.every(r=>r.ok));assert.equal(calls,1);
 const runs=await(await fetch(base+'/api/topics/candidates?space=demo')).json();assert.equal(runs.length,1);
 const review=await post('/api/topics/review',{space:'demo',request_id:req.request_id,candidate_ref:runs[0].candidates[0].candidate_ref,decision:'needs_changes',note:'需要补充执行成本'});assert.equal(review.status,200);assert.equal(s.read('demo').topics.length,1);
 }finally{await new Promise(r=>server.close(r));s.close();}
});
test('candidate and review survive database reopen',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'qizhi-topics-')),file=join(dir,'test.sqlite');let s=openStore(file);
 try{const req=request(s),run=await generateTopics(s,req);reviewCandidate(s,{space:'demo',request_id:req.request_id,candidate_ref:run.candidates[0].candidate_ref,decision:'rejected',note:'DEMO复核不采纳'});s.close();s=openStore(file);const rows=listTopicRuns(s,'demo');assert.equal(rows.length,1);assert.equal(rows[0].decisions[0].decision,'rejected');}
 finally{s.close();assert.ok(dir.startsWith(join(tmpdir(),'qizhi-topics-')));rmSync(dir,{recursive:true,force:true});}
});
