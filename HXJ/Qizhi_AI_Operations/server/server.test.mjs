import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openStore } from './store.mjs';
import { statistics, createReport, validateReport, coze } from './reports.mjs';
import { apiServer } from './http.mjs';

const channelCsv=(id,status='demo')=>`channel_id,platform,account_name,data_status\n${id},抖音,测试账号,${status}\n`;
test('imports persist across reopen; replay is idempotent; conflict/invalid batches do not partly commit',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'qizhi-w3-'));const path=join(dir,'test.sqlite');
  let store=openStore(path);
  try {
    const req={space:'demo',kind:'channels',csv:channelCsv('W3_CH'),source:'DEMO test'};
    const batch=store.importCsv(req);assert.equal(store.importCsv(req).id,batch.id);
    const count=store.read('demo').channels.length;
    assert.throws(()=>store.importCsv({...req,csv:channelCsv('W3_CH')+'W3_CH2,抖音,另一个,demo\n'}),/拒绝更新/);
    assert.equal(store.read('demo').channels.length,count);
    assert.throws(()=>store.importCsv({...req,csv:channelCsv('PRIVATE','authorized')}),/不能混入/);
    assert.throws(()=>store.importCsv({...req,csv:'channel_id,platform,account_name,data_status,unknown\nBAD,抖音,测试,demo,x'}),/校验失败/);
    assert.ok(!store.read('real').channels.some(c=>c.channel_id==='W3_CH'));
    store.close();store=openStore(path);assert.ok(store.read('demo').channels.some(c=>c.channel_id==='W3_CH'));
    assert.equal(store.batches('demo').length,1);
    const backupPath=join(dir,'backup.sqlite');await store.backup(backupPath);
    const restored=openStore(backupPath);try{assert.ok(restored.read('demo').channels.some(c=>c.channel_id==='W3_CH'));assert.equal(restored.batches('demo').length,1);}finally{restored.close();}
  }finally{store.close();assert.ok(dir.startsWith(join(tmpdir(),'qizhi-w3-')));rmSync(dir,{recursive:true,force:true});}
});
test('foreign keys, observation windows and duplicate window identities are enforced',()=>{
  const s=openStore(':memory:');try{
    s.importCsv({space:'demo',kind:'channels',csv:channelCsv('W3'),source:'test'});
    const csv='post_id,channel_id,title,publish_time,data_status\nW3P,W3,测试,2026-12-01T10:00:00+08:00,demo';
    s.importCsv({space:'demo',kind:'posts',csv,source:'test'});
    const header='window_metric_id,post_id,window,collected_at,views,data_status\n';
    assert.throws(()=>s.importCsv({space:'demo',kind:'window_metrics',csv:header+'M1,W3P,24h,2026-12-05T10:00:00+08:00,10,demo',source:'test'}),/观察时间/);
    s.importCsv({space:'demo',kind:'window_metrics',csv:header+'M1,W3P,24h,2026-12-02T10:00:00+08:00,10,demo',source:'test'});
    assert.throws(()=>s.importCsv({space:'demo',kind:'window_metrics',csv:header+'M2,W3P,24h,2026-12-02T10:00:00+08:00,12,demo',source:'test'}),/重复计数/);
    const summary=statistics(s.read('demo'),{start:'2026-12-01',end:'2026-12-02',channel_ids:['W3']});
    assert.equal(summary.facts.find(f=>f.metric_key==='views'&&f.window==='24h').value,10);
    assert.equal(summary.facts.find(f=>f.metric_key==='views'&&f.window==='7d').value,null);
  }finally{s.close();}
});
test('reports persist, reject mismatched idempotency keys and block unapproved model transfer',async()=>{
  const s=openStore(':memory:');try{
    const input={space:'demo',start:'2026-12-01',end:'2026-12-07',request_id:'req1'};
    const r=await createReport(s,input);assert.equal((await createReport(s,input)).id,r.id);
    await assert.rejects(()=>createReport(s,{...input,end:'2026-12-08'}),/不同输入/);
    await assert.rejects(()=>createReport(s,{...input,space:'real',mode:'coze',request_id:'real1'}),/许可/);
    assert.throws(()=>validateReport({...r.output,findings:[{finding_id:'OBS_BAD',statement:'增长百分之九十',fact_ids:['BAD']}]},r.input),/无效证据/);
    assert.throws(()=>validateReport({...r.output,summary:'增长99%'},r.input),/数字/);
    await assert.rejects(()=>coze('REPORT',{},{}),/尚未配置/);
    const output=await coze('REPORT',{}, {token:'TEST_ONLY',reportId:'TEST'},async()=>({ok:true,json:async()=>({code:0,data:JSON.stringify({output:JSON.stringify({ok:true})})})}));
    assert.deepEqual(output,{ok:true});
  }finally{s.close();}
});
test('HTTP endpoints reject foreign origins and return consistent errors',async()=>{
  const s=openStore(':memory:');const server=apiServer(s);
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const base=`http://127.0.0.1:${server.address().port}`;
  try{
    assert.equal((await fetch(`${base}/api/health`)).status,200);
    assert.equal((await fetch(`${base}/api/data`,{headers:{Origin:'https://evil.example'}})).status,403);
    const r=await fetch(`${base}/api/import`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({space:'demo',kind:'channels',csv:channelCsv('HTTP'),source:'test'})});assert.equal(r.status,200);
    const blocked=await fetch(`${base}/api/topics/run`,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});assert.equal(blocked.status,503);
    const post=s.read('demo').posts[0];
    const note=await fetch(`${base}/api/notes`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({space:'demo',post_id:post.post_id,text:'DEMO 交接记录',source_ref:'DEMO-EVIDENCE'})});assert.equal(note.status,200);
    assert.equal((await(await fetch(`${base}/api/notes?space=demo`)).json()).length,1);
    assert.equal((await(await fetch(`${base}/api/notes?space=real`)).json()).length,0);
  }finally{await new Promise(r=>server.close(r));s.close();}
});
