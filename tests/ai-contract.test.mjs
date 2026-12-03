import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, unlink, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';

test('Coze provider contract limits evidence, rejects fake IDs and requires explicit mode', async () => {
  const dir=await mkdtemp(resolve(tmpdir(),'qizhi-ai-test-'));
  const before={ QIZHI_DB_DIR:process.env.QIZHI_DB_DIR,QIZHI_COZE_APPROVED:process.env.QIZHI_COZE_APPROVED,QIZHI_COZE_TOKEN:process.env.QIZHI_COZE_TOKEN,QIZHI_COZE_WORKFLOW_OPERATIONS:process.env.QIZHI_COZE_WORKFLOW_OPERATIONS };
  const originalFetch=globalThis.fetch;
  process.env.QIZHI_DB_DIR=dir;
  try {
    const { buildEvidence, runAi }=await import('../frontend/server/v1/ai.mjs');
    const { db, get, put }=await import('../frontend/server/v1/store.mjs');
    assert.equal(buildEvidence('operations').counts.channels,15);
    assert.equal(buildEvidence('operations').metric_facts.length,0);
    put('cases',{...get('cases','C001'),review_status:'approved'});
    assert.equal(buildEvidence('case_research').case_facts.length,0);
    put('cases',{...get('cases','C001'),verification_status:'verified'});
    assert.equal(buildEvidence('case_research').case_facts.length,1);
    await assert.rejects(runAi({type:'operations',mode:'unknown'}),error=>error.status===400);
    const demo=await runAi({type:'operations',mode:'mock'});
    assert.equal(demo.provider,'mock');
    assert.equal(demo.source_type,'mock');
    put('metrics',{metric_id:'M1',subject_type:'channel',subject_id:'GY_CHANNEL_007',metric_key:'views',value:20,unit:'views',snapshot_at:'2026-12-02T00:00:00+08:00',aggregation_type:'cumulative',source_type:'file_import',verification_status:'verified'});
    const input=buildEvidence('operations');
    assert.deepEqual(input.evidence_ids,['M1']);
    assert.equal(input.metric_facts[0].value,20);
    assert.equal(Object.hasOwn(input.metric_facts[0],'source_ref'),false);
    process.env.QIZHI_COZE_APPROVED='1';process.env.QIZHI_COZE_TOKEN='test-only-token';process.env.QIZHI_COZE_WORKFLOW_OPERATIONS='workflow-test';
    let calls=0;
    globalThis.fetch=async(url,options)=>{
      calls++;
      assert.equal(url,'https://api.coze.cn/v1/workflow/run');
      const sent=JSON.parse(options.body);
      const facts=JSON.parse(sent.parameters.context_json);
      assert.equal(facts.metric_facts[0].value,20);
      const result={summary:'合成合同结果',evidence_ids:['M1'],findings:[{text:'待验证发现',evidence_ids:['M1']}],limitations:['仅测试数据'],recommendations:[],proposed_tasks:[],evaluation_metrics:[]};
      return new Response(JSON.stringify({code:0,data:JSON.stringify({output:JSON.stringify(result)})}),{status:200,headers:{'content-type':'application/json'}});
    };
    const live=await runAi({type:'operations',mode:'live'});
    assert.equal(live.provider,'coze');assert.equal(calls,1);
    globalThis.fetch=async()=>new Response(JSON.stringify({code:0,data:JSON.stringify({summary:'bad',evidence_ids:['FAKE'],findings:[],limitations:[],recommendations:[],proposed_tasks:[],evaluation_metrics:[]})}),{status:200,headers:{'content-type':'application/json'}});
    await assert.rejects(runAi({type:'operations'}),error=>error.status===502&&/证据 ID/.test(error.message));
    db.close();
  } finally {
    globalThis.fetch=originalFetch;
    for(const [key,value] of Object.entries(before)){if(value===undefined)delete process.env[key];else process.env[key]=value;}
    for(const name of await readdir(dir))await unlink(resolve(dir,name)).catch(()=>{});
    await rmdir(dir).catch(()=>{});
  }
});
