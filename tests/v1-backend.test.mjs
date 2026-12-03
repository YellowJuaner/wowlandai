import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdtemp, readdir, unlink, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';

async function port() { const s=createServer(); await new Promise(r=>s.listen(0,'127.0.0.1',r)); const n=s.address().port; await new Promise(r=>s.close(r)); return n; }
async function start(dir,n) {
  const child=spawn(process.execPath,['server/llm.mjs'],{cwd:resolve(import.meta.dirname,'../frontend'),env:{...process.env,QIZHI_DB_DIR:dir,QIZHI_AUTH_DATA_DIR:dir,QIZHI_DEV_AUTH_BYPASS:'1',QIZHI_API_PORT:String(n)},stdio:'ignore'});
  for(let i=0;i<50;i++){try{if((await fetch(`http://127.0.0.1:${n}/api/llm/health`)).ok)return child;}catch{await new Promise(r=>setTimeout(r,50));}}
  throw new Error('API did not start');
}
async function stop(child){child.kill();await new Promise(r=>child.once('exit',r));}

test('V1 business records and import jobs persist, seed is idempotent, invalid rows do not write',async()=>{
  const dir=await mkdtemp(resolve(tmpdir(),'qizhi-v1-test-'));const n=await port();let child;
  const call=async(path,method='GET',body)=>{const response=await fetch(`http://127.0.0.1:${n}/api/v1/${path}`,{method,headers:{origin:'http://127.0.0.1:5173','content-type':'application/json'},body:body?JSON.stringify(body):undefined});return {status:response.status,data:await response.json()};};
  try{
    child=await start(dir,n);
    assert.equal((await call('channels')).data.total,15);
    assert.equal((await call('cases')).data.total,15);
    assert.equal((await call('channels/GY_CHANNEL_007','PATCH',{owner:'测试负责人'})).data.owner,'测试负责人');
    assert.equal((await call('cases/C001','PATCH',{review_status:'approved'})).data.review_status,'approved');
    assert.equal((await call('cases/C001/history')).data.items[0].changes.review_status.after,'approved');
    const account=await call('channels','POST',{platform:'抖音',account_name:'合成新增账号',connection_method:'file_import',auth_status:'not_authorized'});
    assert.equal(account.status,201);
    assert.equal((await call(`channels/${account.data.channel_id}`,'DELETE')).status,200);
    assert.equal((await call('channels')).data.total,15);
    assert.equal((await call(`channels/${account.data.channel_id}`,'DELETE')).status,404);
    assert.equal((await call('posts','POST',{title:'危险链接',channel_id:'GY_CHANNEL_007',content_url:'javascript:alert(1)'})).status,400);
    const repeated={kind:'posts',filename:'duplicate-ids.csv',content_base64:Buffer.from('post_id,channel_id,title\nDUP,GY_CHANNEL_007,一\nDUP,GY_CHANNEL_007,二\n').toString('base64')};
    assert.equal((await call('imports/preview','POST',repeated)).data.errors.length,1);
    assert.equal((await call('imports','POST',repeated)).status,422);
    const csv='post_id,channel_id,title,source_ref\nPOST_TEST_1,GY_CHANNEL_007,测试作品,机构脱敏导出\n';
    const payload={kind:'posts',filename:'posts.csv',content_base64:Buffer.from(csv).toString('base64')};
    assert.equal((await call('imports/preview','POST',payload)).data.valid_count,1);
    assert.equal((await call('imports','POST',payload)).status,201);
    assert.equal((await call('imports','POST',payload)).data.duplicate,true);
    assert.equal((await call('posts')).data.total,1);
    const conflicting={kind:'posts',filename:'changed-post.csv',content_base64:Buffer.from('post_id,channel_id,title,source_ref\nPOST_TEST_1,GY_CHANNEL_007,不同标题,另一个来源\n').toString('base64')};
    assert.equal((await call('imports','POST',conflicting)).status,409);
    assert.equal((await call('posts/POST_TEST_1')).data.title,'测试作品');
    const mapped={kind:'posts',filename:'mapped.csv',content_base64:Buffer.from('id,account,name\nPOST_TEST_2,GY_CHANNEL_008,映射作品\n').toString('base64'),mapping:{post_id:'id',channel_id:'account',title:'name'}};
    assert.equal((await call('imports/preview','POST',mapped)).data.valid_count,1);
    assert.equal((await call('imports','POST',mapped)).status,201);
    const bad={kind:'metrics',filename:'metrics.csv',content_base64:Buffer.from('subject_type,subject_id,metric_key,value,unit,snapshot_at,aggregation_type,source_ref\npost,POST_TEST_1,views,abc,views,2026-12-02T00:00:00+08:00,cumulative,test\n').toString('base64')};
    assert.equal((await call('imports','POST',bad)).status,422);
    assert.equal((await call('metrics')).data.total,0);
    const metricCsv='subject_type,subject_id,metric_key,value,unit,snapshot_at,aggregation_type,source_ref\npost,POST_TEST_1,views,120,views,2026-12-02T12:00:00+08:00,cumulative,机构脱敏导出\n';
    assert.equal((await call('imports','POST',{kind:'metrics',filename:'metrics.csv',content_base64:Buffer.from(metricCsv).toString('base64')})).status,201);
    const donation=await call('donations','POST',{period_start:'2026-12-01',period_end:'2026-12-31',metric_key:'active_monthly_donors',value:12,unit:'people',source_ref:'合成测试汇总'});
    assert.equal(donation.status,201);
    assert.equal((await call('donations/summary')).data.items[0].growth_rate,null);
    assert.equal((await call('donations','POST',{period_start:'2026-11-01',period_end:'2026-11-30',metric_key:'active_monthly_donors',value:10,unit:'people',source_ref:'合成测试汇总'})).status,201);
    assert.equal((await call('donations/summary')).data.items[0].net_change,2);
    const plan=await call('plans','POST',{title:'测试计划',status:'draft',source_type:'official_api',verification_status:'verified'});
    assert.equal(plan.status,201);
    assert.equal(plan.data.source_type,'manual');
    assert.equal(plan.data.verification_status,'unverified');
    assert.equal((await call(`plans/${plan.data.plan_id}`,'PATCH',{status:'completed',feedback:'已复盘'})).data.feedback,'已复盘');
    const mock=await call('ai/runs','POST',{type:'operations',mode:'mock'});
    assert.equal(mock.data.provider,'mock');
    assert.equal(mock.data.evidence_ids.length,3);
    assert.equal((await call(`ai_runs/${mock.data.run_id}`,'PATCH',{review_status:'approved'})).status,400);
    assert.equal((await call('plans','POST',{title:'不能创建的计划',linked_ai_run_id:mock.data.run_id})).status,400);
    assert.equal((await call('ai_runs','POST',{provider:'coze',review_status:'approved',result:{summary:'伪造'}})).status,405);
    assert.equal((await call('donations','POST',{period_start:'2026-12-01',period_end:'2026-12-31',metric_key:'active_monthly_donors',value:12,unit:'people',source_ref:'test',姓名:'不应入库'})).status,400);
    for(const type of ['case_research','donation_growth','weekly_report']) assert.equal((await call('ai/runs','POST',{type,mode:'mock'})).data.type,type);
    assert.equal((await call('ai/runs','POST',{type:'operations'})).status,503);
    const report=await call('reports','POST',{period:'2026-12'});
    assert.equal(report.status,201);
    assert.equal((await call(`reports/${report.data.report_id}`,'PATCH',{summary:'篡改'})).status,405);
    assert.match(report.data.summary,/待提供跨渠道去重汇总/);
    assert.equal((await call('donations','POST',{period_start:'2026-12-01',period_end:'2026-12-31',project:'全机构',fundraising_platform:'全渠道',metric_key:'active_monthly_donors',value:12,unit:'people',source_ref:'合成汇总'})).status,400);
    assert.equal((await call('donations','POST',{period_start:'2026-12-01',period_end:'2026-12-31',project:'全机构',fundraising_platform:'全渠道',metric_key:'active_monthly_donors',value:12,unit:'people',definition:'跨渠道去重人数',source_ref:'合成汇总'})).status,201);
    assert.match((await call('reports','POST',{period:'2026-12'})).data.summary,/12 人/);
    assert.equal((await call('reports','POST',{period_start:'2026-12-03',period_end:'2026-12-01'})).status,400);
    assert.equal((await call('reports','POST',{period_start:'2026-02-30',period_end:'2026-03-01'})).status,400);
    const range=await call('reports','POST',{period_start:'2026-12-01',period_end:'2026-12-02'});
    assert.equal(range.status,201);
    assert.equal(range.data.period,'2026-12-01 至 2026-12-02');
    assert.equal(range.data.period_end,'2026-12-02');
    assert.ok(range.data.evidence_ids.includes((await call('metrics')).data.items[0].metric_id));
    assert.ok(!range.data.evidence_ids.includes(donation.data.donation_id));
    await stop(child);child=await start(dir,n);
    assert.equal((await call('channels')).data.total,15);
    assert.equal((await call('channels/GY_CHANNEL_007')).data.owner,'测试负责人');
    assert.equal((await call('cases/C001')).data.review_status,'approved');
    assert.equal((await call('cases/C001/history')).data.items.length,1);
    assert.equal((await call('posts')).data.total,2);
    assert.equal((await call('plans')).data.total,1);
    assert.equal((await call('reports')).data.total,3);
    assert.equal((await call('imports')).data.total,3);
    assert.equal((await call('metrics')).data.total,1);
    assert.equal((await call('donations')).data.total,3);
    const attempts=(await call('import-attempts')).data.items;
    assert.ok(attempts.some(x=>x.status==='failed'&&x.error));
    assert.ok(attempts.some(x=>x.status==='success'&&x.imported>0));
    assert.ok(attempts.some(x=>x.status==='duplicate'));
  }finally{if(child)await stop(child);for(const name of await readdir(dir)){await unlink(resolve(dir,name)).catch(()=>{});}await rmdir(dir).catch(()=>{});}
});
