import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewAfterDraft,validateDraft,BRIEF_SCHEMA_VERSION} from '../frontend/src/services/contentBridge.ts';
import {canTransition,CHECKLIST_ITEMS} from '../frontend/src/services/workflow.ts';
test('new draft returns to review without inheriting approval or creator self-checks',()=>{
 for(const state of ['draft','pending_review','approved']){
  const old={plan_id:'P',review_state:state,checklist:CHECKLIST_ITEMS.map(c=>c.id),reviewer_role:'reviewer',updated_at:'2026-12-01',data_status:'demo'};
  const next=reviewAfterDraft(old,'2026-12-11');
  assert.equal(next.review_state,'pending_review');assert.deepEqual(next.checklist,[]);assert.equal(next.reviewer_role,null);
  assert.equal(canTransition(next.review_state,'approved',next.checklist).ok,false);
  assert.equal(old.review_state,state);assert.ok(old.checklist.length>0);
 }
 for(const state of ['scheduled','published','cancelled'])assert.throws(()=>reviewAfterDraft({review_state:state},'2026-12-11'),/计划状态/);
});
test('inline draft uses existing brief schema and retains linkage and URL validation',()=>{
 const brief={brief_id:'B',plan_id:'P'};
 const draft={schema_version:BRIEF_SCHEMA_VERSION,draft_id:'D',brief_id:'B',plan_id:'P',title:'草稿',kind:'video',asset_url:'https://example.com/draft',caption:'脱敏演示',hashtags:['公益'],self_checked:[],ai_generated:false,submitted_by_role:'内容组',submitted_at:'2026-12-11',data_status:'demo'};
 assert.deepEqual(validateDraft(draft,[brief]),[]);
 assert.ok(validateDraft({...draft,plan_id:'OTHER'},[brief]).some(e=>e.includes('不一致')));
 assert.ok(validateDraft({...draft,asset_url:'javascript:alert(1)'},[brief]).some(e=>e.includes('http(s)')));
 assert.ok(validateDraft({...draft,brief_id:'UNKNOWN'},[brief]).some(e=>e.includes('brief_id')));
});
