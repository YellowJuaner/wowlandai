import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {zhWeek3,hideCaseContent,assertHandoffBrief} from '../frontend/src/services/zhWeek3.ts';
import {buildBrief} from '../frontend/src/services/contentBridge.ts';
import {parseCsv} from '../frontend/src/services/importer.ts';
const original=new URL('../../../ZH/张红_第三周交付/',import.meta.url);
const read=name=>JSON.parse(readFileSync(new URL('../frontend/src/mock/real/'+name+'.json',import.meta.url),'utf8'));
test('ZH week3 source hashes and CSV handoff rows are reproduced without edits',()=>{
 assert.equal(zhWeek3.files.length,9);
 for(const f of zhWeek3.files){const raw=readFileSync(new URL(f.name,original));assert.equal(raw.length,f.bytes);assert.equal(createHash('sha256').update(raw).digest('hex'),f.sha256);}
 for(const [file,key] of [['case_use_scope.csv','permissions'],['topic_review.csv','reviews'],['brief_handoff.csv','handoffs']]){const [h,...rows]=parseCsv(readFileSync(new URL(file,original),'utf8').replace(/^\uFEFF/,''));assert.deepEqual(zhWeek3[key],rows.filter(r=>r.some(Boolean)).map(r=>Object.fromEntries(h.map((k,i)=>[k,r[i]??'']))));}
});
test('H02 distinguishes five allowed, six conditional and four denied; unknown is hidden',()=>{
 assert.equal(zhWeek3.permissions.length,15);
 assert.deepEqual(zhWeek3.permissions.filter(p=>p.model_input_allowed==='yes').map(p=>p.case_id),['C001','C002','C004','C005','C008']);
 assert.equal(zhWeek3.permissions.filter(p=>p.model_input_allowed==='conditional').length,6);
 assert.ok(zhWeek3.permissions.every(p=>p.public_reference_allowed!=='yes'));
 for(const id of ['C003','C006','C009','C010','UNKNOWN'])assert.equal(hideCaseContent(id),true);
 assert.equal(hideCaseContent('C002'),false);
});
test('H07 brief import does not approve topics or manufacture schedules; H3 deferred remains blocked',()=>{
 const topics=read('topics');assert.deepEqual(topics.map(t=>t.review_status),['pending','rejected','pending']);assert.ok(topics.every(t=>t.validation_result==='untested'));assert.deepEqual(read('plans'),[]);
 assert.deepEqual(zhWeek3.handoffs.map(h=>h.handoff_status),['pending_draft','blocked','deferred']);
 assert.doesNotThrow(()=>assertHandoffBrief('TOPIC_H1_001',['C002','C004','C005']));
 assert.throws(()=>assertHandoffBrief('TOPIC_H1_001',['C002','C004','C009']),/不一致/);
 for(const id of ['TOPIC_H2_002','TOPIC_H3_003','NEW'])assert.throws(()=>assertHandoffBrief(id,['C001']),/尚未允许/);
 assert.throws(()=>buildBrief({plan_id:'TEST',channel_id:'GY_CHANNEL_007',data_status:'public'},topics[2],read('cases'),'抖音',null),/顺延/);
 assert.match(zhWeek3.documents['creation_brief.md'],/official_donation_entry.*null/);
 assert.match(zhWeek3.documents['creation_brief.md'],/brief-0.2/);
});
