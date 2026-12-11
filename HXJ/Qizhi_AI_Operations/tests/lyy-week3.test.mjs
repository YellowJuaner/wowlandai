import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {validateTopicResponse} from '../server/workflow-protocol.mjs';
const root=new URL('../../../LYY/第三周交付/',import.meta.url);
const json=url=>JSON.parse(readFileSync(url,'utf8'));
const delivery=json(new URL('../frontend/src/mock/real/lyy-week3.json',import.meta.url));
test('LYY 12.11 original files remain byte-identical and offline provenance is retained',()=>{
 assert.equal(delivery.files.length,18);
 for(const f of delivery.files){const b=readFileSync(new URL(f.name,root));assert.equal(b.length,f.bytes);assert.equal(createHash('sha256').update(b).digest('hex'),f.sha256);}
 assert.equal(delivery.mode,'offline_fixture');assert.equal(delivery.online_call,'blocked_pending_authorization');
 const original=json(new URL('topic_workflow/topic_review_candidates.json',root));
 for(const [i,c] of delivery.candidates.entries()){const {conditional_case_ids,...raw}=c;assert.deepEqual(raw,original.candidates[i]);}
});
test('H06 revised H2 is review-only, conditional permissions are not promoted, original rejection survives',()=>{
 assert.deepEqual(delivery.candidates.map(c=>c.topic_id),['TOPIC_H1_001','TOPIC_H2_002_v2','TOPIC_H3_003']);
 assert.ok(delivery.candidates.every(c=>c.review_status==='pending'&&c.validation_result==='untested'));
 assert.deepEqual(delivery.candidates[1].conditional_case_ids,['C007','C011','C014','C015']);
 assert.ok(delivery.candidates.every(c=>c.evidence_case_ids.every(id=>!['C003','C006','C009','C010'].includes(id))));
 const topics=json(new URL('../frontend/src/mock/real/topics.json',import.meta.url));
 assert.equal(topics.find(t=>t.topic_id==='TOPIC_H2_002').review_status,'rejected');
 assert.ok(!topics.some(t=>t.topic_id==='TOPIC_H2_002_v2'));
});
test('delivered H04 fixture is not silently accepted as runtime DTO',()=>{
 const req=json(new URL('topic_workflow/topic_request.json',root));
 const res=json(new URL('topic_workflow/topic_response.json',root));
 assert.throws(()=>validateTopicResponse(res,req),e=>e.code==='INVALID_OUTPUT');
 assert.equal(res.execution.mode,'offline_fixture');
 assert.ok(req.payload.permitted_cases.some(c=>c.data_status!==req.data_status));
});
