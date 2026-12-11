import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const root=new URL('../../../../LYY/第三周交付/',import.meta.url);
const json=name=>JSON.parse(readFileSync(new URL(name,root),'utf8'));
const review=json('topic_workflow/topic_review_candidates.json');
const response=json('topic_workflow/topic_response.json');
assert.equal(review.candidates.length,3);
assert.equal(response.execution.mode,'offline_fixture');
assert.ok(review.candidates.every(c=>c.review_status==='pending'&&c.validation_result==='untested'&&c.evidence_case_ids.every(id=>!['C003','C006','C009','C010'].includes(id))));
const permissions=json('../../HXJ/Qizhi_AI_Operations/frontend/src/mock/real/zh-week3.json').permissions;
const candidates=review.candidates.map(c=>({...c,conditional_case_ids:c.evidence_case_ids.filter(id=>permissions.find(p=>p.case_id===id)?.model_input_allowed!=='yes')}));
const files=[];
function walk(dir=''){for(const entry of readdirSync(new URL(dir,root),{withFileTypes:true})){const name=dir+entry.name;if(entry.isDirectory())walk(name+'/');else{const b=readFileSync(new URL(name,root));files.push({name,bytes:b.length,sha256:createHash('sha256').update(b).digest('hex')});}}}
walk();files.sort((a,b)=>a.name.localeCompare(b.name));
const documents=Object.fromEntries(['H04_交接说明_给黄小娟.md','H06_交接说明_给张红.md','topic_workflow/workflow_ref.md'].map(name=>[name,readFileSync(new URL(name,root),'utf8')]));
const out={source:'LYY/第三周交付',received_on:'2026-12-11',mode:'offline_fixture',online_call:'blocked_pending_authorization',contract_version:'0.3',interface_version:'0.1-draft',candidates,documents,files};
writeFileSync(new URL('../src/mock/real/lyy-week3.json',import.meta.url),JSON.stringify(out,null,2)+'\n');
console.log(`LYY delivery: ${files.length} source hashes, ${candidates.length} review-only candidates; no model call or formal topic writes.`);
